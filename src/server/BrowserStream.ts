import type { CDPSession, Page } from 'playwright-core';
import { WebSocket } from 'ws';

export interface BrowserFrameMetadata {
  type: 'browser.frame';
  tabId: string;
  width: number;
  height: number;
  timestamp: number;
  source: 'cdp' | 'screenshot';
}

interface BrowserStreamOptions {
  onStatus?: (status: string, detail?: string) => void;
  onError?: (error: Error) => void;
}

const FRAME_BACKPRESSURE_LIMIT = 2 * 1024 * 1024;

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

  constructor(options: BrowserStreamOptions = {}) {
    this.options = options;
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
          // Playwright input uses CSS viewport coordinates.  CDP's
          // deviceWidth/deviceHeight describe the screencast bitmap and can
          // differ under DPR or the maxWidth/maxHeight cap, which shifts
          // clicks if sent back as page coordinates. Emit the live page
          // viewport dimensions as the frame coordinate space instead.
          const viewport = this.page?.viewportSize() || { width: 1440, height: 900 };
          const width = Math.max(1, Math.round(viewport.width));
          const height = Math.max(1, Math.round(viewport.height));
          this.broadcastFrame(Buffer.from(frame.data, 'base64'), {
            type: 'browser.frame',
            tabId: this.tabId,
            width,
            height,
            timestamp: Date.now(),
            source: 'cdp',
          });
        } catch (error) {
          this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
        } finally {
          void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => undefined);
        }
      });
      await cdp.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 70,
        maxWidth: 1600,
        maxHeight: 1000,
        everyNthFrame: 1,
      });
      const viewport = this.page.viewportSize() || { width: 1440, height: 900 };
      const initialFrame = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 70,
        fromSurface: true,
      });
      if (generation === this.generation && initialFrame?.data) {
        this.broadcastFrame(Buffer.from(initialFrame.data, 'base64'), {
          type: 'browser.frame',
          tabId: this.tabId,
          width: viewport.width,
          height: viewport.height,
          timestamp: Date.now(),
          source: 'cdp',
        });
      }
      this.options.onStatus?.('live', 'CDP Chromium frame stream active.');
    } catch (error) {
      this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
      const failedCdp = this.cdp;
      this.cdp = null;
      if (failedCdp) await failedCdp.detach().catch(() => undefined);
      await this.startScreenshotFallback(generation);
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
    this.screenshotTimer = setInterval(async () => {
      if (captureActive || generation !== this.generation || this.paused || !this.page || this.page.isClosed()) return;
      captureActive = true;
      try {
        const viewport = this.page.viewportSize() || { width: 1440, height: 900 };
        const data = await this.page.screenshot({ type: 'jpeg', quality: 65, animations: 'allow' });
        this.broadcastFrame(Buffer.from(data), {
          type: 'browser.frame',
          tabId: this.tabId,
          width: viewport.width,
          height: viewport.height,
          timestamp: Date.now(),
          source: 'screenshot',
        });
      } catch (error) {
        this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
      } finally {
        captureActive = false;
      }
    }, 125);
  }

  private broadcastFrame(jpeg: Buffer, metadata: BrowserFrameMetadata) {
    const metadataBuffer = Buffer.from(JSON.stringify(metadata), 'utf8');
    const header = Buffer.allocUnsafe(4);
    header.writeUInt32BE(metadataBuffer.length, 0);
    const packet = Buffer.concat([header, metadataBuffer, jpeg]);

    for (const client of this.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (this.busyClients.has(client) || client.bufferedAmount > FRAME_BACKPRESSURE_LIMIT) {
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
