# Playbook 08: Independent Verification, Policy Checking & Routines

**Agents:** `12-verifier`, `13-checker`, `14-routines-engineer`  
**Skill:** `/verify-product`

## 1. Independent Verification (`12-verifier`, fresh context)

Run after `tests.frontend === "passed"` (`fullstack` & `desktop`), after `deploy` when `surface` is `api-only` / `cli-worker`, or standalone via `/verify-product`:

1. **Deterministic & OpenSpec validation:**
   ```bash
   npm run validate:state
   npm run validate:arch
   npm run openspec:validate
   ```
2. **5 Conformance Passes:** Wiring, Emission, Threading, Dedup, Evidence (`Requirement → file:line → Test`).
3. **Contract & Edge-Case Verification:** check 401/403 auth or desktop IPC sandbox rules, 404/error handling, boundary inputs, and `DESIGN.md` loading/empty/error UI states (when `surface` is `fullstack` or `desktop`).
4. **Measurable Optimization Loop (max 3 iterations, skipping `null` targets):**
   - Measure `pageLoadMs` (< `state.targets.pageLoadMs`, `fullstack`), `apiP95Ms` (< `200`, HTTP surfaces), `consoleErrors` (`0`, `fullstack`).
   - Fix root causes and **problem classes** (add regression tests), not one-off symptoms.
   - If still failing after 3 iterations, escalate using `build-product/references/handoff.md`.
5. Record `verification.reviewMode` (`"independent"` in fresh subagent, `"self-only"` in `inline-role`), `verification.conformance`, and append `[VERIFY]` to `.project/board.md`.

## 2. Policy & Reasoning Checker (`13-checker`, Auto Mode)

Runs before auto-gates (`architecture`, `apiSpecs`) and before `phase = done`:
- Audits diffs, test integrity, and `.project/board.md` against `PRODUCT.md`, `DESIGN.md`, `SECURITY.md`.
- Blocks on: mock data in `frontend/`, cross-service DB FKs, SQL string interpolation, committed secrets, skipped/relaxed tests.
- Appends `[CHECK] PASS|FAIL findings=<N>` to `.project/board.md`.

## 3. Post-Delivery Routines (`14-routines-engineer`)

Recurring maintenance (scheduled or on-demand):
- Dead-code removal & spec-vs-code drift sync
- Fuzzing & edge-case test expansion
- CI/test latency optimization against `state.targets.ciDurationSec`
- Dependency security audit (`npm audit`) & `docs/architecture-map.html` refresh
