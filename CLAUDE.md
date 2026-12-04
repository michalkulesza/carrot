Before doing any work, read and follow `general.md`.

# Misc
- Track open product work in [docs/TODO.md](docs/TODO.md). Whenever the user asks to mark a backlog item done, remove the completed item (or completed subtask) from TODO.md and move it under the matching category in [docs/TODO-COMPLETED.md](docs/TODO-COMPLETED.md). Keep any unfinished parent task or sibling subtasks in TODO.md; do not mark a parent complete until all of its work is done.
- Before committing, ask the user to confirm the change is fully complete and correct — do not commit on your own judgment that a task is "successful." Only commit after they confirm.
- When implementing a plan from .md include that file in the commit
- Keep plans under `docs/specs/` while they are pending or in progress. Move a plan into `docs/specs/completed/` only after its implementation is fully complete.

# Production VPS access
- The `myvps` SSH host (defined in ~/.ssh/config; address and key are in the gitignored root `.env` as `VPS_HOST` / `VPS_SSH_KEY`) is available for debugging production issues — use `ssh myvps` freely to check `docker ps`, `docker logs <container>`, Caddy config/logs (`/etc/caddy/Caddyfile`, `sudo journalctl -u caddy`), etc.
- Caddy on that host terminates TLS for all `*.carrot.xcxz.xyz` domains; `app.carrot.xcxz.xyz` routes `/api/*` to the API container (127.0.0.1:8088) and everything else to the web container (127.0.0.1:8089). There is no separate `api.carrot.xcxz.xyz` host — don't point `API_PROXY_TARGET` or similar config at it.

# Project-specific conventions
General code style, file-organization, mobile UI, and readability conventions live in the
global `~/.claude/CLAUDE.md` (a symlink into the private `claude-conventions` repo) and apply
here automatically — this file only holds what's specific to `carrot`.

## Repeated user actions
Design every user-triggered action to remain correct when the user taps or clicks it repeatedly
or rapidly. Prevent duplicate/conflicting work using the mechanism that best fits the flow, such
as a short debounce/grace period, a request queue or idempotency guard, or a blocking loading
state; also ensure the backend safely tolerates duplicate requests.

## API route files (services/api)
- One endpoint per file. Each resource is a package, e.g. `routes/recipes/`, whose `__init__.py`
  builds the `APIRouter` and includes the endpoint modules (`routes/recipes/delete_many.py`, …).
- Helpers used by more than one endpoint of a resource go in that package's `common.py`; helpers
  shared across resources go in a shared module rather than being copied or imported across route
  packages.
- Never grow a single route module into a multi-endpoint file; split it as soon as a second
  endpoint would land in it.
- Some route modules still hold several endpoints (as of 2026-12-04: `signup.py`, `preferences.py`,
  `export.py`, `auth.py`, `public_recipes.py`, `live_activity.py`). When a task touches one of
  them, propose splitting it into a package before or alongside the change.

## Translations
This project's locale files: en, pl, de, fr, es, it, pt (see `packages/shared/src/supportedLocales.ts`). Add new keys to all 7 when introducing strings.
