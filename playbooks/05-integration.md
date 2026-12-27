# Playbook 05: Frontend Integration

**Agent:** 10-frontend-engineer  
**Output:** `frontend/`

## Scaffold (phase A — parallel with backend/core, `fullstack` & `desktop`)

Run **after `gateway`** (or after `api_design` for `desktop`, `single-service`, or `modular-monolith` without gateway), in parallel with backend/core implementation:

1. Copy `prototype/` → `frontend/` *(or scaffold native UI views for non-web `desktop` toolkits like Flutter/Qt/Iced, or update in-place for `brownfield`)*
2. Add transport layer:
   - **`fullstack` (HTTP):** `src/api/client.ts` — fetch + JWT header, **`BASE_URL = '/api'`** (relative); `src/api/types.ts` from `docs/api-gateway.yaml` (or `docs/{service}/api.yaml`)
   - **`desktop` (IPC):** `src/ipc/client.ts` — typed wrapper over Tauri `invoke` / Electron `contextBridge` `ipcRenderer.invoke` (or native view-model bindings) matching `docs/{unit}/ipc.yaml`; mock fallback OK in phase A
   - Per-page: structure for API calls; mock data OK until backend is up
3. Auth pages: `/login`, `/register` if required
4. Protected routes: redirect to `/login` without token
5. Vite proxy in `vite.config.ts` (local dev — point to `:8080` gateway or direct backend port):

```ts
server: {
  proxy: { '/api': 'http://localhost:8080' }
}
```

## Integration (phase B — after backend/core tests green)

1. Replace all `mock.ts` imports with live calls:
   - **`fullstack`:** backend running (`docker compose up`), `cd frontend && npm install && npm run dev`, verify register → login → all routes load via `/api/*` (no mock)
   - **`desktop`:** wire views to real IPC handlers (`invoke` / `ipcRenderer.invoke` / native bindings) per `docs/{unit}/ipc.yaml`; verify sandbox isolation (`contextIsolation: true`, no `nodeIntegration: true`, scoped Tauri capabilities) and error states

### Production client rules

- Use **relative** `/api` — browser requests `{baseUrl}/api/*` (e.g. `http://host:8880/api/auth/me`)
- Do **not** set `VITE_API_URL=http://host:8080` unless cross-origin is explicitly required
- Nginx in frontend container proxies `/api/` → `api-gateway:8080` (or directly to the single backend/monolith container when no gateway; see `templates/frontend/nginx.conf`)

## Route → API table (document in frontend/README.md)

Example for an MSA web application:

| Route | API |
|-------|-----|
| `/` | GET /orders/summary, /statistics/overview |
| `/catalog` | GET /products |
| `/orders` | GET /orders |

## Quality checklist (phase B)

- [ ] JWT stored and sent on requests
- [ ] 401 redirects to login
- [ ] All pages-spec routes functional
- [ ] Error states handled (empty list, API error message)
- [ ] Production build uses relative `/api`, not absolute gateway port on host
