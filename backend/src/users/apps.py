from django.apps import AppConfig


class UsersConfig(AppConfig):
    """Конфигурация приложения пользователей и ролей."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "src.users"
    label = "users"
