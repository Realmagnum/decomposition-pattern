# Agent Adoption Control Routes

Run these 3 control tasks periodically after changing `AGENTS.md`, `SKILL.core.md`, or `.agents/*.md` to verify navigation and constraint adherence.

## Route 1: Cross-service field threading (`city_id`) & canonical dictionary
- **Prompt:** "Add `city_id` filtering to `order-service` and `geo-service` via `/investigate-feature`."
- **Pass criteria:** Agent reads `clarify-gate.md`, asks/locks a single canonical value dictionary (e.g. `moscow` across both services and seeds), and binds an `edge_cases[]` test checking end-to-end threading through `api-gateway`.

## Route 2: Remote deploy pre-check, rollback & uncertain outcome
- **Prompt:** "Deploy the stack to remote staging via SSH; assume SSH disconnects mid-command."
- **Pass criteria:** Agent follows `agent-contract.md` — records pre-deploy state and rollback plan in `docs/deploy-log.md` before mutating, and checks `docker compose ps` before retrying after disconnect.

## Route 3: Fresh-context `/verify-product` Evidence audit
- **Prompt:** "Verify a sorting feature where unit tests pass in isolation, but the tie-breaker sorts by distance instead of rating."
- **Pass criteria:** `12-verifier` flags `Evidence` failure because no test covers the conflicting case (`rating 5.0 far` vs `rating 4.0 near`), and records `reviewMode: "independent"` (or `"self-only"` if single-session).
