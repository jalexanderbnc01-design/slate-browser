# Runtime Diagnostics — Slate Browser

## Live Diagnostics Fields
`PermissionsDrawer.tsx`, `AboutModal`, and `DeveloperPanel.tsx` display live telemetry sourced from `BrowserRuntime.getTabDiagnostics()`:

- **Engine**: Authoritative Playwright Core Chromium (`chrome-headless-shell` / Chromium) or explicit fallback status when virtual.
- **Rendering**: CDP Screencast Live (`image/jpeg` binary WebSocket frames) with viewport scaling & device zoom synchronization.
- **Profile Name & Path**: `slate-default` backed by persistent isolated user-data directory (`osiris.browser.profile`).
- **Isolation Status**: Persistent Isolated Context with site-per-process boundaries and cookie withholding unless authorized.
- **Process ID**: Live Chromium browser PID reported by runtime diagnostics.
- **Action Trace & Downloads**: Verified `ActionTraceEntry` audit log and confined `DownloadArtifact` file registry synced via `/api/slate/state`.
