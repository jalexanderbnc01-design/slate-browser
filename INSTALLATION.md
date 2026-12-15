# Installation and validation

## Prerequisites

- Node.js 22+ and npm 11+.
- A locally installed Chromium-compatible browser executable.
- For the optional AI agent endpoints only: a Gemini API key stored outside Git.
- For the fully functional current UI: a compatible Slate Browser Bridge API. See [SLATE_INTEGRATION.md](SLATE_INTEGRATION.md).

## Install

```powershell
Copy-Item .env.example .env
# Edit .env and set OSIRIS_CHROMIUM_PATH.
npm ci
npm run lint
npm test
npm run build
```

The build writes `dist/`, which is intentionally untracked. To run the bundled local server after building:

```powershell
$env:NODE_ENV = 'production'
npm start
```

For development use `npm run dev`.

## Validation scope

`npm run lint` checks TypeScript and `npm test` verifies exported runtime/client contract files. `npm run build` validates the Vite client and server bundle.

The current frontend's canonical requests use `/api/browser/sessions/...`; the bundled local server currently exposes `/api/browser/...` endpoints. Consequently, a complete standalone UI navigation test requires a compatible host bridge, and must be reported as blocked if that bridge is absent. Do not treat a successful static build as proof of standalone browser navigation.

When hosted by Slate, validate navigation, tab creation, tab selection, browser controls, tools, and console errors in the integrated browser surface.
