# Benchmarks & Adoption Control Routes

Two verification layers for `decomposition-pattern`:

1. **Deterministic validation suite (`npm run benchmark`)**
   Runs `scripts/validate-architecture.mjs`, `scripts/validate-state.mjs`, and `scripts/render-architecture-map.mjs` twice against 13 benchmark cases (fixtures under `benchmarks/fixtures/`, covering `microservices` + `modular-monolith` + `desktop` IPC/Tauri, Python/Rust `::anchor` test bindings, `--phase design` vs `--phase verify`, malformed YAML items, scoped exceptions, one-sided cycle waivers, path-bypass guards, and `STATE-001..004` phase/profile/reviewMode guardrails) and asserts:
   - exact expected exit code (`0` or `1`)
   - exact set of active `BLOCK` rule IDs (`DET-*`, `STATE-*`)
   - byte-for-byte deterministic JSON output between runs
2. **Agent adoption control routes ([adoption-routes.md](adoption-routes.md))**
   Three periodic test tasks to verify that agents actually find constraints in `AGENTS.md`, `clarify-gate.md`, `agent-contract.md`, and `12-verifier.md` without bloating context.
