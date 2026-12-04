from fastapi import APIRouter

from api.routes.imports import (
    cancel_job,
    dismiss_job,
    enqueue_job,
    import_anyway,
    job_events,
    register_device,
    retry_job,
    submit_captured_html,
    unregister_device,
)

router = APIRouter(prefix="/imports", tags=["imports"])
devices_router = APIRouter(tags=["devices"])

_ENDPOINT_MODULES = (
    enqueue_job,
    job_events,
    retry_job,
    import_anyway,
    submit_captured_html,
    cancel_job,
    dismiss_job,
    register_device,
    unregister_device,
)

for module in _ENDPOINT_MODULES:
    router.include_router(module.router)

for module in (register_device, unregister_device):
    devices_router.include_router(module.devices_router)
