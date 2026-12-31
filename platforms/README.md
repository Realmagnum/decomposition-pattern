# Platform support

One AI platform per project — configured via `npm run setup`.

Registry: [registry.json](registry.json) (49 curated tools aligned with OpenSpec v2.4.2, including `agents` universal target).

## Setup (recommended)

```bash
npm install
npm run setup -- --tool cursor --clean
```

| Flag | Description |
|------|-------------|
| `--tool <id>` | Platform ID (`cursor`, `claude`, `antigravity`, `devin`, `codex`, …) |
| `--detect` | Guess from environment |
| `--clean` | Remove other platform folders from project root |
| `--scope project\|global` | OpenSpec skill scope (default: `project`) |
| `--language <lang>` | Artifact language for `openspec init --language` |
| `--skip-openspec` | Skip `openspec init` |
| `--list` | Print all platform IDs |

## Shared `.agents/skills/` & Own-Folder Tools

- **Shared `.agents/skills/`**: Cursor, Antigravity, Codex, Cline, Gemini CLI, GitHub Copilot, OpenCode, Zed, Universal (`agents`), etc.
- **Own-folder tools**: Claude Code (`.claude/skills/`), Devin Desktop (`.devin/skills/`), Kiro (`.kiro/skills/`), etc.
- **Aliases**: `windsurf` resolves to `devin` (Devin Desktop).
- **Retired**: `amazon-q` was retired in OpenSpec 2.0 in favor of `kiro`.

## Generated Skills

`npm run setup` generates three skills in `{skillsDir}/`:
- `build-product/SKILL.md` (`/build-product`) — 15-agent ensemble orchestrator
- `investigate-feature/SKILL.md` (`/investigate-feature`) — read-only pre-code feature investigation (9-dim `clarify-gate` + `edge_cases[]`)
- `verify-product/SKILL.md` (`/verify-product`) — standalone independent Verifier + Checker (5 Conformance Passes)

## Delegation modes

| Mode | Platforms | Parallel | Worktree Isolation |
|------|-----------|----------|--------------------|
| `task-tool` | Cursor | Yes (`maxParallelAgents: 4`) | Yes |
| `subagent` | Claude Code, Antigravity, Devin Desktop, Codex, OpenCode, etc. | Varies | Yes (for supported tools) |
| `skill-only` | Universal (`agents`), Copilot, Zed, Kiro, Trae, etc. | Sequential | No |

Details: [delegation/](delegation/) and [delegation/ensemble.md](delegation/ensemble.md)
