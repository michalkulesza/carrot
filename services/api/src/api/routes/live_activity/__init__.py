from fastapi import APIRouter

from api.routes.live_activity import register, unregister

router = APIRouter(tags=["live-activity"])

_ENDPOINT_MODULES = (
    register,
    unregister,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router)
