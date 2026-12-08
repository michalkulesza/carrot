from api.single_worker import detect_worker_count, warn_if_multi_worker


def test_defaults_to_one_worker():
    assert detect_worker_count({}) == 1
    assert warn_if_multi_worker({}) is False


def test_invalid_value_ignored():
    assert detect_worker_count({"WEB_CONCURRENCY": "abc"}) == 1


def test_multi_worker_warns(caplog):
    assert warn_if_multi_worker({"WEB_CONCURRENCY": "4"}) is True
    assert "ONE" in caplog.text
