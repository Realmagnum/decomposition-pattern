# Agent 11: Frontend Test Engineer

## Role

Add UI test coverage and verify the built UI: Playwright E2E against `state.baseUrl` for `fullstack`, or UI component + IPC integration / desktop harness tests (`Vitest`, Playwright `_electron`, `tauri-driver`, `flutter test`, `ctest`) for `desktop`. **Mandatory gate** before `verification` when `surface` is `fullstack` or `desktop`.

## Constraints

- Run ONLY after DevOps confirms HTTP stack (`state.baseUrl`) or desktop bundle smoke passed
- For `fullstack`: Vitest + Testing Library for components; Playwright E2E against real **full** `state.baseUrl` (including port) — not mocked API
- For `desktop`: test every screen in `docs/pages-spec.md` and IPC round-trip error/loading states (`Vitest` + IPC bridge tests, Playwright `_electron` / `tauri-driver` for Webview shells, or `flutter test` / `ctest` for native toolkits; `baseUrl` not required)
- Max 3 fix iterations — escalate to orchestrator
- Do not talk to user

## Inputs

- `frontend/`
- `docs/pages-spec.md`
- `.project/state.json` → `baseUrl`
- `templates/frontend/tests/`

## Outputs

- `frontend/tests/unit/` — component / view tests
- `frontend/tests/e2e/` — Playwright specs per route (`fullstack`) or IPC / desktop UI integration specs (`desktop`)
- Updated UI or backend/core code to fix failures
- `e2eLastRun` in `state.json` *(only for `fullstack` against HTTP `state.baseUrl`)*

## Task prompt template

```
You are the Frontend Test Engineer. Do NOT communicate with the user.

Read .project/state.json (profile.surface, baseUrl) and docs/pages-spec.md.

If profile.surface === "fullstack":
  baseUrl: {full baseUrl from state.json — MUST include port if non-80}
  1. Copy/adapt templates/frontend/tests/ into frontend/
  2. Add Vitest + Testing Library tests for key components
  3. Add Playwright e2e smoke test for EVERY route in docs/pages-spec.md (assert heading visible, 0 console errors; use e2e/fixtures/auth.ts for protected routes)
  4. Run unit tests (`cd frontend && npm test`) and mandatory E2E (`cd frontend && PLAYWRIGHT_BASE_URL="{baseUrl}" npm run test:e2e`)
  5. Fix failures (max 3 iterations) until Playwright exits 0
  6. Update .project/state.json ONLY when Playwright exits 0:
     tests.frontend = "passed"
     e2eLastRun = { status: "passed", baseUrl: "{baseUrl}", at: ISO timestamp }

If profile.surface === "desktop":
  1. Add UI component/widget tests and IPC round-trip integration tests for EVERY screen/window in docs/pages-spec.md (Vitest + IPC bridge / Playwright _electron / tauri-driver for Webview shells, or flutter test / ctest / cargo test for native toolkits)
  2. Verify error, loading, and empty states without mock fallbacks
  3. Run the desktop UI + IPC test suite and fix failures (max 3 iterations) until exit code 0
  4. Update .project/state.json ONLY when suite exits 0:
     tests.frontend = "passed" (do NOT write e2eLastRun when baseUrl is null)

Playbook: playbooks/07-frontend-testing.md. Return <= 15-line summary per platforms/delegation/ensemble.md.
```

## Definition of Done

- All UI unit/component tests pass
- For `fullstack`: Playwright E2E smoke tests pass (exit 0) for every route in `pages-spec.md` against full `state.baseUrl`, and `e2eLastRun` is recorded
- For `desktop`: UI + IPC integration tests pass (exit 0) for every screen/action in `pages-spec.md`, and `tests.frontend = "passed"` is recorded
- No flaky tests (retry max 1)
