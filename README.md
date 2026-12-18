<div align="center">

<img src="apps/web/public/icon-512.png" width="112" alt="Carrot logo" />

# Carrot

### Any recipe. One link away. 🥕

Paste a link from a food blog or a social video, and Carrot's AI turns it into a clean, cookable recipe<br/>
with ingredients, steps and nutrition. Plan meals and share shopping lists with your whole household, kept in sync live.

<br/>

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Languages](https://img.shields.io/badge/i18n-EN%20·%20PL%20·%20DE%20·%20FR%20·%20ES%20·%20IT%20·%20PT-F97316?style=for-the-badge)

</div>

<br/>

<table>
  <tr>
    <td align="center"><img src="docs/images/m1.jpg" alt="Recipes home screen on mobile" /><br/><sub><b>Recipes</b></sub></td>
    <td align="center"><img src="docs/images/m2.jpg" alt="Meal plan on mobile" /><br/><sub><b>Meal plan</b></sub></td>
    <td align="center"><img src="docs/images/m3.jpg" alt="Shopping list on mobile" /><br/><sub><b>Shopping list</b></sub></td>
    <td align="center"><img src="docs/images/m4.jpg" alt="Allergens on mobile" /><br/><sub><b>Allergens</b></sub></td>
  </tr>
</table>

<table>
  <tr>
    <td align="center"><img src="docs/images/d1.png" alt="Recipes home on desktop" /><br/><sub><b>Recipes</b></sub></td>
    <td align="center"><img src="docs/images/d2.png" alt="Meal plan on desktop" /><br/><sub><b>Meal plan</b></sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/d3.png" alt="Shopping list on desktop" /><br/><sub><b>Shopping list</b></sub></td>
    <td align="center"><img src="docs/images/d4.png" alt="Recipe detail on desktop" /><br/><sub><b>Recipe detail</b></sub></td>
  </tr>
</table>

## Features

- **AI recipe import:** works with websites and social videos. Imports run in the background.
- **Recipe library:** filter by meal, protein, carb, cuisine, time and tags, with semantic search.
- **Nutrition:** shows kcal, protein, fat and carbs for each recipe.
- **Households:** the recipes, meal plan and shopping list are shared and stay in sync live.
- **Meal plan and shopping lists:** shared with your household.
- **Allergens:** each recipe shows the allergens it contains.
- **Cook mode:** a step-by-step view built for use in the kitchen.
- **Seven languages:** English, Polski, Deutsch, Français, Español, Italiano, Português.

## How it works

### Recipe import pipeline

```mermaid
flowchart LR
    A[Pasted link] --> B{Source type}
    B -->|Blog / website| C[Headless Chromium renderer]
    B -->|Instagram / TikTok| D[Social metadata + video]
    C -->|bot challenge| E[Retry via residential proxy]
    E --> F
    C --> F[Deterministic parsers<br/>JSON-LD · headings · lexicons]
    D --> G[ffmpeg audio → Gemini transcription]
    G --> F
    F --> H[Gemini fills the gaps<br/>nutrition · tags · allergens]
    H --> I[Validated recipe]
    I --> J[Live push to household]
```

1. **Queued, not blocking.** An import becomes a durable job in PostgreSQL. A separate worker container claims jobs with `SELECT … FOR UPDATE SKIP LOCKED`, so imports run in the background and survive restarts.
2. **Real browser rendering.** Many recipe sites are JavaScript-heavy or sit behind bot protection, so pages are rendered in a sandboxed **Playwright / headless Chromium** service. It caps concurrency, response size and timeouts, and skips images, media and fonts to keep renders fast.
3. **Proxy fallback.** Requests normally go out through an outbound proxy. When the page looks like a bot challenge, the renderer retries through a **residential SOCKS5 proxy**, so it sees the page as a normal visitor would.
4. **Deterministic first, AI second.** Structured data (JSON-LD) and hand-written parsers pull out ingredients, steps, yields and section headings, using lexicons for seven languages. **Gemini** is only used for what the page doesn't state outright: picking the right text, estimating nutrition, tagging, and detecting allergens. The output is validated against strict Pydantic contracts.
5. **Video recipes.** For social videos, Carrot downloads the clip, extracts the audio with ffmpeg, transcribes it with Gemini, and then merges the spoken steps with the caption text.
6. **Everything is traced.** Every extraction records evidence and trace events, and an internal review tool (`tools/extraction-review`) replays captured payloads as regression fixtures.

### Allergens

Each recipe is checked against the allergens configured for the user and their household. Checks are **coalescing and durable**: if a recipe changes many times in a row, the queued requests collapse into a single recheck, and a result is only written if its hash shows it is newer than the stored one. Recipes are flagged on every device as soon as the check finishes.

### Technical highlights

- **Live collaboration:** a pub/sub broadcaster with presence. Shopping list edits appear instantly for everyone in the household, along with who else is viewing the list.
- **Semantic search:** pgvector and Gemini embeddings, with a feature flag for instant rollback and a resumable backfill.
- **SSRF-hardened fetching:** before fetching, every outbound URL is resolved and checked against private, loopback and link-local ranges, both in the API and in the renderer.
- **One codebase, three clients:** web (React + Vite), iOS and Android (Expo) share types and logic through `packages/shared`. The mobile app includes a share-sheet import and push notifications via APNs.
- **Repeat-tap safe:** user actions are idempotent end to end, so double-taps never create duplicate work.
- **Media storage:** recipe images are stored in Cloudflare R2.

## Deployment and CI/CD

Every push to `master` triggers a path-filtered GitHub Actions pipeline, separate for each deployable unit (API + worker + renderer, web, showcase):

1. **Test:** pytest for the API, plus the renderer's test suite running inside its hardened container (non-root, all capabilities dropped) on both **x86 and ARM** runners.
2. **Build:** multi-arch (`amd64` + `arm64`) Docker images built with Buildx, cached between runs, and pushed to GHCR with `latest` and commit-SHA tags.
3. **Deploy:** an SSH deploy to a VPS pulls the new images, restarts the services with Docker Compose, and **gates on a `/healthz` check**. If the API doesn't come up healthy, the job fails.

In production, Caddy terminates TLS and routes `/api/*` to the API container and everything else to the web container.

## Repository layout

| Path                                          | What it is                                       |
| --------------------------------------------- | ------------------------------------------------ |
| [apps/web](apps/web)                          | Web app (React + Vite)                           |
| [apps/mobile](apps/mobile)                    | iOS / Android app (Expo)                         |
| [apps/showcase](apps/showcase)                | Marketing site                                   |
| [packages/shared](packages/shared)            | Code shared between the apps                     |
| [services/api](services/api)                  | Backend API and import worker (FastAPI + PostgreSQL) |
| [services/renderer](services/renderer)        | Rendering service                                |
| [tools](tools)                                | Extraction review and fixture capture tooling    |
| [docs](docs)                                  | Specs, backlog, changelog and diagrams           |

## Prerequisites

- [pnpm](https://pnpm.io/) (`npm install -g pnpm`)
- [uv](https://docs.astral.sh/uv/) (Python package manager)
- [Docker](https://www.docker.com/) (for the database and worker)

## Running locally

1. Install dependencies:

   ```bash
   pnpm install
   cd services/api && uv sync && cd ../..
   ```

2. Copy `services/api/.env.example` to `services/api/.env` and fill in the required values. The local API and the Docker Compose containers both read it. Copy `apps/mobile/.env.example` to `apps/mobile/.env` for the mobile app.

3. Start the stack. The main flow uses two terminals:

   ```bash
   pnpm be    # terminal 1: Docker services (db, renderer, worker) + local API on :8088
   pnpm web   # terminal 2: web app on :5173
   ```

   Or start the backend together with a client in one command:

   ```bash
   pnpm be+web       # API + web app
   pnpm be+ios       # API + iOS app
   pnpm be+android   # API + Android app
   ```

   Each command runs `pnpm docker:up` (builds if needed and starts the database, renderer and import worker), then the local API, then the client. The worker hot-reloads inside Docker: it mounts `services/api/src` and restarts when a Python file changes, so no image rebuild is needed.

   Other Docker helpers:

   ```bash
   pnpm docker:up      # build and start the Compose services
   pnpm docker:down    # stop them
   pnpm docker:reset   # stop them and wipe the database volume
   ```

   The containerized API is behind the `full` profile and does not start by default. Run `docker compose --profile full up -d` to start it on :8000.

Web app: http://localhost:5173. Local API: http://localhost:8088

## Android

The app builds for Android, but push notifications and live timers are iOS-only so far. See [docs/android-release.md](docs/android-release.md) for what's left before an Android release.

## Environment variables

| Variable          | Default                 | Description                  |
| ----------------- | ----------------------- | ---------------------------- |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | CORS allowed origins         |
| `DATABASE_URL`    | —                       | PostgreSQL connection string |
| `SECRET`          | —                       | Auth secret                  |

## Semantic search rollout

Semantic recipe search uses `pgvector/pgvector:pg16` and Gemini embeddings. Deploy in this order: the database image first, then the API and the worker. Then queue a resumable backfill, which runs in batches:

```bash
docker compose exec worker uv run --no-sync python scripts/backfill_recipe_embeddings.py --batch-size 100
```

Run the command again until it reports `queued=0`. Then check that personal and household searches work. To roll back, set `SEMANTIC_SEARCH_ENABLED=false`. Semantic results switch off right away, while recipe saves and literal search keep working. Existing vectors are kept, so you can turn it back on later. The embedding document now includes the recipe taxonomy (`EMBEDDING_DOCUMENT_VERSION=v2`), so run the backfill once after deploying the taxonomy change to re-queue every embedding.

## Allergen full check rollout

Deploy the API and the worker first, then the clients. The clients read `allergens` and fall back to the legacy `allergen` field until the backfill has run. Preview the recipes that will be checked, then queue them in batches:

```bash
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/backfill_allergen_checks.py --dry-run
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/backfill_allergen_checks.py --batch-size 100
```

Run the command again until it reports `queued=0`. The legacy `allergen` and `substitute` fields are removed only after all clients read `allergens`.

## Recipe taxonomy backfill

The first API start after the taxonomy release maps the old tags to the fixed taxonomy with deterministic rules, then renames `recipe_tags` and `tags` to `legacy_recipe_tags` and `legacy_tags`. The worker then classifies the remaining empty groups with Gemini in small batches, only while no imports are queued or running. Watch it with `docker logs -f <worker container> | grep taxonomy_backfill`; it logs `remaining=0` when done. To pause it, set `TAXONOMY_BACKFILL_ENABLED=false` and restart the worker.

To run it by hand, or to preview results first:

```bash
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/backfill_recipe_taxonomy.py --dry-run --limit 20
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/backfill_recipe_taxonomy.py --batch-size 50
```

`--retry-failed` resets the attempt counter of recipes that failed three times.

## Expired Instagram thumbnail repair

Some recipes keep an Instagram image link that has expired. The script finds them, fetches the post again, copies the fresh image to R2 and changes only the thumbnail. With no flag it only lists the recipes and uses no credits. `--probe` and `--apply` both use ScrapeCreators credits (about one per distinct post). It is safe to re-run: repaired recipes are no longer listed.

```bash
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/repair_instagram_thumbnails.py
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/repair_instagram_thumbnails.py --probe --limit 5
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/repair_instagram_thumbnails.py --apply --limit 5
docker compose -f compose.prod.yml exec worker uv run --no-sync python scripts/repair_instagram_thumbnails.py --apply
```

`--probe` looks up each post and downloads the image but writes nothing. The script stops early if ScrapeCreators or R2 stops working, and prints how many recipes it did not reach.

## License

<!-- TODO: no LICENSE file yet. Add one and name it here. -->
