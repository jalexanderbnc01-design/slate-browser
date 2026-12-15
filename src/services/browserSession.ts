import type {
  ActionTraceEntry,
  BrowserAction,
  BrowserTask,
  ContextMenuInspection,
  DownloadArtifact,
  MouseInputOptions,
  PageElement,
  PageIntelligence,
  RecordedStep,
  RecordedWorkflow,
  ResearchArtifact,
} from '../types';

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
  profileName?: string;
  profilePath?: string;
  isolationStatus?: string;
  processId?: number;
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
  intelligence?: PageIntelligence;
}

export interface LiveBrowserFrame {
  blob: Blob;
  metadata: {
    type: 'browser.frame';
    tabId: string;
    width: number;
    height: number;
    deviceWidth?: number;
    deviceHeight?: number;
    deviceScaleFactor?: number;
    timestamp: number;
    source: 'cdp' | 'screenshot';
    format?: 'jpeg' | 'png';
    quality?: number;
    effectiveQuality?: number;
    frameBytes?: number;
  };
}

export type RenderingPreset = 'performance' | 'balanced' | 'high_quality' | 'lossless' | 'custom';

export interface RenderingSettings {
  preset: RenderingPreset;
  format: 'jpeg' | 'png';
  quality: number;
  targetFps: number;
  autoResolution: boolean;
  maxWidth: number;
  maxHeight: number;
  everyNthFrame: number;
  dprScale: number;
  adaptiveQuality: boolean;
  throttleInactive: boolean;
}

export interface RenderingDiagnostics {
  viewportWidth: number;
  viewportHeight: number;
  frameWidth: number;
  frameHeight: number;
  displayWidth: number;
  displayHeight: number;
  canvasWidth?: number;
  canvasHeight?: number;
  devicePixelRatio: number;
  scalingRatio: number;
  format: 'jpeg' | 'png';
  quality: number;
  effectiveQuality?: number;
  targetFps: number;
  measuredFps: number;
  frameLatencyMs: number;
  avgFrameSizeBytes: number;
  bandwidthKbps: number;
  droppedFramesCount: number;
  totalFramesSent: number;
  autoResolution?: boolean;
  adaptiveQuality?: boolean;
  throttleInactive?: boolean;
  preset: RenderingPreset;
  source: 'cdp' | 'screenshot';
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
  const fallback = 'about:blank';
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
  private currentRenderingSettings: RenderingSettings | null = null;
  private currentRenderingDiagnostics: RenderingDiagnostics | null = null;
  private lastStatsEmitAt = 0;
  private pendingViewport: { width: number; height: number; dpr?: number } | null = null;

  async connect() {
    this.destroyed = false;
    this.emitStatus('starting', 'Connecting to Slate Browser Bridge.');
    try {
      let restoredSessionId = '';
      try { restoredSessionId = window.localStorage.getItem(OsirisBrowserClient.SESSION_STORAGE_KEY) || ''; } catch { /* optional */ }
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
      try { window.localStorage.setItem(OsirisBrowserClient.SESSION_STORAGE_KEY, this.sessionId); } catch { /* optional */ }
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
    await this.request('/api/browser/authorization', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    }).catch(() => null);
    if (this.activeTabId) {
      const tab = await this.request(`/api/browser/tabs/${encodeURIComponent(this.activeTabId)}/auth?browserSessionId=${encodeURIComponent(this.sessionId)}`, {
        method: 'GET',
      }).catch(() => null);
      if (tab) this.emitDetail('auth', tab);
    }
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
    if (action.type === 'back' || action.type === 'forward' || action.type === 'reload') return this.history(tabId, action.type);
    if (action.type === 'open_tab') return this.openTab(action.url);
    if (action.type === 'switch_tab' && action.tabId) return this.activateTab(action.tabId);
    if (action.type === 'close_tab') return this.closeTab(action.tabId || tabId);
    const type = action.type === 'read_page' ? 'read' : action.type;
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/action`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        browserSessionId: this.sessionId,
        type,
        url: action.url,
        selector: action.selector,
        elementRef: action.selector,
        element_id: action.element_id,
        text: action.text,
        option: action.option,
        amount: action.amount,
        direction: action.direction,
        targetTabId: action.tabId,
        waitCondition: action.waitCondition,
        waitMs: action.waitMs,
        targetText: action.targetText,
        downloadUrl: action.downloadUrl,
      }),
    });
    await this.acceptCanonicalPayload(payload);
    return payload;
  }

  async getIntelligence(tabId = this.activeTabId): Promise<PageIntelligence | null> {
    if (!tabId) return null;
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/intelligence`);
    return payload.intelligence || null;
  }

  async requestAgentDecision(body: Record<string, unknown>) {
    return this.request('/api/agent/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, tabId: body.tabId || this.activeTabId }),
    });
  }

  // Server-backed Slate Operator Store & Integration API
  async getSlateState(): Promise<{
    tasks: BrowserTask[];
    traces: ActionTraceEntry[];
    workflows: RecordedWorkflow[];
    artifacts: ResearchArtifact[];
    downloads: DownloadArtifact[];
  }> {
    return this.request('/api/slate/state');
  }

  async upsertTask(task: BrowserTask) {
    return this.request('/api/slate/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task),
    });
  }

  async updateTask(taskId: string, patch: Partial<BrowserTask>) {
    return this.request(`/api/slate/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }

  async appendTrace(entry: ActionTraceEntry) {
    return this.request('/api/slate/traces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  }

  async clearTraces() {
    return this.request('/api/slate/traces', { method: 'DELETE' });
  }

  async saveWorkflow(input: { id?: string; name: string; description?: string; steps: RecordedStep[] }) {
    return this.request('/api/slate/workflows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  }

  async deleteWorkflow(workflowId: string) {
    return this.request(`/api/slate/workflows/${encodeURIComponent(workflowId)}`, { method: 'DELETE' });
  }

  async validateWorkflow(workflowId: string) {
    return this.request(`/api/slate/workflows/${encodeURIComponent(workflowId)}/validate`, { method: 'POST' });
  }

  async replayWorkflow(workflowId: string, options: { tabId?: string; approved?: boolean; permissions?: Record<string, boolean> } = {}) {
    return this.request(`/api/slate/workflows/${encodeURIComponent(workflowId)}/replay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tabId: options.tabId || this.activeTabId, approved: options.approved, permissions: options.permissions }),
    });
  }

  async addResearchArtifact(artifact: Omit<ResearchArtifact, 'id' | 'collectedAt' | 'citation'> & { citation?: string }) {
    return this.request('/api/slate/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(artifact),
    });
  }

  async deleteResearchArtifact(artifactId: string) {
    return this.request(`/api/slate/research/${encodeURIComponent(artifactId)}`, { method: 'DELETE' });
  }

  async getCapabilities() {
    return this.request('/api/slate/capabilities');
  }

  sendPointer(
    action: 'move' | 'down' | 'up',
    x: number,
    y: number,
    button = 0,
    options: MouseInputOptions = {},
  ) {
    const payload = {
      type: 'pointer',
      action,
      x,
      y,
      button,
      altKey: Boolean(options.altKey),
      ctrlKey: Boolean(options.ctrlKey),
      metaKey: Boolean(options.metaKey),
      shiftKey: Boolean(options.shiftKey),
      clickCount: options.clickCount ?? 1,
      buttons: options.buttons,
    };
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.send({ ...payload, type: 'browser.pointer', tabId: this.activeTabId });
    } else if (action !== 'move') {
      void this.sendInput(payload);
    }
  }

  async inspectContextMenu(x: number, y: number, tabId = this.activeTabId): Promise<ContextMenuInspection | null> {
    if (!tabId) return null;
    const res = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/context-inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserSessionId: this.sessionId, x, y }),
    });
    return res.context || null;
  }

  async executeContextAction(
    action:
      | 'cut'
      | 'copy'
      | 'paste'
      | 'select_all'
      | 'save_resource'
      | 'open_new_window'
      | 'media_toggle_play'
      | 'media_toggle_mute',
    params: {
      x?: number;
      y?: number;
      selector?: string;
      url?: string;
      text?: string;
      suggestedFilename?: string;
    } = {},
    tabId = this.activeTabId,
  ) {
    if (!tabId) throw new Error('No active browser tab.');
    const payload = await this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/context-action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        browserSessionId: this.sessionId,
        action,
        ...params,
      }),
    });
    if (payload.session || payload.tab) {
      await this.acceptCanonicalPayload(payload);
    }
    return payload;
  }

  async getPageSource(tabId = this.activeTabId): Promise<{ url: string; title: string; html: string; truncated: boolean }> {
    if (!tabId) throw new Error('No active browser tab.');
    return this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/source`);
  }

  getPrintPdfUrl(tabId = this.activeTabId): string {
    return `${this.apiBase}/api/browser/tabs/${encodeURIComponent(tabId)}/print.pdf?t=${Date.now()}`;
  }

  async analyzeImage(
    params: { imageSrc?: string; imageAlt?: string; selector?: string; pageUrl?: string; pageTitle?: string },
    tabId = this.activeTabId,
  ): Promise<{ mimeType: string; bytes: number; analysis: string }> {
    if (!tabId) throw new Error('No active browser tab.');
    return this.request(`/api/browser/tabs/${encodeURIComponent(tabId)}/analyze-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  }

  async getSlateEvidenceStatus(): Promise<{ connected: boolean; endpointConfigured: boolean; sentCount: number }> {
    return this.request('/api/slate/evidence/status');
  }

  async sendToSlateEvidence(payload: {
    title: string;
    sourceUrl: string;
    sourceTitle?: string;
    content: string;
    kind?: 'excerpt' | 'screenshot';
    fileRef?: string;
    tags?: string[];
    metadata?: Record<string, unknown>;
  }) {
    return this.request('/api/slate/evidence/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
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

  setViewport(width: number, height: number, dpr?: number) {
    this.pendingViewport = { width, height, dpr };
    if (!this.sessionId) return;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.send({ type: 'browser.viewport', width, height, dpr });
      return;
    }
    void this.request(`/api/browser/sessions/${encodeURIComponent(this.sessionId)}/viewport`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ width, height, dpr }),
    }).then((payload) => this.acceptCanonicalPayload(payload)).catch(() => undefined);
  }

  async getRenderingSettings(): Promise<RenderingSettings> {
    const res = await this.request('/api/browser/rendering/settings');
    const settings = res.settings || res;
    this.currentRenderingSettings = settings;
    return settings;
  }

  async updateRenderingSettings(patch: Partial<RenderingSettings>): Promise<RenderingSettings> {
    const res = await this.request('/api/browser/rendering/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const updated = res.settings || res;
    this.currentRenderingSettings = updated;
    this.emitDetail('renderingSettings', updated);
    return updated;
  }

  async getRenderingDiagnostics(): Promise<RenderingDiagnostics> {
    const res = await this.request('/api/browser/rendering/diagnostics');
    const diag = res.diagnostics || res;
    this.currentRenderingDiagnostics = diag;
    return diag;
  }

  recordClientRenderStats(stats: Partial<RenderingDiagnostics>) {
    this.currentRenderingDiagnostics = {
      ...(this.currentRenderingDiagnostics || {
        viewportWidth: 1440,
        viewportHeight: 900,
        frameWidth: 1440,
        frameHeight: 900,
        displayWidth: 1440,
        displayHeight: 900,
        devicePixelRatio: 1,
        scalingRatio: 1,
        format: 'jpeg',
        quality: 92,
        targetFps: 30,
        measuredFps: 0,
        frameLatencyMs: 16,
        avgFrameSizeBytes: 0,
        bandwidthKbps: 0,
        droppedFramesCount: 0,
        totalFramesSent: 0,
        preset: 'high_quality',
        source: 'cdp',
      }),
      ...stats,
    };
    const now = Date.now();
    if (now - this.lastStatsEmitAt >= 500) {
      this.lastStatsEmitAt = now;
      this.emitDetail('renderingDiagnostics', this.currentRenderingDiagnostics);
    }
  }

  pause() {
    if (this.currentRenderingSettings?.throttleInactive === false) return;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.send({ type: 'browser.pause' });
    }
    this.emitStatus('paused', 'Browser surface paused.');
  }

  resume() {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.send({ type: 'browser.resume' });
    }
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
        favicon: tab.favicon || '🌐',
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
        intelligence: read.intelligence,
        elements: interactive.map((item: any, index: number) => ({
          id: index + 1,
          tag: item.tag === 'input' ? 'input' : item.tag === 'a' ? 'link' : item.tag === 'button' ? 'button' : item.tag,
          label: item.label || '', selector: item.selector, interactive: item.interactive ?? true,
          value: item.value,
          href: item.href,
          options: item.options,
          sensitive: item.sensitive,
          risk: item.risk,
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

  private cachedLocalToken = '';

  private async request(path: string, init: RequestInit = {}) {
    const method = String(init.method || 'GET').toUpperCase();
    const canRetry = method === 'GET';

    const headers = new Headers(init.headers || {});
    if (path.startsWith('/api/slate/')) {
      if (!this.cachedLocalToken) {
        try {
          const tokRes = await fetch(`${this.apiBase}/api/auth/local-token`, { cache: 'no-store' });
          const tokData = await tokRes.json();
          if (tokData?.token) this.cachedLocalToken = tokData.token;
        } catch {
          // ignore
        }
      }
      if (this.cachedLocalToken && !headers.has('X-Slate-Local-Token')) {
        headers.set('X-Slate-Local-Token', this.cachedLocalToken);
      }
      if (!headers.has('X-Slate-Consumer')) {
        headers.set('X-Slate-Consumer', 'Slate AI');
      }
    }

    let response: Response;
    for (let attempt = 0; ; attempt += 1) {
      response = await fetch(`${this.apiBase}${path}`, { ...init, headers });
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
        requiresApproval: payload.requiresApproval,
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
      if (this.pendingViewport) {
        this.send({ type: 'browser.viewport', ...this.pendingViewport });
      }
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
      else if (message.type === 'browser.recording' && message.event) this.emitDetail('recording', message.event);
      else if (message.type === 'operator.sync') this.emitDetail('operatorSync', message);
      else if (message.type === 'browser.rendering.settings' && message.settings) {
        this.currentRenderingSettings = message.settings;
        this.emitDetail('renderingSettings', message.settings);
      }
      else if (message.type === 'browser.rendering.diagnostics' && message.diagnostics) {
        this.currentRenderingDiagnostics = { ...this.currentRenderingDiagnostics, ...message.diagnostics };
        this.emitDetail('renderingDiagnostics', this.currentRenderingDiagnostics);
      }
      else if (message.type === 'browser.status') this.emitStatus(message.connection || 'live', message.message || 'Chromium status updated.');
      else if (message.type === 'browser.error') {
        this.emitStatus('reconnecting', message.message || 'Chromium runtime error.');
        this.emitDetail('error', { message: message.message || 'Chromium runtime error.' });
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
      const mimeType = metadata.format === 'png' ? 'image/png' : 'image/jpeg';
      const blob = new Blob([buffer.slice(4 + metadataLength)], { type: mimeType });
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
      this.sessionId = '';
      this.activeTabId = '';
      try { window.localStorage.removeItem(OsirisBrowserClient.SESSION_STORAGE_KEY); } catch { /* optional */ }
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
