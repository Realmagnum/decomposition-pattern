# Playbook 04: Backend Implementation & Tests

**Agents:** 07-backend-engineer, 08-backend-test-engineer, 10-frontend-engineer (phase A, parallel)  
**Output:** `backend/`, `frontend/` scaffold

## Implementation (parallel with frontend scaffold when `surface === "fullstack"`)

After API specs (and `docs/api-gateway.yaml` when `gateway` phase applies) exist, launch **in parallel** (max `runtime.maxParallelAgents`, using isolated git worktrees + OpenSpec `checkout: dedicated` stores when supported):

- **07-backend-engineer** × N — one Task per service/module in `services[]`
- **10-frontend-engineer phase A** *(only when `profile.surface === "fullstack"`)* — copy prototype, API client, pages (mock OK)

For each backend service/module:

1. Copy `templates/backend/service/` → `backend/{service}/` *(when `stackPreset === "node-ts-react"`, or scaffold idiomatic project in `backend/` / `modules/` per `docs/tech-stack.md`)*
2. Implement per `docs/{service}/api.yaml` (or CLI/worker contract) and `db.md`
3. Database/schema migrations in `migrations/`
4. Dockerfile *(when containerized)*, `.env.example`, README

## Docker Compose *(when containerized)*

After all units (sequential Task if not in same parallel batch):

1. Task → Backend Engineer: `backend/docker-compose.yaml`
2. `microservices`: one PostgreSQL container per service + `api-gateway` (if HTTP); `modular-monolith` / `single-service`: single app container + single DB container (with isolated schemas per module in `modular-monolith`)
4. Shared network, health checks
5. **Production:** publish only frontend nginx (SPA + `/api/` proxy). Gateway host port `8080:8080` is **optional** (`profiles: [debug]`) — API for browser goes through `$baseUrl/api/*`, not host `:8080`

## Backend tests

For each service (parallel, max 4):

1. Task → Backend Test Engineer
2. Vitest + supertest + pg-mem
3. Test every endpoint from api.yaml
4. Fix loop: max 3 iterations

```bash
cd backend/{service} && npm test
```

## Verify locally

```bash
cd backend && docker compose up -d --build
curl http://localhost:8080/health
curl http://localhost:8080/api/... # sample endpoints (gateway prefix /api/)
```

Update `state.tests.backend = "passed"` when all green.

Then delegate **10-frontend-engineer phase B** for live API integration.

## Reference

`templates/backend/service/` — Express skeleton, migrations, vitest setup
