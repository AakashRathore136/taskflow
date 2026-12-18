# TaskFlow final status (18 Dec 2026)

## Implemented and verified (in the build sandbox: real Postgres 16 and Redis, no Docker, no browser)
- Backend: 13 integration subtests pass, 0 fail. Execution, isolation, idempotency under 50 concurrent requests, retries and exhaustion, cookie login, cancel, timeout, scheduling, logs, replay, search, API keys, admin endpoints, Redis flush recovery, Redis outage and recovery, killed worker, repeated stalls, cancel-versus-completion races (10 jobs), duplicate delivery of a finished job, API restart
- API typecheck and `next build` pass; all 7 frontend routes return 200 through the proxy; admin APIs return real data through the proxy
- OpenAPI: `/api/v1/openapi.json` serves a 3.0.3 document with 13 paths covering every route except the health endpoints (the document was fetched; it was not validated by an OpenAPI tool and no Swagger UI is bundled)
- Benchmark script `npm run bench` runs and reports from database timestamps. One sandbox run: 1 CPU, 2 workers at concurrency 5, 200 jobs of 50 ms: 83 jobs/s, queue latency p50 547 ms and p95 747 ms, average execution 78 ms, 0 failures, 0 retries. This is a single run on a 1-CPU machine and is not a general performance claim
- docker-compose.yml and the CI workflow parse as valid YAML

## Implemented but not verified
- Every UI interaction, layout and responsiveness (no browser; no screenshots exist)
- Dockerfiles, `docker compose up`, the GitHub Actions run, deployment (no Docker, no Actions, no credentials)
- The Mermaid diagrams in ARCHITECTURE.md were not rendered here

## Not implemented
- Execution-time chart and settings page (no backend endpoint; not added to keep the architecture frozen)
- Queue pause/resume (no endpoint), shadcn/ui, `webhook.deliver`, Prisma, OpenTelemetry, Swagger UI, deployment

## Known limitations
Cancelling an active job stops results being recorded but the handler runs to the end. At-least-once delivery only; handlers must be idempotent. Submissions return 503 while Redis is down. Recovery from a Redis flush needs a running worker (2 s reconciler tick). The API limit is 300 requests per minute per user.

## Remaining manual steps
Run `docker compose up --build`, open the UI and click through the flows, run CI on GitHub, pick a host.
