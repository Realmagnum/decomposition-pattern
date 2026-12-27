# Decomposition Pattern v2.2 — Adaptive AI Product Ensemble

Мультиагентный фреймворк спецификационной разработки и верификации ПО: 15 специализированных ролей, детерминированные Node-валидаторы архитектуры и состояния (`< 1` с, `0` токенов LLM) и интеграция с **OpenSpec v2.4.2** для **49 AI-сред**. Ведёт проект от ТЗ и конституционных инвариантов (`PRODUCT.md`, `DESIGN.md`, `SECURITY.md`) до протестированного и развёрнутого приложения.

**Точки входа:**
- `/build-product` — сборка нового продукта или развитие существующего по адаптивному профилю
- `/investigate-feature` — строго read-only исследование фичи в готовом коде до внесения правок
- `/verify-product` — независимая проверка кода, контрактов, тестов и SLO в чистом контексте

---

## Какие проблемы AI-разработки решает фреймворк

1. **Зелёные юнит-тесты в изоляции не ловят поломки на стыках.** Агент часто пишет код, где локальные тесты проходят, но новое поле не протянуто через `api-gateway`, соседние модули используют разные значения одного справочника (`city-msk` против `moscow`), а повторная доставка события списывает баланс дважды. Фреймворк отсекает этот класс ошибок с двух сторон: до кода [clarify-gate.md](build-product/references/clarify-gate.md) фиксирует владельца данных, единый словарь и `dedup_key`, а после кода `12-verifier` проверяет дифф по 5 сквозным проходам (`Wiring`, `Emission`, `Threading`, `Dedup`, `Evidence`).
2. **Текстовые инструкции нарушаются при росте контекста.** В длинной сессии модель склонна перепрыгивать согласования, оставлять `TODO` или выдавать самопроверку за независимое ревью. Здесь переходы между 18 фазами и контракты сервисов проверяются программами `validate:state` (`< 50` мс) и `validate:arch` (`< 1` с) с понятной диагностикой по конкретному файлу и полю.
3. **Параллельные агенты переполняют окно оркестратора.** Авторы работают в изолированных `git worktrees`, сохраняют код и спеки на диск, пишут одну строку в журнал [.project/board.md](.project/board.md.example) и возвращают координатору ответ не длиннее `15` строк (`STATUS | ARTIFACTS | PROOF | BOARD | BLOCKERS`).

---

## Адаптация под задачу (`state.profile`) и границы применимости

На этапе выбора стека в `.project/state.json` фиксируется профиль из 4 осей — ненужные для задачи фазы пропускаются без генерации пустых заглушек:

| Ось `state.profile` | Варианты (первый — по умолчанию) | Как меняется маршрут |
|---------------------|----------------------------------|----------------------|
| `mode` | `greenfield` \| `brownfield` | В `brownfield` аналитик сначала снимает карту существующего репозитория и контрактов, пропускает пересоздание UI-прототипа и накатывает дельту через OpenSpec. |
| `topology` | `microservices` \| `modular-monolith` \| `single-service` | `microservices` (`>= 2` сервисов): БД на сервис + `api-gateway` + `service-map.yaml`. `modular-monolith` (`>= 2` модулей в одном процессе): изолированные схемы `postgres-schema` и проверка границ через `modules/*/service-map.yaml` без лишних контейнеров БД. `single-service`: 1 сервис без `gateway`. |
| `surface` | `fullstack` \| `api-only` \| `cli-worker` | `fullstack`: UI-прототип Vite/React + API + Playwright E2E. `api-only`: пропуск UI-фаз (`tests.frontend = "na"`), HTTP-smoke напрямую по `baseUrl`. `cli-worker`: пропуск UI и HTTP `gateway`, проверка кода возврата и контрактов воркера. |
| `stackPreset` | `node-ts-react` \| `<custom>` | `node-ts-react` использует `templates/` репозитория. Кастомный стек из `docs/tech-stack.md` (`python-fastapi`, `go`, `rust`, `nextjs`) работает на родном тест-раннере (`pytest`, `go test`, `cargo test`), сохраняя все контрактные гейты. |

> **Когда применять, а когда не нужен:** фреймворк окупается на многосервисных системах, модульных монолитах, платёжных/событийных API с требованиями идемпотентности и при развитии `brownfield`-проектов, где ошибка на границе модулей обходится дорого. Для одноразовых скриптов, лендингов и простых CRUD-прототипов на один вечер 18-фазный цикл избыточен.

---

## Четыре контура контроля качества

- **До написания кода (`/investigate-feature` + `9-dim Clarify Gate`):** закрытие 9 измерений распределённой неоднозначности (точка входа, system-of-record, источник identity, порядок событий, `dedup_key`, границы числовых лимитов, единый словарь кодов, терминальные ветки с попытки №1, атомарность записи) и привязка рисков к путям тестов в `edge_cases[]`.
- **Детерминированный граф архитектуры (`validate:arch:design`, `validate:arch`, `render:arch`):** проверка `docs/*/`, `services/*/` и `modules/*/service-map.yaml` по правилам `DET-001..006`, `DET-010`, `DET-016` (запрет синхронных циклов, общих БД/схем, событий без издателя или `dedup_key`, `TODO`-заглушек и просроченных `scope`-исключений, двусторонняя сверка со `state.services[]`) и автогенерация `docs/architecture-map.html` без участия LLM.
- **Детерминированный контроль состояния (`validate:state`):** исполняет схему [templates/project-state.schema.json](templates/project-state.schema.json) и правила `STATE-001..004` — блокирует пропуск пользовательских гейтов, обход Playwright E2E через `tests.frontend = "na"` на `fullstack`-проектах и ложный `reviewMode: "independent"` в односессионных средах.
- **Независимая верификация и безопасная запись (`12-verifier`, `13-checker`, `agent-contract.md`):** свежий субагент прогоняет 5 Conformance Passes, замеряет целевые метрики (`apiP95Ms`, `pageLoadMs`, `consoleErrors`), сверяет код с `PRODUCT.md` / `DESIGN.md` / `SECURITY.md`, а перед деплоем и миграциями требует явный план проверки и отката ([agent-contract.md](build-product/references/agent-contract.md)).

---

## Поддержка 49 AI-сред и роль OpenSpec

Список платформ в [platforms/registry.json](platforms/registry.json) делится на два честных уровня исполнения:
- **Tier 1 — полный параллельный ансамбль (`subagent` / `task-tool`):** `Claude Code`, `Cursor`, `Antigravity`, `Codex`, `Devin Desktop`, `OpenCode` и другие среды с порождением изолированных субагентов. Поддерживают параллельные волны в `git worktrees` (до 4 агентов) и независимую верификацию в чистом контексте (`reviewMode: "independent"`). *(Среды с последовательными субагентами вроде `Cline`, `Gemini CLI`, `Roo Code`, `Kilo Code` также дают чистый контекст `"independent"`, но выполняют волны последовательно.)*
- **Tier 2 — односессионный режим (`skill-only` / `slash-command` → `inline-role`):** остальные среды из реестра. Оркестратор переключает роли последовательно в одной сессии, а `validate:state` принудительно требует честную отметку `reviewMode: "self-only"`.

**Автономность от OpenSpec:** по умолчанию `setup` инициализирует `@fission-ai/openspec@^2.4.2` (артефакты изменений, Lifecycle Actions, `openspec validate --strict`). Если OpenSpec не нужен, флаг `--skip-openspec` переключает оркестратор на работу через `docs/` — скрипты `validate:state`, `validate:arch` и `render:arch` не зависят от OpenSpec CLI.

---

## Quick start

### Требования

- **Node.js 22.20+**
- Любая AI-среда из [platforms/registry.json](platforms/registry.json)
- Docker и Docker Compose (для контейнерного деплоя)

### Установка и настройка

```bash
git clone https://github.com/Realmagnum/decomposition-pattern.git my-product
cd my-product
npm install
npm run setup -- --tool cursor --clean
```

Флаги `setup`:
- `--detect` — автоопределение активной AI-среды
- `--scope project|global` — локальные скиллы (по умолчанию) или глобальные
- `--language <lang>` — язык генерируемых артефактов OpenSpec (например, `Russian`)
- `--skip-openspec` — автономный режим через `docs/` без вызова `openspec init`
- `--list` — список всех 49 ID платформ и алиасов

### npm-скрипты

| Команда | Назначение |
|---------|------------|
| `npm run setup` | Настройка выбранной AI-платформы и генерация скиллов |
| `npm run validate` | Проверка `registry.json`, `.gitignore`, шаблона `state.json.example`, паритета OpenSpec и Markdown-ссылок |
| `npm run validate:state` | Проверка `.project/state.json` + `runtime.json` (`STATE-001..004`, `< 50` мс) |
| `npm run validate:arch:design` | Проверка `service-map.yaml` на этапе проектирования до написания тестов |
| `npm run validate:arch` | Полная проверка `service-map.yaml` и наличия тест-файлов `edge_cases[]` (`DET-001..016`, `< 1` с) |
| `npm run render:arch` | Автогенерация `docs/architecture-map.html` из `service-map.yaml` |
| `npm run benchmark` | Детерминированный прогон 11 контрольных кейсов валидаторов и рендерера |
| `npm run openspec:validate` | `openspec validate --all --strict --report findings` |
| `npm run openspec:view` / `openspec:lifecycle` | Дашборд и просмотр Lifecycle Actions OpenSpec |
| `npm run prototype:install` / `prototype:dev` | Установка зависимостей и запуск UI-прототипа в `prototype/` |

---

## Схема работы ансамбля

```mermaid
flowchart LR
    subgraph principles ["Конституция и Память"]
        Docs["PRODUCT.md / DESIGN.md / SECURITY.md"]
        Board[".project/board.md + state.json"]
    end

    subgraph phase1 ["Фаза 1: Аналитика и Профиль"]
        TZ["ТЗ + Clarify Gate + state.profile"] --> Proto["UI-прототип (только fullstack)"]
    end

    subgraph phase2 ["Фаза 2: Контракты"]
        Arch["DDD + service-map.yaml"] --> Map["validate:arch:design + architecture-map.html"] --> API["OpenAPI (+ Gateway для MSA)"]
    end

    subgraph phase3 ["Фаза 3: Код и Верификация"]
        Code["Реализация (worktrees)"] --> Tests["Тесты + edge_cases[] + Smoke"] --> Verify["12-verifier + 13-checker + validate:state"]
    end

    Docs --> phase1 --> phase2 --> phase3
    Board <--> phase3
```

Карта маршрутов и всех 15 ролей: [AGENTS.md](AGENTS.md) · Протокол координации: [platforms/delegation/ensemble.md](platforms/delegation/ensemble.md) · Стейт-машина: [build-product/orchestrator-playbook.md](build-product/orchestrator-playbook.md) · Плейбуки: [playbooks/](playbooks/).

---

## Лицензия

MIT
