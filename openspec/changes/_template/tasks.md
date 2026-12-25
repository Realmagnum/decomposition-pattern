# Tasks — {{CHANGE_NAME}}

Every task must state its observable verification criteria (command, test, or artifact).

## Phase: Discovery & Principles
- [ ] Write `PRODUCT.md`, `DESIGN.md`, `SECURITY.md` — verify files exist and cover invariants/threats
- [ ] Write `docs/requirements.md` and `docs/pages-spec.md` — verify user approval in `.project/state.json`

## Phase: Prototype
- [ ] Create `prototype/` — verify `npm run dev` renders styled Tailwind v4 UI with 0 console errors
- [ ] User approval — verify `approvals.prototype = true`

## Phase: Architecture & Contracts
- [ ] Write `docs/architecture.md` and `docs/architecture-map.html` — verify `13-checker` auto-gate pass
- [ ] Write `docs/{service}/api.yaml`, `db.md`, and `docs/api-gateway.yaml` — verify `approvals.apiSpecs = true`

## Phase: Backend & Frontend Scaffold (Parallel / Isolated Worktrees)
- [ ] Implement services in `backend/{service}/` — verify `npm run build && npm test` per service
- [ ] Create `backend/docker-compose.yaml` — verify `docker compose config` exits 0
- [ ] Backend tests green — verify `tests.backend = "passed"`

## Phase: Integration, Deploy & Verification
- [ ] Integrate `frontend/` with live `/api/*` — verify auth + routes work without mocks
- [ ] Deploy & API smoke — verify `$baseUrl/health` 200 and `$baseUrl/api/*` != 404
- [ ] Frontend e2e — verify `PLAYWRIGHT_BASE_URL=$baseUrl npm run test:e2e` exits 0
- [ ] Independent Verification (`12-verifier` + `13-checker`) — verify `openspec validate --strict --report findings` exits 0
