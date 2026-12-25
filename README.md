# Decomposition Pattern v2.1 — AI Product Ensemble

Мультиагентный фреймворк для **49 AI-сред** на базе **OpenSpec v2.4.2**: от ТЗ заказчика и конституционных принципов (`PRODUCT.md`, `DESIGN.md`, `SECURITY.md`) до протестированного, верифицированного и развёрнутого продукта с микросервисной архитектурой.

**Запуск:** `/build-product` (с нуля), `/investigate-feature` (read-only исследование фичи в готовых сервисах) или `/verify-product` (независимая верификация).

---

## Что нового в v2.0

- **OpenSpec v2.4.2** (Node.js `>=22.20.0`): единая папка `.agents/skills/`, роутер `/openspec` (вместо удалённых `/opsx:*`), `openspec/config.yaml`, Lifecycle Actions, Presets (`openspec/presets/decomposition-pattern.yaml`), Dedicated Store Checkouts и `openspec validate --strict --report findings`.
- **Ensemble-архитектура (15 агентов)**: к специалистам добавлены **Independent Verifier** (`12-verifier`, свежий контекст + цикл оптимизации под числовые SLO), **Policy & Reasoning Checker** (`13-checker`, Auto Mode аудит диффов и тестов) и **Routines Engineer** (`14-routines-engineer`).
- **Плотная доска координации (`.project/board.md`)**: компактный агент-агентный лог решений, фактов, блокеров и верификации.
- **Конституционные принципы**: шаблоны `PRODUCT.md`, `DESIGN.md`, `SECURITY.md` в `templates/docs/`.
- **Изолированные параллельные воркспейсы**: git worktrees + `checkout: dedicated` для параллельной разработки сервисов без конфликтов.
- **Интерактивная карта архитектуры**: `docs/architecture-map.html` в дополнение к Mermaid.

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
| `npm run validate` | Проверка `platforms/registry.json`, `.gitignore` и делегирования |
| `npm run validate:arch` | Детерминированная проверка `service-map.yaml` (`DET-001..016`, < 1 с) |
| `npm run benchmark` | Прогон фикстур валидатора архитектуры (проверка правил и детерминизма) |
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
