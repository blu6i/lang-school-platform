"""Безопасные ответы об ошибках API для клиентов."""

from __future__ import annotations

import logging
import uuid

from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def api_exception_handler(exc: Exception, context: dict[str, object]) -> Response | None:
    """
    Возвращает стабильный ответ об ошибке, оставляя детали неожиданных сбоев в логах.

    Args:
        exc (Exception): Возникшее исключение при обработке запроса.
        context (dict[str, object]): Контекст DRF-представления и запроса.

    Returns:
        Response | None: Ответ DRF или JSON-ответ 500 с `request_id` для трассировки.
    """
    response = exception_handler(exc, context)
    if response is not None:
        return response

    request_id = uuid.uuid4().hex
    logger.exception("Unhandled API exception request_id=%s", request_id, exc_info=exc)
    return Response(
        {"code": "internal_error", "request_id": request_id},
        status=500,
    )
