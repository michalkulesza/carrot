from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdMember, Recipe
from api.routes.households.common import _detach_and_notify
from api.routes.users.common import PURPOSE_ACCOUNT_DELETE, forbid_showcase, limit_account_code_verify, reauthenticate
from api.services.orphan_cleanup import delete_orphan_recipes
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnails
from api.stream_guard import kick_user
from api.users import User, UserManager, current_active_user, get_user_manager

router = APIRouter()


class DeleteAccountRequest(BaseModel):
    # One of these is required: the password for accounts that have one, otherwise the emailed
    # code from POST /me/action-code (purpose account_delete).
    current_password: str | None = None
    code: str | None = None


def _is_legacy_mobile_delete(request: Request, body: DeleteAccountRequest | None) -> bool:
    """Shipped mobile builds send a bare DELETE with a bearer token and confirm by typing the email
    in the app. Until they send credentials, that exact shape is still honoured; the web client
    authenticates with a cookie and never takes this path."""
    has_credentials = body is not None and (body.current_password or body.code)
    bearer = request.headers.get("authorization", "").lower().startswith("bearer ")
    return bearer and not has_credentials


@router.delete("/me", status_code=204, dependencies=[Depends(limit_account_code_verify)])
async def delete_me(
    request: Request,
    background_tasks: BackgroundTasks,
    body: DeleteAccountRequest | None = None,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> None:
    forbid_showcase(user)
    if not _is_legacy_mobile_delete(request, body):
        await reauthenticate(
            session,
            user,
            user_manager.password_helper,
            purpose=PURPOSE_ACCOUNT_DELETE,
            current_password=body.current_password if body else None,
            code=body.code if body else None,
        )
        await session.commit()

    authored_result = await session.execute(select(Recipe.id).where(Recipe.author_id == user.id))
    authored_recipe_ids = [row[0] for row in authored_result.all()]
    household_ids = list((await session.execute(
        select(HouseholdMember.household_id)
        .where(HouseholdMember.user_id == user.id)
        .order_by(HouseholdMember.joined_at)
    )).scalars().all())

    # Leaving each household hands admin to the longest-standing member when this user was the only
    # admin, and wipes the household and its data when they were the only member.
    for household_id in household_ids:
        await _detach_and_notify(session, background_tasks, household_id, user.id)

    try:
        await user_manager.delete(user)
        kick_user(user.id)
        # author_id is ON DELETE SET NULL, so household recipes survive for other members; only
        # sweep the ones that are now author-less with no household link (and their thumbnails).
        thumbnail_urls = await delete_orphan_recipes(session, authored_recipe_ids)
        await session.commit()
    except SQLAlchemyError:
        # A concurrent duplicate request already deleted the account: nothing left to do.
        await session.rollback()
        if await session.get(User, user.id) is not None:
            raise
        return

    await delete_unreferenced_thumbnails(session, thumbnail_urls)
