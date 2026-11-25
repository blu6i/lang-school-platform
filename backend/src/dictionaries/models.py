"""Модели справочников: языки, уровни (A1–C2), кабинеты, форматы обучения."""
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
    """Учебный кабинет или виртуальная аудитория."""

    name = models.CharField(max_length=100, unique=True)
    capacity = models.PositiveSmallIntegerField(default=12)
    is_online = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        """Возвращает строковое представление языка."""
        return self.name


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

        PHONE = "phone", "Номер телефона по маске"
        BIGINT = "bigint", "Целое число до bigint"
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
