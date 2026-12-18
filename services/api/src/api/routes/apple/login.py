from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.apple_verify import AppleIdentity, verify_apple_identity
from api.database import get_async_session
from api.routes.apple.common import no_store
from api.services.apple import exchange_authorization_code
from api.services.apple_accounts import create_apple_user, find_user_by_email, find_user_by_sub
from api.services.apple_pending_logins import create_pending_login
from api.users import User, UserManager, get_user_manager, issue_auth_response

router = APIRouter()


class AppleLoginRequest(BaseModel):
    identity_token: str
    nonce: str
    authorization_code: str | None = None
    full_name: str | None = None
    # New builds ask before creating an account; older ones still get one straight away.
    confirm_new_account: bool = False


async def _find_user(session: AsyncSession, sub: str, email: str | None) -> tuple[User | None, bool]:
    user = await find_user_by_sub(session, sub)
    if user is not None or email is None:
        return user, False
    user = await find_user_by_email(session, email)
    return user, user is not None


async def _resolve_user(
    session: AsyncSession,
    user_manager: UserManager,
    body: AppleLoginRequest,
    identity: AppleIdentity,
) -> tuple[User | None, bool]:
    """The account to sign in and whether it was just created; no account at all (None) only when the
    client asked to be asked first."""
    user, needs_link = await _find_user(session, identity.sub, identity.email)
    if user is not None:
        if needs_link:
            user.apple_sub = identity.sub
            await session.commit()
        return user, False

    if body.confirm_new_account:
        return None, False
    if identity.email is None:
        raise HTTPException(status_code=400, detail="APPLE_EMAIL_MISSING")

    user = await create_apple_user(session, user_manager, identity.sub, identity.email, body.full_name, None)
    return user, True


async def _account_choice(session: AsyncSession, body: AppleLoginRequest, identity: AppleIdentity) -> JSONResponse:
    refresh_token = None
    if body.authorization_code:
        refresh_token = await exchange_authorization_code(body.authorization_code, identity.client_id)
    token = await create_pending_login(session, identity, body.full_name, refresh_token)
    return no_store(
        {
            "status": "account_choice",
            "pending_token": token,
            "email": identity.email,
            "can_create": identity.email is not None,
        }
    )


@router.post("/apple", status_code=200)
async def apple_login(
    body: AppleLoginRequest,
    request: Request,
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> JSONResponse:
    identity = await verify_apple_identity(body.identity_token, body.nonce)

    try:
        user, is_new_user = await _resolve_user(session, user_manager, body, identity)
    except IntegrityError:
        await session.rollback()
        user, needs_link = await _find_user(session, identity.sub, identity.email)
        if user is None:
            raise HTTPException(status_code=400, detail="APPLE_EMAIL_MISSING")
        if needs_link:
            user.apple_sub = identity.sub
            await session.commit()
        is_new_user = False

    if user is None:
        return await _account_choice(session, body, identity)

    if not user.is_active:
        raise HTTPException(status_code=400, detail="LOGIN_BAD_CREDENTIALS")

    if body.authorization_code:
        refresh_token = await exchange_authorization_code(body.authorization_code, identity.client_id)
        if refresh_token:
            user.apple_refresh_token = refresh_token
            await session.commit()

    return await issue_auth_response(user, request, {"is_new_user": is_new_user})
