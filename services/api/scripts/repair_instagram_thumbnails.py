"""Repair recipes whose thumbnail is an Instagram CDN link with an expired signature.

Re-fetches the post from ScrapeCreators, copies the fresh image to R2 and changes only
`thumbnail_url` (not a user edit, so `edit_version` and `updated_at` stay). No live event is
published: the broadcaster lives in the API container, so a script cannot reach it. Clients
pick the new image up on their next fetch.
"""
import argparse
import asyncio
import re
import time
import uuid
from dataclasses import dataclass, field
from urllib.parse import parse_qs, urlsplit

import httpx
from botocore.exceptions import BotoCoreError, ClientError
from sqlalchemy import exists, or_, select, update
from sqlalchemy.exc import SQLAlchemyError

import api.users  # noqa: F401  registers User so Recipe's relationships resolve
from api.config import settings
from api.database import async_session_maker
from api.models import Recipe
from api.services import r2
from api.services.image_fetch import fetch_image
from api.services.image_resize import open_rgb
from api.services.monitoring import init_sentry
from api.services.scraper import ScrapeCreatorsClient, ScrapeCreatorsHttpError
from api.services.video_identity import video_identity

CDN_HOSTS = ("cdninstagram.com", "fbcdn.net")
STOP_STATUSES = frozenset({401, 402, 429})  # bad key, no credits, rate limited
_HEX = re.compile(r"[0-9a-fA-F]{1,16}")


class StopRun(Exception):
    """The provider, storage or database is unusable; continuing would only waste credits."""


class PostFailure(Exception):
    """The post cannot be repaired; the reason never contains a URL."""


@dataclass(frozen=True)
class Candidate:
    id: uuid.UUID
    thumbnail_url: str
    source_url: str | None


@dataclass
class Report:
    done: int = 0
    not_attempted: int = 0
    skipped: list[tuple[uuid.UUID, str]] = field(default_factory=list)
    failed: list[tuple[uuid.UUID, str]] = field(default_factory=list)

    @property
    def handled(self) -> int:
        return self.done + len(self.skipped) + len(self.failed)


def is_expired_instagram_url(url: str, now: float) -> bool:
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").casefold().rstrip(".")
    except ValueError:
        return False
    if parts.scheme not in {"http", "https"} or not any(host == h or host.endswith(f".{h}") for h in CDN_HOSTS):
        return False
    expiry = (parse_qs(parts.query).get("oe") or [""])[0]
    return bool(_HEX.fullmatch(expiry)) and int(expiry, 16) <= now


def _cause(exc: Exception) -> str:
    """Status code or exception type only: httpx error text carries the full signed URL."""
    return f"HTTP {exc.response.status_code}" if isinstance(exc, httpx.HTTPStatusError) else type(exc).__name__


async def read_candidates(recipe_ids: set[uuid.UUID], now: float) -> tuple[list[Candidate], list[tuple[uuid.UUID, str]]]:
    statement = select(Recipe.id, Recipe.thumbnail_url, Recipe.source_url).where(
        or_(*(Recipe.thumbnail_url.contains(host) for host in CDN_HOSTS))
    )
    if recipe_ids:
        statement = statement.where(Recipe.id.in_(recipe_ids))
    async with async_session_maker() as session:
        rows = (await session.execute(statement.order_by(Recipe.created_at, Recipe.id))).all()
        candidates = [Candidate(*row) for row in rows if is_expired_instagram_url(row.thumbnail_url, now)]
        missing = recipe_ids - {c.id for c in candidates}
        existing = set(await session.scalars(select(Recipe.id).where(Recipe.id.in_(missing)))) if missing else set()
    skipped = [
        (recipe_id, "thumbnail is not an expired Instagram link" if recipe_id in existing else "not found")
        for recipe_id in sorted(missing)
    ]
    return candidates, skipped


def group_by_post(candidates: list[Candidate]) -> tuple[dict[str, list[Candidate]], list[tuple[uuid.UUID, str]]]:
    posts: dict[str, list[Candidate]] = {}
    skipped = []
    for candidate in candidates:
        identity = video_identity(candidate.source_url) if candidate.source_url else None
        if identity is None or identity.platform != "instagram":
            skipped.append((candidate.id, "source is not an Instagram post"))
        else:
            posts.setdefault(identity.video_id, []).append(candidate)
    return posts, skipped


def config_problem(apply: bool) -> str | None:
    if not settings.scrapecreators_api_key:
        return "SCRAPECREATORS_API_KEY is not set"
    if apply and (not settings.r2_configured or not settings.r2_public_url):
        return "R2 is not configured (endpoint, keys, bucket and public URL are required)"
    return None


def _uncached_client() -> ScrapeCreatorsClient:
    client = ScrapeCreatorsClient()
    # A cached response can still hold another expired image link, so always ask for a fresh one.
    client._headers.pop("x-cache-max-age", None)
    return client


def _validated(data: bytes) -> None:
    open_rgb(data).load()


async def fetch_replacement(client: ScrapeCreatorsClient, source_url: str, now: float) -> bytes:
    try:
        metadata = await client.fetch_reel(source_url)
    except ScrapeCreatorsHttpError as exc:
        if exc.response.status_code in STOP_STATUSES:
            raise StopRun(f"lookup failed: {_cause(exc)}") from None
        raise PostFailure(f"lookup failed: {_cause(exc)}") from None
    except Exception as exc:
        raise PostFailure(f"lookup failed: {_cause(exc)}") from None
    if not metadata.thumbnail_url:
        raise PostFailure("post no longer exposes an image")
    if is_expired_instagram_url(metadata.thumbnail_url, now):
        raise PostFailure("provider returned an expired image link")
    try:
        data = (await fetch_image(metadata.thumbnail_url)).content
    except Exception as exc:
        raise PostFailure(f"image download failed: {_cause(exc)}") from None
    try:
        await asyncio.to_thread(_validated, data)
    except Exception as exc:
        raise PostFailure(f"image is not decodable: {type(exc).__name__}") from None
    return data


async def still_expired(group: list[Candidate], report: Report) -> list[Candidate]:
    """Drop recipes whose thumbnail changed since it was read, so no credit is spent on them."""
    async with async_session_maker() as session:
        rows = (await session.execute(select(Recipe.id, Recipe.thumbnail_url).where(Recipe.id.in_([c.id for c in group])))).all()
    current = {row.id: row.thumbnail_url for row in rows}
    kept = [c for c in group if current.get(c.id) == c.thumbnail_url]
    report.skipped.extend((c.id, "changed since it was read") for c in group if c not in kept)
    return kept


async def discard_if_unreferenced(url: str) -> None:
    """Delete a just-uploaded object unless a row references it (a failed commit may still have landed)."""
    try:
        async with async_session_maker() as session:
            if await session.scalar(select(exists().where(Recipe.thumbnail_url == url))):
                return
        await asyncio.to_thread(r2.delete_image, url)
    except Exception:
        pass  # when unsure, leave the object


async def repair_recipe(candidate: Candidate, data: bytes, report: Report) -> None:
    try:
        new_url = await asyncio.to_thread(r2.upload_image, data, str(candidate.id))  # one object per recipe: deleting a recipe deletes its image
    except (ClientError, BotoCoreError) as exc:
        raise StopRun(f"upload failed: {type(exc).__name__}") from None
    except Exception as exc:
        report.failed.append((candidate.id, f"upload failed: {type(exc).__name__}"))
        return
    try:
        async with async_session_maker() as session:
            # Not a user edit: edit_version stays, and updated_at is set to itself to skip its onupdate bump.
            result = await session.execute(
                update(Recipe)
                .where(Recipe.id == candidate.id, Recipe.thumbnail_url == candidate.thumbnail_url)
                .values(thumbnail_url=new_url, updated_at=Recipe.updated_at)
            )
            await session.commit()
    except Exception as exc:
        await discard_if_unreferenced(new_url)
        if isinstance(exc, SQLAlchemyError):
            raise StopRun(f"database error: {type(exc).__name__}") from None
        report.failed.append((candidate.id, f"database write failed: {type(exc).__name__}"))
        return
    if result.rowcount == 0:
        await discard_if_unreferenced(new_url)
        report.skipped.append((candidate.id, "changed while the image was being copied"))
    else:
        report.done += 1


async def process_post(client: ScrapeCreatorsClient, group: list[Candidate], apply: bool, now: float, report: Report) -> None:
    if apply:
        group = await still_expired(group, report)
        if not group:
            return
    try:
        data = await fetch_replacement(client, group[0].source_url, now)
    except PostFailure as failure:
        report.failed.extend((c.id, str(failure)) for c in group)
        return
    except StopRun as stop:
        report.failed.extend((c.id, str(stop)) for c in group)
        raise
    if not apply:
        report.done += len(group)
        return
    for index, candidate in enumerate(group):
        try:
            await repair_recipe(candidate, data, report)
        except StopRun as stop:
            report.failed.extend((c.id, str(stop)) for c in group[index:])
            raise


def print_summary(report: Report, probe: bool) -> None:
    ok, bad = ("recoverable", "unrecoverable") if probe else ("repaired", "failed")
    print(f"{ok}={report.done} skipped={len(report.skipped)} {bad}={len(report.failed)} not_attempted={report.not_attempted}")
    print_problems(report)


def print_problems(report: Report) -> None:
    for label, items in (("skipped", report.skipped), ("failed", report.failed)):
        for recipe_id, reason in items:
            print(f"{label} {recipe_id}: {reason}")


async def main(
    *, apply: bool = False, probe: bool = False, limit: int | None = None,
    recipe_ids: set[uuid.UUID] = frozenset(), now: float | None = None,
) -> int:
    now = time.time() if now is None else now
    candidates, skipped = await read_candidates(set(recipe_ids), now)
    candidates = candidates[:limit]
    posts, unsupported = group_by_post(candidates)
    report = Report(skipped=skipped + unsupported)
    print(f"{len(candidates)} recipe(s) with an expired Instagram thumbnail; {len(posts)} post lookup(s) needed")

    if not apply and not probe:
        for shortcode, group in posts.items():
            for candidate in group:
                print(f"{candidate.id} {shortcode}")
        print_problems(report)
        return 0
    if posts and (problem := config_problem(apply)):
        print(problem)
        return 2

    client = _uncached_client()
    total = sum(len(group) for group in posts.values())
    baseline = report.handled
    stopped = False
    try:
        for group in posts.values():
            await process_post(client, group, apply, now, report)
    except StopRun as stop:
        stopped = True
        print(f"Stopping early: {stop}")
    except (SQLAlchemyError, OSError) as exc:  # database unreachable while rechecking a post
        stopped = True
        print(f"Stopping early: database error: {type(exc).__name__}")
    finally:  # also reached on Ctrl+C: work already committed stays
        report.not_attempted = total - (report.handled - baseline)
        print_summary(report, probe)
    return 1 if stopped else 0


def _positive_int(value: str) -> int:
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("must be at least 1")
    return number


if __name__ == "__main__":
    init_sentry()
    parser = argparse.ArgumentParser(description="Replace expired Instagram CDN thumbnails with a fresh copy stored on R2. Without a mode flag it only lists the recipes.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--probe", action="store_true", help="Look up each post and download its image. Calls ScrapeCreators and USES CREDITS (about 1 per distinct post). Writes nothing to the database or R2.")
    mode.add_argument("--apply", action="store_true", help="Repair the thumbnails. Also USES ScrapeCreators credits (about 1 per distinct post) and writes to R2 and the database.")
    parser.add_argument("--limit", type=_positive_int, help="Repair at most this many recipes (counted after the expiry check)")
    parser.add_argument("--recipe-id", action="append", default=[], type=uuid.UUID, help="Only this recipe UUID; repeatable")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(main(apply=args.apply, probe=args.probe, limit=args.limit, recipe_ids=set(args.recipe_id))))
