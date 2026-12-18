# API runs as exactly one process

The API (`services/api`) must run as **one uvicorn process** (`--workers 1`, no
`WEB_CONCURRENCY`, no multiple API containers behind a load balancer). Production does this
today (`services/api/Dockerfile` CMD passes `--workers 1`; `compose.prod.yml` runs one `api`
container with `restart: unless-stopped`).

A startup guard (`api/single_worker.py`, called from `main.py`) **refuses to start** when
more than one worker is configured. It reads the count the way uvicorn does: `--workers`
on the command line, else `UVICORN_WORKERS`, else `WEB_CONCURRENCY` (so `--workers 1`
overrides the env vars; `--reload` counts as one). It cannot see separate containers or
replicas. On the production host `compose.prod.yml` publishes a fixed port
(`127.0.0.1:8088`), which stops a second `api` container from starting on the same host;
replicas on other hosts are not detected.

## In-process state that depends on this

| State | Where | Effect if split across processes |
| --- | --- | --- |
| Sliding-window limiter behind login (`login_limits.py`), code request/verify (`code_flow_limits.py`), showcase (`showcase_limits.py`) and per-user usage (`user_limits.py`) limits; also join-by-code and invite limits in `routes/households/` | `rate_limit.py` | Brute-force and usage limits multiplied by worker count; limits also reset on every restart |
| Per-user stream cap and `kick_user` (logout-all, password/email change, household removal) | `stream_guard.py` | The cap multiplies; a kick misses streams held by other workers, so revoked streams stay open |
| Shopping-list/recipe SSE fan-out (`_subs`) and presence/edit-lock registry (`_presence`, expiry tasks) | `broadcaster.py` | Events only reach clients on the same worker; presence and "is editing" flags diverge |
| APNs JWT cache, httpx client, extraction semaphores | `services/apns.py`, `services/extraction_v2/production.py` | Harmless per process (caches / per-process concurrency caps; caps multiply) |

Already multi-process safe: the import job queue (Postgres `FOR UPDATE SKIP LOCKED`) and
`import_event_notifier.py` (Postgres `LISTEN/NOTIFY`). The `worker` container is a separate
process by design.

Restarts (deploys, crashes) also clear the limiters and presence; clients reconnect SSE
and rebuild presence, but rate-limit windows start over.

## Before scaling (more than one worker or container)

Move these to a shared store (Redis, or Postgres where noted) first:

1. Rate limiters (`rate_limit.py`, used by `login_limits.py`, `code_flow_limits.py`,
   `showcase_limits.py`, `user_limits.py` and the household join/invite routes): Redis
   counters/sorted sets with TTL (INCR + EXPIRE or a sliding-window sorted set).
2. Broadcaster pub/sub: Redis pub/sub or Postgres `LISTEN/NOTIFY` (the interface
   subscribe/unsubscribe/publish stays the same).
3. Presence and edit locks: Redis keys with TTL (heartbeat refresh) so every worker sees
   the same holders; expiry then comes from key TTL rather than local tasks.
4. Stream registry (`stream_guard.py`): count open streams in the shared store, and make
   `kick_user` reach every worker (e.g. Redis pub/sub) so a revoked stream closes wherever
   it is held.
5. Only then raise `--workers` / replicas and remove the startup guard.
