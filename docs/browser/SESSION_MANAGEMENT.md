# Session Management & Profile Isolation — Slate Browser

## Profiles Supported
- **Default Profile**: General browsing and research profile.
- **Personal Profile**: User-scoped session data.
- **Work Profile**: Isolated business records and authorization.
- **AI Automation Profile**: Sandboxed agent operations.

## Isolation Guarantees
- Cookies, LocalStorage, Cache, and IndexedDB are strictly partitioned per profile directory.
- Authorization cookies can be toggled via "Use stored site authorization" to prevent unauthorized cookie exfiltration during automated agent runs.
- Private browsing sessions do not persist history or cache to disk.
