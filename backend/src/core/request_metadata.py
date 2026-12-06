"""Утилиты извлечения метаданных HTTP-запроса для аудита и сессий."""

import hashlib

from rest_framework.request import Request


def hash_request_ip(request: Request | None) -> str:
    """Возвращает SHA-256 хэш IP-адреса клиента из HTTP-запроса.

    Args:
        request (Request | None): Входящий HTTP-запрос DRF или None.

    Returns:
        str: Hex-дайджест IP-адреса или пустая строка.
    """
    if request is None:
        return ""
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    raw_ip = forwarded_for.split(",")[0].strip() if forwarded_for else request.META.get("REMOTE_ADDR")
    if not raw_ip:
        return ""
    return hashlib.sha256(raw_ip.encode("utf-8")).hexdigest()
