---
name: git-file-checkpoint
description: STRICT always-on Git workflow for FindStay. Mandatory on every code/file request with no exceptions: checks existing Git identity before asking, always switches to and works on the dev branch, syncs with origin/dev before editing, commits and pushes directly to origin dev, reconciles remote updates automatically, and ONLY pushes to main when explicitly requested by the user.
---

# Git File Checkpoint (Strict Always-On Rule)

The root `AGENTS.md` remains authoritative. This workflow is **strictly mandatory on
every code- or file-changing request with zero exceptions**. Never wait for the user
to ask you to pull, commit, reconcile, or push to `dev`. A task is **not complete**
until its commit has been pushed to `origin dev` and verified.

**Production safety rule:** `main` is the production release branch (CI runs on both
`dev` and `main`, while hosted production services such as Cloudflare Workers Builds
and Render deploy from `main`). **NEVER** commit or push to `main` unless the user
explicitly asks you to push/merge to `main` (or invokes `deploy-live`), and keep all
Flyway migrations (`api/src/main/resources/db/migration/`) additive and
backward-compatible with `main`.

## 1. Identity, Branch Switch & Pre-Flight Sync (Mandatory Before Any Edit)

Before editing any file on a new request, you **MUST** run these steps in order:

1. **Check Git identity FIRST:** inspect `git config user.name` and
   `git config user.email`.
   - If both are already set (for example, `ObboyeBossman` or whichever teammate's
     local environment is running), **MUST proceed immediately with that existing
     identity** - never prompt for it and never override it.
   - Only if `user.name` or `user.email` is **unset** (such as in a fresh cloud or
     remote container), stop and ask the user for their GitHub username and email,
     configure them (`git config user.name ...` and `git config user.email ...`), and
     then proceed.
2. **Switch to `dev` (mandatory):** check the current branch (`git branch --show-current`).
   - If not on `dev`, immediately switch to `dev` (`git checkout dev`, or
     `git checkout -b dev origin/dev` if `dev` exists only on remote, or
     `git checkout -b dev` from `main` if `dev` does not yet exist).
   - **NEVER** create ad-hoc feature branches, PR branches, or worktrees.
3. **Sync with `origin/dev`:** run `git fetch origin dev main` and check whether
   `origin/dev` is ahead of `HEAD`.
   - If `origin/dev` is ahead, immediately run `git pull --rebase origin dev` before
     making any edits.
   - Never silently discard pre-existing local changes; preserve or reconcile them
     cleanly.
4. **Authentication check:** if Git cannot reach `origin`, stop and request credentials
   through the platform's secure mechanism before editing.

## 2. Strict Checkpoint, Reconcile & Push Cycle (`dev`)

1. Work directly on `dev` and stage ONLY explicit file paths (`git add <file> ...`) -
   **NEVER** use `git add .`, `git add -A`, or `git commit -a`.
2. Before committing, verify safety and cleanliness:
   - Never stage `.env` files, credentials, secrets, or generated `dist/` / `target/`
     build output.
   - Scan staged diffs for accidental tokens (`ghp_`, `github_pat_`) before pushing.
   - Run the relevant FindStay validation commands before committing:
     - `web/` changes: `npm run typecheck && npm run build` (runs `lint:theme` first).
     - `showcase/` changes: `npm run build:showcase`.
     - `api/` changes: `(cd api && mvn -B test)`.
   - Never edit an already-applied Flyway migration under
     `api/src/main/resources/db/migration/`; always add a new versioned,
     backward-compatible migration when schema changes are required.
3. Commit with a clear **Conventional Commit** message (e.g. `feat(web): ...`,
   `fix(api): ...`, `chore: ...`).
4. **Push and auto-reconcile to `origin dev` in real time:** push directly to
   `origin dev` (`git push -u origin dev`).
   - If the push is rejected because `origin/dev` moved ahead while you were working,
     immediately run `git pull --rebase origin dev`, reconcile any conflicts cleanly
     without dropping teammate work, re-verify typecheck/build/tests if a conflict was
     resolved, and push again (`git push origin dev`).
5. **No unpushed work left behind:** never end a code-editing turn with uncommitted
   edits or unpushed commits on `dev` unless blocked by a failing build/test or missing
   credentials (in which case state the exact blocker).

## 3. Promoting `dev` to `main` (ONLY on Explicit User Request)

Only when the user explicitly requests pushing/merging to `main` (or invokes
`deploy-live`):

1. Ensure `dev` is clean, verified, and pushed to `origin dev`.
2. Fetch `origin main` (`git fetch origin main`), switch to `main`
   (`git checkout main`), and sync (`git pull --rebase origin main`).
3. Merge `dev` into `main` (`git merge dev`), resolve any conflicts cleanly, and
   re-verify the build/tests.
4. Push to `origin main` (`git push origin main`).
5. Immediately switch back to `dev` (`git checkout dev`) so all subsequent work stays
   on `dev`.

## 4. Hard Safety Boundaries

- **NEVER** push directly to `main` without an explicit user request.
- **NEVER** print, log, inspect, embed, or persist tokens in files inside the repository
  (including gitignored files), output, remote URLs, git config, or commit messages.
- **NEVER** force-push or rewrite history that is already on `origin/dev` or
  `origin/main`.
- Always verify the relevant FindStay build/test checks pass with zero errors before
  pushing code changes.
