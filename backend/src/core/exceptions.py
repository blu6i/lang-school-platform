"""Safe API exception responses for production clients."""

from __future__ import annotations

import logging
import uuid

from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def api_exception_handler(exc: Exception, context: dict[str, object]) -> Response | None:
    """Return a stable public response while keeping unexpected details in logs."""
    response = exception_handler(exc, context)
    if response is not None:
        return response

    request_id = uuid.uuid4().hex
    logger.exception("Unhandled API exception request_id=%s", request_id, exc_info=exc)
    return Response(
        {"code": "internal_error", "request_id": request_id},
        status=500,
    )
