import uuid
from datetime import datetime

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.rate_limit import Limit
from api.models import (
    Household,
    HouseholdMember,
    Recipe,
    MealPlanEntry,
    recipe_households_table,
    recipe_related_recipes_table,
    user_recipe_favourites_table,
)
from api.services.recipe_queries import _link_recipe_to_household, _not_awaiting_children
from api.services import ai_consent
from api.services import push as push_svc
from api.services.embeddings import queue_recipe_embedding
from api.services.invitations import generate_invite_code
from api.services.orphan_cleanup import delete_orphan_recipes
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnails
from api.stream_guard import kick_user
from api.users import User
from api.services.allergen_rechecks import ensure_allergen_checks


INVITE_USER_LIMITS = (Limit(10, 60 * 60),)
INVITE_HOUSEHOLD_LIMITS = (Limit(30, 24 * 60 * 60),)
_EMAIL_NAME_MAX = 60


def email_display_name(value: str) -> str:
    """User-controlled text destined for an email body: whitespace collapsed, length-capped."""
    return " ".join(value.split())[:_EMAIL_NAME_MAX]


PRESET_COLORS = ["#6366f1", "#ec4899", "#14b8a6", "#f59e0b", "#22c55e", "#ef4444", "#8b5cf6", "#06b6d4"]


class HouseholdOut(BaseModel):
    model_config = {"from_attributes": True}
    id: uuid.UUID
    name: str
    color: str
    created_at: datetime
    allergens: list[str] | None = None
    invite_code: str
    recipe_count: int = 0
    member_count: int = 0
    checks_queued: int = 0


class MemberOut(BaseModel):
    user_id: uuid.UUID
    email: str
    nickname: str | None
    joined_at: datetime
    role: str


async def household_recipe_counts(session: AsyncSession, household_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not household_ids:
        return {}
    rows = await session.execute(
        select(recipe_households_table.c.household_id, func.count())
        .join(Recipe, Recipe.id == recipe_households_table.c.recipe_id)
        .where(recipe_households_table.c.household_id.in_(household_ids), _not_awaiting_children())
        .group_by(recipe_households_table.c.household_id)
    )
    return {household_id: count for household_id, count in rows.all()}


async def household_member_counts(session: AsyncSession, household_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not household_ids:
        return {}
    rows = await session.execute(
        select(HouseholdMember.household_id, func.count())
        .where(HouseholdMember.household_id.in_(household_ids))
        .group_by(HouseholdMember.household_id)
    )
    return {household_id: count for household_id, count in rows.all()}


async def _households_out(session: AsyncSession, households: list[Household]) -> list[HouseholdOut]:
    household_ids = [h.id for h in households]
    recipe_counts = await household_recipe_counts(session, household_ids)
    member_counts = await household_member_counts(session, household_ids)
    out = []
    for household in households:
        item = HouseholdOut.model_validate(household)
        item.recipe_count = recipe_counts.get(household.id, 0)
        item.member_count = member_counts.get(household.id, 0)
        out.append(item)
    return out


async def _household_out(session: AsyncSession, household: Household) -> HouseholdOut:
    return (await _households_out(session, [household]))[0]


async def _require_member(
    session: AsyncSession,
    household_id: uuid.UUID,
    user_id: uuid.UUID,
) -> HouseholdMember:
    result = await session.execute(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == user_id,
        )
    )
    member = result.scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=403, detail="Not a member of this household")
    return member


async def _require_admin(
    session: AsyncSession,
    household_id: uuid.UUID,
    user_id: uuid.UUID,
) -> HouseholdMember:
    member = await _require_member(session, household_id, user_id)
    if member.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return member


async def _wipe_if_empty(session: AsyncSession, household_id: uuid.UUID) -> set[str]:
    """Return the thumbnail URLs of the recipes wiped with the household, to clean up after the commit."""
    count = await session.scalar(
        select(func.count()).select_from(HouseholdMember).where(
            HouseholdMember.household_id == household_id
        )
    )
    if (count or 0) == 0:
        recipe_ids_result = await session.execute(
            select(recipe_households_table.c.recipe_id).where(
                recipe_households_table.c.household_id == household_id
            )
        )
        linked_recipe_ids = [row[0] for row in recipe_ids_result]
        household = await session.get(Household, household_id)
        if household:
            await session.delete(household)
            await session.flush()
        return await delete_orphan_recipes(session, linked_recipe_ids)
    return set()


async def _detach_member(
    session: AsyncSession, household_id: uuid.UUID, user_id: uuid.UUID,
) -> tuple[list[uuid.UUID], set[str]]:
    """Return the remaining member ids and the thumbnail URLs to clean up after the commit."""
    authored_result = await session.execute(
        select(Recipe)
        .join(recipe_households_table, recipe_households_table.c.recipe_id == Recipe.id)
        .where(Recipe.author_id == user_id, recipe_households_table.c.household_id == household_id)
    )
    authored_recipes = list(authored_result.scalars().unique().all())

    remaining_members_result = await session.execute(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id != user_id,
        )
    )
    remaining_members = list(remaining_members_result.scalars().all())
    remaining_member_ids = [m.user_id for m in remaining_members]

    # The copies have no author, so the leaver's decline would otherwise be lost: keep their text away from Gemini.
    leaver_declined = await ai_consent.user_consent(session, user_id) is False
    copy_ids: list[uuid.UUID] = []
    for recipe in authored_recipes:
        copy = Recipe(
            author_id=None,
            title=recipe.title,
            servings=recipe.servings,
            total_time_minutes=recipe.total_time_minutes,
            kcal_per_serving=recipe.kcal_per_serving,
            protein_per_serving=recipe.protein_per_serving,
            fat_per_serving=recipe.fat_per_serving,
            carbs_per_serving=recipe.carbs_per_serving,
            thumbnail_url=recipe.thumbnail_url,
            creator_handle=recipe.creator_handle,
            source_url=recipe.source_url,
            components=recipe.components,
            allergen_status=ai_consent.HELD_STATUS if leaver_declined and recipe.allergen_status == "checking" else recipe.allergen_status,
            allergens_complete=recipe.allergens_complete,
            notes=recipe.notes,
            created_at=recipe.created_at,
            updated_at=datetime.utcnow(),
            taxonomy_version=recipe.taxonomy_version,
        )
        copy.set_taxonomy(recipe.taxonomy)
        session.add(copy)
        await session.flush()
        copy_ids.append(copy.id)

        related_result = await session.execute(
            select(recipe_related_recipes_table.c.recipe_id, recipe_related_recipes_table.c.related_recipe_id).where(
                (recipe_related_recipes_table.c.recipe_id == recipe.id)
                | (recipe_related_recipes_table.c.related_recipe_id == recipe.id)
            )
        )
        for r1, r2 in related_result.all():
            other_id = r2 if r1 == recipe.id else r1
            other_linked = await session.scalar(
                select(recipe_households_table.c.recipe_id).where(
                    recipe_households_table.c.recipe_id == other_id,
                    recipe_households_table.c.household_id == household_id,
                )
            )
            if other_linked is None:
                continue
            new_recipe_id, new_related_id = min(copy.id, other_id), max(copy.id, other_id)
            await session.execute(
                pg_insert(recipe_related_recipes_table)
                .values(recipe_id=new_recipe_id, related_recipe_id=new_related_id)
                .on_conflict_do_nothing(index_elements=["recipe_id", "related_recipe_id"])
            )

        await _link_recipe_to_household(session, copy.id, household_id)
        await session.execute(
            delete(recipe_households_table).where(
                recipe_households_table.c.recipe_id == recipe.id,
                recipe_households_table.c.household_id == household_id,
            )
        )

        await session.execute(
            update(MealPlanEntry)
            .where(MealPlanEntry.household_id == household_id, MealPlanEntry.recipe_id == recipe.id)
            .values(recipe_id=copy.id)
        )

        if remaining_member_ids:
            favourited_result = await session.execute(
                select(user_recipe_favourites_table.c.user_id).where(
                    user_recipe_favourites_table.c.recipe_id == recipe.id,
                    user_recipe_favourites_table.c.user_id.in_(remaining_member_ids),
                )
            )
            favourited_by = [row[0] for row in favourited_result]
            if favourited_by:
                await session.execute(
                    delete(user_recipe_favourites_table).where(
                        user_recipe_favourites_table.c.recipe_id == recipe.id,
                        user_recipe_favourites_table.c.user_id.in_(favourited_by),
                    )
                )
                await session.execute(
                    user_recipe_favourites_table.insert().values(
                        [{"user_id": uid, "recipe_id": copy.id} for uid in favourited_by]
                    )
                )

        if not leaver_declined:
            await queue_recipe_embedding(session, copy)

    leaving_member = await session.get(HouseholdMember, {"household_id": household_id, "user_id": user_id})
    was_only_admin = leaving_member is not None and leaving_member.role == "admin" and not any(
        m.role == "admin" for m in remaining_members
    )
    if leaving_member is not None:
        await session.delete(leaving_member)
        await session.flush()

    if was_only_admin and remaining_members:
        successor = min(remaining_members, key=lambda m: m.joined_at)
        successor.role = "admin"

    if remaining_members and not leaver_declined:
        await ensure_allergen_checks(session, copy_ids)

    thumbnail_urls: set[str] = set()
    if not remaining_members:
        thumbnail_urls = await _wipe_if_empty(session, household_id)
    else:
        # The old code may be known to whoever just left or was removed.
        household = await session.get(Household, household_id)
        if household is not None:
            household.invite_code = await generate_invite_code(session)
        touched_recipe_ids = [r.id for r in authored_recipes]
        if touched_recipe_ids:
            thumbnail_urls = await delete_orphan_recipes(session, touched_recipe_ids)

    user = await session.get(User, user_id)
    if user is not None and user.active_household_id == household_id:
        next_household = await session.scalar(
            select(HouseholdMember).where(HouseholdMember.user_id == user_id).order_by(HouseholdMember.joined_at)
        )
        user.active_household_id = next_household.household_id if next_household is not None else None
        session.add(user)

    return remaining_member_ids, thumbnail_urls


async def _detach_and_notify(
    session: AsyncSession,
    background_tasks: BackgroundTasks,
    household_id: uuid.UUID,
    user_id: uuid.UUID,
) -> None:
    household = await session.get(Household, household_id)
    left_user = await session.get(User, user_id)
    household_name = household.name if household is not None else ""
    left_name = (left_user.nickname or left_user.email) if left_user is not None else ""

    recipient_ids, thumbnail_urls = await _detach_member(session, household_id, user_id)
    await session.commit()
    kick_user(user_id, household_id)

    for recipient_id in recipient_ids:
        background_tasks.add_task(
            push_svc.notify_user_in_background,
            recipient_id,
            kind="member_left",
            title_key="member_left_title",
            body_key="member_left_body",
            params={"name": left_name, "household": household_name},
            data={"household_id": str(household_id)},
            collapse_id=f"left:{household_id}:{user_id}",
            thread_id="household",
        )

    await delete_unreferenced_thumbnails(session, thumbnail_urls)
