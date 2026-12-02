import argparse
import asyncio
import logging
from pathlib import Path

from api.services.fdc_seed import run, seed_from_release


async def main() -> None:
    parser = argparse.ArgumentParser(description="Load USDA SR Legacy and seed ingredient_conversions")
    parser.add_argument("--zip", type=Path, help="Local SR Legacy CSV zip; downloads the release when omitted")
    args = parser.parse_args()

    if args.zip:
        await run(args.zip)
        return
    await seed_from_release()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())
