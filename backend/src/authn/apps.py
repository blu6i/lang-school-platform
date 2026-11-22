"""Конфигурация приложения stateful JWT-аутентификации."""
from django.apps import AppConfig


class AuthnConfig(AppConfig):
    """Конфигурация приложения authn."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "src.authn"
    label = "authn"
