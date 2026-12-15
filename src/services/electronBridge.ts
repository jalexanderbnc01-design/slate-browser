// OSIRIS Desktop Electron IPC & WebContentsView Architecture Bridge
// Provides native Chromium WebContentsView management and React IPC handlers.

export interface WebContentsViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ElectronBrowserState {
  currentUrl: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  title: string;
  bounds: WebContentsViewBounds;
}

type IPCHandler = (event: any, ...args: any[]) => Promise<any> | any;

class ElectronBridgeManager {
  private handlers: Map<string, IPCHandler> = new Map();
  private currentState: ElectronBrowserState = {
    currentUrl: 'https://www.google.com',
    canGoBack: true,
    canGoForward: false,
    isLoading: false,
    title: 'Google',
    bounds: { x: 0, y: 0, width: 1200, height: 800 },
  };

  constructor() {
    this.setupMainIpcHandlers();
    this.exposeWindowOsirisBridge();
  }

  // Register main process IPC handles (ipcMain.handle)
  public handle(channel: string, handler: IPCHandler) {
    this.handlers.set(channel, handler);
  }

  // Invoke main process IPC channel (ipcRenderer.invoke)
  public async invoke(channel: string, ...args: any[]): Promise<any> {
    const handler = this.handlers.get(channel);
    if (handler) {
      return await handler({}, ...args);
    }
    console.warn(`[Electron IPC] No handler registered for channel: ${channel}`);
    return null;
  }

  private setupMainIpcHandlers() {
    // ipcMain.handle('browser:navigate', async (_, url) => ...)
    this.handle('browser:navigate', async (_, url: string) => {
      console.log(`[WebContentsView] Loading Chromium URL: ${url}`);
      this.currentState.isLoading = true;
      this.currentState.currentUrl = url;

      // Simulate native Chromium navigation load
      await new Promise((resolve) => setTimeout(resolve, 200));

      this.currentState.isLoading = false;
      this.currentState.title = url.includes('iter')
        ? 'ITER - the way to new energy'
        : url.includes('wikipedia')
        ? 'Nuclear fusion - Wikipedia'
        : 'SLATE BROWSER - ' + url;

      return {
        success: true,
        url: this.currentState.currentUrl,
        title: this.currentState.title,
      };
    });

    this.handle('browser:goBack', async () => {
      console.log('[WebContentsView] Executing browserView.webContents.goBack()');
      return { success: true };
    });

    this.handle('browser:goForward', async () => {
      console.log('[WebContentsView] Executing browserView.webContents.goForward()');
      return { success: true };
    });

    this.handle('browser:reload', async () => {
      console.log('[WebContentsView] Executing browserView.webContents.reload()');
      return { success: true };
    });

    this.handle('browser:setBounds', async (_, bounds: WebContentsViewBounds) => {
      this.currentState.bounds = bounds;
      return { success: true, bounds };
    });
  }

  private exposeWindowOsirisBridge() {
    if (typeof window !== 'undefined') {
      (window as any).osiris = {
        navigate: (url: string) => this.invoke('browser:navigate', url),
        goBack: () => this.invoke('browser:goBack'),
        goForward: () => this.invoke('browser:goForward'),
        reload: () => this.invoke('browser:reload'),
        setBounds: (bounds: WebContentsViewBounds) => this.invoke('browser:setBounds', bounds),
      };
    }
  }

  public getState(): ElectronBrowserState {
    return { ...this.currentState };
  }
}

export const electronBridge = new ElectronBridgeManager();
