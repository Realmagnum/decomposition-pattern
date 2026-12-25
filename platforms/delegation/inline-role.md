# Delegation: inline-role (universal fallback)

Works in **every** AI environment. No Task tool or subagents required.

## Rules

- Orchestrator reads `.agents/NN-*.md` and **adopts that role** in the same conversation
- Read `.project/board.md` before starting; append concise `DECISION`/`FACT`/`VERIFY`/`CHECK` entry on completion
- Complete the agent's Definition of Done before returning to orchestrator role
- Never ask the user questions while in a subagent role — only orchestrator talks to user
- Run agents **sequentially** (one service at a time for backend)
- For **12-verifier** and **13-checker**: explicitly re-read specs, `PRODUCT.md`/`DESIGN.md`/`SECURITY.md`, and actual diffs/test outputs from scratch without carrying optimistic assumptions, and set `verification.reviewMode = "self-only"` in `.project/state.json`
