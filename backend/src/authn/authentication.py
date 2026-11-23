"""Кастомная DRF JWT-аутентификация с проверкой отзыва токенов и привязки к домену."""
import uuid

from django.contrib.auth import get_user_model
from django.db.models import Exists, OuterRef
from rest_framework.request import Request
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken
from rest_framework_simplejwt.tokens import Token

from src.authn.models import PortalScope, RevokedToken, UserSession
from src.authn.services import resolve_request_portal
from src.authn.tokens import normalize_jti

User = get_user_model()


class StatefulJWTAuthentication(JWTAuthentication):
    """
    JWT-аутентификация с проверкой denylist, статуса сессии, `token_version` и портала.

    Загружает пользователя и проверяет отзыв по `RevokedToken` и `UserSession`
    одним SQL-запросом через подзапросы `Exists`, исключая проблему N+1.
    """

    def authenticate(self, request: Request) -> tuple[User, Token] | None:
        """
        Аутентифицирует запрос и проверяет, что токен выдан для текущего домена/портала.

        Args:
            request (Request): Входящий HTTP-запрос DRF.

        Returns:
            tuple[User, Token] | None: Пара `(user, validated_token)` или None.
        """
        result = super().authenticate(request)
        if result is None:
            return None

        user, validated_token = result
        expected_portal = resolve_request_portal(request)
        token_portal = str(validated_token.get("portal", PortalScope.API))
        if expected_portal in (PortalScope.CRM, PortalScope.CABINET) and (
            token_portal != expected_portal
        ):
            raise AuthenticationFailed(
                "Токен не предназначен для данного домена или портала.",
                code="wrong_portal",
            )
        return user, validated_token

    def get_user(self, validated_token: Token) -> User:
        """
        Возвращает пользователя и проверяет, что access-токен не был отозван.

        Args:
            validated_token (Token): Провалидированный SimpleJWT access-токен.

        Returns:
            User: Активный пользователь, прошедший проверку отзыва.
        """
        raw_sub = validated_token.get("sub")
        raw_jti = validated_token.get("jti")
        raw_sid = validated_token.get("sid")
        raw_ver = validated_token.get("ver")
        token_portal = str(validated_token.get("portal", PortalScope.API))

        if not raw_sub or not raw_jti or not raw_sid or raw_ver is None:
            raise InvalidToken("В токене отсутствуют обязательные stateful claims.")

        try:
            sid = uuid.UUID(str(raw_sid))
        except ValueError as exc:
            raise InvalidToken("Токен содержит некорректный идентификатор сессии.") from exc

        normalized_jti = normalize_jti(raw_jti)

        # Один запрос к БД: получаем пользователя + проверяем denylist JTI + активность UserSession.
        user = (
            User.objects.filter(pk=raw_sub)
            .annotate(
                _is_jti_revoked=Exists(RevokedToken.objects.filter(jti=normalized_jti)),
                _is_session_active=Exists(
                    UserSession.objects.filter(
                        sid=sid,
                        user_id=OuterRef("pk"),
                        portal=token_portal,
                        revoked_at__isnull=True,
                    )
                ),
            )
            .first()
        )

        if user is None:
            raise AuthenticationFailed("Пользователь не найден.", code="user_not_found")

        if not user.is_active:
            raise AuthenticationFailed("Пользователь деактивирован.", code="user_inactive")

        if int(raw_ver) != user.token_version:
            raise AuthenticationFailed("Версия токена больше не действительна.", code="token_revoked")

        if getattr(user, "_is_jti_revoked", False) or not getattr(
            user, "_is_session_active", False
        ):
            raise AuthenticationFailed("Токен или сессия были отозваны.", code="token_revoked")

        return user
