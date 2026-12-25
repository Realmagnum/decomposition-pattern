# Selective MCP & Cloud Execution Guidelines

## 1. Selective MCP Integrations

Grant subagents only the MCP servers needed for their role (avoid context bloat):
- **System Analyst / Verifier:** GitHub/Linear/Jira issues, Google Docs/Notion specs
- **DevOps / Checker / Routines:** CI logs, container/cloud status, observability (Datadog/Sentry)
- **Prototype / Frontend:** Figma MCP (when design URL is provided)

Never pass full raw MCP dumps into `.project/board.md`; summarize into dense `FACT` lines.

## 2. Cloud & Asynchronous Execution

For long-running verification, fuzzing, or routines (`12-verifier`, `14-routines-engineer`):
- Prefer background/cloud agent execution or isolated worktrees so local developer sessions stay unblocked.
- Use `openspec update --dry-run --json` and `openspec validate --strict --report findings` in CI/cloud runners for deterministic machine-readable checks.
