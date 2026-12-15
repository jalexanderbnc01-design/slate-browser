# Chromium Architecture — Slate Browser

Slate Browser operates on a persistent Playwright Core Chromium runtime (`src/server/BrowserRuntime.ts`) with CDP live screencast streaming (`src/server/BrowserStream.ts`).

## Core Architecture
- **Chromium Manager (`BrowserRuntime`)**: Resolves installed Playwright Chromium / Headless Shell executables cleanly (including `/ms-playwright/*` Linux containers), launches an isolated persistent context (`osiris.browser.profile`), manages real tabs, executes verified actions, and confines screenshots and downloads under `data/slate-browser/`.
- **Page Intelligence**: Inspects live Chromium DOM frames for structured headings, tables, forms, buttons, links, images, accessibility roles, and metadata while redacting passwords/secrets and detecting prompt-injection strings.
- **Operator Persistence (`OperatorStore`)**: Atomic JSON storage under `data/slate-browser/` (`tasks.json`, `traces.json`, `workflows.json`, `research.json`) synchronized in real time via WebSocket `operator.sync`.
- **Slate Integration Registry (`CapabilityRegistry`)**: Exposes the authoritative capability catalog (`GET /api/slate/capabilities`, `POST /api/slate/invoke`) for Slate AI and authorized consumers.
- **Operator UI (`AiSidebar.tsx`)**: Five compact workspace tabs (`Assist`, `Tasks`, `Record`, `Research`, `Trace`) plus the synchronized `AiCursorOverlay` over `LiveBrowserSurface`.
