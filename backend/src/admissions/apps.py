from django.apps import AppConfig


class AdmissionsConfig(AppConfig):
    """Конфигурация приложения поступления и выпуска."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "src.admissions"
    label = "admissions"
