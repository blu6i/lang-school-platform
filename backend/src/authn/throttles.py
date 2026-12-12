"""Ограничители частоты запросов (throttling) для эндпоинтов аутентификации."""
from rest_framework.request import Request
from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle, UserRateThrottle
from rest_framework.views import APIView


class AuthIPRateThrottle(SimpleRateThrottle):
    """Ограничивает частоту запросов к аутентификации по IP-адресу клиента."""

    scope = "auth_ip"

    def get_cache_key(self, request: Request, view: APIView) -> str | None:
        """
        Формирует ключ кэша для ограничения запросов по IP-адресу.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевое представление DRF.

        Returns:
            str | None: Ключ кэша или None, если IP не определён.
        """
        ident = self.get_ident(request)
        if not ident:
            return None
        return self.cache_format % {"scope": self.scope, "ident": ident}


class AuthLoginIdentityThrottle(SimpleRateThrottle):
    """Ограничивает частоту попыток входа по нормализованному email."""

    scope = "auth_login_user"

    def get_cache_key(self, request: Request, view: APIView) -> str | None:
        """
        Формирует ключ кэша для ограничения попыток входа по email.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевое представление DRF.

        Returns:
            str | None: Ключ кэша или None, если email не передан.
        """
        email = request.data.get("email") if isinstance(request.data, dict) else None
        if not email or not isinstance(email, str):
            return None
        normalized = email.strip().lower()
        return self.cache_format % {"scope": self.scope, "ident": normalized}


class CertificateDownloadThrottle(UserRateThrottle):
    """Ограничивает частоту запросов предпросмотра и скачивания сертификатов."""

    scope = "certificate_download"


class CertificateVerifyThrottle(AnonRateThrottle):
    """Ограничивает частоту запросов публичной верификации сертификатов по QR-коду."""

    scope = "certificate_verify"
