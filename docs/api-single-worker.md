# API runs as exactly one process

The API (`services/api`) must run as **one uvicorn process** (`--workers 1`, no
`WEB_CONCURRENCY`, no multiple API containers behind a load balancer). Production does this
today (`services/api/Dockerfile` CMD passes `--workers 1`; `compose.prod.yml` runs one `api`
container with `restart: unless-stopped`). A startup guard (`api/single_worker.py`) logs an
error if `WEB_CONCURRENCY` / `UVICORN_WORKERS` is above 1.

## In-process state that depends on this

| State | Where | Effect if split across processes |
| --- | --- | --- |
| Join-by-code attempt limiter (`_join_attempts`) | `routes/households.py` | Brute-force limit multiplied by worker count |
| Generic sliding-window limiter (signup etc.) | `rate_limit.py` | Same; limits also reset on every restart |
| Shopping-list/recipe SSE fan-out (`_subs`) and presence/edit-lock registry (`_presence`, expiry tasks) | `broadcaster.py` | Events only reach clients on the same worker; presence and "is editing" flags diverge |
| APNs JWT cache, httpx client, extraction semaphores | `services/apns.py`, `services/extraction_v2/production.py` | Harmless per process (caches / per-process concurrency caps; caps multiply) |

Already multi-process safe: the import job queue (Postgres `FOR UPDATE SKIP LOCKED`) and
`import_event_notifier.py` (Postgres `LISTEN/NOTIFY`). The `worker` container is a separate
process by design.

Restarts (deploys, crashes) also clear the limiters and presence; clients reconnect SSE
and rebuild presence, but rate-limit windows start over.

## Before scaling (more than one worker or container)

Move these to a shared store (Redis, or Postgres where noted) first:

1. Rate limiters (`rate_limit.py`, `_join_attempts`): Redis counters/sorted sets with TTL
   (INCR + EXPIRE or a sliding-window sorted set).
2. Broadcaster pub/sub: Redis pub/sub or Postgres `LISTEN/NOTIFY` (the interface
   subscribe/unsubscribe/publish stays the same).
3. Presence and edit locks: Redis keys with TTL (heartbeat refresh) so every worker sees
   the same holders; expiry then comes from key TTL rather than local tasks.
4. Only then raise `--workers` / replicas and remove the startup warning.
