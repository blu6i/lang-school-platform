"""Кастомная DRF JWT-аутентификация с проверкой отзыва токенов на сервере."""
import uuid

from django.contrib.auth import get_user_model
from django.db.models import Exists, OuterRef
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken
from rest_framework_simplejwt.tokens import Token

from src.authn.models import RevokedToken, UserSession
from src.authn.tokens import normalize_jti

User = get_user_model()


class StatefulJWTAuthentication(JWTAuthentication):
    """
    JWT-аутентификация с проверкой denylist, статуса сессии и `token_version`.

    Загружает пользователя и проверяет отзыв по `RevokedToken` и `UserSession`
    одним SQL-запросом через подзапросы `Exists`, исключая проблему N+1.
    """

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
