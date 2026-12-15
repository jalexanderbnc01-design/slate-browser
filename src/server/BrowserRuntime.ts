import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium, type BrowserContext, type Page } from 'playwright-core';

export type BrowserConnectionState = 'starting' | 'live' | 'paused' | 'offline';

export interface RuntimeTabState {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  canGoBack: boolean;
  canGoForward: boolean;
  loading: boolean;
}

export interface RuntimeState {
  sessionId: string;
  activeTabId: string;
  tabs: RuntimeTabState[];
  viewport: { width: number; height: number };
  connection: BrowserConnectionState;
  authorizationEnabled: boolean;
}

export interface RuntimeObservation {
  tabId: string;
  url: string;
  title: string;
  textSummary: string;
  elements: Array<Record<string, unknown>>;
  domTree: Record<string, unknown> | null;
}

type BrowserAction = {
  type: string;
  url?: string;
  selector?: string;
  element_id?: number;
  text?: string;
  amount?: number;
  direction?: 'up' | 'down';
};

const DEFAULT_VIEWPORT = { width: 1440, height: 900 };
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const LOCKED_ENDPOINT_PATHS = [
  /^\/api(?:\/|$)/i,
  /^\/graphql(?:\/|$)/i,
  /^\/rest(?:\/|$)/i,
  /^\/rpc(?:\/|$)/i,
  /^\/oauth\/token(?:\/|$)/i,
  /^\/oauth2\/token(?:\/|$)/i,
  /^\/token(?:\/|$)/i,
  /^\/session(?:\/|$)/i,
  /^\/sessions(?:\/|$)/i,
  /^\/_api(?:\/|$)/i,
];

function createLockedEndpointError(url: string, reason: string, status = 403) {
  const error = new Error(`Slate Browser blocked a locked API endpoint before navigation: ${url}. ${reason}`);
  (error as Error & { code?: string; status?: number; url?: string; reason?: string }).code = 'OSIRIS_LOCKED_ENDPOINT_BLOCKED';
  (error as Error & { code?: string; status?: number; url?: string; reason?: string }).status = status;
  (error as Error & { code?: string; status?: number; url?: string; reason?: string }).url = url;
  (error as Error & { code?: string; status?: number; url?: string; reason?: string }).reason = reason;
  return error;
}

export class BrowserRuntime extends EventEmitter {
  readonly sessionId = `osiris-${randomUUID()}`;
  private context: BrowserContext | null = null;
  private readonly pageIds = new WeakMap<Page, string>();
  private readonly registeredPages = new WeakSet<Page>();
  private readonly selectorsByPage = new WeakMap<Page, Map<number, string>>();
  private activePage: Page | null = null;
  private viewport = { ...DEFAULT_VIEWPORT };
  private connection: BrowserConnectionState = 'offline';
  private starting: Promise<void> | null = null;
  private pageCounter = 0;
  private observationTimer: NodeJS.Timeout | null = null;
  private authorizationEnabled = false;
  private suspendedAuthorizationCookies: Awaited<ReturnType<BrowserContext['cookies']>> = [];
  private readonly lastSafeUrls = new WeakMap<Page, string>();
  private readonly recoveringPages = new WeakSet<Page>();

  async ensureStarted() {
    if (this.context) return;
    if (this.starting) return this.starting;
    this.starting = this.start().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  getActivePage() {
    return this.activePage;
  }

  getActiveTabId() {
    return this.activePage ? this.getPageId(this.activePage) : '';
  }

  async getState(): Promise<RuntimeState> {
    const pages = this.context?.pages().filter((page) => !page.isClosed()) || [];
    const tabs = await Promise.all(pages.map((page) => this.getTabState(page)));
    return {
      sessionId: this.sessionId,
      activeTabId: this.getActiveTabId(),
      tabs,
      viewport: { ...this.viewport },
      connection: this.connection,
      authorizationEnabled: this.authorizationEnabled,
    };
  }

  async setAuthorization(enabled: boolean) {
    await this.ensureStarted();
    if (!this.context || this.authorizationEnabled === enabled) return this.getState();

    if (enabled) {
      const anonymousCookies = await this.context.cookies();
      const merged = this.mergeCookies(anonymousCookies, this.suspendedAuthorizationCookies);
      await this.context.clearCookies();
      if (merged.length) await this.context.addCookies(merged);
      this.suspendedAuthorizationCookies = [];
    } else {
      this.suspendedAuthorizationCookies = await this.context.cookies();
      await this.context.clearCookies();
    }

    this.authorizationEnabled = enabled;
    this.emitStatus('live', enabled
      ? 'Stored site authorization enabled for Slate Browser requests.'
      : 'Stored site authorization disabled; credentials are withheld.');
    if (this.activePage && !this.activePage.isClosed() && this.activePage.url().startsWith('http')) {
      await this.activePage.reload({ waitUntil: 'domcontentloaded', timeout: 20_000 }).catch(() => null);
    }
    await this.emitStateAndObservation();
    return this.getState();
  }

  async navigate(tabId: string | undefined, input: string) {
    await this.ensureStarted();
    const page = this.resolvePage(tabId);
    const url = this.normalizeInput(input);
    const lockedReason = this.getLockedEndpointReason(url);
    if (lockedReason) {
      this.emitStatus('paused', `Blocked locked endpoint · ${lockedReason}`);
      throw createLockedEndpointError(url, lockedReason);
    }
    await this.setActivePage(page);
    this.emitStatus('starting', `Navigating to ${url}`);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    this.rememberSafeUrl(page);
    await this.emitStateAndObservation();
    return this.getState();
  }

  async history(tabId: string | undefined, action: 'back' | 'forward' | 'reload') {
    await this.ensureStarted();
    const page = this.resolvePage(tabId);
    await this.setActivePage(page);
    if (action === 'back') await page.goBack({ waitUntil: 'domcontentloaded', timeout: 20_000 }).catch(() => null);
    if (action === 'forward') await page.goForward({ waitUntil: 'domcontentloaded', timeout: 20_000 }).catch(() => null);
    if (action === 'reload') await page.reload({ waitUntil: 'domcontentloaded', timeout: 20_000 });
    await this.emitStateAndObservation();
    return this.getState();
  }

  async openTab(input = 'https://www.google.com') {
    await this.ensureStarted();
    const url = this.normalizeInput(input);
    const lockedReason = this.getLockedEndpointReason(url);
    if (lockedReason) {
      this.emitStatus('paused', `Blocked locked endpoint · ${lockedReason}`);
      throw createLockedEndpointError(url, lockedReason);
    }
    const page = await this.context!.newPage();
    this.registerPage(page);
    await this.setActivePage(page);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch((error) => {
      this.emit('error', error);
    });
    this.rememberSafeUrl(page);
    await this.emitStateAndObservation();
    return this.getState();
  }

  async activateTab(tabId: string) {
    await this.ensureStarted();
    const page = this.resolvePage(tabId);
    await this.setActivePage(page);
    await page.bringToFront();
    await this.emitStateAndObservation();
    return this.getState();
  }

  async closeTab(tabId: string) {
    await this.ensureStarted();
    const page = this.resolvePage(tabId);
    const wasActive = page === this.activePage;
    await page.close();
    const remaining = this.context!.pages().filter((candidate) => !candidate.isClosed());
    if (remaining.length === 0) {
      const replacement = await this.context!.newPage();
      this.registerPage(replacement);
      await replacement.goto('https://www.google.com', { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => undefined);
      await this.setActivePage(replacement);
    } else if (wasActive) {
      await this.setActivePage(remaining[remaining.length - 1]);
    }
    await this.emitStateAndObservation();
    return this.getState();
  }

  async setViewport(width: number, height: number) {
    await this.ensureStarted();
    const next = {
      width: Math.max(640, Math.min(1600, Math.round(width || DEFAULT_VIEWPORT.width))),
      height: Math.max(360, Math.min(1000, Math.round(height || DEFAULT_VIEWPORT.height))),
    };
    if (next.width === this.viewport.width && next.height === this.viewport.height) return;
    this.viewport = next;
    await Promise.all(
      this.context!.pages().filter((page) => !page.isClosed()).map((page) => page.setViewportSize(next).catch(() => undefined))
    );
    await this.emitState();
  }

  async pointer(payload: Record<string, any>) {
    const page = this.resolvePage(payload.tabId);
    const x = Math.max(0, Math.min(this.viewport.width, Number(payload.x) || 0));
    const y = Math.max(0, Math.min(this.viewport.height, Number(payload.y) || 0));
    const button = payload.button === 2 ? 'right' : payload.button === 1 ? 'middle' : 'left';
    if (payload.action === 'move') await page.mouse.move(x, y);
    if (payload.action === 'down') await page.mouse.down({ button });
    if (payload.action === 'up') await page.mouse.up({ button });
  }

  async wheel(payload: Record<string, any>) {
    const page = this.resolvePage(payload.tabId);
    await page.mouse.wheel(Number(payload.deltaX) || 0, Number(payload.deltaY) || 0);
  }

  async key(payload: Record<string, any>) {
    const page = this.resolvePage(payload.tabId);
    const rawKey = String(payload.key || '');
    const key = rawKey === ' ' ? 'Space' : rawKey;
    if (!key) return;
    const modifiers = [payload.ctrlKey ? 'Control' : '', payload.altKey ? 'Alt' : '', payload.shiftKey ? 'Shift' : '', payload.metaKey ? 'Meta' : ''].filter(Boolean);
    const combo = [...modifiers, key.length === 1 ? key : key].join('+');
    await page.keyboard.press(combo);
  }

  async insertText(payload: Record<string, any>) {
    const page = this.resolvePage(payload.tabId);
    await page.keyboard.insertText(String(payload.text || ''));
  }

  async execute(action: BrowserAction, tabId?: string) {
    await this.ensureStarted();
    const page = this.resolvePage(tabId);
    if (action.type === 'goto' && action.url) return this.navigate(tabId, action.url);
    if (action.type === 'back') return this.history(tabId, 'back');
    if (action.type === 'forward') return this.history(tabId, 'forward');
    if (action.type === 'open_tab') return this.openTab(action.url);
    if (action.type === 'scroll') {
      const amount = Math.abs(Number(action.amount) || 300) * (action.direction === 'up' ? -1 : 1);
      await page.mouse.wheel(0, amount);
    }
    if (action.type === 'click') {
      const selector = action.selector || this.selectorsByPage.get(page)?.get(Number(action.element_id));
      if (!selector) throw new Error('No live Chromium selector is available for this target.');
      await page.locator(selector).first().click({ timeout: 10_000 });
    }
    if (action.type === 'type') {
      const selector = action.selector || this.selectorsByPage.get(page)?.get(Number(action.element_id));
      if (!selector) throw new Error('No live Chromium selector is available for this target.');
      await page.locator(selector).first().fill(String(action.text || ''), { timeout: 10_000 });
    }
    await this.emitStateAndObservation();
    return this.getState();
  }

  async observe(tabId?: string): Promise<RuntimeObservation> {
    await this.ensureStarted();
    const page = this.resolvePage(tabId);
    await page.evaluate('globalThis.__name = globalThis.__name || ((target) => target);');
    const result = await page.evaluate(() => {
      const interactiveSelector = 'a,button,input,textarea,select,img,[role="button"],[role="link"],[tabindex],h1,h2,h3';
      const nodes = Array.from(document.querySelectorAll(interactiveSelector)).slice(0, 250) as HTMLElement[];
      const cssEscape = (value: string) => {
        const cssObject = (globalThis as any).CSS;
        return cssObject?.escape ? cssObject.escape(value) : value.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
      };
      const selectorFor = (el: HTMLElement) => {
        if (el.id) return `#${cssEscape(el.id)}`;
        const testId = el.getAttribute('data-testid');
        if (testId) return `[data-testid="${testId.replace(/"/g, '\\"')}"]`;
        const name = el.getAttribute('name');
        if (name) return `${el.tagName.toLowerCase()}[name="${name.replace(/"/g, '\\"')}"]`;
        const parts: string[] = [];
        let current: HTMLElement | null = el;
        while (current && current !== document.body && parts.length < 5) {
          const tag = current.tagName.toLowerCase();
          const siblings = current.parentElement ? Array.from(current.parentElement.children).filter((child) => child.tagName === current!.tagName) : [];
          const nth = siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(current) + 1})` : '';
          parts.unshift(`${tag}${nth}`);
          current = current.parentElement;
        }
        return parts.join(' > ');
      };
      const elements = nodes.map((el, index) => {
        const rect = el.getBoundingClientRect();
        const input = el as HTMLInputElement;
        const isPassword = input.type === 'password';
        const label = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('alt') || input.placeholder || input.name || el.tagName).trim().slice(0, 240);
        return {
          id: index + 1,
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute('role') || undefined,
          label,
          selector: selectorFor(el),
          value: isPassword ? undefined : undefined,
          href: el instanceof HTMLAnchorElement ? el.href : undefined,
          interactive: !['h1', 'h2', 'h3', 'img'].includes(el.tagName.toLowerCase()),
          risk: isPassword ? 'high' : 'none',
          bounding: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        };
      });
      let count = 0;
      const buildTree = (node: Element, depth = 0): any => {
        if (depth > 6 || count++ > 600) return null;
        const children = Array.from(node.children).map((child) => buildTree(child, depth + 1)).filter(Boolean);
        return {
          tag: node.tagName.toLowerCase(),
          id: node.id || undefined,
          role: node.getAttribute('role') || undefined,
          label: (node.getAttribute('aria-label') || '').slice(0, 120) || undefined,
          children,
        };
      };
      return {
        title: document.title,
        textSummary: (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 5000),
        elements,
        domTree: document.documentElement ? buildTree(document.documentElement) : null,
      };
    });
    const selectorMap = new Map<number, string>();
    for (const element of result.elements) selectorMap.set(Number(element.id), String(element.selector));
    this.selectorsByPage.set(page, selectorMap);
    return {
      tabId: this.getPageId(page),
      url: page.url(),
      title: result.title,
      textSummary: result.textSummary,
      elements: result.elements,
      domTree: result.domTree,
    };
  }

  async shutdown() {
    if (this.observationTimer) clearTimeout(this.observationTimer);
    this.observationTimer = null;
    const context = this.context;
    if (context && !this.authorizationEnabled && this.suspendedAuthorizationCookies.length) {
      const anonymousCookies = await context.cookies().catch(() => []);
      const merged = this.mergeCookies(anonymousCookies, this.suspendedAuthorizationCookies);
      await context.clearCookies().catch(() => undefined);
      if (merged.length) await context.addCookies(merged).catch(() => undefined);
    }
    this.suspendedAuthorizationCookies = [];
    this.context = null;
    this.activePage = null;
    this.connection = 'offline';
    if (context) await context.close().catch(() => undefined);
  }

  private async start() {
    this.emitStatus('starting', 'Launching dedicated Slate Browser profile.');
    const executablePath = this.resolveChromiumPath();
    const profilePath = process.env.OSIRIS_PROFILE_PATH || path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Slate', 'OSIRIS', 'BrowserProfile');
    fs.mkdirSync(profilePath, { recursive: true });
    this.context = await chromium.launchPersistentContext(profilePath, {
      executablePath,
      headless: true,
      viewport: this.viewport,
      acceptDownloads: true,
      args: ['--disable-blink-features=AutomationControlled', '--disable-background-timer-throttling'],
    });
    await this.context.route('**/*', async (route) => {
      const request = route.request();
      const lockedReason = this.getLockedEndpointReason(request.url());
      if (lockedReason && request.isNavigationRequest() && request.resourceType() === 'document') {
        this.emitStatus('paused', `Blocked locked endpoint · ${lockedReason}`);
        await route.abort('blockedbyclient');
        return;
      }
      if (this.authorizationEnabled) {
        await route.continue();
        return;
      }
      const headers = { ...request.headers() };
      delete headers.authorization;
      delete headers['proxy-authorization'];
      delete headers.cookie;
      await route.continue({ headers });
    });
    if (!this.authorizationEnabled) {
      this.suspendedAuthorizationCookies = await this.context.cookies();
      await this.context.clearCookies();
    }
    this.context.setDefaultNavigationTimeout(30_000);
    this.context.on('page', (page) => this.registerPage(page));
    this.context.on('close', () => {
      this.context = null;
      this.activePage = null;
      this.emitStatus('offline', 'Chromium context closed.');
    });
    const pages = this.context.pages();
    for (const page of pages) this.registerPage(page);
    this.activePage = pages[0] || (await this.context.newPage());
    this.registerPage(this.activePage);
    if (this.activePage.url() === 'about:blank') {
      await this.activePage.goto('https://www.google.com', { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch((error) => this.emit('error', error));
    }
    this.rememberSafeUrl(this.activePage);
    this.connection = 'live';
    this.emit('active-page', { page: this.activePage, tabId: this.getActiveTabId() });
    await this.emitStateAndObservation();
  }

  private resolveChromiumPath() {
    const configured = process.env.OSIRIS_CHROMIUM_PATH;
    const local = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Chromium', 'Application', 'chrome.exe') : '';
    const candidates = [configured, local].filter(Boolean) as string[];
    const found = candidates.find((candidate) => fs.existsSync(candidate));
    if (!found) {
      throw new Error(`Slate Browser Chromium executable was not found. Checked: ${candidates.join(', ') || 'no configured paths'}`);
    }
    return found;
  }

  private registerPage(page: Page) {
    if (this.registeredPages.has(page)) return;
    this.registeredPages.add(page);
    this.getPageId(page);
    page.on('domcontentloaded', () => this.scheduleRefresh());
    page.on('load', () => this.scheduleRefresh());
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) this.scheduleRefresh();
    });
    page.on('response', (response) => {
      if (response.frame() !== page.mainFrame()) return;
      const status = response.status();
      const url = response.url();
      const contentType = (response.headers()['content-type'] || '').toLowerCase();
      const lockedReason = this.getLockedEndpointReason(url);
      if (status >= 200 && status < 400 && !lockedReason) {
        this.rememberSafeUrl(page, url);
        return;
      }
      if ((status === 401 || status === 403) && (lockedReason || contentType.includes('json'))) {
        void this.recoverFromLockedNavigation(page, url, status, lockedReason || 'The server returned a raw authorization-required response.');
      }
    });
    page.on('close', () => this.scheduleRefresh());
    page.on('popup', (popup) => {
      this.registerPage(popup);
      void this.setActivePage(popup).then(() => this.emitStateAndObservation());
    });
    page.on('dialog', (dialog) => void dialog.dismiss().catch(() => undefined));
  }

  private scheduleRefresh() {
    if (this.observationTimer) clearTimeout(this.observationTimer);
    this.observationTimer = setTimeout(() => {
      void this.emitStateAndObservation();
    }, 200);
  }

  private async setActivePage(page: Page) {
    if (this.activePage === page) return;
    this.activePage = page;
    this.emit('active-page', { page, tabId: this.getPageId(page) });
  }

  private async emitState() {
    this.emit('state', await this.getState());
  }

  private async emitStateAndObservation() {
    this.connection = 'live';
    await this.emitState();
    try {
      this.emit('dom', await this.observe());
    } catch (error) {
      this.emit('error', error);
    }
  }

  private emitStatus(connection: BrowserConnectionState, message: string) {
    this.connection = connection;
    this.emit('status', { connection, message, timestamp: Date.now() });
  }

  private getLockedEndpointReason(rawUrl: string) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return '';
    }
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return '';
    const pathname = parsed.pathname || '/';
    if (LOCKED_ENDPOINT_PATHS.some((pattern) => pattern.test(pathname))) {
      return 'API-style endpoints are not rendered as normal browser pages.';
    }
    if (/\.(?:json|ndjson|xml)$/i.test(pathname)) {
      return 'Machine-readable API documents are blocked from the rendered surface.';
    }
    if ([...parsed.searchParams.keys()].some((key) => /^(?:access_token|id_token|client_secret|api_key|apikey|authorization)$/i.test(key))) {
      return 'Credential/token endpoint parameters are blocked from browser navigation.';
    }
    return '';
  }

  private rememberSafeUrl(page: Page, url = page.url()) {
    if (!url || !/^https?:/i.test(url)) return;
    if (this.getLockedEndpointReason(url)) return;
    this.lastSafeUrls.set(page, url);
  }

  private async recoverFromLockedNavigation(page: Page, url: string, status: number, reason: string) {
    if (this.recoveringPages.has(page) || page.isClosed()) return;
    this.recoveringPages.add(page);
    try {
      this.emitStatus('paused', `Blocked locked endpoint (${status}) · ${reason}`);
      const fallback = this.lastSafeUrls.get(page) || 'https://www.google.com';
      if (page.url() !== fallback && /^https?:/i.test(fallback)) {
        await page.goto(fallback, { waitUntil: 'domcontentloaded', timeout: 15_000 }).catch(() => undefined);
      }
      await this.emitStateAndObservation();
      this.emitStatus('paused', `Blocked locked endpoint (${status}) · ${reason}`);
    } finally {
      this.recoveringPages.delete(page);
    }
  }

  private resolvePage(tabId?: string) {
    if (!this.context) throw new Error('Slate Browser Chromium is not running.');
    const pages = this.context.pages().filter((page) => !page.isClosed());
    if (tabId) {
      const match = pages.find((page) => this.getPageId(page) === tabId);
      if (match) return match;
    }
    if (this.activePage && !this.activePage.isClosed()) return this.activePage;
    if (pages[0]) return pages[0];
    throw new Error('No active Chromium tab is available.');
  }

  private getPageId(page: Page) {
    let id = this.pageIds.get(page);
    if (!id) {
      id = `tab-${++this.pageCounter}`;
      this.pageIds.set(page, id);
    }
    return id;
  }

  private async getTabState(page: Page): Promise<RuntimeTabState> {
    let canGoBack = false;
    let canGoForward = false;
    try {
      const cdp = await page.context().newCDPSession(page);
      const history: any = await cdp.send('Page.getNavigationHistory');
      canGoBack = history.currentIndex > 0;
      canGoForward = history.currentIndex < history.entries.length - 1;
      await cdp.detach();
    } catch {
      // The frame stream can temporarily own the target during startup; history buttons remain conservative.
    }
    const favicon = await page.evaluate(() => {
      const icon = document.querySelector('link[rel~="icon"]') as HTMLLinkElement | null;
      return icon?.href || undefined;
    }).catch(() => undefined);
    return {
      id: this.getPageId(page),
      url: page.url(),
      title: (await page.title().catch(() => '')) || page.url() || 'New Tab',
      favicon,
      canGoBack,
      canGoForward,
      loading: false,
    };
  }

  private normalizeInput(input: string) {
    const trimmed = String(input || '').trim();
    if (!trimmed) return 'https://www.google.com';
    let candidate = trimmed;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
      candidate = /^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(candidate)
        ? `https://${candidate}`
        : `https://www.google.com/search?q=${encodeURIComponent(candidate)}`;
    }
    const parsed = new URL(candidate);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      throw new Error(`Blocked Slate Browser navigation scheme: ${parsed.protocol}`);
    }
    return parsed.toString();
  }

  private mergeCookies(
    first: Awaited<ReturnType<BrowserContext['cookies']>>,
    second: Awaited<ReturnType<BrowserContext['cookies']>>,
  ) {
    const merged = new Map<string, (typeof first)[number]>();
    for (const cookie of [...first, ...second]) {
      merged.set(`${cookie.name}\u0000${cookie.domain}\u0000${cookie.path}`, cookie);
    }
    return [...merged.values()];
  }
}
