# FindStay agent guide

## Product and current state

FindStay is a Ghana-focused accommodation marketplace and property-management system for guests, property owners/staff, and platform administrators. It supports local verification, availability, protected bookings, Mobile Money/card payments, and owner operations.

This repository is a foundation, not a completed product: `web/src/App.tsx` is intentionally empty; API modules currently contain boundary placeholders. The database structure is real — `db/migration` builds all 34 Sprint 1 tables (`V1_03`–`V1_12`, from the approved ERD; lookup seed values are T15's) — but no story code uses it yet. Do not present planned features as implemented.

## Map

- `web/` — React + TypeScript + Vite application for guests, owners, and admins.
- `api/` — Java 21 / Spring Boot 3 modular monolith with Spring Modulith and Flyway/PostgreSQL.
- `docs/` — approved requirements, architecture contracts, sprint material, and evidence; it is the product source of truth.
- `showcase/` — separate Vite site for sprint-progress presentation, not the product UI.
- `scripts/` — maintenance utilities; `sync-project.mjs` reads the Trello delivery board and refreshes cached evidence.

## Context before changing code

1. Read the nearest `AGENTS.md` for the directory being changed.
2. Start with `docs/overview.md`; follow only the requirement, story, or rule documents relevant to the request. Do not bulk-read `docs/`.
3. For application or schema work, read `docs/rules/architecture-and-security.md`, `docs/rules/module-boundaries.md`, and `docs/rules/no-conflict-contract.md`.
4. For a story-sized change, use the repo skill `$findstay-story-delivery`.
5. For project discovery, backlog, sprint, team-assignment, or Trello board work, use `$findstay-scrum`.

## Non-negotiable platform rules

- Browser business-data access goes through `/api/v1/...`; Supabase is for Auth only. The API validates Supabase JWTs via JWKS.
- Enforce organisation isolation (`OrgScope`) on every owner-scoped read or write.
- Store money as integer GHS pesewas, keep timestamps in UTC, and format for `Africa/Accra` only at presentation boundaries.
- Protect sensitive data: no secrets in source; private documents use authorised, short-lived access; audit sensitive actions.
- Keep database migrations, REST contracts, and domain events backward compatible and additive. Never edit an applied Flyway migration.
- No hard-coded visual values in UI code: colours, spacing, sizes, radii, shadows, fonts, z-index and durations come from `web/src/theme/tokens.css` via Tailwind classes (`docs/rules/design-system-and-theming.md`; guard: `npm run lint:theme`).
- Cross-module API code uses `shared`, public `api` packages, or domain events—not another module's `internal` package, entity, or repository.

## Useful commands

Run from the repository root unless stated otherwise:

```bash
npm run typecheck              # web TypeScript check
npm run lint:theme             # design-token guard (no hard-coded visual values)
npm run build                  # web production build (runs the guard first)
npm run build:showcase         # progress-showcase build
(cd api && mvn test)           # API tests and Modulith boundary check
npm run sync:project           # authenticated Trello board refresh; deliberate, not routine
```

Do not edit generated `dist/` output or commit secrets. When configuration changes, update the appropriate checked-in `.env.example` without values. Keep a change focused; update requirements, decision, or evidence documents only when the behaviour or delivery record changes.

## Git & Branching Rules (Strict & Mandatory - No Exceptions)

- **ALL day-to-day agent work MUST be done on the `dev` branch.**
- **NEVER** commit or push directly to `main` unless the user **explicitly requests**
  pushing/merging to `main` (for example: "go live", "deploy", "push to main", or
  "merge dev to main").
- **NEVER** create ad-hoc feature branches, PR branches, or worktrees. No exceptions.
- **STRICT ALWAYS-ON `git-file-checkpoint` RULE:** Every agent MUST execute this
  workflow automatically on **every single code/file request** without waiting for the
  user to say "pull", "commit", "reconcile", or "push":
  1. **Resolve the true Git identity FIRST (before asking or committing):** inspect
     local/global Git config (`git config --show-origin user.name` / `user.email`) and
     any available local CLI or environment identity sources (such as `gh auth status` /
     `gh api user`, `GIT_AUTHOR_*`, or credential helper).
     - Never hardcode, assume, or copy a repo owner's or teammate's identity.
     - If a true local/CLI identity exists, use it immediately without prompting; if
       Git config is unset or conflicts with the active authenticated CLI account,
       configure repo-local `git config user.name` and `git config user.email` to match that true
       identity first.
     - Only if no true identity can be determined from any local config or CLI source
       (or if sources conflict ambiguously), stop and ask the user for their name and
       email, configure them locally, and then proceed.
  2. **Switch to `dev` & sync BEFORE editing (mandatory):**
     - Ensure the active branch is `dev` (`git checkout dev`, or
       `git checkout -b dev origin/dev` if `dev` exists only on remote, or
       `git checkout -b dev` from `main` if `dev` does not yet exist).
     - Run `git fetch origin dev main`; if `origin/dev` is ahead, immediately run
       `git pull --rebase origin dev` before touching any file.
  3. **Validate, commit & push directly to `origin dev` (mandatory):** run the relevant
     checks (`npm run typecheck && npm run build` for `web/`, `(cd api && mvn -B test)`
     for `api/`, `npm run build:showcase` for `showcase/`), stage files explicitly
     (`git add <file> ...` - NEVER `git add .` or `git add -A`), scan the staged diff
     for secrets (`ghp_`, `github_pat_`), use **Conventional Commits** (e.g.
     `feat(web): ...`, `fix(api): ...`, `chore: ...`), and push directly to
     `origin dev`. A task is **NOT complete** while edited files remain uncommitted or
     unpushed to `origin dev`.
  4. **Auto-reconcile on push (mandatory):** if `origin/dev` moved ahead while you were
     working, immediately run `git pull --rebase origin dev`, resolve any conflicts
     cleanly without losing teammate changes, re-verify the build/tests, and push to
     `origin dev`. NEVER leave the repository diverged or unpushed.
  5. **Promoting `dev` to `main` (ONLY on explicit user request):** use the on-demand
     `deploy-live` skill when the user explicitly asks to go live / deploy / push to
     `main` - verify checks on `dev`, switch to `main`, `git pull --rebase origin main`,
     `git merge dev`, push `origin main`, and immediately switch back to `dev`.

## Release & Git Skills

Repository skills live in `.agents/skills/`:

| Skill | Path | Activation |
|---|---|---|
| `git-file-checkpoint` | `.agents/skills/git-file-checkpoint/SKILL.md` | Always-on (every code/file request, works on `dev`) |
| `deploy-live` | `.agents/skills/deploy-live/SKILL.md` | On-demand ONLY (when user asks to "go live", "deploy", or "push to main") |

- `deploy-live` is **STRICTLY ON-DEMAND**: activate it **only** when the user
  explicitly requests going live or deploying. **NEVER** trigger it automatically and
  **NEVER** ask the user whether to go live after regular `dev` work.
