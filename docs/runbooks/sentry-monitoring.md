# Sentry Error Monitoring & Slack Alerts

FindStay uses Sentry for both the web frontend (`@sentry/react` + `@sentry/vite-plugin`) and the Spring Boot API (`sentry-spring-boot-starter-jakarta`).

## Environment & Release Configuration

Events are only sent when the environment is `staging` or `prod` (`dev` and local runs are disabled and dropped in `beforeSend`). `sendDefaultPii` is disabled on both tiers, and `beforeSend` scrubs passwords, tokens, `Authorization` / `Cookie` headers, cookies, emails, and Ghana Card / personal fields.

### Web (`web/.env.example`)
- `VITE_SENTRY_DSN` — Sentry DSN for the web project (set in Cloudflare Workers Builds for staging/prod)
- `VITE_SENTRY_ENVIRONMENT` — `staging` or `prod` (defaults to `dev` locally)
- `VITE_SENTRY_RELEASE` — release tag (e.g. git SHA)
- `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` — build-time source map upload (hidden source maps are uploaded and deleted from `dist/` after upload)

### API (`api/.env.example`)
- `SENTRY_DSN` — Sentry DSN for the API project (set in Render for staging/prod)
- `SENTRY_ENVIRONMENT` — `staging` or `prod` (defaults to `dev` locally)
- `SENTRY_RELEASE` — release tag (e.g. git SHA)

## Production Slack Alert Rules (Sentry Dashboard)

Configure these alert rules in Sentry (**Alerts → Create Alert**) for **both** the web and API projects, filtered to `environment:prod` (never fire on every event):

1. **New Issue Alert (Prod)**
   - **Condition:** `A new issue is created`
   - **Filter:** `The event's environment value equals prod`
   - **Action:** `Send a notification to the FindStay Slack channel`
2. **Regression Alert (Prod)**
   - **Condition:** `An issue changes state from resolved to unresolved`
   - **Filter:** `The event's environment value equals prod`
   - **Action:** `Send a notification to the FindStay Slack channel`
3. **Error Spike Alert (Prod)**
   - **Condition:** `Number of events in an issue is more than 10 in 5 minutes` (or Metric Alert for total error rate spike > 10 events / 5 min)
   - **Filter:** `The event's environment value equals prod`
   - **Action:** `Send a notification to the FindStay Slack channel`
   - **Action interval:** `30 minutes` (prevents Slack flooding during an outage)
