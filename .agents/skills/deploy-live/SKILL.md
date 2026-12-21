---
name: deploy-live
description: On-demand production release skill for FindStay. ONLY invoke when the user explicitly asks to "go live", "deploy", "deploy frontend", "release", or "push to main" (never invoke or prompt unasked). Verifies FindStay builds/tests on dev, merges dev into main, pushes origin main to trigger production deploys, and immediately switches back to dev.
---

# Deploy Live (`dev` -> `main` -> Production)

Use this skill **ONLY when the user explicitly requests going live or deploying** (for
example: "go live", "deploy", "deploy frontend", "ship to production", or "push to
main"). **NEVER** trigger this skill automatically and **NEVER** ask the user whether
they want to go live after normal `dev` work.

## What Going Live Does

- Pushing `main` triggers FindStay's production deployment pipeline (Cloudflare Workers
  Builds for `web/` and Render for `api/`, plus GitHub Actions CI verification).
- Keep all Flyway migrations (`api/src/main/resources/db/migration/`) additive and
  backward-compatible so releases roll out cleanly.

## Release Procedure (Execute in Order)

1. **Check Git identity first:**
   - Run `git config user.name` and `git config user.email`.
   - Use the existing identity silently if set; only ask and configure if unset.
2. **Sync `dev` and verify clean state:**
   - Ensure you are on `dev` (`git checkout dev`).
   - Run `git fetch origin dev main`.
   - If `origin/dev` is ahead, run `git pull --rebase origin dev`.
   - If there are any uncommitted changes intended for release, commit them explicitly
     and push to `origin dev` first; never leave dirty uncommitted release files behind.
3. **Verify production checks before merging:**
   - Run `npm run typecheck && npm run build` (which runs `npm run lint:theme` first)
     and confirm **zero errors**.
   - If `api/` changed since the last release, run `(cd api && mvn -B test)` and
     confirm all tests and Spring Modulith boundary checks pass.
   - If `showcase/` changed since the last release, run `npm run build:showcase`.
   - If any check fails, **STOP immediately** - do not merge or push to `main`.
4. **Promote `dev` to `main`:**
   - Run `git checkout main`.
   - Run `git pull --rebase origin main`.
   - Run `git merge dev` (prefer fast-forward when possible; if a merge conflict occurs,
     resolve cleanly without dropping teammate changes and re-run the affected
     build/tests before continuing).
   - Scan the diff (`git diff origin/main..HEAD`) for accidental secrets
     (`ghp_`, `github_pat_`).
   - Push to `origin main` (`git push origin main`).
5. **Immediately return to `dev` (mandatory):**
   - Run `git checkout dev`.
   - If `main` had commits not yet on `dev`, fast-forward `dev` (`git merge --ff-only main && git push origin dev`).
   - Confirm `git status -sb` shows `dev...origin/dev` cleanly so all subsequent work
     never touches `main`.
6. **Report the release concisely:**
   - Share the promoted commit range (`<old_sha>..<new_sha>`), confirm the branch is
     back on `dev`, and note that production auto-deploy has been triggered from `main`.

## Hard Safety Rules

- **NEVER** force-push `main` or rewrite `origin/main` history.
- **NEVER** leave the local repository checked out on `main` after deploying.
- **NEVER** deploy if TypeScript, `lint:theme`, Vite build, or Maven tests fail.
