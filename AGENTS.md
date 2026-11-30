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

## Git workflow & identity

- Work on `dev`; never push directly to the protected branch (`main`). The `staging` branch was removed on 2026-11-30; `dev` is the integration branch and hosted environments deploy from their connected sources.
- Ensure the local Git commit identity is set to `ObboyeBossman` (`obboyebossman@gmail.com`) before committing.
