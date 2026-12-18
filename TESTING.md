# Testing
`REDIS_CONTROL=1 npm test` runs `test/e2e.test.ts` against real Postgres and Redis, spawning real API and worker processes. The Redis outage test stops and restarts the local `redis-server`, and a flush test wipes Redis, so use a disposable instance; without `REDIS_CONTROL` the outage test is skipped.
Covers: execution, isolation, idempotency (50 concurrent), retries, cookie login, cancel, timeout, scheduling, logs, replay, search, API keys, admin endpoints, Redis flush and outage recovery, killed worker, repeated stalls, cancel/completion races, duplicate delivery, API restart.
Not covered: queue pause/resume (no endpoint), the frontend (no browser tests), Docker.
## Benchmark
Start the API and workers, then `JOBS=200 JOB_MS=50 npm run bench`. It prints throughput, queue latency p50/p95, average execution time, failures and retries from the database. Results depend on the machine; record yours with its CPU count and worker count.
