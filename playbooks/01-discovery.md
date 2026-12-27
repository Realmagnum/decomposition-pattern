# Playbook 01: Discovery

**Agent:** 01-system-analyst, 02-tech-advisor  
**Outputs:** `docs/requirements.md`, `docs/tech-stack.md`, `docs/pages-spec.md`

## Steps

1. Orchestrator greets user, asks for initial product description (and detects `profile.mode = "brownfield"` if working inside an existing codebase)
2. Orchestrator asks targeted questions from `build-product/references/question-bank.md` (batch in 2–3 messages max; include delivery surface: `fullstack`, `desktop`, `api-only`, or `cli-worker`)
3. Task → System Analyst: write `requirements.md` (in `brownfield`, map existing modules/contracts first)
4. Gate: user approves requirements
5. Task → Tech Advisor: write `tech-stack.md` with 3 options (stack + topology: `microservices`, `modular-monolith`, or `single-service`)
6. Gate: user picks stack & topology → Orchestrator locks `state.profile` (`mode`, `topology`, `surface`, `stackPreset`)
7. *(When `profile.surface` is `"fullstack"` or `"desktop"`)* Task → System Analyst: write `pages-spec.md` (routes or desktop windows/dialogs)
8. *(When `profile.surface` is `"fullstack"` or `"desktop"`)* Gate: user approves screen list

## OpenSpec

```bash
/openspec-propose "ProjectName — initial requirements"
```

Create `PRODUCT.md`, `DESIGN.md`, and `SECURITY.md` from `templates/docs/` alongside `docs/requirements.md` and `openspec/changes/{id}/specs/`.

## Quality checklist

- [ ] Every user role has defined permissions
- [ ] Every entity has CRUD or read-only scope defined
- [ ] Every page has route, name, functionality, roles
- [ ] NFR section covers scale, language, security
