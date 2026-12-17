import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from api.models import PublicRecipeOut
from api.routes.recipes import public_share


def _session(recipe_id):
    session = MagicMock()
    session.scalar = AsyncMock(return_value=recipe_id)
    session.execute = AsyncMock()
    session.commit = AsyncMock()
    return session


@pytest.mark.asyncio
async def test_revoke_deletes_share_and_commits() -> None:
    rid = uuid.uuid4()
    session = _session(rid)
    result = await public_share.revoke_public_share(rid, SimpleNamespace(id=uuid.uuid4()), session, uuid.uuid4())
    assert result is None
    sql = str(session.execute.await_args_list[-1].args[0])
    assert sql.startswith("DELETE FROM recipe_public_shares")
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_revoke_is_404_for_recipe_caller_cannot_write() -> None:
    session = _session(None)
    with pytest.raises(HTTPException) as error:
        await public_share.revoke_public_share(uuid.uuid4(), SimpleNamespace(id=uuid.uuid4()), session, uuid.uuid4())
    assert error.value.status_code == 404
    session.commit.assert_not_awaited()


def test_public_payload_has_no_internal_fields() -> None:
    fields = set(PublicRecipeOut.model_fields)
    assert not fields & {"id", "author_id", "household_ids", "linked_recipe_ids", "edit_version", "user_id"}
