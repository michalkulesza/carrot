# Local dev setup: `pnpm be` + `pnpm web` and keep working

Goal: on a fresh clone with Docker running, `pnpm be` (terminal 1) and `pnpm web` (terminal 2) bring up a
fully working local stack. Code edits take effect without rebuilding images: the API reloads through uvicorn,
the web app through Vite HMR, and the worker restarts on its own.

`compose.yml` is dev-only. Production uses `compose.prod.yml`, which must not change.

## Current problems
1. `docker compose up -d` also builds and starts the `api` container on :8000, which duplicates the local uvicorn on :8088.
2. The `worker` container runs code baked into its image, so backend edits don't reach it until someone rebuilds it by hand.
3. The renderer has no host port, and `renderer_url` defaults to `http://renderer:8080`. The host API can't resolve that name, so its health probe fails locally.

## Changes
### compose.yml
- `api`: add `profiles: ["full"]`. A plain `docker compose up` then skips it; `docker compose --profile full up` still runs it.
- `renderer`: add `ports: ["127.0.0.1:8080:8080"]`.
- `worker`:
  - bind-mount `./services/api/src:/app/src` and `./services/api/scripts:/app/scripts`
  - command: `["uv", "run", "--no-sync", "watchfiles", "--filter", "python", "python -m api.worker", "src"]`. `watchfiles` comes with `uvicorn[standard]`, which is already in the image.
  - `WATCHFILES_FORCE_POLLING: "true"`, because inotify events don't cross Windows bind mounts
  - `restart: unless-stopped`
  - Check that the project is installed editable in the image's venv, so `/app/src` from the mount is what gets imported. If it isn't, adjust the command, for example with `PYTHONPATH=/app/src`.

### package.json (root)
- Add `"docker:up": "docker compose up -d --build --wait"`. Building from cache is fast, and dependency changes get picked up automatically.
- Add `"docker:down": "docker compose down"` and `"docker:reset": "docker compose down -v"` (the second wipes the DB).
- Replace `docker compose up -d` in `be`, `be+web`, `be+ios` and `be+android` with `pnpm docker:up`.

### Env
- `services/api/.env.example`: add `RENDERER_URL=http://localhost:8080`, with a comment that the host API uses it and compose overrides it for containers.
- `services/api/.env` (gitignored, local): add the same line.

### README "Running locally"
- Say that `pnpm be` + `pnpm web` is the main flow.
- Say the worker hot-reloads inside Docker.
- List `docker:down` and `docker:reset`.
- Mention the `full` profile for the containerized API.

## Verification
- `pnpm docker:up` leaves db, renderer and worker running/healthy, with no api container.
- `pnpm be` serves `GET http://localhost:8088/healthz` with renderer and db OK.
- `pnpm web` serves http://localhost:5173, and `http://localhost:5173/api/...` proxies to 8088.
- Touching a file in `services/api/src` makes the worker log a restart.
