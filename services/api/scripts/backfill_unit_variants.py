import argparse
import asyncio
import logging
import uuid

from api.services.unit_variant_backfill import backfill_unit_variants

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="Regenerate unit variants and conversion metadata (table only, never Gemini)")
    parser.add_argument("recipe_ids", nargs="*", type=uuid.UUID)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    asyncio.run(backfill_unit_variants(args.recipe_ids or None, args.force))
