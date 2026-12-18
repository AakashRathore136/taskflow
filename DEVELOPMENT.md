# Development
Needs Node 22, Postgres 16, Redis 7 (`docker compose up -d postgres redis`, or local installs; default URLs are in `.env.example`).

For the full Docker setup, copy `.env.example` to `.env`, set `ADMIN_EMAILS` to the email address you will register with, then run `docker compose up --build`. This grants access to the shared Workers and Queues views; no account is an administrator by default. To apply a changed admin list, run `docker compose up -d --force-recreate api`.

```
npm ci && npm run migrate
ADMIN_EMAILS=you@example.com npm run api     # :4000
npm run worker                               # run several for concurrency
cd web && npm ci && npm run dev              # :3000, proxies /api to :4000 (API_URL overrides)
npm run typecheck
```
Layout: `src/` API and worker, `schema.sql` (idempotent migration), `test/` integration tests, `scripts/bench.ts`, `web/` frontend.
