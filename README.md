# Decomposition Pattern v2.4 — Adaptive AI Product Ensemble

Мультиагентный фреймворк спецификационной разработки и верификации ПО: 15 специализированных ролей, детерминированные Node-валидаторы архитектуры и состояния (`< 1` с, `0` токенов LLM) и интеграция с **OpenSpec v2.4.2** для **49 AI-сред**. Ведёт проект от ТЗ и конституционных инвариантов (`PRODUCT.md`, `DESIGN.md`, `SECURITY.md`) до протестированного и собранного продукта — для веба, серверных API, кроссплатформенных консольных утилит и десктопных приложений (macOS, Linux, Windows).

**Точки входа:**
- `/build-product` — сборка нового продукта или развитие существующего по адаптивному профилю
- `/investigate-feature` — строго read-only исследование фичи в готовом коде до внесения правок
- `/verify-product` — независимая проверка кода, контрактов, тестов и SLO в чистом контексте

---

## Какие проблемы AI-разработки решает фреймворк

1. **Зелёные юнит-тесты в изоляции не ловят поломки на стыках.** Агент часто пишет код, где локальные тесты проходят, но новое поле не протянуто через `api-gateway` или IPC-мост, соседние модули используют разные форматы ключей одного справочника (отображаемое имя вместо канонического ID), а повторная доставка события списывает баланс или индексирует файл дважды. Фреймворк отсекает этот класс ошибок с двух сторон: до кода [clarify-gate.md](build-product/references/clarify-gate.md) фиксирует владельца данных, единый словарь, batch-контракты и `dedup_key`, а после кода `12-verifier` проверяет дифф по 5 сквозным проходам (`Wiring`, `Emission`, `Threading`, `Dedup`, `Evidence`).
2. **Текстовые инструкции нарушаются при росте контекста.** В длинной сессии модель склонна перепрыгивать согласования, оставлять `TODO` или выдавать самопроверку за независимое ревью. Переходы между 18 фазами и контракты сервисов/модулей контролируются программами `validate:state` (`< 50` мс) и `validate:arch` (`< 1` с) с понятной диагностикой по конкретному файлу и полю.
3. **Параллельные агенты переполняют окно оркестратора.** Авторы работают в изолированных `git worktrees`, сохраняют код и спеки на диск, пишут одну строку в журнал [.project/board.md](.project/board.md.example) и возвращают координатору ответ не длиннее `15` строк (`STATUS | ARTIFACTS | PROOF | BOARD | BLOCKERS`).

---

## Матрица применимости: где подходит идеально, а где есть особенности

| Тип проекта | Профиль `state.profile` | Поддержка | Как работает и какие особенности учитывать |
|-------------|-------------------------|-----------|--------------------------------------------|
| **Веб-продукты и SaaS (SPA + MSA / монолит)** | `surface: "fullstack"`<br>`topology: "microservices"` \| `"modular-monolith"` | **Идеально (из коробки)** | Полный цикл с готовыми шаблонами `templates/`: UI-прототип на Vite+React+Tailwind, OpenAPI + `api-gateway`, изолированные БД/схемы, Docker Compose и живой Playwright E2E по `baseUrl`. |
| **Backend API, вебхуки, биллинг, пайплайны данных** | `surface: "api-only"`<br>любой стек (`Node`, `Python/FastAPI`, `Go`, `Rust`) | **Идеально (из коробки)** | Все UI-фазы пропускаются без заглушек (`tests.frontend = "na"`). Полный контроль контрактов `api.yaml`, идемпотентности, `dedup_key`, `edge_cases[]` и HTTP-smoke по `baseUrl`. |
| **Кроссплатформенные CLI, демоны и локальные движки (macOS / Linux / Windows)** | `surface: "cli-worker"`<br>`topology: "modular-monolith"` \| `"single-service"` | **Идеально (из коробки)** | Отключаются UI, `gateway` и сетевой `baseUrl`. Ядро бьётся на модули в `modules/*/service-map.yaml` (например, `fs-watcher`, `sqlite-index`, `sync-queue`), проверяется на циклы, дедупликацию событий ОС и платформенные `edge_cases[]` в `cargo test` / `go test`. |
| **Desktop GUI на веб-движке (Tauri v2, Electron, Wails)** | `surface: "desktop"`<br>`stackPreset: "tauri-rust-react"` \| `"electron-ts"` | **Полная поддержка** | Экранная спека `pages-spec.md` и быстрый UI-прототип в `prototype/`, типизированные IPC-контракты (`ipc.yaml`, `api.transport: ipc`) вместо HTTP `gateway`, аудит IPC-песочницы (`contextIsolation`, Tauri capabilities), холодный `--smoke-test` бандла и матрица сборки `.dmg` / `.msi` / `.AppImage` в GitHub Actions. |
| **Чисто нативный Desktop GUI без веб-вью (Flutter, Qt/C++, Iced/GPUI, Avalonia)** | `surface: "desktop"`<br>`stackPreset: "flutter"` \| `"qt-cpp"` \| `"rust-iced"` | **С учётом особенностей** | Работают аналитика, `pages-spec.md`, модульная архитектура ядра (`service-map.yaml`), нативные виджет/интеграционные тесты (`flutter test`, `ctest`, `cargo test`) и кросс-ОС упаковка. **Особенность:** готовый шаблон `templates/prototype/` (Vite/React) здесь не используется — фаза `prototype` пропускается либо служит только быстрым HTML-вайрфреймом. |
| **Мобильные приложения с нативным SDK (SwiftUI / Jetpack Compose)** | `surface: "desktop"` или `api-only` для бэкенда | **Частично** | Серверная часть и общее кроссплатформенное ядро закрываются полностью, но симуляторы iOS/Android (`XCTest` / `Espresso`) и публикация в App Store / Google Play в плейбуки не входят. |
| **Одноразовые скрипты, лендинги, простой CRUD на один вечер** | — | **Избыточно** | 18 фаз, конституционные документы и контрактные гейты дадут лишний оверхед там, где хватает одного прямого промпта. |

---

## Оси адаптивного профиля (`state.profile`)

Профиль фиксируется в `.project/state.json` на фазе выбора стека:
- **`mode`:** `greenfield` (с нуля) | `brownfield` (инвентаризация существующего кода и контрактов до правок, инкрементальные дельты OpenSpec, пропуск пересоздания UI-прототипа).
- **`topology`:** `microservices` (`>= 2` сервисов, БД на сервис) | `modular-monolith` (`>= 2` модулей в одном процессе с изолированными схемами/хранилищами и проверкой `modules/*/service-map.yaml`) | `single-service` (`1` сервис/приложение без `gateway`).
- **`surface`:** `fullstack` | `desktop` | `api-only` | `cli-worker`.
- **`stackPreset`:** `node-ts-react` (по умолчанию) или любой стек, утверждённый в `docs/tech-stack.md`.

---

## Четыре контура контроля качества

- **До написания кода (`/investigate-feature` + `11-dim Clarify Gate`):** закрытие 11 измерений неоднозначности (точка входа HTTP/IPC/CLI, system-of-record, источник identity, порядок событий, `dedup_key` и ретраи `pending`, границы числовых лимитов, единый словарь кодов, терминальные ветки с попытки №1, атомарность записи, batch RPC против N+1 и кэширование неизменяемых ответов между ретраями) и привязка рисков к путям тестов в `edge_cases[]`.
- **Детерминированный граф архитектуры (`validate:arch:design`, `validate:arch`, `scaffold:maps`, `render:arch`):** проверка `docs/*/`, `services/*/` и `modules/*/service-map.yaml` (транспорт `http` / `grpc` / `ipc`, опциональный `api-gateway`, авто-`WARN` на существующие нетронутые каталоги в `brownfield` без лишних ключей, блокировка корневых заглушек, пустых болванок и 0 карт в мультисервисных репо, плюс `DET-007` сверка объявленных топиков и `write_path: outbox` с реальным кодом сервиса) по правилам `DET-001..007`, `DET-010`, `DET-016` и автогенерация `docs/architecture-map.html`.
- **Детерминированный контроль состояния (`validate:state`):** исполняет схему [templates/project-state.schema.json](templates/project-state.schema.json) и правила `STATE-001..004` — блокирует пропуск гейтов, обход UI/IPC-тестов через `tests.frontend = "na"` на `fullstack`/`desktop` и ложный `reviewMode: "independent"` в односессионных средах.
- **Независимая верификация и безопасная запись (`12-verifier`, `13-checker`, `agent-contract.md`):** свежий субагент прогоняет 5 Conformance Passes, замеряет целевые метрики из `state.targets` (`apiP95Ms`, `pageLoadMs`, `consoleErrors`) и проверяет холодный старт бинарника на smoke-гейте, сверяет код с `PRODUCT.md` / `DESIGN.md` / `SECURITY.md`, а перед деплоем и миграциями требует явный план проверки и отката ([agent-contract.md](build-product/references/agent-contract.md)).

---

## Поддержка 49 AI-сред и роль OpenSpec

Список платформ в [platforms/registry.json](platforms/registry.json) делится на два честных уровня исполнения:
- **Tier 1 — полный ансамбль с субагентами (`subagent` / `task-tool`):** `Claude Code`, `Cursor`, `Antigravity`, `Codex`, `Devin Desktop`, `OpenCode` и другие среды с порождением изолированных субагентов. Поддерживают параллельные волны в `git worktrees` (до 4 агентов) и независимую верификацию в чистом контексте (`reviewMode: "independent"`). *(Среды с последовательными субагентами вроде `Cline`, `Gemini CLI`, `Zoo Code (Roo Code)`, `Kilo Code` также дают чистый контекст `"independent"`, но выполняют волны последовательно.)*
- **Tier 2 — односессионный режим (`skill-only` → `inline-role`):** остальные среды из реестра. Оркестратор переключает роли последовательно в одной сессии, а `validate:state` требует честную отметку `reviewMode: "self-only"`.

**Автономность от OpenSpec:** по умолчанию `setup` инициализирует `@fission-ai/openspec@^2.4.2`. Если OpenSpec не нужен, флаг `--skip-openspec` переключает оркестратор на работу через `docs/` — скрипты `validate:state`, `validate:arch` и `render:arch` не зависят от OpenSpec CLI.

---

## Quick start

### Требования

- **Node.js 22.20+**
- Любая AI-среда из [platforms/registry.json](platforms/registry.json)
- Docker Compose (для веб/серверного деплоя) или тулчейн целевого стека (Rust/Tauri, Go, Python, Flutter — для `desktop` / `cli-worker` / кастомных бэкендов)

### Установка и настройка

```bash
git clone https://github.com/Realmagnum/decomposition-pattern.git my-product
cd my-product
npm install
npm run setup -- --tool cursor --clean
```

Флаги `setup`: `--detect` (автоопределение среды), `--scope project|global`, `--language <lang>`, `--skip-openspec`, `--list`.

### npm-скрипты

| Команда | Назначение |
|---------|------------|
| `npm run setup` | Настройка выбранной AI-платформы и генерация скиллов |
| `npm run validate` | Проверка `registry.json`, `.gitignore`, шаблона `state.json.example`, паритета OpenSpec и Markdown-ссылок |
| `npm run validate:state` | Проверка `.project/state.json` + `runtime.json` (`STATE-001..004`, `< 50` мс) |
| `npm run validate:arch:design` | Проверка `service-map.yaml` на этапе проектирования до написания тестов |
| `npm run validate:arch` | Полная проверка `service-map.yaml`, `edge_cases[]` и проводки топиков/outbox в коде (`DET-001..007`, `DET-010`, `DET-016`, `< 1` с) |
| `npm run scaffold:maps` | Быстрая генерация стартовых `service-map.yaml` для существующих сервисов/модулей в `brownfield` |
| `npm run render:arch` | Автогенерация `docs/architecture-map.html` из `service-map.yaml` |
| `npm run benchmark` | Детерминированный прогон контрольных кейсов валидаторов и рендерера |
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
        TZ["ТЗ + Clarify Gate + state.profile"] --> Proto["UI-прототип (fullstack / Webview desktop)"]
    end

    subgraph phase2 ["Фаза 2: Контракты"]
        Arch["DDD + service-map.yaml"] --> Map["validate:arch:design + architecture-map.html"] --> API["OpenAPI / IPC-контракт"]
    end

    subgraph phase3 ["Фаза 3: Код и Верификация"]
        Code["Реализация (worktrees)"] --> Tests["Тесты + edge_cases[] + Smoke"] --> Verify["12-verifier + 13-checker + validate:state"]
    end

    Docs --> phase1 --> phase2 --> phase3
    Board <--> phase3
```

Карта маршрутов и всех 15 ролей: [AGENTS.md](AGENTS.md) · Протокол координации: [platforms/delegation/ensemble.md](platforms/delegation/ensemble.md) · Стейт-машина: [build-product/orchestrator-playbook.md](build-product/orchestrator-playbook.md) · Плейбуки: [playbooks/](playbooks/).

---

## Внешний бенчмарк (`spec-driven-microservices-bench`)

Фреймворк проверен через 11 изолированных прогонов на [krus210/spec-driven-microservices-bench](https://github.com/krus210/spec-driven-microservices-bench) (`freelance-marketplace`, 12 Go-микросервисов) с контролируемым A/B по эволюции `v2.2 → v2.3 → v2.4` без переобучения на стенд:

| Модель (один и тот же базовый коммит `start_agents`) | `v2.2` | `v2.3` / `v2.4` | Время / цена |
|---|---|---|---|
| `Gemini Neon (XHigh)` · Antigravity | `8.0` / `85.7%` | **`9.0` / `97.6%`** (`20.5/21`, 5 карт) | `22м 20с` · подписка |
| `deepseek-v4.1-flash-free` · OpenCode | `7.5` / `78.6%` | **`8.0` / `88.1%`** (`18.5/21`, 28 тестов) | `18м 52с` · `$0` |
| `Gemini Hydrogen (Low)` · Antigravity | `3.0` / `40.5%` | **`5.5` / `69.0%`** (`14.5/21`, остатки пойманы `exit 1`) | `5м 34с` · подписка |

На ретроспективной проверке всех 10 кодовых прогонов валидаторы `v2.4` дали `0` ложных срабатываний на `5/5` рабочих решений и поймали `5/5` битых/неполных за `< 100` мс. Подробности и ветки кода: [evals/spec-driven-microservices-bench-report.md](evals/spec-driven-microservices-bench-report.md) и [evals/series-d-ledger.md](evals/series-d-ledger.md) *(каталоги `benchmarks/` и `evals/` исключаются при переносе в целевые проекты)*.

---

## Лицензия

MIT
