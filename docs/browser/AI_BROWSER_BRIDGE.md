# AI-to-Chromium Bridge — Slate Browser

## Authoritative Integration & Operator API
Slate Browser connects Slate AI, internal Slate modules (`Slate Notes`, `Slate Evidence`, `Slate File Browser`, `Flow Deck`, `Slate Regimen`, `Automation Manager`, `OpenClaw`), and authorized external apps to a real Playwright Chromium instance through a single unified bridge.

### Supported Browser Capabilities
- `browser.state` (`GET /api/browser/state`): Active tabs, connection status, viewport dimensions, and Chromium diagnostics.
- `browser.intelligence` (`GET /api/browser/tabs/:tabId/intelligence`): Structured `PageIntelligence` including title, URL, metadata, visible text, selected text, headings, links, tables, forms (with sensitive field redaction), buttons, images, accessibility landmarks, DOM tree, and prompt-injection warnings.
- `browser.action.verified` (`POST /api/browser/tabs/:tabId/action` & `POST /api/slate/invoke`): Verified execution of `goto`, `click`, `type`, `select`, `scroll`, `wait`, `back`, `forward`, `reload`, `open_tab`, `switch_tab`, `close_tab`, `read_page`, `take_screenshot`, `extract_data`, `extract_table`, `extract_similar`, and `download`. Every action returns an `ActionVerificationResult` checked against live post-action browser state.
- `browser.workflows` (`GET/POST/DELETE /api/slate/workflows`, `POST /api/slate/workflows/:id/validate`, `POST /api/slate/workflows/:id/replay`): Server-backed reusable recorded workflows with validation and approval gates.
- `browser.research` (`GET/POST/DELETE /api/slate/research`): Sourced excerpts, tables, screenshots, downloads, metadata, and notes with automatic citations.
- `browser.downloads` (`GET /api/slate/downloads`, `GET /api/slate/downloads/:filename`): Files captured by Chromium inside the confined `data/slate-browser/downloads/` directory.
- `browser.traces` (`GET/POST/DELETE /api/slate/traces`): Audited `ActionTraceEntry` records linking `actionId`, `taskId`, `tabId`, target element, approval state, and verification result.

### WebSocket Telemetry (`/ws/browser`)
- Binary CDP frames (`browser.frame`)
- Canonical tab/session updates (`browser.state`, `browser.dom`)
- Live recording events (`browser.recording`)
- Persisted operator state sync (`operator.sync`)
