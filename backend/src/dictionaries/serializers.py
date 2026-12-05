"""Сериализаторы справочников."""
from datetime import date, datetime, timedelta
from decimal import Decimal

from django.db import models, transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    CheckpointType,
    Classroom,
    ClassroomEquipment,
    ClassroomEquipmentLink,
    ClassroomUnavailabilityAudit,
    ContactType,
    Language,
    Level,
    RelationType,
    SchoolContact,
    SchoolInfo,
    StaffPosition,
    StudyFormat,
)


def _unique_extra_kwargs(
    model: type[models.Model],
    messages: dict[str, str],
) -> dict[str, dict]:
    """
    Формирует `extra_kwargs` с человекочитаемыми сообщениями уникальности.

    Args:
        model (type[models.Model]): Класс модели Django для `UniqueValidator`.
        messages (dict[str, str]): Словарь соответствия имён полей и текстов ошибок.

    Returns:
        dict[str, dict]: Конфигурация `extra_kwargs` для `Meta` сериализатора.
    """
    return {
        field_name: {
            "validators": [
                UniqueValidator(
                    queryset=model.objects.all(),
                    message=message,
                )
            ]
        }
        for field_name, message in messages.items()
    }


class LanguageSerializer(serializers.ModelSerializer):
    """Сериализатор модели Language."""

    class Meta:
        model = Language
        fields = ("id", "code", "name", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            Language,
            {
                "code": "Язык с таким кодом уже существует.",
                "name": "Язык с таким названием уже существует.",
            },
        )


class LevelSerializer(serializers.ModelSerializer):
    """Сериализатор модели Level."""

    class Meta:
        model = Level
        fields = ("id", "code", "name", "order", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            Level,
            {
                "code": "Уровень с таким кодом уже существует.",
                "name": "Уровень с таким названием уже существует.",
            },
        )

    def validate_order(self, value: int) -> int:
        """
        Запрещает пропуски в порядке уровней (`order > 0` требует `order - 1`).

        Args:
            value (int): Проверяемый порядковый номер уровня.

        Raises:
            serializers.ValidationError: Если отсутствует уровень с порядком `value - 1`.

        Returns:
            int: Проверенный порядковый номер уровня.
        """
        if value > 0:
            qs = Level.objects.filter(order=value - 1)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if not qs.exists():
                raise serializers.ValidationError(
                    f"Нельзя указать порядок {value} при отсутствии уровня с порядком {value - 1}."
                )
        return value


class ClassroomUnavailabilityAuditSerializer(serializers.ModelSerializer):
    """Сериализатор аудита недоступности/ремонта кабинета."""

    employee_name = serializers.SerializerMethodField()

    class Meta:
        model = ClassroomUnavailabilityAudit
        fields = (
            "id",
            "classroom",
            "unavailable_from",
            "unavailable_to",
            "description",
            "employee",
            "employee_name",
            "created_at",
        )
        read_only_fields = ("classroom", "employee", "created_at")

    def get_employee_name(self, obj: ClassroomUnavailabilityAudit) -> str | None:
        """
        Возвращает ФИО сотрудника, зафиксировавшего недоступность кабинета.

        Args:
            obj (ClassroomUnavailabilityAudit): Запись аудита недоступности кабинета.

        Returns:
            str | None: ФИО или email сотрудника, либо `None`, если сотрудник не указан.
        """
        if obj.employee is None:
            return None
        user = obj.employee.user
        parts = [user.last_name, user.first_name, user.middle_name]
        full = " ".join(p for p in parts if p).strip()
        return full or user.email

    def validate(self, attrs: dict) -> dict:
        """
        Проверяет корректность временного интервала недоступности кабинета.

        Args:
            attrs (dict): Входные провалидированные атрибуты сериализатора.

        Raises:
            serializers.ValidationError: Если дата окончания не позже даты начала.

        Returns:
            dict: Подтверждённый словарь атрибутов.
        """
        unavailable_from = attrs.get(
            "unavailable_from", getattr(self.instance, "unavailable_from", None)
        )
        unavailable_to = attrs.get(
            "unavailable_to", getattr(self.instance, "unavailable_to", None)
        )
        if (
            unavailable_from is not None
            and unavailable_to is not None
            and unavailable_from >= unavailable_to
        ):
            raise serializers.ValidationError(
                {"unavailable_to": "Дата окончания должна быть позже даты начала."}
            )
        return attrs


class ClassroomEquipmentLinkSerializer(serializers.ModelSerializer):
    """Сериализатор закреплённого оборудования кабинета."""

    equipment_code = serializers.CharField(source="equipment_type.code", read_only=True)
    equipment_name = serializers.CharField(source="equipment_type.name", read_only=True)
    quantity = serializers.IntegerField(min_value=1, max_value=32767, required=True)

    class Meta:
        model = ClassroomEquipmentLink
        fields = (
            "id",
            "classroom",
            "equipment_type",
            "equipment_code",
            "equipment_name",
            "quantity",
            "created_at",
        )
        read_only_fields = ("classroom", "created_at")


class ClassroomSerializer(serializers.ModelSerializer):
    """Сериализатор модели Classroom."""

    name = serializers.CharField(
        max_length=100,
        required=True,
        allow_blank=False,
        validators=[],
    )
    floor = serializers.IntegerField(
        min_value=0,
        max_value=32767,
        required=False,
        allow_null=True,
    )
    area_sqm = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        required=True,
        allow_null=False,
    )
    capacity = serializers.IntegerField(
        min_value=1,
        max_value=32767,
        required=False,
        allow_null=True,
    )
    is_under_repair = serializers.SerializerMethodField()
    active_repair = serializers.SerializerMethodField()
    equipment_count = serializers.SerializerMethodField()
    equipment_items = ClassroomEquipmentLinkSerializer(
        source="equipment_links",
        many=True,
        read_only=True,
    )
    groups_count = serializers.SerializerMethodField()

    class Meta:
        model = Classroom
        fields = (
            "id",
            "name",
            "floor",
            "area_sqm",
            "capacity",
            "is_active",
            "is_under_repair",
            "active_repair",
            "equipment_count",
            "equipment_items",
            "groups_count",
        )

    def validate_area_sqm(self, value: Decimal) -> Decimal:
        """
        Проверяет, что площадь кабинета строго положительна.

        Args:
            value (Decimal): Проверяемая площадь кабинета в квадратных метрах.

        Raises:
            serializers.ValidationError: Если площадь меньше или равна нулю.

        Returns:
            Decimal: Проверенное значение площади.
        """
        if value <= 0:
            raise serializers.ValidationError("Площадь должна быть больше 0.")
        return value

    def validate(self, attrs: dict) -> dict:
        """
        Проверяет соответствие вместимости кабинета нормативу СанПиН (2,5 м²/чел).

        Args:
            attrs (dict): Входные провалидированные атрибуты кабинета.

        Raises:
            serializers.ValidationError: Если вместимость превышает допустимую по площади.

        Returns:
            dict: Подтверждённый словарь атрибутов кабинета.
        """
        area_sqm = attrs.get("area_sqm", getattr(self.instance, "area_sqm", None))
        capacity = attrs.get("capacity", getattr(self.instance, "capacity", None))
        if capacity is not None and area_sqm is not None:
            max_capacity = area_sqm / Decimal("2.5")
            if Decimal(capacity) > max_capacity:
                max_places = int(max_capacity)
                raise serializers.ValidationError(
                    {
                        "capacity": (
                            "Вместимость не может превышать норматив СанПиН "
                            f"(не менее 2,5 м² на ученика: максимум {max_places} мест "
                            f"при площади {area_sqm} м²)."
                        )
                    }
                )
        return attrs

    def _find_active_repair(self, obj: Classroom) -> ClassroomUnavailabilityAudit | None:
        """
        Находит активную на текущий момент запись о ремонте или недоступности.

        Args:
            obj (Classroom): Экземпляр учебного кабинета.

        Returns:
            ClassroomUnavailabilityAudit | None: Активная запись недоступности или `None`.
        """
        now = timezone.now()
        for audit in obj.unavailability_audits.all():
            if audit.unavailable_from <= now <= audit.unavailable_to:
                return audit
        return None

    def get_is_under_repair(self, obj: Classroom) -> bool:
        """
        Возвращает признак активного ремонта или недоступности кабинета.

        Args:
            obj (Classroom): Экземпляр учебного кабинета.

        Returns:
            bool: `True`, если кабинет сейчас находится в статусе недоступности.
        """
        return self._find_active_repair(obj) is not None

    def get_active_repair(self, obj: Classroom) -> dict | None:
        """
        Возвращает сериализованные данные активного ремонта, если он идёт сейчас.

        Args:
            obj (Classroom): Экземпляр учебного кабинета.

        Returns:
            dict | None: Данные активной записи недоступности или `None`.
        """
        audit = self._find_active_repair(obj)
        if audit is None:
            return None
        return ClassroomUnavailabilityAuditSerializer(audit).data

    def get_equipment_count(self, obj: Classroom) -> int:
        """
        Возвращает количество позиций закреплённого за кабинетом оборудования.

        Args:
            obj (Classroom): Экземпляр учебного кабинета.

        Returns:
            int: Число связей оборудования, привязанных к кабинету.
        """
        return len(obj.equipment_links.all())

    def get_groups_count(self, obj: Classroom) -> int:
        """
        Возвращает количество закреплённых за кабинетом учебных групп.

        Args:
            obj (Classroom): Экземпляр учебного кабинета.

        Returns:
            int: Число учебных групп, привязанных к кабинету.
        """
        return len(obj.study_groups.all())


class StudyFormatSerializer(serializers.ModelSerializer):
    """Сериализатор модели StudyFormat."""

    class Meta:
        model = StudyFormat
        fields = ("id", "code", "name", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            StudyFormat,
            {
                "code": "Формат обучения с таким кодом уже существует.",
                "name": "Формат обучения с таким названием уже существует.",
            },
        )


class ContactTypeSerializer(serializers.ModelSerializer):
    """Сериализатор модели ContactType."""

    validation_type = serializers.ChoiceField(
        choices=ContactType.ValidationType.choices,
        required=True,
    )

    class Meta:
        model = ContactType
        fields = ("id", "code", "name", "validation_type", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            ContactType,
            {
                "code": "Тип контакта с таким кодом уже существует.",
                "name": "Тип контакта с таким названием уже существует.",
            },
        )


class RelationTypeSerializer(serializers.ModelSerializer):
    """Сериализатор модели RelationType."""

    class Meta:
        model = RelationType
        fields = ("id", "name", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            RelationType,
            {"name": "Тип связи с таким названием уже существует."},
        )


class AgeCategorySerializer(serializers.ModelSerializer):
    """Сериализатор модели AgeCategory."""

    class Meta:
        model = AgeCategory
        fields = ("id", "code", "name", "age_from", "age_to", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            AgeCategory,
            {
                "code": "Возрастная категория с таким кодом уже существует.",
                "name": "Возрастная категория с таким названием уже существует.",
            },
        )

    def validate(self, attrs: dict) -> dict:
        """
        Проверяет границы возраста и отсутствие пересечений с другими категориями.

        Args:
            attrs (dict): Входные атрибуты возрастной категории.

        Raises:
            serializers.ValidationError: Если `age_from > age_to` или диапазон
                пересекается с существующей возрастной категорией.

        Returns:
            dict: Подтверждённый словарь атрибутов.
        """
        age_from = attrs.get("age_from", getattr(self.instance, "age_from", None))
        age_to = attrs.get("age_to", getattr(self.instance, "age_to", None))
        if age_from is not None and age_to is not None:
            if age_from > age_to:
                raise serializers.ValidationError(
                    {"age_to": "Значение «Возраст до» должно быть не меньше «Возраст от»."}
                )
            qs = AgeCategory.objects.filter(age_from__lte=age_to, age_to__gte=age_from)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {"age_from": "Возрастной диапазон пересекается с существующей категорией."}
                )
        return attrs


class ClassroomEquipmentSerializer(serializers.ModelSerializer):
    """Сериализатор модели ClassroomEquipment."""

    class Meta:
        model = ClassroomEquipment
        fields = ("id", "code", "name", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            ClassroomEquipment,
            {
                "code": "Оснащение с таким кодом уже существует.",
                "name": "Оснащение с таким названием уже существует.",
            },
        )


class CheckpointTypeSerializer(serializers.ModelSerializer):
    """Сериализатор модели CheckpointType."""

    class Meta:
        model = CheckpointType
        fields = ("id", "code", "name", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            CheckpointType,
            {
                "code": "Тип контрольной точки с таким кодом уже существует.",
                "name": "Тип контрольной точки с таким названием уже существует.",
            },
        )


class StaffPositionSerializer(serializers.ModelSerializer):
    """Сериализатор модели StaffPosition."""

    class Meta:
        model = StaffPosition
        fields = ("id", "code", "name", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            StaffPosition,
            {
                "code": "Должность с таким кодом уже существует.",
                "name": "Должность с таким названием уже существует.",
            },
        )


class BellScheduleSerializer(serializers.ModelSerializer):
    """Сериализатор модели BellSchedule."""

    start_time = serializers.TimeField(format="%H:%M", input_formats=["%H:%M", "%H:%M:%S"])
    end_time = serializers.TimeField(format="%H:%M", input_formats=["%H:%M", "%H:%M:%S"])

    class Meta:
        model = BellSchedule
        fields = ("id", "lesson_number", "start_time", "end_time", "is_active")
        extra_kwargs = _unique_extra_kwargs(
            BellSchedule,
            {"lesson_number": "Урок с таким номером уже существует в расписании звонков."},
        )

    def validate(self, attrs: dict) -> dict:
        """
        Проверяет номер урока, длительность 45 минут и отсутствие пересечений.

        Args:
            attrs (dict): Входные атрибуты записи расписания звонков.

        Raises:
            serializers.ValidationError: Если номер урока некорректен, длительность
                отличается от 45 минут или интервал пересекается с другим уроком.

        Returns:
            dict: Подтверждённый словарь атрибутов расписания звонков.
        """
        lesson_number = attrs.get(
            "lesson_number", getattr(self.instance, "lesson_number", None)
        )
        if lesson_number is not None and lesson_number < 1:
            raise serializers.ValidationError(
                {"lesson_number": "Номер урока должен быть положительным числом."}
            )
        start_time = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end_time = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start_time is not None and end_time is not None:
            if start_time >= end_time:
                raise serializers.ValidationError(
                    {"end_time": "Время окончания должно быть позже времени начала."}
                )
            duration = datetime.combine(date.min, end_time) - datetime.combine(
                date.min, start_time
            )
            if duration != timedelta(minutes=45):
                raise serializers.ValidationError(
                    {"end_time": "Длительность урока должна составлять ровно 45 минут."}
                )
            qs = BellSchedule.objects.filter(
                start_time__lt=end_time,
                end_time__gt=start_time,
            )
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {"start_time": "Временной интервал пересекается с существующим уроком."}
                )
        return attrs


class SchoolContactSerializer(serializers.ModelSerializer):
    """Сериализатор контакта школы."""

    contact_type_name = serializers.CharField(
        source="contact_type.name",
        read_only=True,
    )
    value = serializers.CharField(max_length=255, required=True, allow_blank=False)

    class Meta:
        model = SchoolContact
        fields = ("id", "contact_type", "contact_type_name", "value", "order")


class SchoolInfoSerializer(serializers.ModelSerializer):
    """Сериализатор информации о школе с вложенными контактами."""

    full_name = serializers.CharField(max_length=255, required=True, allow_blank=False)
    short_name = serializers.CharField(max_length=150, required=True, allow_blank=False)
    address = serializers.CharField(max_length=255, required=True, allow_blank=False)
    postal_code = serializers.RegexField(
        regex=r"^\d{6}$",
        max_length=20,
        required=True,
        allow_blank=False,
        trim_whitespace=False,
        error_messages={"invalid": "Почтовый индекс должен состоять ровно из 6 цифр."},
    )
    contacts = SchoolContactSerializer(many=True, required=False)

    class Meta:
        model = SchoolInfo
        fields = (
            "id",
            "full_name",
            "short_name",
            "address",
            "postal_code",
            "contacts",
        )

    def update(self, instance: SchoolInfo, validated_data: dict) -> SchoolInfo:
        """
        Обновляет основные поля школы и полностью синхронизирует список контактов.

        Args:
            instance (SchoolInfo): Существующий экземпляр информации о школе.
            validated_data (dict): Провалидированные данные для обновления.

        Returns:
            SchoolInfo: Обновлённый экземпляр `SchoolInfo`.
        """
        contacts_data = validated_data.pop("contacts", None)
        with transaction.atomic():
            for attr, val in validated_data.items():
                setattr(instance, attr, val)
            instance.save()

            if contacts_data is not None:
                instance.contacts.all().delete()
                SchoolContact.objects.bulk_create(
                    [
                        SchoolContact(
                            school=instance,
                            contact_type=item["contact_type"],
                            value=item["value"].strip(),
                            order=item.get("order", idx),
                        )
                        for idx, item in enumerate(contacts_data)
                        if item.get("value", "").strip()
                    ]
                )
        return instance
