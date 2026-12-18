"""Finding, creating and linking accounts for Sign in with Apple."""

from __future__ import annotations

import secrets

from fastapi import HTTPException
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.services.invitations import claim_email_invitations
from api.users import User, UserCreate, UserManager


async def find_user_by_sub(session: AsyncSession, sub: str) -> User | None:
    return (await session.execute(select(User).where(User.apple_sub == sub))).scalar_one_or_none()


async def find_user_by_email(session: AsyncSession, email: str) -> User | None:
    return (await session.execute(select(User).where(User.email == email))).scalar_one_or_none()


async def create_apple_user(
    session: AsyncSession,
    user_manager: UserManager,
    sub: str,
    email: str,
    full_name: str | None,
    refresh_token: str | None,
) -> User:
    user = await user_manager.create(
        UserCreate(
            email=email,
            password=secrets.token_urlsafe(32),
            nickname=(full_name or "")[:50] or None,
            is_verified=True,
        )
    )
    user.apple_sub = sub
    if refresh_token:
        user.apple_refresh_token = refresh_token
    await claim_email_invitations(session, user)
    await session.commit()
    return user


async def ensure_can_link(session: AsyncSession, user: User, sub: str) -> bool:
    """Raises 409 if `sub` can't be linked to `user`; True if it is already linked to them."""
    owner = await find_user_by_sub(session, sub)
    if owner is not None and owner.id != user.id:
        raise HTTPException(status_code=409, detail="APPLE_LINKED_ELSEWHERE")
    if user.apple_sub is not None and user.apple_sub != sub:
        raise HTTPException(status_code=409, detail="APPLE_ALREADY_CONNECTED")
    return user.apple_sub == sub


async def link_apple(session: AsyncSession, user: User, sub: str, refresh_token: str | None) -> None:
    """Links `sub` to `user` without committing. The conditional UPDATE keeps it correct when two
    requests race: the loser either finds a different Apple ID or hits the unique index."""
    user_id = user.id  # a rollback below expires the ORM object
    values: dict = {"apple_sub": sub}
    if refresh_token:
        values["apple_refresh_token"] = refresh_token
    statement = (
        update(User)
        .where(User.id == user_id, or_(User.apple_sub.is_(None), User.apple_sub == sub))
        .values(**values)
        .returning(User.id)
    )
    try:
        linked = (await session.execute(statement)).scalar_one_or_none()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status_code=409, detail="APPLE_LINKED_ELSEWHERE")
    if linked is None:
        raise HTTPException(status_code=409, detail="APPLE_ALREADY_CONNECTED")
