# Architecture

## Exported implementation

The primary implementation was copied without UI redesign from `E:\slate\slate\apps\osiris-browser`.

```text
React/Vite UI
  App.tsx
  components/ (navigation rail, header, browser container, live surface,
               workspaces, permission and extraction controls)
  services/browserSession.ts
       │  HTTP + WebSocket
       ▼
Slate Browser Bridge (Slate-host integration)
  canonical sessions, tabs, approval policy, Playwright context, CDP frames
       │
       ▼
Chromium
```

`src/server/BrowserRuntime.ts` and `src/server/BrowserStream.ts`, together with `server.ts`, are also exported. They form the bundled local Express/Playwright runtime and stream implementation. At the point of export, `services/browserSession.ts` uses the newer canonical Slate-host API path; that contract difference is documented rather than silently rewritten.

## Frontend

- `src/App.tsx`: application state and browser-client lifecycle.
- `src/components/BrowserContainer.tsx`: tabs, address controls, bookmark controls, view switching, and browser workspace.
- `src/components/LiveBrowserSurface.tsx`: streamed Chromium frames and pointer/keyboard forwarding.
- `src/components/ViewModeWorkspace.tsx`: website, testing, inspector, data, automation, and research views.
- `src/services/browserSession.ts`: host API/WebSocket client and local session reference persistence.
- `src/services/bookmarks.ts`: browser-local bookmark data.

## Runtime

- `server.ts`: Express, Vite development middleware, production static serving, browser endpoints, optional Gemini agent endpoints, and `/ws/browser`.
- `src/server/BrowserRuntime.ts`: persistent Playwright-core context, navigation, tab state, input, observation, lockout of API-style navigation, and cookie-withholding when authorization is disabled.
- `src/server/BrowserStream.ts`: CDP screencast delivery with an in-memory screenshot fallback and bounded client backpressure.

## Electron

`src/services/electronBridge.ts` is an OSIRIS Electron IPC/WebContentsView abstraction retained from the source. No Electron main-process entry point, preload script, packaging configuration, or Electron dependency exists in the authoritative implementation, so none was fabricated for this export.

## External dependencies

Runtime dependencies are pinned in `package-lock.json`: React, Vite, Express, Playwright Core, WebSocket support, Lucide icons, Motion, Tailwind integration, dotenv, and the optional Google GenAI client.

The hosted deployment additionally depends on Slate's Browser Bridge, approval manager, tool tracing, host route registration, and the loopback-only browser stream transport. Those shared host services are not copied because they are not a standalone app and would pull unrelated Slate systems.

## Persistent data boundaries

The repository contains no runtime browser profile or credential data. A local browser profile is created outside the checkout by `OSIRIS_PROFILE_PATH` or the runtime default. Bookmarks and UI mode choices use browser local storage in the hosting origin.
