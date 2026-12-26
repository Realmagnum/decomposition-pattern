# Decomposition Pattern v2.2 — Adaptive AI Product Ensemble

Мультиагентный фреймворк для **49 AI-сред** на базе **OpenSpec v2.4.2**: от ТЗ заказчика и конституционных принципов (`PRODUCT.md`, `DESIGN.md`, `SECURITY.md`) до протестированного, верифицированного и развёрнутого продукта — с адаптацией под топологию (`microservices`, `modular-monolith`, `single-service`), поверхность (`fullstack`, `api-only`, `cli-worker`), режим (`greenfield`, `brownfield`) и стек (`node-ts-react` по умолчанию или произвольный стек из `docs/tech-stack.md`).

**Запуск:** `/build-product` (сборка или эволюция по профилю), `/investigate-feature` (read-only исследование фичи в существующих сервисах/модулях) или `/verify-product` (независимая верификация).

---

## Что нового в v2.2 (поверх базы v2.0–2.1)

- **Адаптивный профиль проекта (`state.profile`)**: маршрутизация стейт-машины по 4 осям (`mode`, `topology`, `surface`, `stackPreset`) — `api-only` и `cli-worker` пропускают UI/прототип/Playwright без фальшивых заглушек, `modular-monolith` проверяет границы модулей через `service-map.yaml` (`modules/*/service-map.yaml`) с изолированными схемами БД, а кастомные стеки (`Python/FastAPI`, `Go`, `Rust`, `Next.js`) сохраняют контрактные инварианты на нативных тест-раннерах.
- **Детерминированный валидатор состояния и гейтов (`validate:state`)**: проверка `.project/state.json` + `.project/runtime.json` (`STATE-001..004`, < 50 мс) — блокирует пропуск обязательных гейтов, подмену `reviewMode: "independent"` в односессионном режиме и обход E2E через `tests.frontend = "na"` на `fullstack`-проектах.
- **Детерминированный валидатор архитектуры (`validate:arch` / `validate:arch:design`)**: проверка `docs/*/`, `services/*/` и `modules/*/service-map.yaml` (`DET-001..006`, `DET-010`, `DET-016`, < 1 с) со строгой валидацией элементов YAML, сверкой против `.project/state.json`, точечными `scope`-исключениями и автогенерацией `docs/architecture-map.html` (`npm run render:arch`).
- **Контракт узкого возврата субагентов (`<= 15 строк`)**: защита контекстного окна оркестратора от раздувания на параллельных волнах (`STATUS | ARTIFACTS | PROOF | BOARD | BLOCKERS`).
- **Read-only исследование фич (`/investigate-feature`), `9-dim Clarify Gate` и 5 Conformance Passes**: закрытие распределённых неоднозначностей до кода и независимая проверка `Wiring`, `Emission`, `Threading`, `Dedup`, `Evidence` на базе OpenSpec v2.4.2.

---

## Quick start

### Требования

- Любая AI-среда из [списка OpenSpec v2.4.2](platforms/registry.json) (Cursor, Claude Code, Antigravity, Devin Desktop, Codex, …)
- **Node.js 22.20+** (требование `@fission-ai/openspec@^2.4.2`)
- Docker и Docker Compose (для фазы deploy)

### Установка и настройка

```bash
git clone https://github.com/Realmagnum/decomposition-pattern.git my-product
cd my-product
npm install
npm run setup -- --tool cursor --clean
```

Дополнительные флаги `setup`:
- `--scope project|global` — локальные скиллы в `.agents/skills/` (по умолчанию) или глобальные
- `--language <lang>` — язык артефактов OpenSpec
- `--detect` — автоопределение среды
- `--list` — список всех 47+ ID платформ (`windsurf` → `devin`, `amazon-q` удалён в пользу `kiro`)

### npm-скрипты

| Команда | Описание |
|---------|----------|
| `npm run setup` | Интерактивная настройка платформы |
| `npm run validate` | Проверка `platforms/registry.json`, `.gitignore`, шаблона `state.json.example`, паритета OpenSpec-пресета и Markdown-ссылок |
| `npm run validate:state` | Детерминированная проверка `.project/state.json` + `.project/runtime.json` (`STATE-001..004`, гейты, профиль, честный `reviewMode`) |
| `npm run validate:arch` | Полная проверка `service-map.yaml` (`docs/`, `services/`, `modules/`) и тест-файлов `edge_cases[]` (`DET-001..016`, < 1 с) |
| `npm run validate:arch:design` | Проверка `service-map.yaml` на этапе `api_design` (до генерации тест-файлов `backend/`) |
| `npm run render:arch` | Детерминированная генерация `docs/architecture-map.html` из `docs/*/`, `services/*/`, `modules/*/service-map.yaml` |
| `npm run benchmark` | Прогон фикстур валидатора архитектуры (проверка правил, фаз и детерминизма) |
| `npm run openspec:validate` | `openspec validate --all --strict --report findings` |
| `npm run openspec:lifecycle` | Просмотр настроенных Lifecycle Actions |
| `npm run openspec:view` | Дашборд OpenSpec |
| `npm run prototype:install` / `prototype:dev` | Установка и запуск `prototype/` |

---

## Архитектура ансамбля

```mermaid
flowchart LR
    subgraph principles ["Принципы и Контекст"]
        Docs["PRODUCT.md / DESIGN.md / SECURITY.md"]
        Board[".project/board.md"]
    end

    subgraph phase1 ["Фаза 1: Продукт"]
        TZ["ТЗ и аналитика"] --> Proto["Прототип Vite+React"] --> Review["Правки прототипа"]
    end

    subgraph phase2 ["Фаза 2: Архитектура"]
        Arch["DDD + architecture-map.html"] --> API["OpenAPI + Gateway"]
    end

    subgraph phase3 ["Фаза 3: Реализация и Верификация"]
        MS["Backend (worktrees) + FE scaffold"] --> Tests["Backend + E2E тесты"] --> Verify["12-verifier + 13-checker"] --> Routines["14-routines-engineer"]
    end

    Docs --> phase1
    phase1 --> phase2 --> phase3
    Board <--> phase3
```

Подробнее о ролях: [AGENTS.md](AGENTS.md) · Протокол ансамбля: [platforms/delegation/ensemble.md](platforms/delegation/ensemble.md) · Playbooks: [playbooks/](playbooks/).

---

## Лицензия

MIT
