import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { fetchVirtualPage, renderPageFramePng, type VirtualPageSnapshot } from './VirtualPageRenderer';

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
  private virtualMode = false;
  private virtualTabs: Array<{ id: string; history: string[]; historyIndex: number; snapshot: VirtualPageSnapshot; focusedElementId?: number }> = [];
  private virtualActiveTabId = '';
  private virtualFrames = new Map<string, Buffer>();

  async ensureStarted() {
    if (this.context || this.virtualMode) return;
    if (this.starting) return this.starting;
    this.starting = this.start().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  isVirtualMode() {
    return this.virtualMode;
  }

  getActivePage() {
    return this.activePage;
  }

  getActiveTabId() {
    if (this.virtualMode) return this.virtualActiveTabId;
    return this.activePage ? this.getPageId(this.activePage) : '';
  }

  async getState(): Promise<RuntimeState> {
    if (this.virtualMode) {
      return {
        sessionId: this.sessionId,
        activeTabId: this.virtualActiveTabId,
        tabs: this.virtualTabs.map((tab) => ({
          id: tab.id,
          url: tab.snapshot.url,
          title: tab.snapshot.title || tab.snapshot.url || 'New Tab',
          canGoBack: tab.historyIndex > 0,
          canGoForward: tab.historyIndex < tab.history.length - 1,
          loading: false,
        })),
        viewport: { ...this.viewport },
        connection: this.connection,
        authorizationEnabled: this.authorizationEnabled,
      };
    }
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
    if (this.virtualMode) {
      this.authorizationEnabled = enabled;
      this.emitStatus('live', enabled
        ? 'Stored site authorization enabled for Slate Browser requests.'
        : 'Stored site authorization disabled; credentials are withheld.');
      await this.emitStateAndObservation();
      return this.getState();
    }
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
    const url = this.normalizeInput(input);
    const lockedReason = this.getLockedEndpointReason(url);
    if (lockedReason) {
      this.emitStatus('paused', `Blocked locked endpoint · ${lockedReason}`);
      throw createLockedEndpointError(url, lockedReason);
    }
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(tabId);
      this.virtualActiveTabId = tab.id;
      this.emitStatus('starting', `Navigating to ${url}`);
      const snapshot = await fetchVirtualPage(url, this.viewport);
      tab.history = [...tab.history.slice(0, tab.historyIndex + 1), url];
      tab.historyIndex = tab.history.length - 1;
      tab.snapshot = snapshot;
      await this.emitStateAndObservation();
      return this.getState();
    }
    const page = this.resolvePage(tabId);
    await this.setActivePage(page);
    this.emitStatus('starting', `Navigating to ${url}`);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    this.rememberSafeUrl(page);
    await this.emitStateAndObservation();
    return this.getState();
  }

  async history(tabId: string | undefined, action: 'back' | 'forward' | 'reload') {
    await this.ensureStarted();
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(tabId);
      this.virtualActiveTabId = tab.id;
      if (action === 'back' && tab.historyIndex > 0) {
        tab.historyIndex -= 1;
        tab.snapshot = await fetchVirtualPage(tab.history[tab.historyIndex], this.viewport);
      } else if (action === 'forward' && tab.historyIndex < tab.history.length - 1) {
        tab.historyIndex += 1;
        tab.snapshot = await fetchVirtualPage(tab.history[tab.historyIndex], this.viewport);
      } else if (action === 'reload') {
        tab.snapshot = await fetchVirtualPage(tab.snapshot.url, this.viewport);
      }
      await this.emitStateAndObservation();
      return this.getState();
    }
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
    const trimmed = String(input || '').trim();
    const url = trimmed === 'about:blank' ? 'about:blank' : this.normalizeInput(trimmed);
    const lockedReason = this.getLockedEndpointReason(url);
    if (lockedReason) {
      this.emitStatus('paused', `Blocked locked endpoint · ${lockedReason}`);
      throw createLockedEndpointError(url, lockedReason);
    }
    if (this.virtualMode) {
      const id = `tab-${++this.pageCounter}`;
      const snapshot = await fetchVirtualPage(url, this.viewport);
      this.virtualTabs.push({ id, history: [url], historyIndex: 0, snapshot });
      this.virtualActiveTabId = id;
      await this.emitStateAndObservation();
      return this.getState();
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
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(tabId);
      this.virtualActiveTabId = tab.id;
      await this.emitStateAndObservation();
      return this.getState();
    }
    const page = this.resolvePage(tabId);
    await this.setActivePage(page);
    await page.bringToFront();
    await this.emitStateAndObservation();
    return this.getState();
  }

  async closeTab(tabId: string) {
    await this.ensureStarted();
    if (this.virtualMode) {
      this.virtualTabs = this.virtualTabs.filter((tab) => tab.id !== tabId);
      if (this.virtualTabs.length === 0) {
        const id = `tab-${++this.pageCounter}`;
        const snapshot = await fetchVirtualPage('about:blank', this.viewport);
        this.virtualTabs.push({ id, history: ['about:blank'], historyIndex: 0, snapshot });
      }
      if (!this.virtualTabs.some((tab) => tab.id === this.virtualActiveTabId)) {
        this.virtualActiveTabId = this.virtualTabs[this.virtualTabs.length - 1].id;
      }
      await this.emitStateAndObservation();
      return this.getState();
    }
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
    if (this.virtualMode) {
      await this.emitStateAndObservation();
      return;
    }
    await Promise.all(
      this.context!.pages().filter((page) => !page.isClosed()).map((page) => page.setViewportSize(next).catch(() => undefined))
    );
    await this.emitState();
  }

  async pointer(payload: Record<string, any>) {
    if (this.virtualMode) {
      if (payload.action === 'up') {
        const tab = this.resolveVirtualTab(payload.tabId);
        const x = Number(payload.x) || 0;
        const y = Number(payload.y) || 0;
        const hit = tab.snapshot.elements.find((el) => {
          const b = el.bounding;
          const drawY = b.y - tab.snapshot.scrollY;
          return x >= b.x && x <= b.x + b.width && y >= drawY && y <= drawY + b.height;
        });
        if (hit) {
          tab.focusedElementId = hit.id;
          if (hit.href) {
            await this.navigate(tab.id, hit.href);
          } else if (hit.tag === 'button') {
            const inputEl = tab.snapshot.elements.find((e) => e.tag === 'input' || e.tag === 'textarea');
            if (inputEl?.value) {
              await this.navigate(tab.id, inputEl.value);
            }
          }
        }
      }
      return;
    }
    const page = this.resolvePage(payload.tabId);
    const x = Math.max(0, Math.min(this.viewport.width, Number(payload.x) || 0));
    const y = Math.max(0, Math.min(this.viewport.height, Number(payload.y) || 0));
    const button = payload.button === 2 ? 'right' : payload.button === 1 ? 'middle' : 'left';
    if (payload.action === 'move') await page.mouse.move(x, y);
    if (payload.action === 'down') await page.mouse.down({ button });
    if (payload.action === 'up') await page.mouse.up({ button });
  }

  async wheel(payload: Record<string, any>) {
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(payload.tabId);
      tab.snapshot.scrollY = Math.max(0, tab.snapshot.scrollY + (Number(payload.deltaY) || 0));
      await this.emitVirtualFrame(tab.id);
      return;
    }
    const page = this.resolvePage(payload.tabId);
    await page.mouse.wheel(Number(payload.deltaX) || 0, Number(payload.deltaY) || 0);
  }

  async key(payload: Record<string, any>) {
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(payload.tabId);
      const rawKey = String(payload.key || '');
      const target = tab.snapshot.elements.find((e) => e.id === tab.focusedElementId) || tab.snapshot.elements.find((e) => e.tag === 'input');
      if (target && (target.tag === 'input' || target.tag === 'textarea')) {
        if (rawKey === 'Backspace') {
          target.value = (target.value || '').slice(0, -1);
          await this.emitVirtualFrame(tab.id);
        } else if (rawKey === 'Enter' && target.value) {
          await this.navigate(tab.id, target.value);
        } else if (rawKey.length === 1 && !payload.ctrlKey && !payload.metaKey) {
          target.value = (target.value || '') + rawKey;
          await this.emitVirtualFrame(tab.id);
        }
      }
      return;
    }
    const page = this.resolvePage(payload.tabId);
    const rawKey = String(payload.key || '');
    const key = rawKey === ' ' ? 'Space' : rawKey;
    if (!key) return;
    const modifiers = [payload.ctrlKey ? 'Control' : '', payload.altKey ? 'Alt' : '', payload.shiftKey ? 'Shift' : '', payload.metaKey ? 'Meta' : ''].filter(Boolean);
    const combo = [...modifiers, key.length === 1 ? key : key].join('+');
    await page.keyboard.press(combo);
  }

  async insertText(payload: Record<string, any>) {
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(payload.tabId);
      const target = tab.snapshot.elements.find((e) => e.id === tab.focusedElementId) || tab.snapshot.elements.find((e) => e.tag === 'input');
      if (target) {
        target.value = (target.value || '') + String(payload.text || '');
        await this.emitVirtualFrame(tab.id);
      }
      return;
    }
    const page = this.resolvePage(payload.tabId);
    await page.keyboard.insertText(String(payload.text || ''));
  }

  async execute(action: BrowserAction, tabId?: string) {
    await this.ensureStarted();
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(tabId);
      if (action.type === 'goto' && action.url) return this.navigate(tab.id, action.url);
      if (action.type === 'back') return this.history(tab.id, 'back');
      if (action.type === 'forward') return this.history(tab.id, 'forward');
      if (action.type === 'open_tab') return this.openTab(action.url);
      if (action.type === 'scroll') {
        const delta = Math.abs(Number(action.amount) || 300) * (action.direction === 'up' ? -1 : 1);
        tab.snapshot.scrollY = Math.max(0, tab.snapshot.scrollY + delta);
      }
      if (action.type === 'click') {
        const target = tab.snapshot.elements.find((e) => e.id === Number(action.element_id) || (action.selector && e.selector === action.selector));
        if (target?.href) {
          return this.navigate(tab.id, target.href);
        }
        if (target?.tag === 'button') {
          const inputEl = tab.snapshot.elements.find((e) => e.tag === 'input' || e.tag === 'textarea');
          if (inputEl?.value) return this.navigate(tab.id, inputEl.value);
        }
      }
      if (action.type === 'type') {
        const target = tab.snapshot.elements.find((e) => e.id === Number(action.element_id) || (action.selector && e.selector === action.selector) || e.tag === 'input');
        if (target) target.value = String(action.text || '');
      }
      await this.emitStateAndObservation();
      return this.getState();
    }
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
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(tabId);
      return {
        tabId: tab.id,
        url: tab.snapshot.url,
        title: tab.snapshot.title,
        textSummary: tab.snapshot.textSummary,
        elements: tab.snapshot.elements as unknown as Array<Record<string, unknown>>,
        domTree: tab.snapshot.domTree,
      };
    }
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
    if (this.virtualMode) {
      this.virtualMode = false;
      this.virtualTabs = [];
      this.virtualActiveTabId = '';
      this.virtualFrames.clear();
      this.connection = 'offline';
      return;
    }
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

  async captureScreenshotBuffer(tabId?: string): Promise<{ buffer: Buffer; mimeType: string; width: number; height: number } | null> {
    await this.ensureStarted();
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(tabId);
      const buffer = renderPageFramePng(tab.snapshot, this.viewport);
      this.virtualFrames.set(tab.id, buffer);
      return { buffer, mimeType: 'image/png', width: this.viewport.width, height: this.viewport.height };
    }
    const page = this.resolvePage(tabId);
    const buffer = await page.screenshot({ type: 'jpeg', quality: 75 });
    return { buffer: Buffer.from(buffer), mimeType: 'image/jpeg', width: this.viewport.width, height: this.viewport.height };
  }

  async getTabDiagnostics(tabId?: string) {
    await this.ensureStarted();
    if (this.virtualMode) {
      const tab = this.resolveVirtualTab(tabId);
      return {
        engine: 'Slate Virtual Fetch Runtime',
        rendering: 'Server HTML Parser & Canvas Frame Stream',
        sessionStorage: 'In-memory session',
        cookies: this.authorizationEnabled ? 'Session cookies active' : 'Withheld (anonymous)',
        security: 'Endpoint guard active',
        sessionId: this.sessionId,
        currentUrl: tab.snapshot.url,
        lastHttpStatus: tab.snapshot.httpStatus,
        consoleErrors: 0,
        networkErrors: tab.snapshot.httpStatus && tab.snapshot.httpStatus >= 400 ? 1 : 0,
        authState: this.authorizationEnabled ? 'AUTHENTICATED' : 'ANONYMOUS',
        errors: [],
        observedAt: new Date().toISOString(),
      };
    }
    const page = this.resolvePage(tabId);
    return {
      engine: 'Playwright Chromium',
      rendering: 'CDP Screencast Live',
      sessionStorage: 'Persistent Chromium Profile',
      cookies: this.authorizationEnabled ? 'Stored cookies active' : 'Withheld (anonymous)',
      security: 'Endpoint guard active',
      sessionId: this.sessionId,
      currentUrl: page.url(),
      lastHttpStatus: 200,
      consoleErrors: 0,
      networkErrors: 0,
      authState: this.authorizationEnabled ? 'AUTHENTICATED' : 'ANONYMOUS',
      errors: [],
      observedAt: new Date().toISOString(),
    };
  }

  private async start() {
    this.emitStatus('starting', 'Launching dedicated Slate Browser profile.');
    const executablePath = this.resolveChromiumPath();
    if (!executablePath) {
      await this.startVirtualMode();
      return;
    }
    try {
      const profilePath = process.env.OSIRIS_PROFILE_PATH || path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Slate', 'OSIRIS', 'BrowserProfile');
      fs.mkdirSync(profilePath, { recursive: true });
      this.context = await chromium.launchPersistentContext(profilePath, {
        executablePath,
        headless: true,
        viewport: this.viewport,
        acceptDownloads: true,
        args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--disable-background-timer-throttling'],
      });
    } catch (error) {
      console.warn('[SLATE BROWSER] Chromium launch unavailable, using HTTP-backed virtual surface:', error instanceof Error ? error.message : String(error));
      await this.startVirtualMode();
      return;
    }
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

  private async startVirtualMode() {
    this.virtualMode = true;
    const id = `tab-${++this.pageCounter}`;
    const snapshot = await fetchVirtualPage('about:blank', this.viewport);
    this.virtualTabs = [{ id, history: ['about:blank'], historyIndex: 0, snapshot }];
    this.virtualActiveTabId = id;
    this.connection = 'live';
    this.emitStatus('live', 'Slate Virtual Browser surface active.');
    await this.emitStateAndObservation();
  }

  private resolveVirtualTab(tabId?: string) {
    const match = tabId ? this.virtualTabs.find((tab) => tab.id === tabId) : undefined;
    if (match) return match;
    const active = this.virtualTabs.find((tab) => tab.id === this.virtualActiveTabId);
    if (active) return active;
    if (this.virtualTabs[0]) return this.virtualTabs[0];
    throw new Error('No active browser tab is available.');
  }

  private resolveChromiumPath(): string | undefined {
    const configured = process.env.OSIRIS_CHROMIUM_PATH;
    const local = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Chromium', 'Application', 'chrome.exe') : '';
    const linuxCandidates = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
    const candidates = [configured, local, ...linuxCandidates].filter(Boolean) as string[];
    return candidates.find((candidate) => fs.existsSync(candidate));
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

  private async emitVirtualFrame(tabId?: string) {
    if (!this.virtualMode) return;
    const tab = this.resolveVirtualTab(tabId);
    const png = renderPageFramePng(tab.snapshot, this.viewport);
    this.virtualFrames.set(tab.id, png);
    this.emit('frame', {
      buffer: png,
      metadata: {
        type: 'browser.frame',
        tabId: tab.id,
        width: this.viewport.width,
        height: this.viewport.height,
        timestamp: Date.now(),
        source: 'screenshot',
      },
    });
  }

  private async emitStateAndObservation() {
    this.connection = 'live';
    await this.emitState();
    try {
      this.emit('dom', await this.observe());
      if (this.virtualMode) {
        await this.emitVirtualFrame();
      }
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
