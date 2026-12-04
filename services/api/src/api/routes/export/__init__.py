from fastapi import APIRouter

from api.routes.export import meal_plan_pdf, meal_plan_xlsx

router = APIRouter(tags=["export"])

_ENDPOINT_MODULES = (
    meal_plan_xlsx,
    meal_plan_pdf,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router, prefix="/export")
