import type { BrowserAction, PageElement } from '../types';

export type BrowserConnection = 'starting' | 'live' | 'paused' | 'reconnecting' | 'offline';

export interface LiveBrowserTab {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  canGoBack: boolean;
  canGoForward: boolean;
  loading: boolean;
  lastResponseStatus?: number | null;
}

export interface BrowserDiagnostics {
  engine: string;
  rendering: string;
  sessionStorage: string;
  cookies: string;
  security: string;
  sessionId: string;
  currentUrl: string;
  lastHttpStatus: number | null;
  consoleErrors: number;
  networkErrors: number;
  authState: string;
  errors: Array<{ type: string; detail: string; resolution: string }>;
  observedAt: string;
}

export interface LiveBrowserState {
  sessionId: string;
  activeTabId: string;
  tabs: LiveBrowserTab[];
  viewport: { width: number; height: number };
  connection: BrowserConnection;
  authorizationEnabled: boolean;
  diagnostics?: BrowserDiagnostics;
}

export interface LiveBrowserObservation {
  tabId: string;
  url: string;
  title: string;
  textSummary: string;
  elements: PageElement[];
  domTree: Record<string, unknown> | null;
}

export interface LiveBrowserFrame {
  blob: Blob;
  metadata: {
    type: 'browser.frame';
    tabId: string;
    width: number;
    height: number;
    timestamp: number;
    source: 'cdp' | 'screenshot';
  };
}

export function getOsirisApiBase() {
  if (typeof window === 'undefined') return 'http://127.0.0.1:3002';
  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const hostname = window.location.hostname || '127.0.0.1';
  return `${protocol}//${hostname}${window.location.port ? `:${window.location.port}` : ''}`;
}

function getOsirisWsBase() {
  const api = new URL(getOsirisApiBase());
  return `${api.protocol === 'https:' ? 'wss:' : 'ws:'}//${api.host}`;
}

function getInitialTabUrl() {
  const fallback = 'https://www.google.com';
  try {
    const requested = new URLSearchParams(window.location.search).get('startUrl');
    if (!requested) return fallback;
    const parsed = new URL(requested, window.location.href);
    return /^https?:$/.test(parsed.protocol) ? parsed.href : fallback;
  } catch {
    return fallback;
  }
}

function isOpenClawControlLaunch() {
  try {
    return new URLSearchParams(window.location.search).get('mode') === 'openclaw-control';
  } catch {
    return false;
  }
}

function getRequestedBrowserSessionId() {
  try {
    const value = new URLSearchParams(window.location.search).get('browserSessionId') || '';
    return /^bsess-[a-z0-9-]+$/i.test(value) ? value : '';
  } catch {
    return '';
  }
}

export class OsirisBrowserClient extends EventTarget {
  readonly apiBase = getOsirisApiBase();
  private socket: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private destroyed = false;
  private reconnectAttempt = 0;
  private sessionId = '';
  private activeTabId = '';
  private frameTimer: number | null = null;
  private inputQueue: Promise<void> = Promise.resolve();
  private recoveryInFlight = false;
  private static readonly SESSION_STORAGE_KEY = 'slate.browser.session.v1';

  async connect() {
    this.destroyed = false;
    this.emitStatus('starting', 'Connecting to Slate Browser Bridge.');
    try {
      let restoredSessionId = '';
      try { restoredSessionId = window.localStorage.getItem(OsirisBrowserClient.SESSION_STORAGE_KEY) || ''; } catch { /* optional browser persistence */ }
      const requestedSessionId = getRequestedBrowserSessionId();
      if (requestedSessionId) restoredSessionId = requestedSessionId;
      const payload = isOpenClawControlLaunch()
        ? await this.openOpenClawControlSession(restoredSessionId)
        : await this.request('/api/browser/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ owner: 'OSIRIS', headed: false, browserSessionId: restoredSessionId || undefined }),
        });
      this.sessionId = payload.session?.browserSessionId || '';
      try { window.localStorage.setItem(OsirisBrowserClient.SESSION_STORAGE_KEY, this.sessionId); } catch { /* optional browser persistence */ }
      let state = this.toLiveState(payload.session);
      this.acceptState(state);
      if (!state.tabs.length) {
        const opened = await this.request(`/api/browser/sessions/${encodeURIComponent(this.sessionId)}/tabs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ owner: 'OSIRIS', url: getInitialTabUrl() }),
        });
        state = this.toLiveState({ ...payload.session, ...await this.getSessionSnapshot(), tabs: [opened.tab] });
        this.acceptState(state);
      }
      this.emitStatus('live', 'Slate Browser Bridge connected.');
      // Establish the live input/frame channel as soon as the canonical
      // session exists. Previously this was only reached after an error-led
      // reconnect, leaving normal managed windows on screenshot polling.
      this.openSocket();
      await this.refreshActiveTab();
      this.startFramePolling();
      return state;
    } catch (error) {
      this.emitStatus('offline', error instanceof Error ? error.message : String(error));
      this.scheduleReconnect();
      throw error;
    }
  }

  private async openOpenClawControlSession(restoredSessionId: string) {
    const tokenResponse = await fetch(`${this.apiBase}/api/auth/local-token`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const tokenPayload = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenPayload?.token) {
      throw new Error(tokenPayload?.error || 'Slate local authentication is unavailable.');
    }
    return this.request('/api/openclaw/control-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Slate-Local-Token': String(tokenPayload.token),
      },
      body: JSON.stringify({ browserSessionId: restoredSessionId || undefined }),
    });
  }

  destroy() {
    this.destroyed = true;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.frameTimer !== null) window.clearInterval(this.frameTimer);
    this.frameTimer = null;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'OSIRIS client closed');
  }

  async navigate(tabId: string, input: string) {
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/navigate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserSessionId: this.sessionId, url: input }),
    });
    await this.acceptCanonicalPayload(payload);
    return payload;
  }

  async setAuthorization(enabled: boolean) {
    const tab = await this.request(`/api/browser/tabs/${encodeURIComponent(this.activeTabId)}/auth?browserSessionId=${encodeURIComponent(this.sessionId)}`, {
      method: 'GET',
    }).catch(() => null);
    if (tab) this.emitDetail('auth', tab);
    return this.getSessionSnapshot();
  }

  async history(tabId: string, action: 'back' | 'forward' | 'reload') {
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/history`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserSessionId: this.sessionId, action }),
    });
    await this.acceptCanonicalPayload(payload);
    return payload;
  }

  async openTab(url?: string) {
    const payload = await this.request(`/api/browser/sessions/${encodeURIComponent(this.sessionId)}/tabs`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ owner: 'OSIRIS', url }),
    });
    await this.acceptCanonicalPayload(payload);
    return payload;
  }

  async activateTab(tabId: string) {
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/activate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserSessionId: this.sessionId }),
    });
    await this.acceptCanonicalPayload(payload);
    return payload;
  }

  async closeTab(tabId: string) {
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}?browserSessionId=${encodeURIComponent(this.sessionId)}`, { method: 'DELETE' });
    await this.acceptCanonicalPayload(payload);
    return payload;
  }

  async execute(action: BrowserAction, tabId = this.activeTabId) {
    if (action.type === 'goto' && action.url) return this.navigate(tabId, action.url);
    if (action.type === 'back' || action.type === 'forward') return this.history(tabId, action.type);
    if (action.type === 'take_screenshot') return this.captureFrame();
    const type = action.type === 'read_page' ? 'read' : action.type;
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/action`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserSessionId: this.sessionId, type, selector: action.selector, elementRef: action.selector, text: action.text, amount: action.amount, direction: action.direction }),
    });
    await this.acceptCanonicalPayload(payload);
    return payload;
  }

  async requestAgentDecision(body: Record<string, unknown>) {
    return this.request('/api/agent/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  sendPointer(action: 'move' | 'down' | 'up', x: number, y: number, button = 0) {
    const payload = { type: 'pointer', action, x, y, button };
    if (this.socket?.readyState === WebSocket.OPEN) this.send({ ...payload, type: 'browser.pointer', tabId: this.activeTabId });
    else if (action !== 'move') void this.sendInput(payload);
  }

  sendWheel(deltaX: number, deltaY: number) {
    const payload = { type: 'wheel', deltaX, deltaY };
    if (this.socket?.readyState === WebSocket.OPEN) this.send({ ...payload, type: 'browser.wheel', tabId: this.activeTabId });
    else void this.sendInput(payload);
  }

  sendKey(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>) {
    const payload = {
      type: 'key',
      key: event.key,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
    };
    if (this.socket?.readyState === WebSocket.OPEN) this.send({ ...payload, type: 'browser.key', tabId: this.activeTabId });
    else void this.sendInput(payload);
  }

  sendText(text: string) {
    const payload = { type: 'text', text };
    if (this.socket?.readyState === WebSocket.OPEN) this.send({ ...payload, type: 'browser.text', tabId: this.activeTabId });
    else void this.sendInput(payload);
  }

  setViewport(width: number, height: number) {
    if (!this.sessionId) return;
    void this.request(`/api/browser/sessions/${encodeURIComponent(this.sessionId)}/viewport`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ width, height }),
    }).then((payload) => this.acceptCanonicalPayload(payload)).catch(() => undefined);
  }

  pause() {
    this.emitStatus('paused', 'Browser surface paused.');
  }

  resume() {
    this.emitStatus('live', 'Browser surface resumed.');
    void this.refreshActiveTab();
  }

  private async getSessionSnapshot() {
    const payload = await this.request(`/api/browser/sessions/${encodeURIComponent(this.sessionId)}`);
    return payload.session;
  }

  private toLiveState(session: any): LiveBrowserState {
    return {
      sessionId: session?.browserSessionId || this.sessionId,
      activeTabId: session?.activeTabId || session?.tabs?.[0]?.tabId || '',
      tabs: (session?.tabs || []).map((tab: any) => ({
        id: tab.tabId,
        url: tab.url || 'about:blank',
        title: tab.title || '',
        favicon: '🌐',
        canGoBack: Boolean(tab.canGoBack),
        canGoForward: Boolean(tab.canGoForward),
        loading: Boolean(tab.loading),
        lastResponseStatus: tab.lastResponseStatus ?? null,
      })),
      viewport: session?.viewport || { width: 1280, height: 800 },
      connection: 'live',
      authorizationEnabled: session?.authState === 'AUTHENTICATED',
      diagnostics: session?.diagnostics,
    };
  }

  async getDiagnostics(tabId = this.activeTabId): Promise<BrowserDiagnostics | null> {
    if (!this.sessionId || !tabId) return null;
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/diagnostics?browserSessionId=${encodeURIComponent(this.sessionId)}`);
    return payload.diagnostics || null;
  }

  async captureScreenshot() {
    await this.captureFrame();
  }

  private async acceptCanonicalPayload(payload: any) {
    const session = payload?.session || await this.getSessionSnapshot().catch(() => null);
    if (session) this.acceptState(this.toLiveState(session));
    if (payload?.tab) this.acceptState(this.toLiveState({ ...session, activeTabId: payload.tab.tabId, tabs: [...(session?.tabs || []).filter((tab: any) => tab.tabId !== payload.tab.tabId), payload.tab] }));
    // The browser stream already publishes the canonical DOM and frame after
    // navigation. Only fall back to an HTTP refresh while the stream connects.
    if (this.socket?.readyState !== WebSocket.OPEN) await this.refreshActiveTab();
  }

  private async refreshActiveTab() {
    if (!this.activeTabId || !this.sessionId) return;
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(this.activeTabId)}/read?browserSessionId=${encodeURIComponent(this.sessionId)}`).catch(() => null);
    if (payload) {
      const read = payload.result || payload;
      const interactive = Array.isArray(read.interactive) ? read.interactive : [];
      this.emitDetail('dom', {
        tabId: this.activeTabId,
        url: read.tab?.url || '',
        title: read.tab?.title || '',
        textSummary: read.visibleText || '',
        elements: interactive.map((item: any, index: number) => ({
          id: index + 1,
          tag: item.tag === 'input' ? 'input' : item.tag === 'a' ? 'link' : item.tag === 'button' ? 'button' : item.tag,
          label: item.label || '', selector: item.selector, interactive: true,
          bounding: item.bounding || item.box || item.rect,
        })),
        domTree: null,
      });
    }
    await this.captureFrame();
  }

  private async captureFrame() {
    if (!this.activeTabId || !this.sessionId) return;
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(this.activeTabId)}/screenshot`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserSessionId: this.sessionId }),
    }).catch(() => null);
    const fileRef = payload?.fileRef;
    if (!fileRef) return;
    const response = await fetch(`${this.apiBase}${fileRef}`).catch(() => null);
    if (!response?.ok) return;
    this.emitDetail('frame', { blob: await response.blob(), metadata: { type: 'browser.frame', tabId: this.activeTabId, width: 0, height: 0, timestamp: Date.now(), source: 'screenshot' } });
  }

  private startFramePolling() {
    if (this.frameTimer !== null) window.clearInterval(this.frameTimer);
    this.frameTimer = window.setInterval(() => {
      if (!this.destroyed && this.socket?.readyState !== WebSocket.OPEN) void this.captureFrame();
    }, 2500);
  }

  private async request(path: string, init: RequestInit = {}) {
    const method = String(init.method || 'GET').toUpperCase();
    const canRetry = method === 'GET';
    let response: Response;
    for (let attempt = 0; ; attempt += 1) {
      response = await fetch(`${this.apiBase}${path}`, init);
      const retryable = response.status === 429 || response.status >= 500;
      if (!canRetry || !retryable || attempt >= 2) break;
      const retryAfter = Number(response.headers.get('Retry-After'));
      const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(4000, retryAfter * 1000)
        : Math.min(2000, 250 * (2 ** attempt));
      await new Promise((resolve) => window.setTimeout(resolve, delayMs));
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || `Slate Browser request failed (${response.status}).`);
      Object.assign(error, {
        status: response.status,
        code: payload.code,
        url: payload.url,
        reason: payload.reason,
      });
      throw error;
    }
    return payload;
  }

  private openSocket() {
    if (this.destroyed || !this.sessionId) return;
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;
    const socket = new WebSocket(`${getOsirisWsBase()}/ws/browser?sessionId=${encodeURIComponent(this.sessionId)}`);
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.emitStatus('live', 'Live Chromium stream connected.');
    };
    socket.onmessage = (event) => {
      if (typeof event.data === 'string') {
        this.acceptMessage(event.data);
      } else if (event.data instanceof ArrayBuffer) {
        this.acceptFrame(event.data);
      } else if (event.data instanceof Blob) {
        void event.data.arrayBuffer().then((buffer) => this.acceptFrame(buffer));
      }
    };
    socket.onerror = () => this.emitStatus('reconnecting', 'Chromium stream interrupted.');
    socket.onclose = () => {
      if (this.socket === socket) this.socket = null;
      if (!this.destroyed) this.scheduleReconnect();
    };
  }

  private acceptMessage(raw: string) {
    try {
      const message = JSON.parse(raw);
      if (message.type === 'browser.state' && message.state) this.acceptState(message.state);
      else if (message.type === 'browser.dom' && message.observation) this.emitDetail('dom', message.observation);
      else if (message.type === 'browser.status') this.emitStatus(message.connection || 'live', message.message || 'Chromium status updated.');
      else if (message.type === 'browser.error') {
        // A streaming error is recoverable: close this transport and let the
        // bounded recovery path validate/recreate the managed tab.
        this.emitStatus('reconnecting', message.message || 'Chromium runtime error.');
        this.emitDetail('error', { message: message.message || 'Chromium runtime error.' });
        // Browser WebSocket APIs reserve 1000 and 3000-4999 for application
        // close codes. Using 1011 throws synchronously and prevents recovery.
        if (this.socket?.readyState === WebSocket.OPEN) this.socket.close(4001, 'Chromium stream error');
      }
    } catch (error) {
      this.emitDetail('error', { message: error instanceof Error ? error.message : String(error) });
    }
  }

  private acceptState(state: LiveBrowserState) {
    this.sessionId = state.sessionId || this.sessionId;
    this.activeTabId = state.activeTabId || this.activeTabId;
    this.emitDetail('state', state);
  }

  private acceptFrame(buffer: ArrayBuffer) {
    if (buffer.byteLength < 5) return;
    const view = new DataView(buffer);
    const metadataLength = view.getUint32(0, false);
    if (metadataLength <= 0 || metadataLength > buffer.byteLength - 4) return;
    try {
      const metadataText = new TextDecoder().decode(new Uint8Array(buffer, 4, metadataLength));
      const metadata = JSON.parse(metadataText);
      const blob = new Blob([buffer.slice(4 + metadataLength)], { type: 'image/jpeg' });
      this.emitDetail('frame', { blob, metadata } satisfies LiveBrowserFrame);
    } catch (error) {
      this.emitDetail('error', { message: error instanceof Error ? error.message : String(error) });
    }
  }

  private send(payload: Record<string, unknown>) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(payload));
  }

  private async sendInput(payload: Record<string, unknown>) {
    if (!this.sessionId || !this.activeTabId) return;
    const request = () => this.request(`/api/browser/tabs/${encodeURIComponent(this.activeTabId)}/input`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserSessionId: this.sessionId, ...payload }),
    }).then(async () => {
      const completedPointer = payload.type === 'pointer' && payload.action === 'up';
      if (completedPointer || payload.type === 'key' || payload.type === 'text') await this.refreshActiveTab();
    }).catch(() => undefined);
    this.inputQueue = this.inputQueue.then(request, request);
    await this.inputQueue;
  }

  private scheduleReconnect() {
    if (this.destroyed || this.reconnectTimer !== null) return;
    this.emitStatus('reconnecting', 'Reconnecting to Chromium stream.');
    const delay = Math.min(5000, 400 * 2 ** this.reconnectAttempt++);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.recoverStream();
    }, delay);
  }

  private async recoverStream() {
    if (this.destroyed || this.recoveryInFlight) return;
    this.recoveryInFlight = true;
    try {
      if (!this.sessionId) {
        await this.connect();
        return;
      }
      const status = await this.request(`/api/browser/sessions/${encodeURIComponent(this.sessionId)}/stream-status`);
      if (!status?.ready) throw new Error(status?.reason || 'BROWSER_STREAM_UNAVAILABLE');
      const session = await this.getSessionSnapshot();
      if (!session?.activeTabId || !Array.isArray(session.tabs) || session.tabs.length === 0) {
        throw new Error('BROWSER_TAB_NOT_READY');
      }
      this.acceptState(this.toLiveState(session));
      this.openSocket();
    } catch (_error) {
      // Server restarts and closed Playwright pages invalidate an ephemeral
      // session. Remove only this client pointer; canonical gateway credentials
      // remain server-owned and are re-applied through the approved launch API.
      this.sessionId = '';
      this.activeTabId = '';
      try { window.localStorage.removeItem(OsirisBrowserClient.SESSION_STORAGE_KEY); } catch { /* optional browser persistence */ }
      await this.connect().catch((error) => {
        this.emitStatus('offline', error instanceof Error ? error.message : String(error));
      });
    } finally {
      this.recoveryInFlight = false;
    }
  }

  private emitStatus(connection: BrowserConnection, message: string) {
    this.emitDetail('status', { connection, message, timestamp: Date.now() });
  }

  private emitDetail(name: string, detail: unknown) {
    this.dispatchEvent(new CustomEvent(name, { detail }));
  }
}
