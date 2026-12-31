# PRODUCT.md — {{PROJECT_NAME}}

Constitutional product specification. Every agent (architecture, implementation, verification, checker) treats this file as binding.

## 1. Vision & Target Users

- **Problem:** ...
- **Target audience:** ...
- **Primary value:** ...

## 2. Explicit Non-Goals (MVP Scope Guard)

- ...

## 3. Core Domain Invariants

- ... (e.g. "An order cannot be paid twice", "Tenant A can never read Tenant B data")

## 4. Measurable Product & SLO Targets

*(Set inapplicable targets to `null` in `.project/state.json` for `desktop`, `api-only`, or `cli-worker` profiles.)*

| Metric | Target | Verification |
|--------|--------|--------------|
| Page load (LCP / main route, `fullstack`) | < 500 ms | Playwright / Lighthouse |
| API P95 latency (`fullstack` / `api-only`) | < 200 ms | Smoke / load check |
| Uncaught console errors (`fullstack`) | 0 | Playwright e2e |
| Cold-start `--smoke-test` (`desktop` / `cli-worker`) | exit 0 | Native binary smoke check |
| CI / test suite duration | < 300 s | `npm test` / native test runner |
