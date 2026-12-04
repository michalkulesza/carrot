from fastapi import APIRouter

from api.routes.auth import request_verify_code, verify_code

router = APIRouter()

_ENDPOINT_MODULES = (
    verify_code,
    request_verify_code,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router)
