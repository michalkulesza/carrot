from fastapi import APIRouter

from api.routes.public_recipes import add_to_library, get

router = APIRouter(tags=["public recipes"])

_ENDPOINT_MODULES = (
    get,
    add_to_library,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router, prefix="/public/recipes")
