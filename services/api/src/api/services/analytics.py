import asyncio
import logging
import uuid
from functools import lru_cache
from urllib.parse import urlsplit

from mixpanel import Consumer, Mixpanel
from sqlalchemy import select

from api.config import settings
from api.database import async_session_maker
from api.models import UserPreferences

log = logging.getLogger(__name__)

EU_API_HOST = "api-eu.mixpanel.com"
_REQUEST_TIMEOUT_SECONDS = 5
_SOCIAL_SOURCE_TYPES = {
    "instagram.com": "instagram", "tiktok.com": "tiktok", "youtube.com": "youtube", "youtu.be": "youtube",
}


@lru_cache(maxsize=1)
def _client() -> Mixpanel | None:
    if not settings.mixpanel_token:
        return None
    consumer = Consumer(api_host=EU_API_HOST, request_timeout=_REQUEST_TIMEOUT_SECONDS)
    return Mixpanel(settings.mixpanel_token, consumer=consumer)


def classify_source_type(source_url: str | None) -> str:
    if not source_url:
        return "other"
    host = (urlsplit(source_url).hostname or "").lower().removeprefix("www.")
    for domain, source_type in _SOCIAL_SOURCE_TYPES.items():
        if host == domain or host.endswith(f".{domain}"):
            return source_type
    return "website"


async def _has_consent(user_id: uuid.UUID) -> bool:
    async with async_session_maker() as session:
        consent = await session.scalar(
            select(UserPreferences.analytics_consent).where(UserPreferences.user_id == user_id)
        )
    return consent is True


def _send(client: Mixpanel, user_id: uuid.UUID, event: str, properties: dict) -> None:
    client.track(str(user_id), event, properties)


async def track_recipe_imported(
    *,
    job_id: uuid.UUID,
    user_id: uuid.UUID,
    source_type: str,
    entry_point: str | None,
    duration_seconds: float,
    used_residential_proxy: bool,
    has_nutrition: bool,
) -> None:
    try:
        client = _client()
        if client is None or not await _has_consent(user_id):
            return

        properties: dict = {
            "$insert_id": str(job_id),
            "source_type": source_type,
            "duration_seconds": round(duration_seconds, 1),
            "used_residential_proxy": used_residential_proxy,
            "has_nutrition": has_nutrition,
        }
        if entry_point:
            properties["entry_point"] = entry_point

        await asyncio.to_thread(_send, client, user_id, "recipe_imported", properties)
    except Exception as error:
        log.warning("Mixpanel recipe_imported failed for job %s (%s)", job_id, type(error).__name__)


async def track_allergen_substitute_applied(*, user_id: uuid.UUID, auto: bool, count: int) -> None:
    try:
        client = _client()
        if client is None or not await _has_consent(user_id):
            return

        properties = {"auto": auto, "count": count}
        await asyncio.to_thread(_send, client, user_id, "allergen_substitute_applied", properties)
    except Exception as error:
        log.warning("Mixpanel allergen_substitute_applied failed (%s)", type(error).__name__)
