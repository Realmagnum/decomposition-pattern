# Clarify Gate — 9 Distributed Ambiguity Dimensions

Close every applicable dimension **before** writing code or finalizing a multi-service plan. Answering one dimension does not close another.

| # | Dimension | What must be explicit | Error class prevented |
|---|-----------|----------------------|-----------------------|
| 1 | **Public entry point** | Exact `api-gateway` route vs internal-only RPC | Missing gateway route / bypassing gateway |
| 2 | **State owner (system-of-record)** | Which single service owns and mutates each entity | Cross-service DB writes / split-brain |
| 3 | **Trusted identity source** | JWT `sub`/claims vs request body | Spoofed `user_id` / `worker_id` |
| 4 | **Event ordering & terminal guards** | Can a late/replayed event overwrite a final status? | Zombie state transitions |
| 5 | **Delivery & deduplication** | `dedup_key` + `on_duplicate` on *every* consumer | Duplicate notifications / double charges |
| 6 | **Numeric limits (exact boundary)** | Inclusive vs exclusive (`< N` before increment) | Off-by-one retry/quota bugs |
| 7 | **Join keys & canonical dictionary** | Exact IDs and shared enum/code values across services & seeds | `city-msk` vs `moscow` silent mismatch |
| 8 | **Terminal branches (including #1)** | Transition + user notification on every dead-end | Stuck pending records |
| 9 | **Atomic write path** | Outbox / same-TX vs direct publish | Lost events or phantom publishes |
