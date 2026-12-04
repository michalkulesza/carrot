import uuid
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from api.broadcaster import broadcaster
from api.routes.context import get_active_household_id
from api.users import presence_nickname, User, current_active_user
from api.services.shopping_list import shopping_list_scope


router = APIRouter()


class PresenceBody(BaseModel):
    action: Literal["start", "stop", "keepalive"]
    item_id: uuid.UUID | None = None


# NOTE: /presence must be defined before /{item_id}
@router.post("/presence", status_code=204)
async def update_presence(
    body: PresenceBody,
    user: User = Depends(current_active_user),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    scope = shopping_list_scope(user.id, household_id)
    nickname = presence_nickname(user)

    if body.action == "stop":
        broadcaster.clear_presence(scope, user.id)
    else:
        broadcaster.set_presence(scope, user.id, nickname, body.item_id)

    presence = broadcaster.get_presence(scope)
    await broadcaster.publish(scope, {"type": "presence", "users": presence})
