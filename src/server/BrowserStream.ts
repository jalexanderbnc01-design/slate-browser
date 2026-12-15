import type { CDPSession, Page } from 'playwright-core';
import { WebSocket } from 'ws';

export type RenderingPreset = 'performance' | 'balanced' | 'high_quality' | 'lossless' | 'custom';

export interface ScreencastConfig {
  preset: RenderingPreset;
  format: 'jpeg' | 'png';
  quality: number; // 10 - 100 for jpeg
  targetFps: number; // 5 - 30
  autoResolution: boolean;
  maxWidth: number;
  maxHeight: number;
  everyNthFrame: number;
  dprScale: number; // 0 for auto (follows client display DPR), or 1, 1.5, 2
  adaptiveQuality: boolean;
  throttleInactive: boolean;
}

export const RENDERING_PRESETS: Record<Exclude<RenderingPreset, 'custom'>, Omit<ScreencastConfig, 'preset'>> = {
  performance: {
    format: 'jpeg',
    quality: 70,
    targetFps: 15,
    autoResolution: true,
    maxWidth: 1600,
    maxHeight: 1000,
    everyNthFrame: 2,
    dprScale: 1,
    adaptiveQuality: true,
    throttleInactive: true,
  },
  balanced: {
    format: 'jpeg',
    quality: 82,
    targetFps: 24,
    autoResolution: true,
    maxWidth: 2560,
    maxHeight: 1440,
    everyNthFrame: 1,
    dprScale: 0,
    adaptiveQuality: true,
    throttleInactive: true,
  },
  high_quality: {
    format: 'jpeg',
    quality: 92,
    targetFps: 30,
    autoResolution: true,
    maxWidth: 3840,
    maxHeight: 2160,
    everyNthFrame: 1,
    dprScale: 0,
    adaptiveQuality: true,
    throttleInactive: true,
  },
  lossless: {
    format: 'png',
    quality: 100,
    targetFps: 24,
    autoResolution: true,
    maxWidth: 3840,
    maxHeight: 2160,
    everyNthFrame: 1,
    dprScale: 0,
    adaptiveQuality: false,
    throttleInactive: true,
  },
};

export interface BrowserFrameMetadata {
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
}

export interface StreamDiagnostics {
  preset: RenderingPreset;
  format: 'jpeg' | 'png';
  quality: number;
  effectiveQuality: number;
  targetFps: number;
  measuredFps: number;
  frameLatencyMs: number;
  avgFrameSizeBytes: number;
  bandwidthKbps: number;
  droppedFramesCount: number;
  totalFramesSent: number;
  autoResolution: boolean;
  maxWidth: number;
  maxHeight: number;
  dprScale: number;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  frameWidth: number;
  frameHeight: number;
  adaptiveQuality: boolean;
  throttleInactive: boolean;
  clientCount: number;
  paused: boolean;
  source: 'cdp' | 'screenshot';
}

interface BrowserStreamOptions {
  onStatus?: (status: string, detail?: string) => void;
  onError?: (error: Error) => void;
  onDiagnostics?: (diagnostics: StreamDiagnostics) => void;
  getViewportInfo?: () => { width: number; height: number; deviceScaleFactor: number };
}

const FRAME_BACKPRESSURE_LIMIT = 2 * 1024 * 1024;

export function sanitizeScreencastPatch(raw: Record<string, unknown>): Partial<ScreencastConfig> {
  const patch: Partial<ScreencastConfig> = {};
  if (typeof raw.preset === 'string' && ['performance', 'balanced', 'high_quality', 'lossless', 'custom'].includes(raw.preset)) {
    patch.preset = raw.preset as RenderingPreset;
  }
  if (typeof raw.format === 'string' && (raw.format === 'jpeg' || raw.format === 'png')) {
    patch.format = raw.format;
  }
  if (raw.quality !== undefined && Number.isFinite(Number(raw.quality))) {
    patch.quality = Math.max(10, Math.min(100, Math.round(Number(raw.quality))));
  }
  if (raw.targetFps !== undefined && Number.isFinite(Number(raw.targetFps))) {
    patch.targetFps = Math.max(5, Math.min(30, Math.round(Number(raw.targetFps))));
    patch.everyNthFrame = patch.targetFps <= 15 ? 2 : 1;
  } else if (raw.everyNthFrame !== undefined && Number.isFinite(Number(raw.everyNthFrame))) {
    const nth = Math.max(1, Math.min(6, Math.round(Number(raw.everyNthFrame))));
    patch.everyNthFrame = nth;
    patch.targetFps = nth <= 1 ? 30 : Math.max(5, Math.round(30 / nth));
  }
  if (typeof raw.autoResolution === 'boolean') {
    patch.autoResolution = raw.autoResolution;
  }
  if (raw.maxWidth !== undefined && Number.isFinite(Number(raw.maxWidth))) {
    patch.maxWidth = Math.max(320, Math.min(3840, Math.round(Number(raw.maxWidth))));
  }
  if (raw.maxHeight !== undefined && Number.isFinite(Number(raw.maxHeight))) {
    patch.maxHeight = Math.max(240, Math.min(2160, Math.round(Number(raw.maxHeight))));
  }
  if (raw.dprScale !== undefined && Number.isFinite(Number(raw.dprScale))) {
    const dpr = Number(raw.dprScale);
    if (dpr === 0) patch.dprScale = 0;
    else patch.dprScale = Math.max(1, Math.min(2, Math.round(dpr * 2) / 2));
  }
  if (typeof raw.adaptiveQuality === 'boolean') {
    patch.adaptiveQuality = raw.adaptiveQuality;
  }
  if (typeof raw.throttleInactive === 'boolean') {
    patch.throttleInactive = raw.throttleInactive;
  }
  return patch;
}

export class BrowserStream {
  private readonly clients = new Set<WebSocket>();
  private readonly busyClients = new WeakSet<WebSocket>();
  private readonly queuedFrames = new WeakMap<WebSocket, Buffer>();
  private readonly options: BrowserStreamOptions;
  private page: Page | null = null;
  private tabId = '';
  private cdp: CDPSession | null = null;
  private screenshotTimer: NodeJS.Timeout | null = null;
  private paused = false;
  private generation = 0;

  // Configuration with high-quality adaptive JPEG 92 default
  private config: ScreencastConfig = {
    preset: 'high_quality',
    ...RENDERING_PRESETS.high_quality,
  };

  // Real-time telemetry & adaptive quality state
  private totalFramesSent = 0;
  private droppedFramesCount = 0;
  private recentFrameHistory: Array<{ timestamp: number; bytes: number }> = [];
  private lastLatencyMs = 16;
  private lastBroadcastAt = 0;
  private effectiveQuality = 92;
  private lastAdaptiveCheckAt = 0;
  private lastHealthySince = Date.now();
  private lastCapturedWidth = 1440;
  private lastCapturedHeight = 900;

  constructor(options: BrowserStreamOptions = {}) {
    this.options = options;
  }

  getConfig(): ScreencastConfig {
    return { ...this.config };
  }

  private getCaptureBounds(): { maxWidth: number; maxHeight: number; dpr: number } {
    const vp = this.options.getViewportInfo?.() || {
      width: this.page?.viewportSize()?.width || 1440,
      height: this.page?.viewportSize()?.height || 900,
      deviceScaleFactor: 1,
    };
    const dpr = this.config.dprScale > 0 ? this.config.dprScale : Math.max(1, Math.min(2, vp.deviceScaleFactor || 1));
    if (this.config.autoResolution) {
      return {
        maxWidth: Math.max(320, Math.min(3840, Math.round(vp.width * dpr))),
        maxHeight: Math.max(240, Math.min(2160, Math.round(vp.height * dpr))),
        dpr,
      };
    }
    return {
      maxWidth: Math.max(320, Math.min(3840, Math.round(this.config.maxWidth))),
      maxHeight: Math.max(240, Math.min(2160, Math.round(this.config.maxHeight))),
      dpr,
    };
  }

  async updateConfig(rawPatch: Partial<ScreencastConfig> & Record<string, unknown>): Promise<ScreencastConfig> {
    const patch = sanitizeScreencastPatch(rawPatch as Record<string, unknown>);
    const prev = this.config;

    if (patch.preset && patch.preset !== 'custom' && patch.preset in RENDERING_PRESETS) {
      const presetValues = RENDERING_PRESETS[patch.preset as Exclude<RenderingPreset, 'custom'>];
      this.config = {
        ...this.config,
        ...presetValues,
        ...patch,
        preset: patch.preset,
      };
    } else {
      const hasCustomOverride =
        (patch.quality !== undefined && patch.quality !== prev.quality) ||
        (patch.format !== undefined && patch.format !== prev.format) ||
        (patch.targetFps !== undefined && patch.targetFps !== prev.targetFps) ||
        (patch.dprScale !== undefined && patch.dprScale !== prev.dprScale) ||
        (patch.autoResolution !== undefined && patch.autoResolution !== prev.autoResolution) ||
        (patch.maxWidth !== undefined && patch.maxWidth !== prev.maxWidth) ||
        (patch.maxHeight !== undefined && patch.maxHeight !== prev.maxHeight) ||
        (patch.adaptiveQuality !== undefined && patch.adaptiveQuality !== prev.adaptiveQuality) ||
        (patch.throttleInactive !== undefined && patch.throttleInactive !== prev.throttleInactive);

      this.config = {
        ...this.config,
        ...patch,
        preset: patch.preset || (hasCustomOverride ? 'custom' : prev.preset),
      };
    }

    this.effectiveQuality = this.config.quality;
    await this.reconfigureActiveScreencast(true);
    return this.getConfig();
  }

  async reconfigureActiveScreencast(emitImmediateFrame = false): Promise<void> {
    if (!this.cdp || this.paused || !this.page || this.page.isClosed()) return;
    const generation = this.generation;
    const { maxWidth, maxHeight, dpr } = this.getCaptureBounds();
    const qualityToUse = this.config.format === 'png' ? undefined : this.effectiveQuality;

    try {
      await this.cdp.send('Page.stopScreencast').catch(() => undefined);
      if (generation !== this.generation || !this.cdp) return;
      await this.cdp.send('Page.startScreencast', {
        format: this.config.format,
        quality: qualityToUse,
        maxWidth,
        maxHeight,
        everyNthFrame: this.config.everyNthFrame,
      });

      if (emitImmediateFrame) {
        const viewport = this.page.viewportSize() || { width: 1440, height: 900 };
        const fresh = await this.cdp.send('Page.captureScreenshot', {
          format: this.config.format,
          quality: qualityToUse,
          fromSurface: true,
        }).catch(() => null);

        if (generation === this.generation && fresh?.data) {
          const buffer = Buffer.from(fresh.data, 'base64');
          this.lastCapturedWidth = Math.round(viewport.width * dpr);
          this.lastCapturedHeight = Math.round(viewport.height * dpr);
          this.broadcastFrame(buffer, {
            type: 'browser.frame',
            tabId: this.tabId,
            width: viewport.width,
            height: viewport.height,
            deviceWidth: this.lastCapturedWidth,
            deviceHeight: this.lastCapturedHeight,
            deviceScaleFactor: dpr,
            timestamp: Date.now(),
            source: 'cdp',
            format: this.config.format,
            quality: this.config.quality,
            effectiveQuality: this.effectiveQuality,
            frameBytes: buffer.length,
          });
        }
      }
    } catch (error) {
      this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  }

  getDiagnostics(): StreamDiagnostics {
    const now = Date.now();
    this.recentFrameHistory = this.recentFrameHistory.filter((item) => now - item.timestamp < 2000);

    const recentOneSec = this.recentFrameHistory.filter((item) => now - item.timestamp < 1000);
    const measuredFps = recentOneSec.length;
    const totalBytesInSec = recentOneSec.reduce((sum, item) => sum + item.bytes, 0);
    const bandwidthKbps = Math.round((totalBytesInSec * 8) / 1024);
    const avgFrameSizeBytes = this.recentFrameHistory.length > 0
      ? Math.round(this.recentFrameHistory.reduce((sum, item) => sum + item.bytes, 0) / this.recentFrameHistory.length)
      : 0;

    const vp = this.options.getViewportInfo?.() || {
      width: this.page?.viewportSize()?.width || 1440,
      height: this.page?.viewportSize()?.height || 900,
      deviceScaleFactor: 1,
    };
    const effectiveDpr = this.config.dprScale > 0 ? this.config.dprScale : Math.max(1, Math.min(2, vp.deviceScaleFactor || 1));

    return {
      preset: this.config.preset,
      format: this.config.format,
      quality: this.config.quality,
      effectiveQuality: this.effectiveQuality,
      targetFps: this.config.targetFps,
      measuredFps,
      frameLatencyMs: Math.max(4, this.lastLatencyMs),
      avgFrameSizeBytes,
      bandwidthKbps,
      droppedFramesCount: this.droppedFramesCount,
      totalFramesSent: this.totalFramesSent,
      autoResolution: this.config.autoResolution,
      maxWidth: this.config.maxWidth,
      maxHeight: this.config.maxHeight,
      dprScale: this.config.dprScale,
      devicePixelRatio: effectiveDpr,
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      frameWidth: this.lastCapturedWidth,
      frameHeight: this.lastCapturedHeight,
      adaptiveQuality: this.config.adaptiveQuality,
      throttleInactive: this.config.throttleInactive,
      clientCount: this.clients.size,
      paused: this.paused,
      source: this.cdp ? 'cdp' : 'screenshot',
    };
  }

  addClient(client: WebSocket) {
    this.clients.add(client);
    void this.refresh();
  }

  removeClient(client: WebSocket) {
    this.clients.delete(client);
    this.queuedFrames.delete(client);
    if (this.clients.size === 0) {
      void this.stop();
    }
  }

  getClientCount() {
    return this.clients.size;
  }

  async setPage(page: Page | null, tabId = '') {
    if (this.page === page && this.tabId === tabId) return;
    await this.stop();
    this.page = page;
    this.tabId = tabId;
    await this.refresh();
  }

  async setPaused(paused: boolean) {
    if (paused && !this.config.throttleInactive) {
      return;
    }
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      await this.stopTransport();
      this.options.onStatus?.('paused', 'Chromium frame delivery paused.');
    } else {
      await this.refresh();
    }
  }

  async refresh() {
    if (this.paused || !this.page || this.page.isClosed() || this.clients.size === 0 || this.cdp || this.screenshotTimer) {
      return;
    }
    const generation = ++this.generation;
    try {
      const cdp = await this.page.context().newCDPSession(this.page);
      if (generation !== this.generation) {
        await cdp.detach().catch(() => undefined);
        return;
      }
      this.cdp = cdp;
      cdp.on('Page.screencastFrame', (frame: any) => {
        if (generation !== this.generation) return;
        try {
          const now = Date.now();
          const minIntervalMs = Math.floor(1000 / Math.max(5, Math.min(30, this.config.targetFps)));
          if (now - this.lastBroadcastAt < minIntervalMs - 4) {
            // Respect target FPS cap without stalling CDP ACK loop
            return;
          }

          const viewport = this.page?.viewportSize() || { width: 1440, height: 900 };
          const width = Math.max(1, Math.round(viewport.width));
          const height = Math.max(1, Math.round(viewport.height));
          const vpInfo = this.options.getViewportInfo?.();
          const dpr = this.config.dprScale > 0
            ? this.config.dprScale
            : Math.max(1, Math.min(2, vpInfo?.deviceScaleFactor || 1));

          const deviceWidth = Math.round(width * dpr);
          const deviceHeight = Math.round(height * dpr);
          this.lastCapturedWidth = deviceWidth;
          this.lastCapturedHeight = deviceHeight;

          const buffer = Buffer.from(frame.data, 'base64');
          if (frame.metadata?.timestamp && frame.metadata.timestamp > 1_000_000_000) {
            const delta = Math.round(now - frame.metadata.timestamp * 1000);
            if (delta >= 4 && delta <= 400) {
              this.lastLatencyMs = delta;
            }
          } else {
            this.lastLatencyMs = 14;
          }

          this.evaluateAdaptiveQuality(now);

          this.lastBroadcastAt = now;
          this.broadcastFrame(buffer, {
            type: 'browser.frame',
            tabId: this.tabId,
            width,
            height,
            deviceWidth,
            deviceHeight,
            deviceScaleFactor: dpr,
            timestamp: now,
            source: 'cdp',
            format: this.config.format,
            quality: this.config.quality,
            effectiveQuality: this.effectiveQuality,
            frameBytes: buffer.length,
          });
        } catch (error) {
          this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
        } finally {
          void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => undefined);
        }
      });

      const { maxWidth, maxHeight, dpr } = this.getCaptureBounds();
      await cdp.send('Page.startScreencast', {
        format: this.config.format,
        quality: this.config.format === 'png' ? undefined : this.effectiveQuality,
        maxWidth,
        maxHeight,
        everyNthFrame: this.config.everyNthFrame,
      });

      const viewport = this.page.viewportSize() || { width: 1440, height: 900 };
      const initialFrame = await cdp.send('Page.captureScreenshot', {
        format: this.config.format,
        quality: this.config.format === 'png' ? undefined : this.effectiveQuality,
        fromSurface: true,
      });

      if (generation === this.generation && initialFrame?.data) {
        const buffer = Buffer.from(initialFrame.data, 'base64');
        this.lastCapturedWidth = Math.round(viewport.width * dpr);
        this.lastCapturedHeight = Math.round(viewport.height * dpr);
        this.broadcastFrame(buffer, {
          type: 'browser.frame',
          tabId: this.tabId,
          width: viewport.width,
          height: viewport.height,
          deviceWidth: this.lastCapturedWidth,
          deviceHeight: this.lastCapturedHeight,
          deviceScaleFactor: dpr,
          timestamp: Date.now(),
          source: 'cdp',
          format: this.config.format,
          quality: this.config.quality,
          effectiveQuality: this.effectiveQuality,
          frameBytes: buffer.length,
        });
      }
      this.options.onStatus?.('live', `CDP Chromium stream active (${this.config.preset}: ${this.config.format.toUpperCase()} ${this.config.format === 'jpeg' ? `${this.effectiveQuality}%` : 'lossless'}).`);
    } catch (error) {
      this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
      const failedCdp = this.cdp;
      this.cdp = null;
      if (failedCdp) await failedCdp.detach().catch(() => undefined);
      await this.startScreenshotFallback(generation);
    }
  }

  private evaluateAdaptiveQuality(now: number) {
    if (!this.config.adaptiveQuality || this.config.format !== 'jpeg') {
      this.effectiveQuality = this.config.quality;
      return;
    }
    if (now - this.lastAdaptiveCheckAt < 2000) return;
    this.lastAdaptiveCheckAt = now;

    let hasBackpressure = false;
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN && (this.busyClients.has(client) || client.bufferedAmount > FRAME_BACKPRESSURE_LIMIT / 2)) {
        hasBackpressure = true;
        break;
      }
    }

    const highLatency = this.lastLatencyMs > 95;
    let nextQuality = this.effectiveQuality;

    if (hasBackpressure || highLatency) {
      this.lastHealthySince = now;
      nextQuality = Math.max(60, Math.min(this.config.quality, this.effectiveQuality - 10));
    } else if (this.effectiveQuality < this.config.quality && now - this.lastHealthySince >= 2500) {
      nextQuality = Math.min(this.config.quality, this.effectiveQuality + 8);
    }

    if (Math.abs(nextQuality - this.effectiveQuality) >= 6 || (nextQuality === this.config.quality && this.effectiveQuality !== this.config.quality)) {
      this.effectiveQuality = nextQuality;
      void this.reconfigureActiveScreencast(false);
    }
  }

  async stop() {
    this.page = null;
    this.tabId = '';
    await this.stopTransport();
  }

  async destroy() {
    this.clients.clear();
    this.page = null;
    await this.stopTransport();
  }

  private async stopTransport() {
    this.generation += 1;
    if (this.screenshotTimer) {
      clearInterval(this.screenshotTimer);
      this.screenshotTimer = null;
    }
    const cdp = this.cdp;
    this.cdp = null;
    if (cdp) {
      await cdp.send('Page.stopScreencast').catch(() => undefined);
      await cdp.detach().catch(() => undefined);
    }
  }

  private async startScreenshotFallback(generation: number) {
    if (!this.page || this.page.isClosed() || this.paused || this.clients.size === 0) return;
    this.options.onStatus?.('live', 'CDP unavailable; screenshot stream active.');
    let captureActive = false;
    const intervalMs = Math.max(33, Math.round(1000 / Math.max(5, this.config.targetFps)));
    this.screenshotTimer = setInterval(async () => {
      if (captureActive || generation !== this.generation || this.paused || !this.page || this.page.isClosed()) return;
      captureActive = true;
      try {
        const viewport = this.page.viewportSize() || { width: 1440, height: 900 };
        const data = await this.page.screenshot({
          type: this.config.format === 'png' ? 'png' : 'jpeg',
          quality: this.config.format === 'png' ? undefined : Math.max(60, this.effectiveQuality),
          animations: 'allow',
        });
        const buffer = Buffer.from(data);
        const vpInfo = this.options.getViewportInfo?.();
        const dpr = this.config.dprScale > 0 ? this.config.dprScale : Math.max(1, Math.min(2, vpInfo?.deviceScaleFactor || 1));
        this.lastCapturedWidth = Math.round(viewport.width * dpr);
        this.lastCapturedHeight = Math.round(viewport.height * dpr);
        this.broadcastFrame(buffer, {
          type: 'browser.frame',
          tabId: this.tabId,
          width: viewport.width,
          height: viewport.height,
          deviceWidth: this.lastCapturedWidth,
          deviceHeight: this.lastCapturedHeight,
          deviceScaleFactor: dpr,
          timestamp: Date.now(),
          source: 'screenshot',
          format: this.config.format,
          quality: this.config.quality,
          effectiveQuality: this.effectiveQuality,
          frameBytes: buffer.length,
        });
      } catch (error) {
        this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
      } finally {
        captureActive = false;
      }
    }, intervalMs);
  }

  private broadcastFrame(dataBuffer: Buffer, metadata: BrowserFrameMetadata) {
    this.totalFramesSent += 1;
    const now = Date.now();
    this.recentFrameHistory.push({ timestamp: now, bytes: dataBuffer.length });

    const metadataBuffer = Buffer.from(JSON.stringify(metadata), 'utf8');
    const header = Buffer.allocUnsafe(4);
    header.writeUInt32BE(metadataBuffer.length, 0);
    const packet = Buffer.concat([header, metadataBuffer, dataBuffer]);

    for (const client of this.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (this.busyClients.has(client) || client.bufferedAmount > FRAME_BACKPRESSURE_LIMIT) {
        this.droppedFramesCount += 1;
        this.queuedFrames.set(client, packet);
        continue;
      }
      this.sendFrame(client, packet);
    }
  }

  private sendFrame(client: WebSocket, packet: Buffer) {
    this.busyClients.add(client);
    client.send(packet, { binary: true }, () => {
      this.busyClients.delete(client);
      const next = this.queuedFrames.get(client);
      this.queuedFrames.delete(client);
      if (next && client.readyState === WebSocket.OPEN) {
        this.sendFrame(client, next);
      }
    });
  }
}
