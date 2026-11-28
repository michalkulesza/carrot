from __future__ import annotations

import argparse
import asyncio
import uuid

import api.users  # noqa: F401  registers User so Recipe's relationships resolve
from api.database import async_session_maker
from api.services.monitoring import init_sentry
from api.services.taxonomy_backfill import backfill_batch, reset_failed_attempts
from api.services.taxonomy_migration import legacy_tags_pending


async def main() -> None:
    parser = argparse.ArgumentParser(description="Classify recipes into the fixed taxonomy with Gemini.")
    parser.add_argument("--dry-run", action="store_true", help="print proposed taxonomies without writing")
    parser.add_argument("--limit", type=int, default=None, help="stop after this many recipes")
    parser.add_argument("--batch-size", type=int, default=50)
    parser.add_argument("--retry-failed", action="store_true", help="reset failed attempt counters first")
    args = parser.parse_args()
    init_sentry()

    async with async_session_maker() as session:
        if await legacy_tags_pending(session):
            raise SystemExit("The startup migration has not run yet (recipe_tags still exists).")
        if args.retry_failed:
            print(f"reset_attempts={await reset_failed_attempts(session)}")

        total_processed = 0
        total_failed = 0
        seen: set[uuid.UUID] = set()
        while args.limit is None or total_processed + total_failed < args.limit:
            batch_size = max(1, args.batch_size)
            if args.limit is not None:
                batch_size = min(batch_size, args.limit - total_processed - total_failed)
            result = await backfill_batch(session, batch_size, dry_run=args.dry_run, exclude_ids=seen)
            seen.update(result.proposals)
            total_processed += result.processed
            total_failed += result.failed
            if args.dry_run:
                for recipe_id, taxonomy in result.proposals.items():
                    print(f"{recipe_id} {taxonomy.model_dump_json()}")
            print(f"processed={result.processed} remaining={result.remaining} failed={result.failed}")
            if result.processed + result.failed == 0:
                break
            if args.dry_run and result.processed == 0:
                break

    print(f"total_processed={total_processed} total_failed={total_failed}")


if __name__ == "__main__":
    asyncio.run(main())
