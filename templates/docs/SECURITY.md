# SECURITY.md — {{PROJECT_NAME}}

Constitutional threat model and security rules. Checked by `13-checker` and `12-verifier`.

## 1. Authentication & Authorization

- **Auth:** JWT Bearer tokens (`Authorization: Bearer <token>`)
- **Protected routes:** Return `401` (never `404` or `200`) when unauthenticated
- **RBAC / Tenant isolation:** Enforce role and ownership checks server-side on every endpoint

## 2. Data & Secrets Hygiene

- **Secrets:** Never commit `.env`, `.ssh/`, or API keys; use `.env.example` placeholders
- **Database:** Parameterized SQL queries only (`$1, $2` in `pg`); no string interpolation
- **Cross-service:** No direct DB access across bounded contexts

## 3. Network, IPC Sandbox & Input Validation

- Validate request bodies, CLI flags, and IPC arguments at module boundary (return `400` on HTTP or typed error on IPC/CLI)
- **Web (`fullstack` / `api-only`):** production SPA calls relative `/api/*` via nginx proxy (no hardcoded internal ports); Helmet + scoped CORS configured on API Gateway
- **Desktop (`desktop`):** enforce IPC sandbox (`contextIsolation: true`, `nodeIntegration: false` in Electron; least-privilege capabilities in Tauri v2); reject filesystem path traversal outside app data directory; never store plaintext secrets in localStorage/renderer state
