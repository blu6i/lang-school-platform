"""Сериализаторы валидации входа/выхода для stateful JWT-аутентификации."""
from rest_framework import serializers

from src.authn.models import PortalScope, UserSession


class LoginSerializer(serializers.Serializer):
    """Валидирует email, пароль и целевой портал для входа в систему."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    portal = serializers.ChoiceField(
        choices=PortalScope.choices,
        required=False,
        default=PortalScope.API,
    )


class RefreshSerializer(serializers.Serializer):
    """Валидирует тело запроса с опциональным refresh-токеном (либо берётся из cookie)."""

    refresh = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        write_only=True,
        trim_whitespace=True,
    )


class LogoutSerializer(serializers.Serializer):
    """Валидирует опциональный refresh-токен при выходе."""

    refresh = serializers.CharField(
        required=False,
        allow_blank=False,
        write_only=True,
        trim_whitespace=True,
    )


class PasswordChangeSerializer(serializers.Serializer):
    """Валидирует старый и новый пароль при смене пароля."""

    old_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Валидирует данные подтверждения сброса пароля."""

    uid = serializers.CharField(write_only=True)
    token = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)


class AccountRestoreSerializer(serializers.Serializer):
    """Валидирует учётные данные для восстановления деактивированного аккаунта."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)


class UserSessionSerializer(serializers.ModelSerializer):
    """Сериализует метаданные активной сессии без раскрытия токенов."""

    is_current = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = ("sid", "created_at", "last_used_at", "user_agent", "ip", "is_current")
        read_only_fields = fields

    def get_is_current(self, obj: UserSession) -> bool:
        """
        Возвращает True, если сессия соответствует `sid` текущего access-токена.

        Args:
            obj (UserSession): Экземпляр пользовательской сессии.

        Returns:
            bool: Признак текущей сессии вызывающего клиента.
        """
        current_sid = self.context.get("current_sid")
        return str(obj.sid) == str(current_sid) if current_sid else False
