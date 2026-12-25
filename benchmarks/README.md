# Benchmarks & Adoption Control Routes

Two verification layers for `decomposition-pattern`:

1. **Deterministic validation suite (`npm run benchmark`)**
   Runs `scripts/validate-architecture.mjs` twice against 4 fixtures under `benchmarks/fixtures/` and asserts:
   - exact expected exit code (`0` or `1`)
   - exact set of active `BLOCK` rule IDs (`DET-*`)
   - byte-for-byte deterministic JSON output between runs
2. **Agent adoption control routes ([adoption-routes.md](adoption-routes.md))**
   Three periodic test tasks to verify that agents actually find constraints in `AGENTS.md`, `clarify-gate.md`, `agent-contract.md`, and `12-verifier.md` without bloating context.
