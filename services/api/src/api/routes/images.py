import asyncio
import io
import re
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import get_async_session
from api.models import Recipe
from api.routes.context import get_active_household_id
from api.routes.recipes.common import _recipe_write_filter
from api.services import r2
from api.showcase_limits import UPLOAD_BUCKET
from api.user_limits import UPLOADS, user_quota
from api.users import User, current_active_user

router = APIRouter(prefix="/images", tags=["images"])

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_UPLOAD_PIXELS = 64_000_000
ALLOWED_FORMATS = {"JPEG", "MPO", "PNG", "WEBP", "HEIF"}
_CHUNK_BYTES = 256 * 1024
# Installed app builds send "temp-xxxx" for recipes that are not saved yet.
_LEGACY_TEMP_ID = re.compile(r"^temp-[A-Za-z0-9-]{1,64}$")


async def _read_capped(file: UploadFile) -> bytes:
    buf = bytearray()
    while chunk := await file.read(_CHUNK_BYTES):
        buf.extend(chunk)
        if len(buf) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Image too large")
    return bytes(buf)


def _validate_image(data: bytes) -> None:
    # Image.open only parses the header, so dimensions are checked before any pixel decode.
    try:
        with Image.open(io.BytesIO(data)) as img:
            if img.format not in ALLOWED_FORMATS:
                raise HTTPException(status_code=415, detail="Unsupported image format")
            if img.width * img.height > MAX_UPLOAD_PIXELS:
                raise HTTPException(status_code=400, detail="Image dimensions too large")
    except HTTPException:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise HTTPException(status_code=400, detail="Invalid image")


def _parse_recipe_id(raw: str) -> uuid.UUID | None:
    """Return the recipe UUID, or None for a legacy unsaved-recipe id; 422 for anything else."""
    try:
        return uuid.UUID(raw)
    except ValueError:
        pass
    if _LEGACY_TEMP_ID.fullmatch(raw):
        return None
    raise HTTPException(status_code=422, detail="Invalid recipe_id")


@router.post("/thumbnail", dependencies=[Depends(user_quota(UPLOADS, UPLOAD_BUCKET))])
async def upload_thumbnail(
    recipe_id: str,
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    if not settings.r2_configured:
        raise HTTPException(status_code=503, detail="Image storage not configured")

    # The client uploads before a new recipe is saved, so an id matching no recipe is allowed
    # (legacy "temp-" ids never touch the DB); an existing recipe must be writable by the caller.
    parsed = _parse_recipe_id(recipe_id)
    if parsed is not None:
        exists = await session.scalar(select(Recipe.id).where(Recipe.id == parsed))
        if exists is not None:
            writable = await session.scalar(select(Recipe.id).where(_recipe_write_filter(household_id, parsed)))
            if writable is None:
                raise HTTPException(status_code=404, detail="Recipe not found")
    key_id = parsed if parsed is not None else uuid.uuid4()

    data = await _read_capped(file)
    await asyncio.to_thread(_validate_image, data)
    try:
        url = await asyncio.to_thread(r2.upload_image, data, str(key_id))
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise HTTPException(status_code=400, detail="Invalid image")
    return {"url": url}
