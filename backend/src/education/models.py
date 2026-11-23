"""Модели учебного процесса: заглушка учебной группы для внешних ключей заявок."""
from django.db import models

from src.core.models import TimestampedModel


class StudyGroupLifecycleStatus(models.TextChoices):
    """Статусы жизненного цикла учебной группы."""

    OPEN_SET = "open_set", "Open set"
    ACTIVE = "active", "Active"
    ARCHIVED = "archived", "Archived"


class StudyGroup(TimestampedModel):
    """Заглушка учебной группы (`study_groups`) для связи с заявками."""

    name = models.CharField(max_length=255)
    lifecycle_status = models.CharField(
        max_length=32,
        choices=StudyGroupLifecycleStatus.choices,
        default=StudyGroupLifecycleStatus.OPEN_SET,
    )

    class Meta:
        db_table = "study_groups"

    def __str__(self) -> str:
        """Возвращает название учебной группы."""
        return self.name
