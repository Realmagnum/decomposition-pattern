# Orchestrator Playbook — State Machine

## Initial state

Copy `.project/state.json.example` → `.project/state.json` (schema: `templates/project-state.schema.json`), preserving `profile`, `openspec`, `principles`, `targets`, and `verification` (`reviewMode`, `conformance`).

Create `.project/runtime.json` during bootstrap — see [bootstrap.md](bootstrap.md), and `.project/board.md` from `.project/board.md.example`.

## Adaptive Project Profile (`state.profile`)

Lock `state.profile` during `discovery` / `tech_stack` so the state machine adapts to project scope without dead boilerplate:

| Field | Values (first = default) | Routing effect |
|-------|--------------------------|----------------|
| `mode` | `greenfield` \| `brownfield` | `brownfield` audits existing code/contracts first (see `playbooks/09-investigate-feature.md`), skips greenfield `pages`/`prototype` unless re-prototyping UI, confirms existing deploy config at `batch_approvals`, and applies incremental OpenSpec deltas instead of overwriting from blank `templates/`. |
| `topology` | `microservices` \| `modular-monolith` \| `single-service` | `microservices` (`>= 2` services): DB-per-service + `service-map.yaml` + `gateway`. `modular-monolith` (`>= 2` modules in 1 deployable unit): isolated DB schema per module + `service-map.yaml` (`validate:arch`), skips `gateway` unless BFF needed. `single-service` (`1` service): skips `gateway` and multi-service `service-map.yaml`. |
| `surface` | `fullstack` \| `desktop` \| `api-only` \| `cli-worker` | `fullstack`: full Web UI + HTTP API + Playwright E2E. `desktop`: cross-platform Desktop GUI (`Tauri v2`, `Electron`, `Wails`, `Flutter`, `Qt`, `Iced`) — uses `pages-spec.md` screens, IPC contracts (`transport: ipc`), sets `targets.apiP95Ms = null`, skips HTTP `gateway` & `baseUrl`, builds native bundles + `--smoke-test` + cross-OS CI matrix (`macos`/`linux`/`windows`), requires UI/IPC `tests.frontend = "passed"`. `api-only`: skips UI phases (`tests.frontend = "na"`, `targets.pageLoadMs = null`, `targets.consoleErrors = null`), smokes HTTP `baseUrl` when deployed (`deployTarget != null`) or allows `baseUrl: null` for in-process verification (`deployTarget: null`). `cli-worker`: skips UI + `gateway` + `baseUrl` (`tests.frontend = "na"`, `targets.pageLoadMs = null`, `targets.apiP95Ms = null`, `targets.consoleErrors = null`). |
| `stackPreset` | `node-ts-react` \| `<custom>` | `node-ts-react` copies `templates/`. Custom stacks approved in `docs/tech-stack.md` (`tauri-rust-react`, `electron-ts`, `flutter`, `qt-cpp`, `python-fastapi`, `go`, `rust`, `nextjs`) use native build/test tools while keeping schema, migrations, health/smoke, `service-map.yaml`, and 5 Conformance Pass invariants. |

## Phase transitions

Each row describes the work executed **while `state.phase === Phase`**, the exit gate, and the `Next` phase written to `state.phase`:

| Phase (`state.phase`) | Action executed in this phase | Exit Gate | Next |
|-----------------------|-------------------------------|-----------|------|
| `bootstrap` | Detect platform → `runtime.json`, `board.md`; `npm run openspec -- init`; set `projectName` | `projectName` set | `discovery` |
| `discovery` | Delegate `01-system-analyst` (map existing repo first if `mode=brownfield`) | user approves `requirements.md` (`approvals.requirements = true`) | `tech_stack` |
| `tech_stack` | Delegate `02-tech-advisor` → lock `state.profile` | user approves `tech-stack.md` (`approvals.techStack = true`) | `pages` (if (`fullstack` or `desktop`) & `greenfield`), else `batch_approvals` |
| `pages` | *(fullstack/desktop + greenfield)* Delegate `01-system-analyst` (pages/screens) → `docs/pages-spec.md` | user approves `pages-spec.md` (`approvals.pages = true`) | `prototype` (if `fullstack` or Webview `desktop`), else `batch_approvals` |
| `prototype` | *(fullstack or Webview desktop)* Delegate `03-prototype-designer`; Orchestrator starts `npm run dev`, messages user | dev server + styled UI renders | `prototype_review` |
| `prototype_review` | *(fullstack or Webview desktop)* Delegate `04-prototype-reviewer` feedback loop | user approves (`approvals.prototype = true`) OR max 5 iterations | `batch_approvals` |
| `batch_approvals` | Ask batch deploy/packaging/infra questions → `.project/deploy.json` | answers recorded (`approvals.batchApprovals = true`) | `architecture` |
| `architecture` | Delegate `05-architect` → `docs/architecture.md` + `state.services[]` | **auto:** `docs/architecture.md` + `13-checker` → `approvals.architecture = true` | `api_design` |
| `api_design` | Delegate `06-api-designer` × N → `api.yaml` (HTTP) or `ipc.yaml` (`desktop`), `db.md`, `service-map.yaml` | **auto:** `validate:arch:design` + `render:arch` (when `services >= 2`) + `13-checker` (sets `approvals.apiSpecs = true` if skipping `gateway`) | `gateway` (if `surface` in `fullstack\|api-only` & (`topology=microservices` or BFF needed)), else `backend` |
| `gateway` | *(HTTP MSA or BFF)* Delegate `06-api-designer` (gateway) → `docs/api-gateway.yaml` | **auto:** `docs/api-gateway.yaml` + `13-checker` → `approvals.apiSpecs = true` | `backend` |
| `backend` | **Parallel:** `07-backend-engineer` × N (+ `10-frontend-engineer` phase A if `fullstack` or `desktop`), then `docker-compose.yaml` (if containerized) | all units build cleanly | `backend_tests` |
| `backend_tests` | Delegate `08-backend-test-engineer` × N | `tests.backend = "passed"` & `npm run validate:arch` exit 0 | `frontend` (if `fullstack` or `desktop`), else `deploy` |
| `frontend` | *(fullstack or desktop)* Delegate `10-frontend-engineer` (phase B live HTTP API or IPC bridge integration) | UI works with live API / IPC (no `mock.ts` imports) | `deploy` |
| `deploy` | Delegate `09-devops-engineer` → deploy/build bundle, run HTTP or `--smoke-test` check, write `docs/deploy-log.md` | smoke exit 0 (`baseUrl` set for `fullstack`/`api-only`) | `frontend_tests` (if `fullstack` or `desktop`), else set `tests.frontend = "na"` → `verification` |
| `frontend_tests` | *(fullstack or desktop)* Delegate `11-frontend-test-engineer` → Playwright E2E vs `baseUrl` (`fullstack`) or UI + IPC suite (`desktop`) | `tests.frontend = "passed"` (& `e2eLastRun` for `fullstack`) | `verification` |
| `verification` | Delegate `12-verifier` (fresh context) + `13-checker` + `npm run validate:state` | `verification.status = "passed"`, `checkerStatus = "passed"`, `validate:state` exit 0 | `routines` (optional) or `done` |
| `routines` | *(optional)* Delegate `14-routines-engineer` | all tests + `npm run validate:state` exit 0 | `done` |
| `done` | Notify user with URL/CLI + metrics; `/openspec-archive-change` | `npm run validate:state` exit 0 | — |

**Delegate** = follow `.project/runtime.json` → `delegation` mode in `platforms/delegation/`.

### Auto-gates (no user prompt)

After subagent DoD is met, orchestrator sets approval and advances **without asking the user**:

- `architecture` → `approvals.architecture = true`
- `api_design` → `approvals.apiSpecs = true`

### User-gates (explicit approval required)

- Always required: `requirements`, `techStack`, `batchApprovals`
- Required when `profile.mode === "greenfield"` and `profile.surface` is `"fullstack"` or `"desktop"`: `pages` (`prototype` is also required for `fullstack` and used for Webview `desktop`, optional for native Qt/Flutter toolkits)

## Batch approvals (after prototype / tech_stack)

Ask user in ONE message:

1. Deploy / packaging target:
   - Web/API (`fullstack`, `api-only`): local or remote SSH server? (If remote: SSH key filename for `.ssh/`, host, user, app path, domain)
   - Desktop (`desktop`): target OS list (`macos`, `linux`, `windows`), shell/toolkit (`tauri`, `electron`, `wails`, `flutter`, `qt`), code signing needed?
2. Need message broker (RabbitMQ/Kafka), local SQLite, or S3-compatible storage?
3. CI preference (GitHub Actions cross-OS matrix / standard CI / none)?

Write answers to `.project/deploy.json`:

```json
{
  "target": "local",
  "ssh": { "key": ".ssh/id_rsa", "host": "", "user": "", "appPath": "" },
  "desktop": { "targets": ["macos", "linux", "windows"], "shell": null, "signing": false },
  "infra": { "messageBroker": false, "objectStorage": false },
  "ci": "none",
  "domain": null
}
```

Set `approvals.batchApprovals = true`.

## Prototype gate (user review)

After agent 03 completes:

1. `cd prototype && npm install` (root `npm install` does **not** install prototype deps)
2. Start dev server: `npm run dev` in background — **do not** gate on `npm run build` alone
3. Tell user full launch block (see `playbooks/02-prototype.md` template):
   - `cd prototype && npm install && npm run dev`
   - Open Vite URL from stdout (usually `http://localhost:5173`)
   - **Warn:** no Live Preview / no opening `index.html` directly — Tailwind requires Vite
4. Wait for user approval of **styled** prototype

## Parallel agent limits

When `runtime.parallelAgents` is true (Cursor, Claude Code, Antigravity, Devin Desktop, Codex, …):

- API design: max 4 concurrent
- **After gateway:** backend implementation + frontend scaffold (phase A) — max 4 concurrent total
- Backend tests: max 4 concurrent

Otherwise run agents **sequentially** (inline-role).

## Test fix loop

When `tests.backend === "failed"` or subagent reports failures:

1. Increment `testFixIterations.backend`
2. If <= 3: re-delegate 08-backend-test-engineer with failure log
3. If > 3: ask user how to proceed

Same for `testFixIterations.frontend` with 11-frontend-test-engineer.

**Never set `tests.frontend = "passed"`** unless:
- `fullstack`: Playwright exited 0 against `state.baseUrl` (full URL including port, recorded in `e2eLastRun`), or
- `desktop`: the UI + IPC / native desktop test suite exited 0 covering all screens in `docs/pages-spec.md`.

## OpenSpec v2 integration

Use `runtime.skillInvocation` (`/openspec`, `$openspec` in Codex, `/skill:openspec` in Kimi):

| Phase | OpenSpec v2 action |
|-------|--------------------|
| discovery | `/openspec-propose` → proposal + specs + `PRODUCT.md`/`DESIGN.md`/`SECURITY.md` |
| architecture | Update `design.md` in active change |
| backend | `/openspec-apply-change` + `openspec instructions apply --json` (isolated worktrees + `checkout: dedicated`) |
| verification | `/openspec-verify-change` + `npm run openspec:validate` (`--strict --report findings`) |
| done | `/openspec-archive-change` |

Fallback: write to `docs/requirements.md`, `docs/tasks.md` without OpenSpec CLI.

## Completion checklist

- [ ] `npm run validate:state` and `npm run validate:arch` (when `services.length >= 2`) exit 0
- [ ] All deployed services/containers healthy, or native desktop/CLI binary passes `--smoke-test` (`exit 0`)
- [ ] HTTP surfaces (`fullstack`, `api-only`): API smoke via `$baseUrl` (401 without token, not 404)
- [ ] `fullstack`: Frontend loads authenticated routes & Playwright e2e passed all routes from `pages-spec.md` against `state.baseUrl`
- [ ] `desktop`: UI + IPC contract test suite passed (`tests.frontend === "passed"`) and cross-OS build config verified
- [ ] Backend/core module tests passed across all units (`tests.backend === "passed"`)
- [ ] `docs/deploy-log.md` written with smoke + test results
- [ ] User receives final URL (or desktop binary / CLI usage) and run instructions
