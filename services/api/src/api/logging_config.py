import logging

from api.config import settings

# httpcore/hpack DEBUG output includes request headers such as auth tokens (APNs uses HTTP/2, so hpack matters);
# httpx logs full request URLs at INFO, and APNs URLs contain device tokens.
_MINIMUM_LEVELS = {"httpcore": logging.INFO, "hpack": logging.INFO, "httpx": logging.WARNING}


def configure_logging() -> None:
    logging.basicConfig(level=settings.log_level)
    configured = logging.getLevelName(settings.log_level)
    for name, minimum in _MINIMUM_LEVELS.items():
        logging.getLogger(name).setLevel(max(minimum, configured))
