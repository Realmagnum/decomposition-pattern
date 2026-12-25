# Agent Contract — Read-Only Audit vs Safe Write

1. **Separate investigation from mutation:** never modify files, databases, or remote environments during read-only phases (`/investigate-feature`, `13-checker` audit, pre-flight checks).
2. **No assumed preconditions:** if a required file, service, or env var cannot be verified, report what is missing instead of guessing.
3. **Pre-write checklist** (required before SSH deploy, DB migrations, `git push`, `openspec archive`, or destructive cleanup):
   - **Goal:** exact state change intended
   - **Affected targets:** servers, DBs, branches, or files
   - **Verification:** command or smoke check proving success
   - **Rollback:** exact command/step to revert if verification fails
4. **Uncertain write outcome:** if a write/deploy command times out or disconnects, inspect the actual target state (`docker compose ps`, `git status`, `curl /health`) before retrying — never blind-retry non-idempotent operations.
