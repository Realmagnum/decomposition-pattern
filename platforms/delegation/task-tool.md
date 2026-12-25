# Delegation: task-tool (Cursor)

Use the **Task** tool to delegate to specialized agents. Follow [ensemble.md](ensemble.md) for board logging, worktree isolation, and Verifier/Checker gates.

## Rules

- `subagent_type`: `generalPurpose` for implementation; `shell` for deploy/tests; `explore` for read-only analysis
- Max `runtime.maxParallelAgents` (default `4`) parallel Task invocations when `parallelAgents` is true
- Pass full content of `.agents/NN-{name}.md` + outcome contract + `.project/board.md` context
- Use isolated git worktrees for parallel `07-backend-engineer` / `10-frontend-engineer` tasks when supported
- Subagents must NOT communicate with the user

## Parallel backend + frontend scaffold (after gateway)

```
par Parallel implementation (max runtime.maxParallelAgents)
  Task → 07-backend-engineer per service (isolated worktree)
  Task → 10-frontend-engineer phase A (scaffold)
end
```

## Verification & Deploy

- **09-devops-engineer**: `subagent_type: shell` (docker, rsync, curl smoke)
- **11-frontend-test-engineer**: `subagent_type: shell` for Playwright against full `state.baseUrl`
- **12-verifier**: fresh Task context (no shared implementer history)
- **13-checker**: read-only `explore` / `generalPurpose` audit before auto-gates
