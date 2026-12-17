from fastapi import APIRouter

from api.routes.shopping_list import (
    add_items,
    clear_completed,
    delete_item,
    delete_many,
    list_items,
    reorder_items,
    stream,
    toggle_many,
    update_item,
    update_presence,
)

router = APIRouter(tags=["shopping-list"])

# Registration order matters: /stream, /presence, /order, /delete, /bulk-complete and /completed must come before /{item_id}.
_ENDPOINT_MODULES = (
    list_items,
    stream,
    add_items,
    update_presence,
    reorder_items,
    delete_many,
    toggle_many,
    update_item,
    clear_completed,
    delete_item,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router, prefix="/shopping-list")
