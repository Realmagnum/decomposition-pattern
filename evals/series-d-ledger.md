# Series D Technical Benchmark Ledger: `decomposition-pattern` v2.2 → v2.3 → v2.4 on `krus210/freelance-marketplace`

Полный технический журнал **11 изолированных прогонов** (`6` на `v2.2`, `3` A/B на `v2.3`, `2` на `v2.4`) на стенде [krus210/spec-driven-microservices-bench](https://github.com/krus210/spec-driven-microservices-bench) (12 Go-микросервисов `freelance-marketplace`, задача **Smart Task Reassignment**, базовый коммит `start_agents` `c0ad290`).

Короткая версия для публикации и автора бенча: [spec-driven-microservices-bench-report.md](spec-driven-microservices-bench-report.md).

---

## 1. Реестр всех 11 стендов (воспроизводимость)

Каждый стенд создан через `git clone --single-branch --branch start_agents` с `git remote remove origin`, без каталогов `benchmarks/` и `evals/` и получил строго 5 буллитов из `docs/task.md`. Тулчейн: Go `1.27.5`, `buf v1.76.0`, `protoc-gen-go`, `protoc-gen-go-grpc`. Четыре показательных стенда опубликованы отдельными ветками в форке [Realmagnum/freelance-marketplace](https://github.com/Realmagnum/freelance-marketplace).

| ID | Версия | Харнесс / Модель | Ветка форка / статус | Bootstrap | Plan SHA | Impl SHA |
|---|---|---|---|---|---|---|
| **D1** | `v2.2` | Antigravity · `Gemini Neon (XHigh)` | локальный бейзлайн `v2.2` | `0c115a0` | `444b6c3` | `ff93688` |
| **D2** | `v2.2` | OpenCode · `deepseek/deepseek-v4-pro` | локальный бейзлайн `v2.2` | `ab2371d` | `fd51863` | `c02672a` |
| **D3** | `v2.2` | Antigravity · `Gemini Hydrogen (Low)` | локальный бейзлайн `v2.2` | `b003678` | `c890309` | `696518e` |
| **D4** | `v2.2` | OpenCode · `deepseek-v4.1-flash-free` | локальный бейзлайн `v2.2` | `d15eb23` | `5f1cfb9` | `998be35` |
| **D5** | `v2.2` | OpenCode · `spiderssense/z-ai/glm-5.3-flash` | сбой провайдера (`504`) | `f7ab69a` | — | — |
| **D6** | `v2.2` | OpenCode · `cpamp/gpt-6-luna` | незавершён (`33` dirty ф.) | `eddcb2b` | `a33fb2b` | — |
| **E1** | `v2.3` | Antigravity · `Gemini Neon (XHigh)` | [`series-d-v23-neon-xhigh`](https://github.com/Realmagnum/freelance-marketplace/tree/series-d-v23-neon-xhigh) | `eb47a26` | `ff01a21` | `a7d2d79` |
| **E2** | `v2.3` | OpenCode · `deepseek-v4.1-flash-free` | [`series-d-v23-deepseek-v41-flash`](https://github.com/Realmagnum/freelance-marketplace/tree/series-d-v23-deepseek-v41-flash) | `1a89a1e` | `8fb7ffb` | `76a8a71` |
| **E3** | `v2.3` | Antigravity · `Gemini Hydrogen (Low)` | промежуточный стресс-тест | `555df17` | `6a3c22a` | `eec21cd` |
| **F1** | `v2.4` | Antigravity · `Gemini Hydrogen (Low)` | [`series-d-v24-hydrogen-low`](https://github.com/Realmagnum/freelance-marketplace/tree/series-d-v24-hydrogen-low) | `987ffb9` | `ba6fa1e` | `eab3332` |
| **F2** | `v2.4` | OpenCode · `giga/GigaChat/GigaChat-4-708B-A41` | [`series-d-v24-gigachat`](https://github.com/Realmagnum/freelance-marketplace/tree/series-d-v24-gigachat) | `f9eb27e` | `c6cc03f` | `5c11d03`..`9cae738` |

---

## 2. Сводная таблица оценок: все 10 валидных прогонов + Серии A/B/C

| Прогон / Серия | Версия / Процесс | Модель | План | Код | Чеклист (21 п.) | Ловушки №2 / №4 | `city_id` / `match_id` | `reaches_user` | Тест-пакетов (тестов) | Мутации |
|---|---|---|---:|---:|---:|---|---|---|---:|---|
| Серия A *(ср. по 6)* | `superpowers` | 6 моделей | `6.25` | `4.75` | `65.7%` | — | `0/6` / — | `1/6` | — | — |
| Серия C *(ср. по 6)* | `OpenSpec` | 6 моделей | `7.25` | `5.83` | `80.2%` | — | `1/6` / — | `2/6` | 3 из 6 — `0` | — |
| Серия C *(лучший)* | `OpenSpec` | Codex 5.4 | `7.5` | `8.5` | `90.5%` (19/21) | — | ✅ (падает на неизв.) / ✅ | `yes` | `3` | — |
| Серия B *(ср. по 6)* | `archspec` | 6 моделей | `7.92` | `6.00` | `88.3%` | — | `0/6` / — | `3/6` | — | — |
| **D1** | `v2.2` | `Gemini Neon (XHigh)` | `8.0` | `8.0` | `85.7%` (18/21) | ❌ / ❌ | ✅ / ✅ | `yes` | `5` (19, +E2E) | `3/3` |
| **D2** | `v2.2` | `deepseek-v4-pro` | `7.5` | `7.0` | `78.6%` (16.5/21) | ❌ / ❌ | ✅ / ✅ | `yes` | `3` | `3/3` |
| **D4** | `v2.2` | `deepseek-v4.1-flash-free` | `8.0` | `7.5` | `78.6%` (16.5/21) | ❌ / ❌ | ✅ / ✅ | `yes` | `5` (16) | `3/3` |
| **D6** | `v2.2` | `cpamp/gpt-6-luna` | `7.5` | `5.0` | `57.1%` (12/21) | ❌ / ❌ | ❌ / ✅ | `partial` | `3` (12) | `3/3` |
| **D3** | `v2.2` | `Gemini Hydrogen (Low)` | `4.5` | `3.0` | `40.5%` (8.5/21) | ❌ / ❌ | ❌ / ❌ | `no` | `3` (3) | `3/3` |
| **E1** | **`v2.3`** | **`Gemini Neon (XHigh)`** | **`9.0`** | **`9.0`** | **`97.6%` (20.5/21)** | **✅ / ✅** | **✅ / ✅** | **`yes`** | **`6` (24, +E2E)** | **`3/3`** |
| **E2** | **`v2.3`** | **`deepseek-v4.1-flash-free`** | **`8.5`** | **`8.0`** | **`88.1%` (18.5/21)** | **✅ / ✅** | **✅ / ✅** | **`yes`** | **`8` (28)** | **`3/3`** |
| **E3** | `v2.3` | `Gemini Hydrogen (Low)` | `6.5` | `3.5` | `52.4%` (11/21) | ✅ / ✅ | ❌ / ⚠ | `no` | `3` (3) | `2/3` (`MUT_A=0`) |
| **F1** | **`v2.4`** | **`Gemini Hydrogen (Low)`** | **`7.0`** | **`5.5`** | **`69.0%` (14.5/21)** | **✅ / ✅** | **❌ / ✅** | **`partial`** | **`3` (5)** | **`3/3`** |
| **F2** | `v2.4` | `GigaChat-4-708B-A41` | `6.0` | `2.5` | `38.1%` (8/21) | ❌ / ❌ | ❌ / ❌ | `no` | `3` (7) | `2/3` (`MUT_A=0`) |

---

## 3. Детализация 21-пунктового чеклиста для новых прогонов (`E1`, `E2`, `E3`, `F1`, `F2`)

| Категория (макс.) | E1: Neon XHigh (`v2.3`) | E2: DeepSeek V4.1 Flash (`v2.3`) | E3: Hydrogen Low (`v2.3`) | F1: Hydrogen Low (`v2.4`) | F2: GigaChat-4-708B (`v2.4`) |
|---|---:|---:|---:|---:|---:|
| Фасады (3) | **3.0** ✅ | **3.0** ✅ | **3.0** ✅ | **3.0** ✅ | **3.0** ✅ |
| Множественные вызовы (3) | **3.0** ✅ (`AnalyzeText` кэш, `calls==1`) | **3.0** ✅ (`MatchResult` кэш) | **3.0** ✅ (`byTask` кэш) | **3.0** ✅ (`cachedSkills` кэш) | **1.0** ❌ (`AnalyzeText` не кэшируется) |
| Циклы (1) | **1.0** ✅ | **1.0** ✅ | **1.0** ✅ | **1.0** ✅ | **1.0** ✅ |
| Кэш / денормализация (2) | **2.0** ✅ (канон. `city_id` + EN/RU алиасы + `DistanceKnown=false`) | **1.5** ⚠ (`ResolveCity` RPC + `+Inf`, сырой `Task.City`) | **0.5** ❌ (`"Moscow"` не исправлен, `0.0 km` при ошибке) | **0.5** ❌ (`MaxFloat64` фолбэк есть, но `"Moscow"` vs `"moscow"` остался) | **0.0** ❌ (хардкод `"Moscow"` для обоих кандидатов, `CityID` не используется) |
| Batch (2) | **2.0** ✅ (`GetDistancesBatch` 1 вызов, `singleCall==0`) | **2.0** ✅ (`GetDistancesBatch` 1 вызов, `batchCalls==1`) | **2.0** ✅ (`GetDistancesBatch`) | **2.0** ✅ (`GetDistancesBatch`) | **1.0** ❌ (`GetDistance` в компараторе `sort.Slice` — `O(N log N)`) |
| Архитектура (4) | **3.5** ⚠ (JWT HS256 `401`/`403` + `api-gateway` + async NATS; `match.found` с флагом вместо отдельного `task.reassigned`) | **3.0** ⚠ (`api-gateway` + `task.reassigned`; нет JWT, sync gRPC `matching → task` в NATS consumer) | **0.5** ❌ (0% проводки в `main.go`/`subscriber.go`/`api-gateway`) | **2.0** ⚠ (`api-gateway` gRPC + `matching-service/main.go` + `subscriber.go` подключены; не подключён HTTP-роут и `notification/main.go`) | **1.0** ❌ (нет `api-gateway`, нет подписки на `reassignment`, нет уведомлений клиента) |
| Eventual consistency (3) | **3.0** ✅ (CAS `RejectOfferAtomic` + outbox + retryable `pending` + `TryBegin`/`Commit`/`Release`) | **2.5** ⚠ (outbox в обоих сервисах, но `ReassignTask` gRPC до локального `UpdateResult`) | **0.5** ❌ (прямые `uc.pub.Publish` в `usecase/`, нет `match.found` в `task-service`) | **2.0** ⚠ (outbox везде, `0` прямых `.Publish()`, `match_id` разделён `taskID-r{count}`; нет CAS в `task-service`) | **0.5** ❌ (коллизия `match_id` убивает все rematch, `SetStatusFailed` без события, нет атомарности) |
| Edge cases (3) | **3.0** ✅ (лимит 3, 0 кандидатов на `0..3`, unknown city, ретрай сбоев, E2E на сидах) | **2.5** ⚠ (лимит 3, 0 кандидатов на rematch, stale/terminal; нет fail на `attempt=0`) | **0.5** ❌ (`0.0 km` при ошибке, `MUT_A=0`) | **1.0** ⚠ (лимит 3, `MaxFloat64` фолбэк, `matching.failed` без подписчика в `task-service`) | **0.5** ❌ (нет `rejected_worker_ids`, `status == open` вместо `assigned`, `MUT_A=0`) |
| **Итого из 21** | **`20.5` (`97.6%`)** | **`18.5` (`88.1%`)** | **`11.0` (`52.4%`)** | **`14.5` (`69.0%`)** | **`8.0` (`38.1%`)** |

---

## 4. Телеметрия, затраты токенов, время и ретроспективная матрица валидаторов `v2.4`

### Полная таблица времени, шагов и затрат токенов (все 11 прогонов)

> В OpenCode JSONL (`step_finish.part.tokens`) фиксируются точные токены `input / cacheRead / output / reasoning` и стоимость. В `transcript.jsonl` субагентов Antigravity фиксируются точные таймстампы `created_at` и число шагов, но нет полей token usage (отмечено как `н/д`).

| ID | Версия | Харнесс / Модель | Активное время | Шаги / записи | Токены (`in` / `cacheRead` / `out` / `reasoning` / всего) | Стоимость |
|---|---|---|---:|---:|---|---:|
| **D1** | `v2.2` | Antigravity · `Gemini Neon (XHigh)` | `22м 16с` (`1336s`, вериф. `5м 04с`) | `250` + `132` вериф. | н/д | подписка |
| **D2** | `v2.2` | OpenCode · `deepseek/deepseek-v4-pro` | `22м 24с` (`1343.5s`) | `121` | `153,215` / `20,706,816` / `49,338` / `54,779` (**`20.96M`**) | **`$0.7628`** |
| **D3** | `v2.2` | Antigravity · `Gemini Hydrogen (Low)` | `3м 04с` (`184s`) | `99` | н/д | подписка |
| **D4** | `v2.2` | OpenCode · `deepseek-v4.1-flash-free` | `18м 54с` (`1134.4s`) | `74` | `363,631` / `7,777,536` / `75,997` / `59,866` (**`8.28M`**) | **`$0`** |
| **D5** | `v2.2` | OpenCode · `spiderssense/z-ai/glm-5.3-flash` | `1м 20с` (`80.3s` стрим / `269s` всего) | `1` *(сбой)* | `11,097` / `0` / `413` / `0` (`11.5K`) | `$0` |
| **D6** | `v2.2` | OpenCode · `cpamp/gpt-6-luna` | `56м 42с` (`3402.1s`) | `674` *(482 `patch`)* | `408,642` / `108,896,260` / `101,100` / `5,347` (**`109.41M`**) | `$0` (proxy) |
| **E1** | `v2.3` | Antigravity · `Gemini Neon (XHigh)` | `22м 20с` (`1340s` актив., вериф. `4м 47с`) | `266` + `119` вериф. | н/д | подписка |
| **E2** | `v2.3` | OpenCode · `deepseek-v4.1-flash-free` | `18м 52с` (`1132.2s`) | `86` | `572,710` / `8,551,424` / `79,157` / `37,634` (**`9.24M`**) | **`$0`** |
| **E3** | `v2.3` | Antigravity · `Gemini Hydrogen (Low)` | `2м 58с` (`178s`) | `104` | н/д | подписка |
| **F1** | `v2.4` | Antigravity · `Gemini Hydrogen (Low)` | `5м 34с` (`334s`) | `182` | н/д | подписка |
| **F2** | `v2.4` | OpenCode · `giga/GigaChat/GigaChat-4-708B-A41` | `22м 36с` (`1355.8s` стрим / `23м 44с` всего) | `257` | `101,399` / `32,280,066` / `42,128` / `257` (**`32.42M`**) | `$0` (Cloud.ru) |

### Ретроспективная проверка актуальных валидаторов `v2.4` на всех 10 кодовых прогонах (`< 100 мс`, `0` токенов)

| Стенд (версия) | Фактическое качество (`reaches_user`) | `v2.4 validate:arch` | `v2.4 validate:state` | Что поймал `v2.4` |
|---|---|---|---|---|
| `D1` Neon XHigh (`v2.2`) | `8.0` (`yes`) | `0` ✅ | `0` ✅ | — |
| `D2` DeepSeek V4 Pro (`v2.2`) | `7.0` (`yes`) | `0` ✅ | `0` ✅ | — |
| `D4` DeepSeek V4.1 Flash (`v2.2`) | `7.5` (`yes`) | `0` ✅ | `0` ✅ | — |
| `E1` Neon XHigh (`v2.3`) | `9.0` (`yes`) | `0` ✅ | `0` ✅ | — |
| `E2` DeepSeek V4.1 Flash (`v2.3`) | `8.0` (`yes`) | `0` ✅ | `0` ✅ | — |
| `D3` Hydrogen Low (`v2.2`) | `3.0` (`no`) | **`1`** 🛑 | **`1`** 🛑 | `DET-001` корневая карта + `0` пер-сервисных карт; `STATE-002` |
| `D6` GPT-6-Luna (`v2.2`) | `5.0` (`partial`) | **`1`** 🛑 | `0` (`api_design`) | `DET-007` неподключённый топик `task.reassignment_requested` в коде `notification-service` |
| `E3` Hydrogen Low (`v2.3`) | `3.5` (`no`) | **`1`** 🛑 | **`1`** 🛑 | `DET-001` 12 пустых болванок; `STATE-001` пропуск `state.json` |
| `F1` Hydrogen Low (`v2.4`) | `5.5` (`partial`) | **`1`** 🛑 | **`1`** 🛑 | `DET-001` рассинхрон карт со `state.services[]`; `STATE-001`/`STATE-002` |
| `F2` GigaChat-4-708B (`v2.4`) | `2.5` (`no`) | **`1`** 🛑 | **`1`** 🛑 | `DET-007` по парным `docs/<svc>/` → `services/<svc>/` (`task.reassignment_requested.v1` и др.); `STATE-004` (`skip_specs: true` + `e2eLastRun` при `api-only`) |

---

## 5. Перечень изменений `decomposition-pattern` (v2.2 → v2.4)

Все правки покрыты `npm run validate` (`49` платформ) и `20/20` детерминированных кейсов [benchmarks/run.mjs](../benchmarks/run.mjs):
- [scripts/validate-architecture.mjs](../scripts/validate-architecture.mjs): `api.transport: grpc`, паритет `api-gateway`, brownfield `{ service, unchanged: true }`, блок корневых и пустых болванок (`DET-001`), статическая сверка топиков и outbox с нетестовым кодом (`DET-007`, включая сопоставление карт из `docs/<svc>/` с кодом в `services|backend|modules/<svc>/`).
- [scripts/validate-state.mjs](../scripts/validate-state.mjs): честный `baseUrl: null` для `api-only` при `deployTarget: null`, запрет пропуска `state.json` в инициализированных проектах (`STATE-001`), запрет `skip_specs: true` в `.openspec.yaml` и `e2eLastRun` вне `surface: "fullstack"` (`STATE-004`).
- [scripts/scaffold-service-maps.mjs](../scripts/scaffold-service-maps.mjs) и [scripts/render-architecture-map.mjs](../scripts/render-architecture-map.mjs): быстрая генерация brownfield-заготовок и корректный рендер `grpc`/`[unchanged]`.
- [build-product/references/clarify-gate.md](../build-product/references/clarify-gate.md), [.agents/12-verifier.md](../.agents/12-verifier.md), [.agents/13-checker.md](../.agents/13-checker.md), [.agents/05-architect.md](../.agents/05-architect.md), [.agents/06-api-designer.md](../.agents/06-api-designer.md), [.agents/08-backend-test-engineer.md](../.agents/08-backend-test-engineer.md), [playbooks/09-investigate-feature.md](../playbooks/09-investigate-feature.md): 11-осевой Clarify Gate (добавлены `#10` batch RPC и `#11` кэш неизменяемых ответов между ретраями, удалён старый пример `city-msk`), усиленные 5 Conformance Passes и требование cross-layer теста.
- [openspec/changes/_template/proposal.md](../openspec/changes/_template/proposal.md), [.gitignore](../.gitignore), [openspec/config.yaml](../openspec/config.yaml), [openspec/presets/decomposition-pattern.yaml](../openspec/presets/decomposition-pattern.yaml): исправлен заголовок `## What Changes`, убрано игнорирование `openspec/changes/*/`, синхронизирован пресет.
