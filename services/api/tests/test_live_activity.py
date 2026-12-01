import json
import re
import types
import uuid
from datetime import datetime, timedelta
from pathlib import Path

import httpx
import pytest

from api.config import settings
from api.models import LiveActivityContentState, LiveActivityScheduleUpsert, LiveActivityTimer
from api.services import apns, live_activity
from api.services.apns import PushResult
from api.services.live_activity import apple_reference_seconds, build_push_payload, build_schedule_rows

NOW = datetime(2026, 12, 1, 12, 0, 0)
SWIFT_PATH = Path(__file__).resolve().parents[3] / "apps/mobile/modules/timer-live-activity/ios/TimerShared.swift"


def _timer(id, *, status="running", end_in=None, big=False):
    return {
        "id": id,
        "recipeTitle": "Soup" * (40 if big else 1),
        "stepLabel": "Simmer" * (40 if big else 1),
        "status": status,
        "remainingSeconds": 30,
        **({"endDate": apple_reference_seconds(NOW + timedelta(seconds=end_in))} if end_in is not None else {}),
        "deepLink": "carrot://recipes/" + "x" * (100 if big else 1),
        "notificationId": f"n-{id}",
        "notificationTitle": "Done" * (20 if big else 1),
        "notificationBody": "Body" * (40 if big else 1),
        "notificationPayload": "{}" + " " * (400 if big else 0),
    }


def _state(*timers):
    return {"timers": list(timers), "moreFormat": "+%d more", "doneLabel": "Done"}


def _ids(payload):
    return [t["id"] for t in payload["aps"]["content-state"]["timers"]]


def test_marks_done_and_orders_running_paused_done():
    state = _state(_timer("a", end_in=-5), _timer("p", status="paused"), _timer("b", end_in=60), _timer("c", end_in=-20))

    payload = build_push_payload(state, NOW)

    timers = payload["aps"]["content-state"]["timers"]
    assert _ids(payload) == ["b", "p", "c", "a"]
    done = [t for t in timers if t["id"] in ("a", "c")]
    assert all(t["remainingSeconds"] == 0 and t["notificationPayload"] == "" for t in done)
    assert timers[0]["notificationPayload"] == "{}"
    assert payload["aps"]["event"] == "update"


def test_end_event_when_all_done():
    payload = build_push_payload(_state(_timer("a", end_in=-1), _timer("b", end_in=0)), NOW)

    aps = payload["aps"]
    assert aps["event"] == "end"
    assert aps["dismissal-date"] == aps["timestamp"] + 15 * 60
    assert "stale-date" not in aps


def test_no_end_event_while_paused_timer_remains():
    payload = build_push_payload(_state(_timer("a", end_in=-1), _timer("p", status="paused")), NOW)

    assert payload["aps"]["event"] == "update"
    assert "stale-date" not in payload["aps"]
    assert "dismissal-date" not in payload["aps"]


def test_stale_date_is_next_future_end():
    payload = build_push_payload(_state(_timer("a", end_in=-1), _timer("b", end_in=90), _timer("c", end_in=30)), NOW)

    expected = int((NOW + timedelta(seconds=30)).replace(tzinfo=live_activity.timezone.utc).timestamp())
    assert payload["aps"]["stale-date"] == expected


def test_payload_fits_apns_limit_with_large_timers():
    state = _state(*[_timer(str(i), end_in=-i, big=True) for i in range(3)], *[_timer(f"r{i}", end_in=60 + i, big=True) for i in range(3)])

    payload = build_push_payload(state, NOW)

    assert len(json.dumps(payload).encode()) <= 4096
    assert _ids(payload)[0] == "r0"


def test_apple_reference_seconds():
    assert apple_reference_seconds(datetime(2001, 1, 1)) == 0
    assert apple_reference_seconds(datetime(1970, 1, 1)) == -978307200


@pytest.fixture
def capture_apns(monkeypatch):
    sent = []

    async def post(self, url, content, headers):
        sent.append({"url": url, "payload": json.loads(content), "headers": headers})
        return httpx.Response(200)

    monkeypatch.setattr(settings, "apns_key_p8", "k")
    monkeypatch.setattr(settings, "apns_key_id", "k")
    monkeypatch.setattr(settings, "apns_team_id", "t")
    monkeypatch.setattr(apns, "_make_jwt", lambda: "jwt")
    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    monkeypatch.setattr(apns, "_client", None)
    return sent


@pytest.mark.asyncio
async def test_live_activity_headers(capture_apns):
    result = await apns.send_live_activity("tok", {"aps": {}}, expiration=1234)

    headers = capture_apns[0]["headers"]
    assert result == PushResult.SENT
    assert headers["apns-push-type"] == "liveactivity"
    assert headers["apns-topic"] == f"{settings.apns_bundle_id}.push-type.liveactivity"
    assert headers["apns-priority"] == "10"
    assert headers["apns-expiration"] == "1234"


class FakeSession:
    def __init__(self):
        self.executed = []

    async def execute(self, statement):
        self.executed.append(statement)


def _row(end_in):
    return types.SimpleNamespace(
        user_id=uuid.uuid4(), installation_id="i", end_at=NOW + timedelta(seconds=end_in), sent_at=None
    )


@pytest.mark.asyncio
async def test_dead_token_prunes_installation_rows():
    session = FakeSession()

    await live_activity.apply_push_result(session, [_row(-1)], PushResult.DEAD_TOKEN, NOW)

    assert len(session.executed) == 1
    assert str(session.executed[0]).startswith("DELETE FROM live_activity_schedules")


@pytest.mark.asyncio
async def test_sent_marks_rows():
    rows = [_row(-1), _row(-3)]

    await live_activity.apply_push_result(FakeSession(), rows, PushResult.SENT, NOW)

    assert all(r.sent_at == NOW for r in rows)


@pytest.mark.asyncio
async def test_failed_retries_inside_window_and_gives_up_after():
    fresh, stale = _row(-30), _row(-121)

    await live_activity.apply_push_result(FakeSession(), [fresh, stale], PushResult.FAILED, NOW)

    assert fresh.sent_at is None
    assert stale.sent_at == NOW


def test_put_only_creates_rows_for_future_running_timers():
    state = _state(_timer("run", end_in=60), _timer("past", end_in=-5), _timer("paused", status="paused"))
    body = LiveActivityScheduleUpsert(installation_id="i", activity_token="t", content_state=state)

    rows = build_schedule_rows(uuid.uuid4(), body, NOW)

    assert [r.timer_id for r in rows] == ["run"]
    assert rows[0].end_at == NOW + timedelta(seconds=60)
    assert len(rows[0].content_state["timers"]) == 3


def test_put_rejects_more_than_six_timers():
    with pytest.raises(ValueError):
        LiveActivityContentState(**_state(*[_timer(str(i), end_in=60) for i in range(7)]))


def _swift_properties(struct):
    source = SWIFT_PATH.read_text()
    body = re.search(rf"struct {struct}\b[^{{]*\{{(.*?)\n  \}}|struct {struct}\b[^{{]*\{{(.*?)\n\}}", source, re.S)
    text = body.group(1) or body.group(2)
    return dict(re.findall(r"^\s*var (\w+): ([\w\[\]?]+)\s*$", text, re.M))


SWIFT_TO_JSON = {"String": str, "Int": int, "Date?": float, "Date": float}


def test_contract_matches_swift_source():
    item = _swift_properties("TimerItem")
    state = _swift_properties("ContentState")

    assert set(LiveActivityTimer.model_fields) == set(item)
    assert set(LiveActivityContentState.model_fields) == set(state)

    payload = build_push_payload(_state(_timer("a", end_in=-1), _timer("b", end_in=60), _timer("p", status="paused")), NOW)
    content_state = payload["aps"]["content-state"]
    assert set(content_state) <= set(state)
    for timer in content_state["timers"]:
        assert set(timer) <= set(item)
        for key, value in timer.items():
            assert isinstance(value, SWIFT_TO_JSON[item[key]]), key
    assert any("endDate" not in t for t in content_state["timers"])
