"""Кастомные классы SimpleJWT с поддержкой сессии (sid), портала (portal) и версии (ver)."""
import uuid
from typing import Any

from rest_framework_simplejwt.tokens import AccessToken, RefreshToken


def normalize_jti(raw_jti: Any) -> str:
    """
    Нормализует claim `jti` к 32-символьной hex-строке в нижнем регистре (uuid4().hex).

    SimpleJWT генерирует `jti` через `uuid.uuid4().hex` (32 символа без дефисов).
    Удаление дефисов гарантирует единообразное сопоставление с `RevokedToken.jti`.

    Args:
        raw_jti (Any): Исходное значение claim `jti` из токена.

    Returns:
        str: Нормализованный 32-символьный hex-идентификатор токена.
    """
    return str(raw_jti).replace("-", "").lower()[:32]


class StatefulAccessToken(AccessToken):
    """Access-токен с claims `sub`, `jti`, `sid`, `ver`, `portal`, `iss`, `aud`, `iat`, `exp`."""

    token_type = "access"


class StatefulRefreshToken(RefreshToken):
    """Refresh-токен, привязанный к `UserSession` (`sid`), `portal` и `token_version` (`ver`)."""

    token_type = "refresh"
    access_token_class = StatefulAccessToken

    @classmethod
    def for_user_session(
        cls,
        user: Any,
        sid: uuid.UUID | str,
        portal: str = "api",
    ) -> StatefulRefreshToken:
        """
        Создаёт refresh-токен, привязанный к пользователю, сессии и порталу.

        Args:
            user (Any): Экземпляр пользователя.
            sid (uuid.UUID | str): Идентификатор пользовательской сессии.
            portal (str): Портал назначения (`crm`, `cabinet` или `api`).

        Returns:
            StatefulRefreshToken: Сформированный refresh-токен.
        """
        token = cls.for_user(user)
        # Гарантируем, что `sub` всегда сериализуется как строка.
        token["sub"] = str(user.pk)
        token["sid"] = str(sid)
        token["ver"] = int(user.token_version)
        token["portal"] = portal
        return token
