# Bootstrap — Platform detection (OpenSpec v2.4.2)

Run once at the start of `/build-product` if `.project/runtime.json` does not exist.

**Recommended:** run project setup first:

```bash
npm run setup -- --tool cursor --clean
```

## Supported platforms

Aligned with **OpenSpec v2.4.2** `openspec init --tools` (49 curated tools including `agents` universal target) — see [platforms/registry.json](../platforms/registry.json).

- Alias: `windsurf` → `devin` (Devin Desktop)
- Retired: `amazon-q` → use `kiro`

## Detection order (if runtime.json missing)

1. **Explicit override** — `/build-product --platform cursor` or manual `.project/runtime.json`
2. **Existing runtime** — `.project/runtime.json` from `npm run setup`
3. **OpenSpec config** — `openspec/config.yaml` / `.agents/skills/.openspec-target`
4. **Environment hints** — `ANTIGRAVITY_*`, `CURSOR_*`, `CLAUDE_CODE`, `DEVIN_SESSION`, `CODEX_HOME`, `GEMINI_CLI`
5. **Ask user** — numbered list from registry

## Reconfigure platform

```bash
npm run setup -- --tool claude --scope project --clean
```
