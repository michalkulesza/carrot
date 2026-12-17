from fastapi import APIRouter
from fastapi.responses import JSONResponse

from api.google_nonce import new_nonce, set_nonce_cookie

router = APIRouter()


@router.get("/google/nonce", status_code=200)
async def google_nonce() -> JSONResponse:
    nonce = new_nonce()
    response = JSONResponse({"nonce": nonce}, headers={"Cache-Control": "no-store"})
    return set_nonce_cookie(response, nonce)
