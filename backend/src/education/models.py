"""Модели учебного процесса: учебные группы и участники групп."""
from typing import ClassVar

from django.db import models

from src.core.models import TimestampedModel
from src.dictionaries.models import Classroom, Language, Level
from src.users.models import ClientProfile, EmployeeProfile


class StudyGroupLifecycleStatus(models.TextChoices):
    """Статусы жизненного цикла учебной группы."""

    OPEN_SET = "open_set", "Open set"
    ACTIVE = "active", "Active"
    ARCHIVED = "archived", "Archived"


class StudyGroup(TimestampedModel):
    """Учебная группа (`study_groups`)."""

    name = models.CharField(max_length=255)
    language = models.ForeignKey(
        Language,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="study_groups",
    )
    level = models.ForeignKey(
        Level,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="study_groups",
    )
    age_category = models.CharField(max_length=32, blank=True)
    default_teacher = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="teaching_groups",
    )
    default_classroom = models.ForeignKey(
        Classroom,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="study_groups",
    )
    schedule_summary = models.CharField(max_length=255, blank=True)
    capacity = models.PositiveSmallIntegerField(default=12)
    lifecycle_status = models.CharField(
        max_length=32,
        choices=StudyGroupLifecycleStatus.choices,
        default=StudyGroupLifecycleStatus.OPEN_SET,
    )

    class Meta:
        db_table = "study_groups"
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает название учебной группы."""
        return self.name


class GroupMember(models.Model):
    """Участник учебной группы (`group_members`)."""

    client = models.ForeignKey(
        ClientProfile,
        on_delete=models.CASCADE,
        related_name="group_memberships",
    )
    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name="members",
    )
    application = models.ForeignKey(
        "admissions.GroupApplication",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="group_memberships",
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "group_members"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["client", "group"],
                name="uq_group_member_client_group",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает строковое представление участника группы."""
        return f"{self.client} in {self.group}"
