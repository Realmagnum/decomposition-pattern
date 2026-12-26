# Ensemble Coordination Protocol

Applies to all multi-agent runs (parallel subagents or sequential inline-role).

## 1. Dense Coordination Board (`.project/board.md`)

- Agents communicate facts, decisions, blockers, verification results, and checker audits via `.project/board.md` (template: `.project/board.md.example`).
- Keep entries **dense and machine-oriented** (one line per event):
  `[ISO-timestamp] [AGENT] [TYPE] <concise payload>`
  Types: `DECISION`, `FACT`, `BLOCKER`, `VERIFY`, `CHECK`, `HANDOFF`.
- Read `.project/board.md` before starting a phase; append your outcome before finishing.

## 2. Isolated Parallel Workspaces

When `runtime.parallelAgents` is true and `runtime.worktreeIsolation` is true:
- Run parallel `07-backend-engineer` / `10-frontend-engineer` tasks in **isolated git worktrees** so concurrent edits never collide.
- If OpenSpec stores are used, configure `checkout: dedicated` (`openspec store bind`) per worktree.
- Merge clean worktree branches back to the integration branch before `backend_tests`.

Concurrency limit: `runtime.maxParallelAgents` (default `4` when `parallelAgents` is true, `1` otherwise).

## 3. Independent Verification & Policy Checking

- **12-verifier** runs in a **fresh context** (never reuse the implementer's optimistic context). It verifies code, API contracts, OpenSpec deltas (`openspec validate --strict --report findings`), UI (when `surface === "fullstack"`), and numeric targets.
- **13-checker** (Auto Mode auditor) reviews subagent diffs, test integrity, and `.project/board.md` reasoning against `PRODUCT.md`, `DESIGN.md`, and `SECURITY.md` before auto-gates pass.

## 4. Bounded Subagent Return Envelope (`<= 15 lines`)

To prevent orchestrator context window pollution across multi-agent waves:
- Subagents write all full code, specs, and logs to disk and append 1 line to `.project/board.md`.
- Return **at most 15 lines** to the Orchestrator (never paste full source files or raw test dumps):
  `STATUS: PASS|FAIL` · `ARTIFACTS: <paths>` · `PROOF: <cmd> -> exit <code> (<metric>)` · `BOARD: <1-line entry>` · `BLOCKERS: <none or exact file:line>`.
