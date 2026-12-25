# Delegation: subagent (Claude Code, Antigravity, Devin Desktop, Codex, OpenCode, etc.)

Use the tool's native **subagent** or **agent** spawn mechanism. Follow [ensemble.md](ensemble.md) for board logging, worktree isolation, and Verifier/Checker gates.

## Rules

- One subagent per `.agents/NN-*.md` role with an outcome-driven contract
- Subagents must NOT communicate with the user
- If `parallelAgents` is true, respect `runtime.maxParallelAgents` (default `4`)
- Use isolated worktrees + OpenSpec `checkout: dedicated` stores for parallel authors when `worktreeIsolation` is true

## Platform Notes

- **Claude Code**: Use Agent/subagent tool; leverage Projects & Auto Mode (13-checker) or cloud execution for long-running verification/routines.
- **Antigravity**: Use `invoke_subagent` (or `swarm` when in `/swarm` mode); use `branch`/`share` workspace isolation for parallel authors.
- **Devin Desktop / Codex / OpenCode**: Spawn parallel subagents in isolated worktrees.
- **Cline / Kilo Code / Zoo Code / Gemini CLI / Amp / Factory / GSD / Hermes**: Spawn subagents per role; run sequentially if `parallelAgents` is false.

## Fallback

If subagent API is unavailable in the current session, switch to [inline-role.md](inline-role.md).
