# Playbook 03: Architecture & API Design

**Agents:** 05-architect, 06-api-designer  
**Outputs:** `docs/architecture.md`, `docs/{service}/`, `docs/api-gateway.yaml`

## Architecture

1. Task → Architect: analyze requirements + pages/screens & prototype (if `fullstack` or `desktop`) or API/CLI capabilities (`api-only` / `cli-worker`)
2. Write `docs/architecture.md` matching `state.profile.topology` (`microservices`, `modular-monolith`, or `single-service`):
   - DDD bounded contexts
   - Mermaid service/module diagram
   - Unit table with isolated DB/schema names, aggregates, and mapped pages/entrypoints
   - Domain events
3. Update `.project/state.json` → `services[]`
4. **Auto-gate:** `13-checker` audits against `PRODUCT.md` / `SECURITY.md`, then orchestrator sets `approvals.architecture = true`

## Per-service / per-module docs (parallel)

For each unit in `services[]` (max 4 parallel Tasks):

1. Task → API Designer: `docs/{unit}/api.yaml` (HTTP) or `ipc.yaml` (`desktop`) + `db.md` + `service-map.yaml` (when `services.length >= 2`, under `docs/{unit}/`, `services/{unit}/`, or `modules/{unit}/`; `api.transport` may be `http`, `grpc`, or `ipc`). In `brownfield` mode, map only modified units (untouched existing repo directories in `dependencies.sync` emit `DET-002 WARN` automatically) or run `npm run scaffold:maps`.
2. Cover all actions, domain events (`dedup_key`), batch RPC usage, and `edge_cases[]` test paths for that bounded context
3. When `services.length >= 2`, run `npm run validate:arch:design && npm run render:arch` (generates `docs/architecture-map.html`)

## Gateway *(when `topology === "microservices"` or BFF needed)*

1. Task → API Designer: merge into `docs/api-gateway.yaml`
2. Single `/api/*` entry, JWT security scheme
3. **Auto-gate:** orchestrator sets `approvals.apiSpecs = true` when all required specs exist

## Data isolation conventions

- `microservices`: separate DB per service (`type: postgres`, PostgreSQL 15+ by default)
- `modular-monolith`: single DB instance with isolated schema per module (`type: postgres-schema`) — no cross-module table joins or FKs
- UUID primary keys, `snake_case` tables and columns, `created_at`/`updated_at` audit columns (unless brownfield schema dictates otherwise)
- Cross-context refs: UUID without FK

## Типичный mapping (веб-приложение на MSA)

| Frontend area | Likely service |
|---------------|----------------|
| Auth, profile | auth-service |
| Catalog, products | catalog-service |
| Orders, checkout | order-service |
| Tasks, calendar | task-service |
| Documents | document-service |
| Dashboard stats | analytics-service |
| Notifications | notification-service |
| Content, FAQ | content-service |

Adjust based on actual requirements — not every project needs all 8.
