import argparse
import asyncio
import logging
import uuid

from api.services.stated_equivalent_backfill import backfill_stated_equivalents

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(
        description="Move bracketed metric amounts out of ingredient lines into stated_equivalents (never calls Gemini)"
    )
    parser.add_argument("recipe_ids", nargs="*", type=uuid.UUID)
    parser.add_argument("--dry-run", action="store_true", help="Print counts and samples without writing anything")
    args = parser.parse_args()
    report = asyncio.run(backfill_stated_equivalents(args.recipe_ids or None, args.dry_run))
    for sample in report.samples:
        print(sample)
    print(
        f"{'Would change' if args.dry_run else 'Changed'} {report.lines_changed} line(s) in {report.recipes_changed} "
        f"recipe(s); skipped {report.skipped_locked} locked."
    )
