from fastapi import APIRouter

from api.routes.households import (
    accept_invitation,
    create,
    decline_invitation,
    demote_member,
    get,
    invite,
    join,
    leave,
    list_invitations,
    list_members,
    list_mine,
    promote_member,
    remove_member,
    rotate_code,
    switch_active,
    update,
)

router = APIRouter(tags=["households"])

_ENDPOINT_MODULES = (
    switch_active,
    create,
    join,
    rotate_code,
    list_mine,
    get,
    update,
    list_members,
    remove_member,
    promote_member,
    demote_member,
    leave,
    invite,
    list_invitations,
    accept_invitation,
    decline_invitation,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router)
