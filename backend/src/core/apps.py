from django.apps import AppConfig


class CoreConfig(AppConfig):
    """Настраивает основное приложение Django."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "src.core"
