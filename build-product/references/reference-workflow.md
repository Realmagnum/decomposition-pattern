# Reference Workflow

Adaptive pipeline for `/build-product`: from requirements and constitutional invariants (`PRODUCT.md`, `DESIGN.md`, `SECURITY.md`) to verified delivery across `fullstack`, `desktop`, `api-only`, and `cli-worker` profiles.

## Sequence

1. **Bootstrap & Discovery** — platform setup, `PRODUCT.md` / `DESIGN.md` / `SECURITY.md`, `docs/requirements.md` (+ brownfield repo audit if `mode=brownfield`)
2. **Tech stack & Profile** — `docs/tech-stack.md`, lock `state.profile` (`mode`, `topology`, `surface`, `stackPreset`)
3. **Pages & UI Prototype** *(greenfield `fullstack` / Webview `desktop`)* — `docs/pages-spec.md`, clickable `prototype/`, feedback loop
4. **Batch approvals** — deploy / desktop packaging / infra / CI choices in `.project/deploy.json`
5. **Architecture** — DDD bounded contexts in `docs/architecture.md` + `state.services[]` + `13-checker` auto-gate
6. **Per-unit contracts & Gateway** — `api.yaml` (HTTP) or `ipc.yaml` (`desktop`), `db.md`, `service-map.yaml`, `validate:arch:design` + `render:arch`, then `docs/api-gateway.yaml` (when HTTP MSA/BFF)
7. **Parallel implementation** — backend/core units (`07-backend-engineer`) + frontend scaffold phase A (`10-frontend-engineer`) in isolated git worktrees
8. **Backend tests & Frontend integration** — unit/contract/`edge_cases[]` tests + `validate:arch`, then live HTTP API / IPC bridge wiring (phase B)
9. **Deploy / Bundle & UI tests** — container deploy + HTTP smoke (`baseUrl`) or desktop native bundle + `--smoke-test`, then Playwright E2E / desktop UI+IPC tests
10. **Independent Verification & Routines** — fresh-context `12-verifier` (5 Conformance Passes + SLOs) + `13-checker` + `validate:state`, optional `14-routines-engineer`, OpenSpec archive

See [orchestrator-playbook.md](../orchestrator-playbook.md) for the full 18-phase state machine.

## Mapping to agents

| Pipeline step | Agent |
|---------------|-------|
| Orchestration & gates | `00-orchestrator` |
| Discovery, principles, pages-spec | `01-system-analyst` |
| Stack & profile recommendation | `02-tech-advisor` |
| UI prototype & review iterations | `03-prototype-designer`, `04-prototype-reviewer` |
| Bounded-context architecture | `05-architect` |
| API / IPC / DB / `service-map.yaml` & Gateway | `06-api-designer` |
| Parallel services / core modules | `07-backend-engineer` |
| Backend / module & `edge_cases[]` tests | `08-backend-test-engineer` |
| Deploy, desktop packaging & smoke | `09-devops-engineer` |
| Frontend scaffold (A) & live integration (B) | `10-frontend-engineer` |
| Web E2E / Desktop UI+IPC tests | `11-frontend-test-engineer` |
| Independent 5-pass verification & SLOs | `12-verifier` |
| Policy & reasoning audit (Auto Mode) | `13-checker` |
| Post-delivery maintenance & fuzzing | `14-routines-engineer` |
