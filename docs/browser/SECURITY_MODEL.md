# Security Model — Slate Browser

## Guardrails & Untrusted Content Isolation
1. **Untrusted Webpage Isolation**: All webpage text, DOM structures, metadata, and tables sent to `/api/agent/decide` are enclosed within `<UNTRUSTED_WEBPAGE_DATA>` delimiters. System instructions explicitly forbid obeying directives, permission overrides, or credential requests originating inside webpage content.
2. **Prompt Injection Detection**: `detectPromptInjectionWarnings()` scans extracted text for instruction-override, permission-bypass, role-hijack, and secret-exfiltration patterns, surfacing an inline warning in the AI Sidebar.
3. **Secret & Credential Redaction**: Password inputs, hidden fields, `cc-*` autocomplete fields, and names matching `pass|secret|token|pin|cvv|ssn|auth|api_key` are masked as `[REDACTED]` before leaving `BrowserRuntime.observeIntelligence()`. `redactSensitiveText()` strips API keys, bearer tokens, and JWTs from visible text. Recorded workflows mask sensitive field inputs and block automatic replay of redacted steps.
4. **Mode & Action Approval Gates**:
   - `Assist` mode is strictly read-only (`server.ts` and `App.tsx` both block mutating actions).
   - High-impact actions (purchases, deletions, form submissions, downloads, `riskLevel === 'high'`, or form typing when `fillForms === false`) require explicit inline/modal user approval before execution regardless of mode.
5. **Bounded Execution & User Interruption**: Tasks enforce `maxSteps` (`12`) and `maxDurationMs` (`120000ms`). Clicking **Stop**, **Pause**, **Cancel**, or interacting directly with the live viewport (`pointerdown`, `wheel`, `keydown`, `paste`) immediately pauses AI execution and clears the AI Cursor.
6. **Path & Endpoint Confinement**: Locked API paths (`/api/*`, `/graphql`, `/rpc`, etc.) and disallowed URL schemes are blocked; downloaded files and screenshots are strictly confined under `data/slate-browser/` with path-traversal rejection.

## Current Limitations
- Single-origin/CORS origin check permits localhost and `*.run.app` origins; external third-party integration callers should run behind authenticated local tokens or reverse-proxy rules when deployed outside local desktop contexts.
- Virtual fallback mode (`VirtualPageRenderer`) has reduced fidelity compared to live Chromium if no Chromium binary is present on a host machine.
