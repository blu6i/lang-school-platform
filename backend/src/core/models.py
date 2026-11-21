"""Базовые абстрактные модели для всех приложений платформы."""
from django.db import models


class TimestampedModel(models.Model):
    """Абстрактная модель с полями времени создания и обновления записи."""

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
