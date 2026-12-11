"""Dry runs and debugging for the Buy again history backfill.

The backfill runs automatically in the background on API startup (see api/services/shopping_event_backfill.py), so
this script is only for previews and manual re-runs. Run from services/api.
"""

import argparse
import asyncio
import logging

from api.services.shopping_event_backfill import backfill_shopping_item_events

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(
        description="Dry runs and debugging only (the backfill runs on API startup): seed shopping_item_events from existing shopping list rows."
    )
    parser.add_argument("--apply", action="store_true", help="Write changes to the database")
    args = parser.parse_args()
    report = asyncio.run(backfill_shopping_item_events(apply=args.apply))
    print(f"{'Wrote' if args.apply else 'Would write'} up to {report.items} 'added' and {report.bought} 'bought' events (existing ones skipped)")
