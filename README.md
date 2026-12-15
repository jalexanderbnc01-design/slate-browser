# Slate Browser

Slate Browser is the current OSIRIS-derived browser workspace exported from Slate. It provides a React/Vite interface, tab navigation, bookmarks, research and extraction workspaces, a permission UI, a Playwright-backed Chromium surface, and WebSocket frame/input transport.

This repository is a source export. It intentionally excludes installed dependencies, compiled bundles, browser profiles, cookies, history, sessions, screenshots, and Slate host data.

## Status

The UI is production-hosted by Slate today. The source also contains its own Express/Playwright runtime, but the current frontend client targets Slate's canonical Browser Bridge API (`/api/browser/sessions/...`), while the standalone server exposes the earlier singular runtime API. Therefore, the checked-in implementation is **not independently runnable as a complete browser without a compatible Browser Bridge**. See [SLATE_INTEGRATION.md](SLATE_INTEGRATION.md).

## Quick start

Read [INSTALLATION.md](INSTALLATION.md), copy `.env.example` to `.env`, set `OSIRIS_CHROMIUM_PATH`, then run:

```powershell
npm ci
npm run lint
npm test
npm run build
```

For the managed production route, Slate serves `dist/` at `/apps/osiris-browser/index.html` and provides the canonical browser session, approval, and stream APIs.

## Repository guide

- [ARCHITECTURE.md](ARCHITECTURE.md) — components, runtime, data boundaries, and dependencies.
- [INSTALLATION.md](INSTALLATION.md) — install, build, and validation instructions.
- [SLATE_INTEGRATION.md](SLATE_INTEGRATION.md) — the required Slate-host contract and standalone limitation.
- [CHANGELOG.md](CHANGELOG.md) — export record.

## Security

Do not commit `.env` files, browser profiles, captures, session data, or API credentials. The runtime defaults to a profile outside the project tree, and the supplied `.gitignore` blocks common local-state paths.
