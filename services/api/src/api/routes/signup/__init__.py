from fastapi import APIRouter

from api.routes.signup import (
    complete_signup,
    request_email_code,
    request_signup_code,
    signup_invitations,
    verify_email_code,
    verify_signup_code,
)

router = APIRouter()

_ENDPOINT_MODULES = (
    request_signup_code,
    verify_signup_code,
    request_email_code,
    verify_email_code,
    complete_signup,
    signup_invitations,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router)
