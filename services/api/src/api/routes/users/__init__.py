from fastapi import APIRouter

from api.routes.users import (
    change_password,
    confirm_email_change,
    connect_apple,
    connect_google,
    connect_pending_apple,
    delete_me,
    disconnect_google,
    get_me,
    request_action_code,
    request_email_change,
    update_me,
)

router = APIRouter()

_ENDPOINT_MODULES = (
    get_me,
    update_me,
    request_email_change,
    confirm_email_change,
    request_action_code,
    change_password,
    connect_google,
    connect_apple,
    connect_pending_apple,
    disconnect_google,
    delete_me,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router)
