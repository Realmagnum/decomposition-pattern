# Tasks — {{CHANGE_NAME}}

Every task must state its observable verification criteria (command, test, or artifact).

## Phase: Discovery & Principles
- [ ] Write `PRODUCT.md`, `SECURITY.md` (and `DESIGN.md` when `surface=fullstack`) — verify files exist and cover invariants/threats
- [ ] Write `docs/requirements.md` (and `docs/pages-spec.md` when `surface=fullstack`), lock `state.profile` — verify user approval in `.project/state.json`

## Phase: Prototype *(fullstack + greenfield only)*
- [ ] Create `prototype/` — verify `npm run dev` renders styled Tailwind v4 UI with 0 console errors
- [ ] User approval — verify `approvals.prototype = true`

## Phase: Architecture & Contracts
- [ ] Write `docs/architecture.md` — verify `13-checker` auto-gate pass
- [ ] Write `docs/{unit}/api.yaml` (HTTP), `db.md`, `service-map.yaml` (when `services >= 2`), and `docs/api-gateway.yaml` (when multi-service HTTP / BFF) — verify `npm run validate:arch:design && npm run render:arch` exit 0 and `approvals.apiSpecs = true`

## Phase: Backend & Frontend Scaffold (Parallel / Isolated Worktrees)
- [ ] Implement units in `backend/{unit}/` or `modules/{unit}/` — verify build + unit test in chosen stack
- [ ] Create `backend/docker-compose.yaml` (when containerized) — verify `docker compose config` exits 0
- [ ] Backend & `edge_cases[]` tests green — verify `tests.backend = "passed"` and `npm run validate:arch` exits 0

## Phase: Integration, Deploy & Verification
- [ ] *(fullstack only)* Integrate `frontend/` with live `/api/*` — verify auth + routes work without mocks
- [ ] Deploy & smoke — verify `$baseUrl/health` 200 and `$baseUrl/api/*` != 404 (HTTP surfaces) or CLI/worker smoke exit 0
- [ ] *(fullstack only)* Frontend e2e — verify `PLAYWRIGHT_BASE_URL=$baseUrl npm run test:e2e` exits 0 (else `tests.frontend = "na"`)
- [ ] Independent Verification (`12-verifier` + `13-checker`) — verify `npm run validate:state` and `openspec validate --strict --report findings` exit 0
