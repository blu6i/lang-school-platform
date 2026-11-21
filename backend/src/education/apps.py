from django.apps import AppConfig


class EducationConfig(AppConfig):
    """Конфигурация приложения учебного процесса."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "src.education"
    label = "education"
