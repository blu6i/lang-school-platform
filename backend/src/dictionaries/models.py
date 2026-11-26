"""Модели справочников: языки, уровни (A1–C2), кабинеты, форматы обучения."""
from typing import ClassVar

from django.db import models

from src.core.models import TimestampedModel


class Language(TimestampedModel):
    """Изучаемый язык."""

    code = models.CharField(max_length=16, unique=True)
    name = models.CharField(max_length=100, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает строковое представление языка."""
        return self.name


class Level(TimestampedModel):
    """Уровень владения языком (A1–C2)."""

    code = models.CharField(max_length=8, unique=True)
    name = models.CharField(max_length=100, unique=True)
    order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("order", "code")

    def __str__(self) -> str:
        """Возвращает код и название уровня владения языком."""
        return f"{self.code} — {self.name}"


class Classroom(TimestampedModel):
    """Учебный кабинет."""

    name = models.CharField(max_length=100, unique=True)
    floor = models.PositiveSmallIntegerField(null=True, blank=True)
    area_sqm = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        null=True,
        blank=True,
    )
    capacity = models.PositiveSmallIntegerField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает название кабинета."""
        return self.name


class ClassroomEquipmentLink(TimestampedModel):
    """Закреплённое оснащение за учебным кабинетом (`classrooms_equipments`)."""

    classroom = models.ForeignKey(
        Classroom,
        on_delete=models.CASCADE,
        related_name="equipment_links",
    )
    equipment_type = models.ForeignKey(
        "ClassroomEquipment",
        on_delete=models.PROTECT,
        related_name="classroom_links",
    )
    quantity = models.PositiveSmallIntegerField(default=1)

    class Meta:
        db_table = "classrooms_equipments"
        ordering = ("equipment_type__name", "id")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["classroom", "equipment_type"],
                name="uq_classroom_equipment_type",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает кабинет и закреплённое оборудование."""
        return f"{self.classroom.name} — {self.equipment_type.name}"


class ClassroomUnavailabilityAudit(TimestampedModel):
    """Аудит периодов недоступности/ремонта кабинета (`classrooms_unavailability_audits`)."""

    classroom = models.ForeignKey(
        Classroom,
        on_delete=models.CASCADE,
        related_name="unavailability_audits",
    )
    unavailable_from = models.DateTimeField()
    unavailable_to = models.DateTimeField()
    description = models.TextField(blank=True, default="")
    employee = models.ForeignKey(
        "users.EmployeeProfile",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="classroom_unavailability_audits",
    )

    class Meta:
        db_table = "classrooms_unavailability_audits"
        ordering = ("-unavailable_from", "-id")

    def __str__(self) -> str:
        """Возвращает кабинет и период недоступности."""
        return f"{self.classroom.name}: {self.unavailable_from:%d.%m.%Y}–{self.unavailable_to:%d.%m.%Y}"


class StudyFormat(TimestampedModel):
    """Формат обучения (очный, онлайн, гибрид и т.д.)."""

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=100, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает строковое представление формата обучения."""
        return self.name


class ContactType(TimestampedModel):
    """Тип контактных данных пользователя (телефон, email, Telegram и т.д.)."""

    class ValidationType(models.TextChoices):
        """Допустимый тип валидации значения контакта."""

        PHONE = "phone", "Номер телефона"
        BIGINT = "bigint", "Целое число"
        STRING_255 = "string_255", "Строка до 255 символов"

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=255, unique=True)
    validation_type = models.CharField(
        max_length=32,
        choices=ValidationType.choices,
        default=ValidationType.STRING_255,
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает название типа контакта."""
        return self.name


class RelationType(TimestampedModel):
    """Тип родственной или представительской связи между клиентами."""

    name = models.CharField(max_length=255, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает название типа связи."""
        return self.name


class AgeCategory(TimestampedModel):
    """Возрастная категория учащихся."""

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=100, unique=True)
    age_from = models.PositiveSmallIntegerField()
    age_to = models.PositiveSmallIntegerField()
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("age_from", "age_to", "name")

    def __str__(self) -> str:
        """Возвращает код и название возрастной категории."""
        return f"{self.code} — {self.name}"


class ClassroomEquipment(TimestampedModel):
    """Оснащение учебных кабинетов."""

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=150, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает название предмета оснащения."""
        return self.name


class CheckpointType(TimestampedModel):
    """Тип контрольной точки."""

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=150, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает название типа контрольной точки."""
        return self.name


class StaffPosition(TimestampedModel):
    """Административная должность сотрудника."""

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=150, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает название административной должности."""
        return self.name


class TeacherEmploymentType(TimestampedModel):
    """График занятости преподавателя."""

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=150, unique=True)
    hours_per_week = models.PositiveSmallIntegerField()
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("-hours_per_week", "name")

    def __str__(self) -> str:
        """Возвращает название и нагрузку графика занятости."""
        return f"{self.name} ({self.hours_per_week} ч/нед.)"


class BellSchedule(TimestampedModel):
    """Слот расписания звонков."""

    lesson_number = models.PositiveSmallIntegerField(unique=True)
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("lesson_number",)

    def __str__(self) -> str:
        """Возвращает номер урока и временной интервал."""
        return f"Урок {self.lesson_number}: {self.start_time:%H:%M}–{self.end_time:%H:%M}"


class SchoolInfo(TimestampedModel):
    """Профиль и реквизиты языковой школы."""

    full_name = models.CharField(max_length=255, blank=True, default="")
    short_name = models.CharField(max_length=150, blank=True, default="")
    address = models.CharField(max_length=255, blank=True, default="")
    postal_code = models.CharField(max_length=20, blank=True, default="")

    class Meta:
        verbose_name = "Информация о школе"
        verbose_name_plural = "Информация о школе"

    def __str__(self) -> str:
        """Возвращает краткое или полное название школы."""
        return self.short_name or self.full_name or "Информация о школе"


class SchoolContact(TimestampedModel):
    """Контактная запись языковой школы."""

    school = models.ForeignKey(
        SchoolInfo,
        on_delete=models.CASCADE,
        related_name="contacts",
    )
    contact_type = models.ForeignKey(
        ContactType,
        on_delete=models.PROTECT,
        related_name="school_contacts",
    )
    value = models.CharField(max_length=255)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ("order", "id")

    def __str__(self) -> str:
        """Возвращает тип и значение контакта школы."""
        return f"{self.contact_type.name}: {self.value}"


class JournalSpecialSymbol(TimestampedModel):
    """Специальные символы журнала (н, б, у и т.д.)."""

    symbol = models.CharField(max_length=16, unique=True)
    name = models.CharField(max_length=150, unique=True)
    comment = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "journal_special_symbols"
        ordering = ("symbol", "name")

    def __str__(self) -> str:
        """Возвращает символ и название отметки журнала."""
        return f"{self.symbol} — {self.name}"
