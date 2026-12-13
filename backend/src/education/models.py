"""Модели учебного процесса: учебные группы и участники групп."""
import secrets
from typing import ClassVar

from django.db import models
from django.db.models import Q
from django.utils import timezone

from src.core.models import TimestampedModel
from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    CheckpointType,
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
    COMPLETED = "completed", "Completed"
    ARCHIVED = "archived", "Archived"


class StudyGroup(TimestampedModel):
    """Учебная группа (`study_groups`)."""

    code = models.CharField(max_length=64, unique=True, null=True, blank=True)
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
    age_category_ref = models.ForeignKey(
        AgeCategory,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="study_groups",
    )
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
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    capacity = models.PositiveSmallIntegerField(default=12)
    lifecycle_status = models.CharField(
        max_length=32,
        choices=StudyGroupLifecycleStatus.choices,
        default=StudyGroupLifecycleStatus.OPEN_SET,
    )
    is_enrollment_open = models.BooleanField(default=True)
    archived_at = models.DateTimeField(null=True, blank=True)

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
    is_access_blocked = models.BooleanField(default=False)
    access_blocked_reason = models.CharField(max_length=255, blank=True, default="")
    enrolled_at = models.DateTimeField(default=timezone.now)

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


class GroupScheduleSlot(models.Model):
    """Регулярный шаблонный слот расписания учебной группы (`group_schedule_slots`)."""

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name="schedule_slots",
    )
    # День недели: 0 — понедельник, 6 — воскресенье.
    weekday = models.PositiveSmallIntegerField()
    bell_slot = models.ForeignKey(
        BellSchedule,
        on_delete=models.PROTECT,
        related_name="group_schedule_slots",
    )

    class Meta:
        db_table = "group_schedule_slots"
        ordering = ("weekday", "bell_slot__lesson_number")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["group", "weekday", "bell_slot"],
                name="uq_group_schedule_slot",
            ),
            models.CheckConstraint(
                condition=Q(weekday__gte=0, weekday__lte=6),
                name="chk_group_schedule_slot_weekday",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает строковое представление слота расписания группы."""
        return f"{self.group.name}: д.{self.weekday} {self.bell_slot}"


class GroupMembershipAction(models.TextChoices):
    """Типы событий аудита состава учебной группы."""

    ENROLLED = "enrolled", "Enrolled"
    EXPELLED = "expelled", "Expelled"
    TRANSFERRED = "transferred", "Transferred"
    BLOCKED = "blocked", "Blocked"
    UNBLOCKED = "unblocked", "Unblocked"


class GroupMembershipAudit(models.Model):
    """Аудит изменений состава учебной группы (`group_membership_audits`)."""

    group_member = models.ForeignKey(
        GroupMember,
        on_delete=models.CASCADE,
        related_name="audits",
    )
    action_type = models.CharField(
        max_length=32,
        choices=GroupMembershipAction.choices,
    )
    from_group = models.ForeignKey(
        StudyGroup,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="membership_audits_from",
    )
    to_group = models.ForeignKey(
        StudyGroup,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="membership_audits_to",
    )
    reason = models.TextField(blank=True, default="")
    changed_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="group_membership_audits",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "group_membership_audits"
        ordering = ("-created_at", "-id")

    def __str__(self) -> str:
        """Возвращает строковое представление записи аудита состава группы."""
        return f"GroupMembershipAudit({self.group_member_id}, {self.action_type})"


class GroupLesson(TimestampedModel):
    """Урок локального учебного плана группы (`group_lessons`)."""

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name="group_lessons",
    )
    lesson_number = models.PositiveSmallIntegerField()
    topic = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")

    class Meta:
        db_table = "group_lessons"
        ordering = ("lesson_number", "id")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["group", "lesson_number"],
                name="uq_group_lesson_number",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает номер и тему урока группы."""
        return f"{self.group.name} · Урок {self.lesson_number}: {self.topic}"


class GroupLessonLink(TimestampedModel):
    """Ссылка на материалы урока группы (`group_lesson_resources`)."""

    group_lesson = models.ForeignKey(
        GroupLesson,
        on_delete=models.CASCADE,
        related_name="links",
    )
    title = models.CharField(max_length=255)
    url = models.URLField(max_length=2048)
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "group_lesson_resources"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название материала урока группы."""
        return self.title


class GroupLessonHomework(TimestampedModel):
    """Домашнее задание урока группы (`group_lesson_homeworks`)."""

    group_lesson = models.ForeignKey(
        GroupLesson,
        on_delete=models.CASCADE,
        related_name="homeworks",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "group_lesson_homeworks"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название домашнего задания урока группы."""
        return self.title


class GroupHomeworkLink(TimestampedModel):
    """Ссылка на материалы домашнего задания группы (`group_homework_resources`)."""

    homework = models.ForeignKey(
        GroupLessonHomework,
        on_delete=models.CASCADE,
        related_name="links",
    )
    title = models.CharField(max_length=255)
    url = models.URLField(max_length=2048)
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "group_homework_resources"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название ссылки ДЗ."""
        return self.title


class GroupLessonCheckpoint(TimestampedModel):
    """Контрольная точка урока группы (`group_lesson_checkpoints`)."""

    group_lesson = models.ForeignKey(
        GroupLesson,
        on_delete=models.CASCADE,
        related_name="checkpoints",
    )
    checkpoint_type = models.ForeignKey(
        CheckpointType,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="group_checkpoints",
    )
    title = models.CharField(max_length=255)
    threshold_type = models.CharField(max_length=32, default="percent")
    pass_threshold = models.PositiveSmallIntegerField(default=70)
    description = models.TextField(blank=True, default="")
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "group_lesson_checkpoints"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название контрольной точки урока группы."""
        return self.title


class GroupCheckpointLink(TimestampedModel):
    """Ссылка на материалы контрольной точки группы (`group_checkpoint_resources`)."""

    checkpoint = models.ForeignKey(
        GroupLessonCheckpoint,
        on_delete=models.CASCADE,
        related_name="links",
    )
    title = models.CharField(max_length=255)
    url = models.URLField(max_length=2048)
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "group_checkpoint_resources"
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает название ссылки контрольной точки."""
        return self.title


class ScheduleStatus(models.TextChoices):
    """Статусы конкретного занятия в расписании."""

    PLANNED = "planned", "Planned"
    COMPLETED = "completed", "Completed"
    CANCELED = "canceled", "Canceled"


class Schedule(TimestampedModel):
    """Конкретное занятие учебной группы в расписании (`schedules`)."""

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name="schedules",
    )
    group_lesson = models.ForeignKey(
        GroupLesson,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="schedules",
    )
    actual_teacher = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="scheduled_lessons",
    )
    actual_classroom = models.ForeignKey(
        Classroom,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="scheduled_lessons",
    )
    bell_slot = models.ForeignKey(
        BellSchedule,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="scheduled_lessons",
    )
    scheduled_start_at = models.DateTimeField()
    scheduled_end_at = models.DateTimeField()
    status = models.CharField(
        max_length=32,
        choices=ScheduleStatus.choices,
        default=ScheduleStatus.PLANNED,
    )
    is_rescheduled = models.BooleanField(default=False)

    class Meta:
        db_table = "schedules"
        ordering = ("scheduled_start_at", "id")

    def __str__(self) -> str:
        """Возвращает строковое представление занятия в расписании."""
        return f"{self.group.name} · {self.scheduled_start_at:%d.%m.%Y %H:%M}"


class ScheduleChangeType(models.TextChoices):
    """Типы изменений занятия в расписании."""

    RESCHEDULED = "rescheduled", "Rescheduled"
    TEACHER_CHANGED = "teacher_changed", "Teacher changed"
    CLASSROOM_CHANGED = "classroom_changed", "Classroom changed"
    CANCELED = "canceled", "Canceled"
    RESTORED = "restored", "Restored"


class ScheduleChangeAudit(models.Model):
    """Аудит переносов и изменений занятия (`schedule_change_audits`)."""

    schedule = models.ForeignKey(
        Schedule,
        on_delete=models.CASCADE,
        related_name="change_audits",
    )
    change_type = models.CharField(
        max_length=32,
        choices=ScheduleChangeType.choices,
        default=ScheduleChangeType.RESCHEDULED,
    )
    previous_scheduled_start = models.DateTimeField(null=True, blank=True)
    new_scheduled_start = models.DateTimeField(null=True, blank=True)
    previous_scheduled_end = models.DateTimeField(null=True, blank=True)
    new_scheduled_end = models.DateTimeField(null=True, blank=True)
    previous_classroom = models.ForeignKey(
        Classroom,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="schedule_audits_from",
    )
    new_classroom = models.ForeignKey(
        Classroom,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="schedule_audits_to",
    )
    previous_teacher = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="schedule_audits_from",
    )
    new_teacher = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="schedule_audits_to",
    )
    description = models.TextField(blank=True, default="")
    changed_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="schedule_change_audits",
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "schedule_change_audits"
        ordering = ("-changed_at", "-id")

    def __str__(self) -> str:
        """Возвращает строковое представление аудита изменения расписания."""
        return f"ScheduleChangeAudit({self.schedule_id}, {self.change_type})"


class AttendanceStatus(models.TextChoices):
    """Статусы посещаемости ученика на занятии."""

    PRESENT = "present", "Present"
    ABSENT_UNEXCUSED = "absent_unexcused", "Absent unexcused"
    ABSENT_EXCUSED = "absent_excused", "Absent excused"


class GradeSpecialSymbol(models.TextChoices):
    """Фиксированные метки посещаемости/пропуска в журнале."""

    N = "Н", "Н"
    U = "У", "У"


class GradeAuditAction(models.TextChoices):
    """Действия аудита оценок в журнале."""

    CREATED = "created", "Created"
    UPDATED = "updated", "Updated"
    DELETED = "deleted", "Deleted"


class ElectronicJournal(models.Model):
    """Запись посещаемости и комментария ученика на занятии (`electronic_journals`)."""

    schedule = models.ForeignKey(
        Schedule,
        on_delete=models.CASCADE,
        related_name="journal_entries",
    )
    client = models.ForeignKey(
        ClientProfile,
        on_delete=models.CASCADE,
        related_name="journal_entries",
    )
    attendance_status = models.CharField(
        max_length=32,
        choices=AttendanceStatus.choices,
        default=AttendanceStatus.PRESENT,
    )
    is_auto_absence = models.BooleanField(default=False)
    comment = models.TextField(blank=True, default="")

    class Meta:
        db_table = "electronic_journals"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["schedule", "client"],
                name="uq_electronic_journal_schedule_client",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает строковое представление записи журнала."""
        return f"Journal({self.schedule_id}, {self.client_id})"


class LessonGrade(models.Model):
    """Оценка за работу на занятии (строго 1 запись на урок, `lesson_grades`)."""

    electronic_journal = models.OneToOneField(
        ElectronicJournal,
        on_delete=models.CASCADE,
        related_name="lesson_grade",
    )
    grade_value = models.PositiveSmallIntegerField(null=True, blank=True)
    special_symbol = models.CharField(
        max_length=4,
        choices=GradeSpecialSymbol.choices,
        null=True,
        blank=True,
    )
    description = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "lesson_grades"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.CheckConstraint(
                condition=Q(grade_value__isnull=True)
                | Q(grade_value__gte=2, grade_value__lte=5),
                name="chk_lesson_grade_value_2_5",
            ),
            models.CheckConstraint(
                condition=Q(special_symbol__isnull=True)
                | Q(special_symbol__in=["Н", "У"]),
                name="chk_lesson_grade_symbol_nu",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает оценку за работу на уроке."""
        return f"LessonGrade({self.electronic_journal_id}: {self.grade_value or self.special_symbol})"


class LessonGradeChangeAudit(models.Model):
    """Аудит изменений оценки за урок (`lesson_grade_change_audits`)."""

    electronic_journal = models.ForeignKey(
        ElectronicJournal,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="lesson_grade_audits",
    )
    lesson_grade = models.ForeignKey(
        LessonGrade,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="change_audits",
    )
    action_type = models.CharField(max_length=16, choices=GradeAuditAction.choices)
    previous_value = models.CharField(max_length=16, blank=True, default="")
    new_value = models.CharField(max_length=16, blank=True, default="")
    description = models.TextField(blank=True, default="")
    changed_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lesson_grade_audits",
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "lesson_grade_change_audits"
        ordering = ("-changed_at", "-id")


class HomeworkGrade(models.Model):
    """Оценка за домашнее задание (`homework_grades`)."""

    electronic_journal = models.ForeignKey(
        ElectronicJournal,
        on_delete=models.CASCADE,
        related_name="homework_grades",
    )
    group_homework = models.ForeignKey(
        GroupLessonHomework,
        on_delete=models.CASCADE,
        related_name="grades",
    )
    grade_value = models.PositiveSmallIntegerField(null=True, blank=True)
    special_symbol = models.CharField(
        max_length=4,
        choices=GradeSpecialSymbol.choices,
        null=True,
        blank=True,
    )
    description = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "homework_grades"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["electronic_journal", "group_homework"],
                name="uq_homework_grade_journal_hw",
            ),
            models.CheckConstraint(
                condition=Q(grade_value__isnull=True)
                | Q(grade_value__gte=2, grade_value__lte=5),
                name="chk_homework_grade_value_2_5",
            ),
            models.CheckConstraint(
                condition=Q(special_symbol__isnull=True)
                | Q(special_symbol__in=["Н", "У"]),
                name="chk_homework_grade_symbol_nu",
            ),
        ]


class HomeworkGradeChangeAudit(models.Model):
    """Аудит изменений оценки за ДЗ (`homework_grade_change_audits`)."""

    electronic_journal = models.ForeignKey(
        ElectronicJournal,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="homework_grade_audits",
    )
    homework_grade = models.ForeignKey(
        HomeworkGrade,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="change_audits",
    )
    action_type = models.CharField(max_length=16, choices=GradeAuditAction.choices)
    previous_value = models.CharField(max_length=16, blank=True, default="")
    new_value = models.CharField(max_length=16, blank=True, default="")
    description = models.TextField(blank=True, default="")
    changed_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="homework_grade_audits",
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "homework_grade_change_audits"
        ordering = ("-changed_at", "-id")


class CheckpointGrade(models.Model):
    """Оценка за контрольную точку (`checkpoint_grades`)."""

    electronic_journal = models.ForeignKey(
        ElectronicJournal,
        on_delete=models.CASCADE,
        related_name="checkpoint_grades",
    )
    group_checkpoint = models.ForeignKey(
        GroupLessonCheckpoint,
        on_delete=models.CASCADE,
        related_name="grades",
    )
    score = models.PositiveSmallIntegerField(null=True, blank=True)
    special_symbol = models.CharField(
        max_length=4,
        choices=GradeSpecialSymbol.choices,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "checkpoint_grades"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["electronic_journal", "group_checkpoint"],
                name="uq_checkpoint_grade_journal_cp",
            ),
            models.CheckConstraint(
                condition=Q(score__isnull=True) | Q(score__gte=2, score__lte=5),
                name="chk_checkpoint_grade_score_2_5",
            ),
            models.CheckConstraint(
                condition=Q(special_symbol__isnull=True)
                | Q(special_symbol__in=["Н", "У"]),
                name="chk_checkpoint_grade_symbol_nu",
            ),
        ]


class CheckpointGradeChangeAudit(models.Model):
    """Аудит изменений оценки за контрольную точку (`checkpoint_grade_change_audits`)."""

    electronic_journal = models.ForeignKey(
        ElectronicJournal,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="checkpoint_grade_audits",
    )
    checkpoint_grade = models.ForeignKey(
        CheckpointGrade,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="change_audits",
    )
    action_type = models.CharField(max_length=16, choices=GradeAuditAction.choices)
    previous_value = models.CharField(max_length=16, blank=True, default="")
    new_value = models.CharField(max_length=16, blank=True, default="")
    description = models.TextField(blank=True, default="")
    changed_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="checkpoint_grade_audits",
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "checkpoint_grade_change_audits"
        ordering = ("-changed_at", "-id")


class PlannedAbsenceStatus(models.TextChoices):
    """Статусы планируемого пропуска ученика."""

    ACTIVE = "active", "Active"
    ENDED_EARLY = "ended_early", "Ended early"
    CANCELED = "canceled", "Canceled"


class ClientPlannedAbsence(TimestampedModel):
    """Планируемый пропуск занятий учеником (`client_planned_absences`)."""

    client = models.ForeignKey(
        ClientProfile,
        on_delete=models.CASCADE,
        related_name="planned_absences",
    )
    groups = models.ManyToManyField(
        StudyGroup,
        related_name="client_planned_absences",
    )
    absent_from = models.DateField()
    absent_to = models.DateField()
    description = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=32,
        choices=PlannedAbsenceStatus.choices,
        default=PlannedAbsenceStatus.ACTIVE,
    )
    registered_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="registered_client_absences",
    )
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="revoked_client_absences",
    )
    revoke_reason = models.TextField(blank=True, default="")

    class Meta:
        db_table = "client_planned_absences"
        ordering = ("-absent_from", "-id")

    def __str__(self) -> str:
        """Возвращает строковое представление планируемого пропуска клиента."""
        return f"Absence({self.client_id}: {self.absent_from}..{self.absent_to}, {self.status})"


class CertificateStatus(models.TextChoices):
    """Статусы цифрового сертификата об окончании курса."""

    ISSUED = "issued", "Issued"
    REVOKED = "revoked", "Revoked"


def generate_verification_token() -> str:
    """Генерирует криптостойкий токен верификации сертификата для QR-кода.

    Returns:
        Непредсказуемый URL-безопасный токен длиной 43 символа.
    """
    return secrets.token_urlsafe(32)


class Certificate(TimestampedModel):
    """Цифровой сертификат об окончании курса (`certificates`)."""

    certificate_number = models.CharField(max_length=32, unique=True)
    verification_token = models.CharField(
        max_length=64,
        unique=True,
        default=generate_verification_token,
    )
    client = models.ForeignKey(
        ClientProfile,
        on_delete=models.CASCADE,
        related_name="certificates",
    )
    group = models.ForeignKey(
        StudyGroup,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="certificates",
    )
    study_plan = models.ForeignKey(
        StudyPlan,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="certificates",
    )
    language = models.ForeignKey(
        Language,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="certificates",
    )
    level = models.ForeignKey(
        Level,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="certificates",
    )
    issued_by = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="issued_certificates",
    )

    # Снапшот текстовых данных на момент выдачи для неизменности документа.
    student_full_name = models.CharField(max_length=200)
    school_full_name = models.CharField(max_length=255, blank=True, default="")
    school_short_name = models.CharField(max_length=150, blank=True, default="")
    study_plan_name = models.CharField(max_length=255)
    language_name = models.CharField(max_length=100, blank=True, default="")
    level_code = models.CharField(max_length=16, blank=True, default="")
    level_name = models.CharField(max_length=100, blank=True, default="")
    group_code = models.CharField(max_length=64, blank=True, default="")
    group_name = models.CharField(max_length=255, blank=True, default="")
    director_full_name = models.CharField(max_length=200, blank=True, default="")

    final_grade = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
    )
    attendance_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
    )

    status = models.CharField(
        max_length=16,
        choices=CertificateStatus.choices,
        default=CertificateStatus.ISSUED,
    )
    issued_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="revoked_certificates",
    )
    revoke_reason = models.TextField(blank=True, default="")
    superseded_by = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="supersedes",
    )

    png_path = models.CharField(max_length=512, blank=True, default="")
    pdf_path = models.CharField(max_length=512, blank=True, default="")

    class Meta:
        db_table = "certificates"
        ordering = ("-issued_at", "-id")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["client", "group"],
                condition=Q(status=CertificateStatus.ISSUED, group__isnull=False),
                name="uq_certificate_active_client_group",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает строковое представление сертификата."""
        return f"Certificate({self.certificate_number}: {self.client_id}, {self.status})"
