from fastapi import APIRouter

from api.routes.apple import complete_signup, login

router = APIRouter()

_ENDPOINT_MODULES = (
    login,
    complete_signup,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router)
