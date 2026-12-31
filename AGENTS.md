# Карта задач и агентов (Ensemble v2.4)

Короткий вход по принципу **Progressive Disclosure**: открывайте только маршрут, нужный для текущей цели. Работает и через skills (`/build-product`, `/investigate-feature`, `/verify-product`), и напрямую по дереву документов.

## 5 обязательных инвариантов

1. **User-gates не пропускаются:** обязательны `requirements`, `techStack`, `batchApprovals`, а в `greenfield` также `pages` (для `fullstack` и `desktop`) и `prototype` (для `fullstack`).
2. **Read-only аудит vs запись:** перед внешней записью (SSH-деплой, миграции, `git push`, `openspec archive`) фиксируйте цель, затронутые объекты, проверку и **откат** ([agent-contract.md](build-product/references/agent-contract.md)).
3. **Доказательство командой:** не отмечайте тесты/проверки как `passed` без фактического вывода команды (exit 0).
4. **Секреты не коммитятся:** `.ssh/`, `.env`, токены и ключи остаются вне Git.
5. **Честный `reviewMode` и детерминированный `state`:** в односессионном режиме (`inline-role`) ставьте `verification.reviewMode = "self-only"`, а не `"independent"` (проверяется `npm run validate:state`).

## Карта маршрутов по целям

| Цель | Канонический маршрут | Skill |
|------|---------------------|-------|
| Собрать или развить продукт (адаптивный профиль: `fullstack` / `desktop` / `api-only` / `cli-worker`, `MSA` / `modular-monolith` / `single-service`) | [build-product/SKILL.core.md](build-product/SKILL.core.md) | `/build-product` |
| Исследовать фичу в существующем проекте (read-only, brownfield) | [playbooks/09-investigate-feature.md](playbooks/09-investigate-feature.md) | `/investigate-feature` |
| Проверить код, контракты и SLO (5 Conformance Passes) | [.agents/12-verifier.md](.agents/12-verifier.md) + [.agents/13-checker.md](.agents/13-checker.md) | `/verify-product` |
| Детерминированная проверка состояния и архитектуры (< 1 с) | `npm run validate:state` / `npm run validate:arch` / `npm run scaffold:maps` / `npm run render:arch` | — |
| Деплой и откат | [playbooks/06-deploy.md](playbooks/06-deploy.md) + [.agents/09-devops-engineer.md](.agents/09-devops-engineer.md) | — |
| Пострелизные рутины (dead code, фаззинг, CI) | [playbooks/08-verification-and-routines.md](playbooks/08-verification-and-routines.md) | — |
| Передача задачи или эскалация после 3 неудач | [build-product/references/handoff.md](build-product/references/handoff.md) | — |

## Карта 15 агентов

| # | Файл | Роль | Артефакты |
|---|------|------|-----------|
| 00 | [.agents/00-orchestrator.md](.agents/00-orchestrator.md) | Ensemble Coordinator | `.project/state.json`, `.project/board.md` |
| 01 | [.agents/01-system-analyst.md](.agents/01-system-analyst.md) | Системный анализ + `clarify-gate` | `PRODUCT.md`, `DESIGN.md`, `SECURITY.md`, `docs/requirements.md`, `docs/pages-spec.md` |
| 02 | [.agents/02-tech-advisor.md](.agents/02-tech-advisor.md) | Выбор стека | `docs/tech-stack.md` |
| 03 | [.agents/03-prototype-designer.md](.agents/03-prototype-designer.md) | Прототип UI | `prototype/` |
| 04 | [.agents/04-prototype-reviewer.md](.agents/04-prototype-reviewer.md) | Правки прототипа | обновления `prototype/` |
| 05 | [.agents/05-architect.md](.agents/05-architect.md) | DDD-архитектура (`MSA` / `modular-monolith` / `single-service`) | `docs/architecture.md`, `state.services[]` |
| 06 | [.agents/06-api-designer.md](.agents/06-api-designer.md) | OpenAPI / IPC-контракты + БД + `service-map.yaml` | `docs/{unit}/api.yaml` или `ipc.yaml`, `db.md`, `service-map.yaml`, `docs/architecture-map.html` |
| 07 | [.agents/07-backend-engineer.md](.agents/07-backend-engineer.md) | Сервисы / ядро модулей (дефолтный или кастомный стек) | `backend/{unit}/` или `modules/{unit}/` |
| 08 | [.agents/08-backend-test-engineer.md](.agents/08-backend-test-engineer.md) | Backend / модульные тесты + `edge_cases[]` | `backend/*/tests/` или `tests/` |
| 09 | [.agents/09-devops-engineer.md](.agents/09-devops-engineer.md) | Deploy / Desktop Packaging + Rollback | `backend/docker-compose.yaml` или сборка бандлов, `docs/deploy-log.md` |
| 10 | [.agents/10-frontend-engineer.md](.agents/10-frontend-engineer.md) | Frontend (Web API или Desktop IPC) | `frontend/` или нативный UI |
| 11 | [.agents/11-frontend-test-engineer.md](.agents/11-frontend-test-engineer.md) | UI-тесты (Playwright E2E или UI + IPC) | `frontend/tests/` |
| 12 | [.agents/12-verifier.md](.agents/12-verifier.md) | Independent Verifier (5 Conformance Passes) | `VERIFY` в `.project/board.md`, SLO-метрики |
| 13 | [.agents/13-checker.md](.agents/13-checker.md) | Policy & Reasoning Checker | `CHECK` в `.project/board.md` |
| 14 | [.agents/14-routines-engineer.md](.agents/14-routines-engineer.md) | Post-Delivery Routines | аудит дрейфа, фаззинг, CI |
