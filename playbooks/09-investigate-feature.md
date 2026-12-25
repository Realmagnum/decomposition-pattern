# Playbook 09: Investigate Feature (Read-Only Pre-Code)

Use `/investigate-feature` on **existing** multi-service projects before writing code. Strictly **read-only** on application code and contracts — outputs only a reviewed plan/change proposal.

## Steps

1. **Read slice & principles:** load `PRODUCT.md`, `SECURITY.md`, `.project/board.md`, and `docs/{service}/service-map.yaml` for affected services.
2. **Run 9-dim Clarify Gate:** close all applicable ambiguities in [clarify-gate.md](../build-product/references/clarify-gate.md) with the user before planning.
3. **Trace events & ownership:** for every new/changed event, list *all* publishers, *all* consumers, and each consumer's `dedup_key`.
4. **Sequence diagram:** draw Mermaid `sequenceDiagram` showing sync vs async calls and every terminal branch (including failure on attempt #1).
5. **Propose contract diff & `edge_cases[]`:** list exact `service-map.yaml` changes and bind every discovered risk to an `edge_cases[]` entry with a concrete test path.
6. **Plan review:** run fresh-context review (or mark `Plan-review: SELF-ONLY` if single-session) before `/openspec-apply-change`.
