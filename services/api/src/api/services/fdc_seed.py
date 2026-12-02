"""Load USDA FoodData Central SR Legacy and the curated ingredient_conversions starter set."""

import asyncio
import csv
import hashlib
import io
import json
import logging
import tempfile
import urllib.request
import zipfile
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert

from api.database import async_session_maker
from api.models import FdcFood, FdcPortion, IngredientConversion
from api.services.ingredient_conversions import NORMALIZATION_VERSION, normalize_ingredient_name

log = logging.getLogger(__name__)

SR_LEGACY_RELEASE = "2018-04"
SR_LEGACY_URL = f"https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_{SR_LEGACY_RELEASE}.zip"
SEED_PATH = Path(__file__).resolve().parents[1] / "data" / "ingredient_conversions_seed.json"
BATCH_SIZE = 2000
UNDETERMINED_UNIT_ID = "9999"
REQUIRED_FILES = ("food.csv", "food_category.csv", "food_portion.csv", "measure_unit.csv")


def read_csv_rows(content: str) -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(content)))


def format_amount(raw: str) -> str:
    try:
        value = float(raw)
    except ValueError:
        return raw.strip()
    return str(int(value)) if value == int(value) else f"{value:g}"


def build_measure(amount: str, unit_name: str | None, modifier: str, description: str) -> str:
    parts = [format_amount(amount) if amount.strip() else ""]
    if unit_name:
        parts.append(unit_name.strip())
    detail = modifier.strip() or description.strip()
    if detail:
        parts.append(detail)
    return " ".join(part for part in parts if part)


def parse_foods(food_rows: list[dict[str, str]], category_rows: list[dict[str, str]]) -> list[dict]:
    categories = {row["id"]: row["description"] for row in category_rows}
    return [
        {
            "fdc_id": int(row["fdc_id"]),
            "description": row["description"],
            "food_category": categories.get(row["food_category_id"]),
        }
        for row in food_rows
    ]


def parse_portions(
    portion_rows: list[dict[str, str]], unit_rows: list[dict[str, str]], food_ids: set[int]
) -> list[dict]:
    units = {row["id"]: row["name"] for row in unit_rows}
    portions = []
    for row in portion_rows:
        fdc_id = int(row["fdc_id"])
        if fdc_id not in food_ids or not row["gram_weight"].strip():
            continue
        unit_id = row["measure_unit_id"]
        unit_name = None if unit_id == UNDETERMINED_UNIT_ID else units.get(unit_id)
        amount = row["amount"].strip()
        portions.append(
            {
                "id": int(row["id"]),
                "fdc_id": fdc_id,
                "measure": build_measure(amount, unit_name, row["modifier"], row["portion_description"]),
                "gram_weight": float(row["gram_weight"]),
                "amount": float(amount) if amount else None,
            }
        )
    return portions


def read_release_files(zip_path: Path) -> dict[str, str]:
    files: dict[str, str] = {}
    with zipfile.ZipFile(zip_path) as archive:
        by_basename = {Path(name).name: name for name in archive.namelist() if not name.endswith("/")}
        for basename in REQUIRED_FILES:
            files[basename] = archive.read(by_basename[basename]).decode("utf-8-sig")
    return files


def download_release(target_dir: Path) -> Path:
    zip_path = target_dir / "sr_legacy.zip"
    urllib.request.urlretrieve(SR_LEGACY_URL, zip_path)
    return zip_path


def load_seed_rows(seed: dict) -> list[dict]:
    rows: dict[str, dict] = {}
    for entry in seed["ingredients"]:
        unit = entry["unit"]
        grams = entry["grams_per_cup"]
        base = {
            "unit": unit,
            "grams_per_cup": None if unit == "ml" else grams,
            "fdc_id": entry["fdc_id"],
            "fdc_portion_id": entry["fdc_portion_id"],
            "verified": True,
        }
        canonical = normalize_ingredient_name(f"1 cup {entry['name']}")
        if canonical:
            rows.setdefault(canonical, {**base, "normalized_name": canonical, "source": "manual"})
        for alias in entry["aliases"]:
            normalized = normalize_ingredient_name(f"1 cup {alias}")
            if normalized:
                rows.setdefault(normalized, {**base, "normalized_name": normalized, "source": "alias"})
    return list(rows.values())


async def upsert_batches(session, model, rows: list[dict], key: str, update_columns: list[str]) -> None:
    for start in range(0, len(rows), BATCH_SIZE):
        statement = insert(model).values(rows[start : start + BATCH_SIZE])
        statement = statement.on_conflict_do_update(
            index_elements=[key], set_={column: statement.excluded[column] for column in update_columns}
        )
        await session.execute(statement)


async def seed_conversions(session, rows: list[dict]) -> None:
    for start in range(0, len(rows), BATCH_SIZE):
        statement = insert(IngredientConversion).values(rows[start : start + BATCH_SIZE])
        statement = statement.on_conflict_do_update(
            index_elements=["normalized_name"],
            set_={
                column: statement.excluded[column]
                for column in ("unit", "grams_per_cup", "fdc_id", "fdc_portion_id", "source", "verified")
            },
            where=IngredientConversion.source.in_(("manual", "alias")) | IngredientConversion.verified.is_(False),
        )
        await session.execute(statement)


async def run(zip_path: Path) -> None:
    files = read_release_files(zip_path)
    foods = parse_foods(read_csv_rows(files["food.csv"]), read_csv_rows(files["food_category.csv"]))
    portions = parse_portions(
        read_csv_rows(files["food_portion.csv"]),
        read_csv_rows(files["measure_unit.csv"]),
        {food["fdc_id"] for food in foods},
    )
    seed_rows = curated_seed_rows()

    async with async_session_maker() as session:
        await upsert_batches(session, FdcFood, foods, "fdc_id", ["description", "food_category"])
        await upsert_batches(session, FdcPortion, portions, "id", ["fdc_id", "measure", "gram_weight", "amount"])
        await seed_conversions(session, seed_rows)
        await session.commit()
        total = (await session.execute(text("SELECT count(*) FROM ingredient_conversions"))).scalar_one()

    log.info(
        "Seeded SR Legacy %s: fdc_foods=%d fdc_portions=%d seed_rows=%d conversions_total=%d",
        SR_LEGACY_RELEASE, len(foods), len(portions), len(seed_rows), total,
    )


def curated_seed_rows() -> list[dict]:
    return load_seed_rows(json.loads(SEED_PATH.read_text(encoding="utf-8")))


def seed_digest() -> str:
    return hashlib.sha256(f"{SR_LEGACY_RELEASE}:{NORMALIZATION_VERSION}:".encode() + SEED_PATH.read_bytes()).hexdigest()


async def seed_curated_conversions() -> None:
    seed_rows = curated_seed_rows()
    async with async_session_maker() as session:
        await seed_conversions(session, seed_rows)
        await session.commit()
    log.info("Upserted %d curated ingredient conversions", len(seed_rows))


async def seed_from_release() -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
        zip_path = await asyncio.to_thread(download_release, Path(temp_dir))
        await run(zip_path)
