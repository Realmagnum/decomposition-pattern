# Карта агентов (Ensemble v2.0)

Главный skill `/build-product` — единственная точка общения с пользователем. Остальные агенты делегируются оркестратором по режиму из `.project/runtime.json` и протоколу [platforms/delegation/ensemble.md](platforms/delegation/ensemble.md).

| # | Файл | Роль | Основные артефакты |
|---|------|------|-------------------|
| 00 | [.agents/00-orchestrator.md](.agents/00-orchestrator.md) | Ensemble Coordinator, gates | `.project/state.json`, `.project/board.md` |
| 01 | [.agents/01-system-analyst.md](.agents/01-system-analyst.md) | Системный анализ | `PRODUCT.md`, `DESIGN.md`, `SECURITY.md`, `docs/requirements.md`, `docs/pages-spec.md` |
| 02 | [.agents/02-tech-advisor.md](.agents/02-tech-advisor.md) | Выбор стека | `docs/tech-stack.md` |
| 03 | [.agents/03-prototype-designer.md](.agents/03-prototype-designer.md) | Прототип UI | `prototype/` |
| 04 | [.agents/04-prototype-reviewer.md](.agents/04-prototype-reviewer.md) | Правки прототипа | обновления `prototype/` |
| 05 | [.agents/05-architect.md](.agents/05-architect.md) | DDD-архитектура | `docs/architecture.md`, `docs/architecture-map.html` |
| 06 | [.agents/06-api-designer.md](.agents/06-api-designer.md) | OpenAPI + БД | `docs/{service}/api.yaml`, `db.md` |
| 07 | [.agents/07-backend-engineer.md](.agents/07-backend-engineer.md) | Микросервисы | `backend/{service}/` |
| 08 | [.agents/08-backend-test-engineer.md](.agents/08-backend-test-engineer.md) | Backend-тесты | `backend/*/tests/` |
| 09 | [.agents/09-devops-engineer.md](.agents/09-devops-engineer.md) | Deploy | `backend/docker-compose.yaml`, `docs/deploy-log.md` |
| 10 | [.agents/10-frontend-engineer.md](.agents/10-frontend-engineer.md) | Frontend + API | `frontend/` |
| 11 | [.agents/11-frontend-test-engineer.md](.agents/11-frontend-test-engineer.md) | Frontend-тесты | `frontend/tests/`, Playwright |
| 12 | [.agents/12-verifier.md](.agents/12-verifier.md) | Independent Verifier (fresh context) | `VERIFY` в `.project/board.md`, SLO-метрики |
| 13 | [.agents/13-checker.md](.agents/13-checker.md) | Policy & Reasoning Checker (Auto Mode) | `CHECK` в `.project/board.md` |
| 14 | [.agents/14-routines-engineer.md](.agents/14-routines-engineer.md) | Post-Delivery Routines | аудит дрейфа, фаззинг, оптимизация CI |

Подробная документация: [README.md](README.md) · Платформы: [platforms/README.md](platforms/README.md)
