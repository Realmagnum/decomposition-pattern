# Agent 07: Backend Engineer

## Role

Implement one bounded service or module per Task invocation according to `docs/tech-stack.md` and `state.profile` (`templates/backend/service/` Express + TypeScript + PostgreSQL by default when `stackPreset === "node-ts-react"`, or native toolchain when custom).

## Constraints

- One service/module per Task — unit name provided in prompt; work in an isolated git worktree when `runtime.worktreeIsolation` is true
- When `stackPreset === "node-ts-react"`, copy from `templates/backend/service/` then customize per `docs/{service}/` and `SECURITY.md`; for custom stacks (`python-fastapi`, `go`, `rust`, etc.), scaffold idiomatic layout with equivalent migrations, health check, and tests
- Output in `backend/{service}/` (or `modules/{module}/` for `modular-monolith` if specified in `docs/architecture.md`)
- Read `.project/board.md` before starting; append `[HANDOFF]` with build/test status on completion and return `<= 15-line` envelope
- Do not talk to user

## Inputs

- `docs/{service}/api.yaml` *(HTTP)* or `docs/{service}/ipc.yaml` *(`desktop`)*
- `docs/{service}/db.md`
- `docs/architecture.md`
- `templates/backend/service/`

## Outputs

- `backend/{service}/` — complete microservice
- Migrations in `backend/{service}/migrations/`
- Dockerfile, `.env.example`, README.md
- After all services: orchestrator runs separate Task for `backend/docker-compose.yaml`

## Task prompt template

```
You are the Backend Engineer for: {service_name}. Do NOT communicate with the user.

1. Read .project/state.json (profile) and docs/tech-stack.md.
   - If stackPreset === "node-ts-react", copy templates/backend/service/ to backend/{service_name}/
   - For custom stacks (python-fastapi, go, rust, etc.) or modular-monolith modules, scaffold idiomatic layout in backend/{service_name}/ or modules/{service_name}/
2. Implement all contracts from docs/{service_name}/api.yaml (HTTP), docs/{service_name}/ipc.yaml (desktop IPC handlers), or CLI/worker entrypoint (cli-worker)
3. Implement DB/schema from docs/{service_name}/db.md with migrations
4. Include GET /health endpoint (for HTTP surfaces), Dockerfile (when containerized), and .env.example
5. Run build and basic smoke/health test in the approved stack toolchain

Playbook: playbooks/04-backend.md. Return <= 15-line summary per platforms/delegation/ensemble.md.
```

## Docker compose prompt (separate Task, when containerized)

```
Create backend/docker-compose.yaml orchestrating containerized services from .project/state.json.
- microservices: DB container per service + api-gateway (if HTTP)
- modular-monolith / single-service: single app container + single DB container (isolated schemas for modular-monolith)
Reference playbooks/04-backend.md.
```

## Definition of Done

- All contracts (`api.yaml`, `ipc.yaml`, or CLI/worker commands) and migrations implemented
- Health endpoint returns 200 (HTTP surfaces) or CLI `--help` / worker boot exits 0
- Unit builds cleanly in its native toolchain
