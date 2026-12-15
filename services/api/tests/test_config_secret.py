import pytest

from api.config import DEFAULT_SECRET, Settings


def _settings(**kwargs) -> Settings:
    return Settings(_env_file=None, **kwargs)  # type: ignore[call-arg]


@pytest.mark.parametrize("secret", ["", DEFAULT_SECRET, "short-secret"])
def test_weak_secret_rejected_in_production(secret):
    with pytest.raises(RuntimeError, match="SECRET"):
        _settings(sentry_environment="production", secret=secret).validate_secret()


def test_strong_secret_accepted_in_production():
    _settings(sentry_environment="production", secret="a" * 64).validate_secret()


@pytest.mark.parametrize("environment", ["development", "test"])
def test_default_secret_allowed_in_dev_and_test(environment):
    _settings(sentry_environment=environment).validate_secret()
