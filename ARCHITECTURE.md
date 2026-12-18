# Architecture

Modular monolith: `web` (Next.js, proxies /api), `src/api.ts` (Express), `src/worker.ts` (BullMQ worker + dispatcher/reconciler + heartbeat), Postgres (source of truth), Redis (delivery, delays, rate counters).

## Job lifecycle
```mermaid
stateDiagram-v2
  [*] --> queued: POST /jobs
  [*] --> delayed: runAt in the future
  delayed --> active: due and claimed
  queued --> active: claimed
  active --> completed
  active --> delayed: failed, attempts left (backoff)
  active --> failed: attempts exhausted, timeout, or stalled twice
  queued --> cancelled
  delayed --> cancelled
  active --> cancelled
  failed --> [*]: POST /jobs/:id/replay creates a new job
```

## Submission and worker recovery
```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant P as Postgres
  participant R as Redis
  participant W as Worker
  C->>A: POST /jobs
  A->>P: insert job (enqueued_at null)
  A->>R: publish jobId
  A->>P: set enqueued_at
  W->>R: receive jobId
  W->>P: claim: lock row, mark old attempts lost, insert attempt, set current_attempt
  Note over W: worker crashes here
  R-->>W: lock expires, stalled job redelivered to another worker
  W->>P: new claim, previous attempt becomes lost
  W->>P: result write only where current_attempt matches (fencing)
```

## Key decisions
- **Dual write:** the job row is committed first; a reconciler (every 2 s, in each worker) republishes rows missing from Redis, so lost publishes and a flushed Redis are repaired.
- **Fencing:** every result write is conditional on `current_attempt`, so a stale or cancelled attempt changes nothing.
- **Delivery:** at-least-once. A handler can run twice (crash after its side effect, before the result write), so handlers must be idempotent. Exactly-once is not claimed.
- **Redis down:** the API returns 503 on submit (the rate limiter needs Redis); workers reconnect on their own.
- **Cancel:** active jobs stop recording results but the handler runs to the end.
- **Tenancy:** all job queries filter by user; other users' jobs return 404; worker/queue views are admin-only via `ADMIN_EMAILS`.
- **Deviations from Phase 1:** `pg` and SQL instead of Prisma; plain handlers `demo.sleep` and `demo.flaky` only; no `webhook.deliver`.
