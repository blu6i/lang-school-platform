"""Модели БД для denylist отозванных JWT и пользовательских сессий."""
import uuid
from typing import ClassVar

from django.conf import settings
from django.db import models


class TokenType(models.TextChoices):
    """Типы JWT-токенов, отслеживаемые в denylist."""

    ACCESS = "access", "Access"
    REFRESH = "refresh", "Refresh"


class PortalScope(models.TextChoices):
    """Портал/домен, для которого выпущена сессия и JWT-токены."""

    CRM = "crm", "CRM"
    CABINET = "cabinet", "Cabinet"
    API = "api", "API"


class RevocationReason(models.TextChoices):
    """Причины отзыва токена или сессии для аудита."""

    LOGOUT = "logout", "Logout"
    LOGOUT_ALL = "logout_all", "Logout all"
    ROTATED = "rotated", "Rotated"
    ROTATION_REUSE = "rotation_reuse", "Rotation reuse"
    PASSWORD_CHANGE = "password_change", "Password change"
    PASSWORD_RESET = "password_reset", "Password reset"
    DEACTIVATE = "deactivate", "Deactivate"
    RESTORE = "restore", "Restore"
    ADMIN = "admin", "Admin"


class RevokedToken(models.Model):
    """
    Таблица отозванных JWT-идентификаторов (jti).

    SimpleJWT генерирует `jti` как `uuid.uuid4().hex` (32 символа в нижнем
    регистре без дефисов), поэтому поле `jti` хранится как `CharField(max_length=32)`,
    чтобы совпадать с форматом claim без лишних преобразований.
    """

    jti = models.CharField(max_length=32, unique=True, db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="revoked_tokens",
    )
    token_type = models.CharField(max_length=16, choices=TokenType.choices)
    sid = models.UUIDField(db_index=True)
    expires_at = models.DateTimeField(db_index=True)
    revoked_at = models.DateTimeField(auto_now_add=True)
    reason = models.CharField(max_length=32, choices=RevocationReason.choices)

    class Meta:
        db_table = "auth_revoked_tokens"
        indexes: ClassVar[list[models.Index]] = [
            models.Index(fields=["user", "revoked_at"], name="idx_revoked_user_at"),
        ]

    def __str__(self) -> str:
        """Возвращает безопасное строковое представление отозванного токена."""
        return f"RevokedToken(type={self.token_type}, reason={self.reason})"


class UserSession(models.Model):
    """
    Активная или отозванная сессия аутентификации (семейство токенов) пользователя.

    Хранит последние выданные JTI access и refresh токенов этой сессии, чтобы
    при отзыве сессии или всех сессий пользователя можно было атомарно внести
    в denylist оба типа токенов одним пакетным запросом.
    """

    sid = models.UUIDField(default=uuid.uuid4, unique=True, db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sessions",
    )
    portal = models.CharField(
        max_length=16,
        choices=PortalScope.choices,
        default=PortalScope.API,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(auto_now_add=True)
    user_agent = models.CharField(max_length=512, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    current_access_jti = models.CharField(max_length=32, null=True, blank=True)
    current_access_expires_at = models.DateTimeField(null=True, blank=True)
    current_refresh_jti = models.CharField(max_length=32, null=True, blank=True)
    current_refresh_expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "auth_user_sessions"
        indexes: ClassVar[list[models.Index]] = [
            models.Index(fields=["user", "revoked_at"], name="idx_session_user_revoked"),
        ]

    def __str__(self) -> str:
        """Возвращает строковое представление сессии со статусом."""
        status = "revoked" if self.revoked_at else "active"
        return f"UserSession(sid={self.sid}, status={status})"
