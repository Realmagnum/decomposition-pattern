# Playbook 07: Frontend Testing

**Agent:** 11-frontend-test-engineer  
**Prerequisite:** `state.baseUrl` set & API smoke passed (`fullstack`), or desktop bundle cold-start smoke passed (`desktop`)

## Test stack

| Surface | Unit / Component | Integration / E2E |
|---------|------------------|-------------------|
| `fullstack` (Web) | Vitest + @testing-library/react | Playwright against live `state.baseUrl` |
| `desktop` (Tauri / Electron / Wails) | Vitest + @testing-library/react | Typed IPC bridge tests + Playwright `_electron` or `tauri-driver` (`baseUrl` not required) |
| `desktop` (Flutter / Qt / Iced) | Native widget/view tests (`flutter test`, `cargo test`, `ctest`) | Native integration tests per `pages-spec.md` (`baseUrl` not required) |

Templates: `templates/frontend/tests/`

## Setup

```bash
cd frontend
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom
npm install -D @playwright/test
npx playwright install chromium
```

Add to `frontend/package.json`:

```json
{
  "scripts": {
    "test": "vitest run --config=tests/vitest.config.ts",
    "test:watch": "vitest --config=tests/vitest.config.ts",
    "test:e2e": "playwright test --config=tests/playwright.config.ts"
  }
}
```

Copy `templates/frontend/tests/` into `frontend/tests/` (both `vitest.config.ts` and `playwright.config.ts` resolve paths relative to `frontend/tests/`).

## Unit tests

Test key components:
- Forms (validation, submit handler)
- Data tables (renders rows from props)
- Auth guard (redirect when no token)

Location: `frontend/tests/unit/`

## E2E smoke (per route)

For every route in `docs/pages-spec.md`:

```ts
// tests/e2e/routes.spec.ts
test('dashboard loads', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading')).toBeVisible();
});
```

Use `e2e/fixtures/auth.ts` for login before protected routes.

## Post-deploy / Post-bundle gate (mandatory)

- **`fullstack` (Web):** E2E **must** run against full `state.baseUrl` (include port if non-80):
  ```bash
  cd frontend
  PLAYWRIGHT_BASE_URL="$baseUrl" npm run test:e2e
  ```
  Examples: `http://localhost:5173` (local), `http://89.223.121.80:8880` (remote — port required). Record `e2eLastRun` in `state.json`.
- **`desktop` (Tauri / Electron / Wails / Flutter / Qt):** Run the UI component + IPC contract / desktop E2E suite (`npm test`, Playwright `_electron`, `tauri-driver`, `flutter test`, or `ctest`) covering every screen in `docs/pages-spec.md`. Do **not** write `e2eLastRun` when `state.baseUrl` is `null`.

Orchestrator must **not** set `tests.frontend = "passed"` unless the required suite exits 0.

Save summary in `docs/deploy-log.md` or `frontend/test-results/.last-run.json`.

## Run

```bash
# Unit
npm test

# E2E (mandatory post-deploy)
PLAYWRIGHT_BASE_URL=http://localhost:5173 npm run test:e2e
```

## Fix loop

1. Run all UI + E2E / IPC tests
2. On failure — fix UI or backend/core
3. Re-run (max 3 iterations)
4. Set `state.tests.frontend = "passed"` (and `e2eLastRun` for `fullstack`) **only** after exit code 0

## Coverage targets (MVP)

- [ ] Every route: page loads, no console errors
- [ ] Login flow e2e
- [ ] At least one CRUD flow e2e (create → list → detail)
- [ ] Key components have unit tests

## playwright.config.ts

```ts
// frontend/tests/playwright.config.ts
export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173',
  },
  retries: 1,
});
```

## Definition of Done (orchestrator gate)

- `fullstack`: Playwright exit code 0 against `state.baseUrl` (`e2eLastRun` recorded)
- `desktop`: UI + IPC / native desktop test suite exit code 0 across all `pages-spec.md` screens
- Results recorded in `docs/deploy-log.md` or `test-results`
- `phase` advances to `verification` (`12-verifier` + `13-checker`) only after this
