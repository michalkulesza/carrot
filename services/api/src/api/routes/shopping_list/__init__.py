from fastapi import APIRouter

from api.routes.shopping_list import (
    add_items,
    buy_again,
    clear_completed,
    delete_item,
    list_items,
    reorder_items,
    stream,
    update_item,
    update_presence,
)

router = APIRouter(tags=["shopping-list"])

# Registration order matters: /stream, /presence, /order, /buy-again and /completed must come before /{item_id}.
_ENDPOINT_MODULES = (
    list_items,
    stream,
    add_items,
    buy_again,
    update_presence,
    reorder_items,
    update_item,
    clear_completed,
    delete_item,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router, prefix="/shopping-list")
