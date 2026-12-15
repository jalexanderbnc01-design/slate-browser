# Slate integration

## Current production ownership

Slate hosts the compiled app at `/apps/osiris-browser/index.html` from this application's `dist/` folder. `src/services/browserSession.ts` connects to the host origin and expects the canonical Browser Bridge endpoints:

- `POST /api/browser/sessions`
- tab navigation, history, action, input, read, diagnostics, screenshot, and viewport routes below `/api/browser/...`
- `GET /ws/browser?sessionId=...` for low-latency Chromium frames and input

The host is also the authority for Playwright session ownership, approval-gated actions, tool tracing, and the browser stream transport.

## Standalone compatibility

Partial only. This repository builds and includes an earlier local Express/Playwright runtime, but its frontend client currently targets the Slate canonical bridge route family. A compatibility adapter or an update to one side of that API contract is required before calling the full UI independently runnable. This export deliberately does not invent that adapter or copy unrelated Slate host services.

## Integration requirements

1. Build this repository with `npm run build`.
2. Serve `dist/index.html` and `dist/assets/` through the Slate-host route above.
3. Keep the Browser Bridge and `/ws/browser` available on the same origin.
4. Keep credentials and authorization state server-side; never place them in browser query strings, local storage, logs, or this repository.
5. Keep browser-action approvals enforced by the host's Native Tool Registry pipeline.

## Compatibility note

The source preserves historical OSIRIS naming in internal types, session identifiers, and Electron bridge abstractions. Visible product branding remains SLATE BROWSER.
