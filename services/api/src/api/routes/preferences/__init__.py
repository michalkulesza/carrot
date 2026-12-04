from fastapi import APIRouter

from api.routes.preferences import get, set_dish_type_tile, set_recipe_servings, update

router = APIRouter(tags=["preferences"])

_ENDPOINT_MODULES = (
    get,
    update,
    set_recipe_servings,
    set_dish_type_tile,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router, prefix="/preferences")
