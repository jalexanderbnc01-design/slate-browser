# Electron & WebContentsView Native Desktop Architecture — Slate Browser

## Architecture Overview
Slate Browser is architected with dual-mode runtime flexibility:
1. **Cloud & Web Mode (Current Production Runtime)**: Headless Playwright Core Chromium runtime with CDP screencast streaming (`Page.startScreencast`) over WebSockets to a high-DPI HTML5 canvas with sub-pixel coordinate transformation.
2. **Desktop Mode (`WebContentsView`)**: Standalone desktop binary packaged via Electron that leverages Chromium's native `WebContentsView` API for direct, zero-overhead GPU compositing without network encoding or frame compression.

---

## 1. Native Rendering Pipeline (`WebContentsView`)

### Zero-Overhead GPU Rendering
In the web environment, screencast streams require encoding frames into JPEG or PNG, transmitting binary payloads over WebSocket, and painting via HTML5 Canvas 2D contexts. While our High Quality (92% adaptive JPEG) and Lossless (PNG) screencast modes deliver desktop-grade sharpness, running as an Electron desktop binary eliminates the streaming pipeline entirely:
- **Direct GPU Compositing**: Web content renders directly into the OS window buffer at native display refresh rates (60Hz, 120Hz, 144Hz ProMotion/G-Sync).
- **Sub-Pixel ClearType / FreeType Antialiasing**: Native font rasterization without video or image compression artifacts.
- **Zero Frame Encoding Latency**: 0ms frame transport overhead; user interactions (scrolling, clicking, typing) are handled immediately by Chromium's native compositor and input event router.
- **Native Media & Hardware Acceleration**: Full hardware decode for 4K/60fps video (AV1, VP9, H.264), WebGPU, WebGL2, and low-latency WebAudio.

---

## 2. Layout & Shell Synchronization

In the Electron desktop shell, Slate's Graphite & Amber interface (`#111214` obsidian background, `#17191C` card surface, toolbar, AI sidebar, and Developer dock) renders inside the primary `BrowserWindow` DOM. The web content area is managed by a native `WebContentsView`:

```
┌────────────────────────────────────────────────────────┐
│ BrowserWindow (Slate Graphite UI Shell: React + Tailwind)│
│  [Tabs] [Navigation Bar: Back, Forward, URL, Settings] │
├──────────────────────────┬─────────────────────────────┤
│                          │                             │
│     WebContentsView      │     AI Operator Sidebar     │
│                          │     (Tasks / Research)      │
│  Native Chromium Surface │                             │
│  - Zero Screencast lag   │                             │
│  - Native GPU Paint      ├─────────────────────────────┤
│  - Native Input Pipeline │     Developer Panel Dock    │
│                          │     (Rendering Diagnostics) │
└──────────────────────────┴─────────────────────────────┘
```

### Dynamic Bounds Synchronization
When the user resizes the browser window, collapses the AI Sidebar, or expands the Developer Panel, the main process synchronizes view bounds via:
```typescript
function updateWebContentBounds(window: BrowserWindow, view: WebContentsView, layout: UiLayout) {
  const [winWidth, winHeight] = window.getContentSize();
  const topChromeHeight = 84; // Top toolbar + tabs height
  const sidebarWidth = layout.aiSidebarOpen ? layout.aiSidebarWidth : 0;
  const devPanelHeight = layout.devPanelOpen ? layout.devPanelHeight : 0;

  view.setBounds({
    x: 0,
    y: topChromeHeight,
    width: Math.max(0, winWidth - sidebarWidth),
    height: Math.max(0, winHeight - topChromeHeight - devPanelHeight),
  });
}
```

---

## 3. Automation & AI Operator Compatibility

The Intelligent Browser Operator and Page Intelligence engines operate identically in both Web and Desktop modes:
- **CDP Debugger Attachment**: Rather than connecting via Playwright's remote WebSocket, the Electron main process attaches directly via Electron's `webContents.debugger.attach('1.3')`.
- **Page Intelligence DOM Auditing**: Scripts for link checking, accessibility tree extraction, structured data harvesting, and DOM node highlighting execute directly through `webContents.debugger.sendCommand('Runtime.evaluate', ...)`.
- **AI Cursor & Action Execution**: Clicks, typing, and navigation actions can execute natively through `webContents.sendInputEvent` or CDP `Input.dispatchMouseEvent`, guaranteeing that all 15 operator capabilities function with 100% contract parity.

---

## 4. Main Process & Security Sandboxing

```
electron/
├── main.ts            # Application lifecycle, window creation, WebContentsView manager
├── preload.ts         # ContextBridge exposing window.slateDesktop API
├── security.ts        # Navigation locks, local token validation, origin filtering
└── cdp-bridge.ts      # CDP adapter routing operator commands to WebContentsView
```

### Preload Script (`preload.ts`)
```typescript
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('slateDesktop', {
  isElectron: true,
  updateBounds: (layout: any) => ipcRenderer.send('layout:update', layout),
  onStatus: (callback: (status: any) => void) => ipcRenderer.on('runtime:status', (_, val) => callback(val)),
});
```

---

## 5. Packaging & Distribution (`electron-builder`)

To generate cross-platform native binaries:
```json
{
  "scripts": {
    "build:electron": "vite build && esbuild electron/main.ts --bundle --platform=node --outfile=dist_electron/main.js",
    "package:mac": "electron-builder --mac",
    "package:win": "electron-builder --win",
    "package:linux": "electron-builder --linux"
  }
}
```

This guarantees a seamless transition from the high-DPI web screencasting environment to a native multi-process desktop executable.
