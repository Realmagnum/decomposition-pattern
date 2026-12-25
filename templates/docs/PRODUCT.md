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

| Metric | Target | Verification |
|--------|--------|--------------|
| Page load (LCP / main route) | < 500 ms | Playwright / Lighthouse |
| API P95 latency | < 200 ms | Smoke / load check |
| Uncaught console errors | 0 | Playwright e2e |
| CI / test suite duration | < 300 s | `npm test` |
