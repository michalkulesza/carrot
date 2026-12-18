import sentry_sdk
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from api.bearer_session import renewed_bearer_token
from api.users import get_jwt_strategy, get_user_manager

router = APIRouter()

# auto_error off so a missing header gets the same 401 as a bad token. Only this header counts:
# a session cookie must never be enough to mint a long-lived bearer token.
_bearer_header = HTTPBearer(auto_error=False)


@router.post("/renew-session")
async def renew_session(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_header),
    user_manager=Depends(get_user_manager),
) -> JSONResponse:
    """Swaps a valid mobile bearer token for a fresher one; `access_token` is null while the presented
    token still has nearly as much life as a new one. The old token stays valid until it expires."""
    user = await get_jwt_strategy().read_token(credentials.credentials if credentials else None, user_manager)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unauthorized")
    sentry_sdk.set_user({"id": str(user.id)})
    return JSONResponse(
        {"access_token": renewed_bearer_token(credentials.credentials), "token_type": "bearer"},  # type: ignore[union-attr]
        headers={"Cache-Control": "no-store"},
    )
