"""Модели учебного процесса: учебные группы и участники групп."""
from typing import ClassVar

from django.db import models

from src.core.models import TimestampedModel
from src.dictionaries.models import (
    AgeCategory,
    Classroom,
    ClassroomEquipment,
    Language,
    Level,
)
from src.users.models import ClientProfile, EmployeeProfile


class StudyPlan(TimestampedModel):
    """Неизменяемый учебный план / УМК (`study_plans`)."""

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=64, unique=True)
    language = models.ForeignKey(
        Language,
        on_delete=models.PROTECT,
        related_name="study_plans",
    )
    level = models.ForeignKey(
        Level,
        on_delete=models.PROTECT,
        related_name="study_plans",
    )
    age_category = models.ForeignKey(
        AgeCategory,
        on_delete=models.PROTECT,
        related_name="study_plans",
    )
    max_students = models.PositiveSmallIntegerField(null=True, blank=True)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "study_plans"
        ordering = ("-created_at", "-id")

    def __str__(self) -> str:
        """Возвращает название и код учебного плана."""
        return f"{self.name} ({self.code})"


class StudyPlanEquipment(TimestampedModel):
    """Требуемое оснащение кабинета для учебного плана (`study_plan_equipments`)."""

    study_plan = models.ForeignKey(
        StudyPlan,
        on_delete=models.CASCADE,
        related_name="equipment_links",
    )
    equipment_type = models.ForeignKey(
        ClassroomEquipment,
        on_delete=models.PROTECT,
        related_name="study_plan_links",
    )
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "study_plan_equipments"
        ordering = ("order", "id")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["study_plan", "equipment_type"],
                name="uq_study_plan_equipment_type",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает код учебного плана и название оснащения."""
        return f"{self.study_plan.code} — {self.equipment_type.name}"


class StudyPlanLesson(TimestampedModel):
    """Урок в составе учебного плана (`study_plan_lessons`)."""

    study_plan = models.ForeignKey(
        StudyPlan,
        on_delete=models.CASCADE,
        related_name="lessons",
    )
    lesson_number = models.PositiveSmallIntegerField()
    topic = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")

    class Meta:
        db_table = "study_plan_lessons"
        ordering = ("lesson_number", "id")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["study_plan", "lesson_number"],
                name="uq_study_plan_lesson_number",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает номер урока и тему."""
        return f"Lesson {self.lesson_number}: {self.topic}"


class StudyPlanLessonLink(TimestampedModel):
    """Ссылка на учебный материал урока (`study_plan_lesson_links`)."""

    lesson = models.ForeignKey(
        StudyPlanLesson,
        on_delete=models.CASCADE,
        related_name="links",
    )
    title = models.CharField(max_length=255)
    url = models.URLField(max_length=2048)
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "study_plan_lesson_links"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название ссылки на материал."""
        return self.title


class StudyPlanHomework(TimestampedModel):
    """Домашнее задание урока учебного плана (`study_plan_homeworks`)."""

    lesson = models.ForeignKey(
        StudyPlanLesson,
        on_delete=models.CASCADE,
        related_name="homeworks",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "study_plan_homeworks"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название домашнего задания."""
        return self.title


class StudyPlanHomeworkLink(TimestampedModel):
    """Ссылка на материалы домашнего задания (`study_plan_homework_links`)."""

    homework = models.ForeignKey(
        StudyPlanHomework,
        on_delete=models.CASCADE,
        related_name="links",
    )
    title = models.CharField(max_length=255)
    url = models.URLField(max_length=2048)
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "study_plan_homework_links"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название ссылки на домашнее задание."""
        return self.title


class StudyPlanCheckpoint(TimestampedModel):
    """Контрольная точка урока учебного плана (`study_plan_checkpoints`)."""

    lesson = models.ForeignKey(
        StudyPlanLesson,
        on_delete=models.CASCADE,
        related_name="checkpoints",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "study_plan_checkpoints"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название контрольной точки."""
        return self.title


class StudyPlanCheckpointLink(TimestampedModel):
    """Ссылка на материалы контрольной точки (`study_plan_checkpoint_links`)."""

    checkpoint = models.ForeignKey(
        StudyPlanCheckpoint,
        on_delete=models.CASCADE,
        related_name="links",
    )
    title = models.CharField(max_length=255)
    url = models.URLField(max_length=2048)
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "study_plan_checkpoint_links"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название ссылки на контрольную точку."""
        return self.title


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
    study_plan = models.ForeignKey(
        StudyPlan,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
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
