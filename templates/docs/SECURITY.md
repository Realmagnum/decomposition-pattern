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

## 3. Network & Input Validation

- Validate request bodies/params at service boundary (return `400` on invalid input)
- Production SPA calls relative `/api/*` via nginx proxy (no hardcoded internal ports)
- Helmet + CORS configured on API Gateway
