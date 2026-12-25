# OpenSpec v2 — Decomposition Pattern

OpenSpec (`@fission-ai/openspec@^2.4.2`) хранит живые требования, delta-спеки, lifecycle-действия и change-артефакты для `/build-product`.

## Setup

```bash
npm install
npm run setup -- --tool cursor --clean
```

OpenSpec установлен **локально** (`devDependencies`, Node.js `>=22.20.0`), либо используется standalone-бинарник с [openspec.dev](https://openspec.dev).

`npm run setup` вызывает:

```bash
npm run openspec -- init --scope project --tools <id>
```

Дополнительные флаги:
- `--scope project|global` — хранить скиллы в `.agents/skills/` проекта (по умолчанию) или глобально (`~/.agents/skills/`).
- `--language <lang>` — язык генерируемых артефактов (заголовки и `SHALL`/`MUST` остаются на английском для валидации).

## Что нового в OpenSpec v2.x

- **Общая папка `.agents/skills/`**: все инструменты используют единые скиллы без дублирования; инструменты со своей папкой (`.claude/`, `.devin/`, `.kiro/` и др.) получают ссылки/копии.
- **Удалены `/opsx:*` команды**: в OpenSpec 2.0.0 устаревшие slash-команды `/opsx:propose`, `/opsx:apply` заменены на единый skill router `/openspec` и скиллы `/openspec-propose`, `/openspec-apply-change`, `/openspec-verify-change`, `/openspec-archive-change`, `/openspec-explore`.
  - В Codex: `$openspec` / `$openspec-propose`
  - В Kimi Code: `/skill:openspec`
  - В GSD / Rovo Dev CLI: вызов по имени скилла в естественном языке
- **`openspec/config.yaml`**: задаёт `schema`, `skillsScope`, `context`, `rules` по артефактам, `operations` (`apply.guidance`, `archive.guidance`) и `lifecycle` (Lifecycle Actions).
- **Lifecycle Actions (v2.3.0)**: автоматические (`auto`) или предлагаемые (`suggest`) проверки на хуках `change.create.before`, `change.apply.before`, `change.apply.completed`, `change.archive.before`. Просмотр: `npm run openspec:lifecycle`.
- **Presets (v2.4.0)**: переиспользуемый пресет лежит в `openspec/presets/decomposition-pattern.yaml`. Подключение в других проектах: `openspec preset add decomposition-pattern https://github.com/Realmagnum/decomposition-pattern`.
- **Dedicated Store Checkouts (v2.4.0)**: при параллельной работе агентов в отдельных git worktree используйте `checkout: dedicated` и `openspec store bind` / `openspec store unbind`, чтобы субагенты не перезаписывали общие файлы планирования.
- **Findings Reports & Dry Run**: `npm run openspec:validate` (`openspec validate --all --strict --report findings`), `npm run validate:arch` (детерминированная проверка `docs/*/service-map.yaml` и `edge_cases[]`) и `openspec update --dry-run --json`.

## Структура

```
openspec/
├── config.yaml                 # Конфигурация OpenSpec v2 + Lifecycle Actions
├── presets/
│   └── decomposition-pattern.yaml  # Переиспользуемый preset
├── specs/                      # Постоянные спеки (после archive)
└── changes/
    └── _template/              # Шаблон нового change
        └── specs/              # Delta-specs per capability
```

## Workflow с агентами

| Фаза | OpenSpec |
|------|----------|
| Discovery | `/openspec-propose` (или `/openspec`) |
| Architecture | Обновить `design.md` в active change |
| Backend / Frontend | `/openspec-apply-change` + `openspec instructions apply --json` |
| Verification | `/openspec-verify-change` + `openspec validate --strict --report findings` |
| Done | `/openspec-archive-change` |

## Fallback

Если OpenSpec не инициализирован — оркестратор использует `docs/requirements.md` и `docs/tasks.md`.
