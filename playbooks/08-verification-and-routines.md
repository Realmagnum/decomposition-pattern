# Playbook 08: Independent Verification, Policy Checking & Routines

**Agents:** `12-verifier`, `13-checker`, `14-routines-engineer`  
**Skill:** `/verify-product`

## 1. Independent Verification (`12-verifier`, fresh context)

Run after `tests.frontend === "passed"` (or standalone via `/verify-product`):

1. **OpenSpec strict validation:**
   ```bash
   npm run openspec:validate
   ```
   (runs `openspec validate --strict --report findings`)
2. **Contract & Edge-Case Verification:** check 401/403 auth, 404 handling, boundary inputs, and `DESIGN.md` loading/empty/error UI states.
3. **Measurable Optimization Loop (max 3 iterations):**
   - Measure `pageLoadMs` (< `state.targets.pageLoadMs`, default `500`), `apiP95Ms` (< `200`), `consoleErrors` (`0`).
   - Fix root causes and **problem classes** (add regression tests), not one-off symptoms.
4. Append `[VERIFY]` entry to `.project/board.md` and set `state.verification.status = "passed"`.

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
