from django.apps import AppConfig


class DictionariesConfig(AppConfig):
    """Конфигурация приложения справочников."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "src.dictionaries"
    label = "dictionaries"
