from fastapi import APIRouter

from api.routes.meal_plan import (
    add_entries,
    delete_entry,
    delete_entry_by_id,
    insights,
    list_month,
    move_entry,
    move_entry_by_id,
    next_day,
    next_entry,
    set_entry,
    set_shopped,
    stream,
)

router = APIRouter(tags=["meal-plan"])

# Registration order matters: static paths such as /stream and /entries/... must come before /{date_str}.
_ENDPOINT_MODULES = (
    list_month,
    next_entry,
    insights,
    next_day,
    stream,
    add_entries,
    delete_entry_by_id,
    move_entry_by_id,
    set_shopped,
    set_entry,
    delete_entry,
    move_entry,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router, prefix="/meal-plan")
