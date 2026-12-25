# Delegation: skill-only (OpenSpec v2.x Skills)

In OpenSpec v2.0+, all tools use skills in `.agents/skills/` (or tool-specific `skills/` links). Legacy `/opsx:*` command files were removed.

## Rules

- Invoke `/build-product` (or `/verify-product` for standalone verification)
- OpenSpec workflows use `runtime.skillInvocation`:
  - `/openspec` (most tools), `$openspec` (Codex), `/skill:openspec` (Kimi Code), natural language (GSD, Rovo Dev CLI)
- Delegate via [inline-role.md](inline-role.md) — sequential role switching in one session
- Follow [ensemble.md](ensemble.md) for `.project/board.md` logging and fresh-context verification
