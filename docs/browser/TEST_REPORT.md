# Test Report — Slate Browser

## Verified Test Suites & Runtime Checks
- **TypeScript & Vite Build**: `npm run build` (`compile_applet`) and `npx tsc --noEmit` (`lint_applet`) — **Passed (0 errors)**.
- **Bridge Export Contract**: `npm test` (`tests/export-contract.test.mjs`) — **2 / 2 tests passed**.
- **Real Chromium Intelligent Operator Verification**: `npx tsx scripts/verify-operator.ts` against `/test-site`, `/test-site/research`, `/test-site/injection`, and `/test-site/sample-report.csv` — **Passed (`virtualMode: false`)**:
  - Verified live Playwright Chromium launch (`chrome-headless-shell`), navigation, and DOM bounding extraction.
  - Verified `PageIntelligence` extraction (headings, tables, forms, links) and secret masking (`redactedFields: 1`, raw password absent from intelligence output).
  - Verified real Chromium actions (`type`, `select`, `click`, `wait`, `scroll`, `extract_table`, `take_screenshot`, `download`, `open_tab`, `close_tab`) with post-action `verification.verified === true`.
  - Verified `sample-report.csv` download persistence, `extract_table` (`3` rows), `OperatorStore` artifact/task/trace persistence, workflow validation (`workflowValidated: true`), `SlateIntegrationRegistry` capability invocations, and prompt-injection guardrail detection (`3` warnings on `/test-site/injection`).
