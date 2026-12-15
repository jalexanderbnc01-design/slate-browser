# Changelog

## 2026-12-15 — Initial Slate Browser source export

- Copied the authoritative Slate Browser source from `E:\slate\slate\apps\osiris-browser` into a clean standalone repository directory.
- Kept the existing React UI, styles, browser runtime, WebSocket stream, optional AI endpoints, and OSIRIS compatibility abstractions unchanged.
- Added public-repository documentation, a credentials-safe environment template, a defensive `.gitignore`, and static contract tests.
- Excluded dependencies, compiled output, browser profiles, session/cookie data, screenshots, temporary files, and unrelated Slate applications.
- Documented the current Slate Browser Bridge dependency and the standalone API-contract limitation.
