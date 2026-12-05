"""Сериализаторы преподавательского состава, компетенций и смены статуса."""
from rest_framework import serializers

from src.core.validators import validate_russian_phone
from src.dictionaries.models import Language, Level
from src.users.models import (
    EmployeeProfile,
    TeacherQualification,
    TeacherUnavailabilityAudit,
)
from src.users.services import calculate_age
from src.users.teacher_services import QualificationInput, resolve_teacher_status


class TeacherQualificationSerializer(serializers.ModelSerializer):
    """Сериализатор языковой компетенции преподавателя."""

    language_name = serializers.CharField(source="language.name", read_only=True)
    language_code = serializers.CharField(source="language.code", read_only=True)
    level_code = serializers.CharField(source="level.code", read_only=True)
    level_name = serializers.CharField(source="level.name", read_only=True)

    class Meta:
        model = TeacherQualification
        fields = (
            "id",
            "language",
            "language_code",
            "language_name",
            "level",
            "level_code",
            "level_name",
        )


class TeacherQualificationInputSerializer(serializers.Serializer):
    """Входной сериализатор добавления или редактирования языковой компетенции."""

    language = serializers.PrimaryKeyRelatedField(queryset=Language.objects.filter(is_active=True))
    level = serializers.PrimaryKeyRelatedField(queryset=Level.objects.filter(is_active=True))

    def to_domain(self) -> QualificationInput:
        """Преобразует провалидированные данные в доменный объект."""
        return QualificationInput(
            language=self.validated_data["language"],
            level=self.validated_data["level"],
        )


class TeacherUnavailabilityAuditSerializer(serializers.ModelSerializer):
    """Сериализатор записи аудита отсутствия преподавателя."""

    registered_employee_name = serializers.SerializerMethodField()

    class Meta:
        model = TeacherUnavailabilityAudit
        fields = (
            "id",
            "unavailability_type",
            "unavailable_from",
            "unavailable_to",
            "description",
            "registered_employee",
            "registered_employee_name",
            "created_at",
        )

    def get_registered_employee_name(self, obj: TeacherUnavailabilityAudit) -> str | None:
        """
        Возвращает ФИО сотрудника, зарегистрировавшего отсутствие преподавателя.

        Args:
            obj (TeacherUnavailabilityAudit): Запись аудита отсутствия преподавателя.

        Returns:
            str | None: ФИО или email сотрудника, либо `None`, если он не указан.
        """
        emp = obj.registered_employee
        if emp is None:
            return None
        u = emp.user
        return f"{u.last_name} {u.first_name} {u.middle_name}".strip() or u.email


class TeacherListSerializer(serializers.ModelSerializer):
    """Сериализатор строки списка преподавателей."""

    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    middle_name = serializers.CharField(source="user.middle_name", read_only=True)
    full_name = serializers.SerializerMethodField()
    birth_date = serializers.DateField(source="user.birth_date", read_only=True)
    age = serializers.SerializerMethodField()
    phone = serializers.CharField(source="user.primary_phone", read_only=True)
    email = serializers.CharField(source="user.email", read_only=True)
    created_at = serializers.DateTimeField(source="user.date_joined", read_only=True)
    status = serializers.SerializerMethodField()
    active_unavailability = serializers.SerializerMethodField()
    qualifications = TeacherQualificationSerializer(many=True, read_only=True)

    class Meta:
        model = EmployeeProfile
        fields = (
            "id",
            "first_name",
            "last_name",
            "middle_name",
            "full_name",
            "birth_date",
            "age",
            "phone",
            "email",
            "is_active",
            "status",
            "active_unavailability",
            "qualifications",
            "created_at",
        )

    def get_full_name(self, obj: EmployeeProfile) -> str:
        """
        Возвращает полное ФИО преподавателя в формате «Фамилия Имя Отчество».

        Args:
            obj (EmployeeProfile): Профиль сотрудника-преподавателя.

        Returns:
            str: Строка с непустыми компонентами ФИО через пробел.
        """
        u = obj.user
        return " ".join(part for part in (u.last_name, u.first_name, u.middle_name) if part).strip()

    def get_age(self, obj: EmployeeProfile) -> int | None:
        """
        Возвращает возраст преподавателя в полных годах.

        Args:
            obj (EmployeeProfile): Профиль сотрудника-преподавателя.

        Returns:
            int | None: Возраст в полных годах или `None`, если дата рождения не задана.
        """
        return calculate_age(obj.user.birth_date)

    def _status_pair(self, obj: EmployeeProfile) -> tuple[str, TeacherUnavailabilityAudit | None]:
        """
        Вычисляет и кэширует пару `(статус, активное отсутствие)` на объекте профиля.

        Args:
            obj (EmployeeProfile): Профиль сотрудника-преподавателя.

        Returns:
            tuple[str, TeacherUnavailabilityAudit | None]: Код рабочего статуса и
                активная запись отсутствия (при наличии).
        """
        cached = getattr(obj, "_resolved_status_cache", None)
        if cached is None:
            cached = resolve_teacher_status(obj)
            obj._resolved_status_cache = cached
        return cached

    def get_status(self, obj: EmployeeProfile) -> str:
        """
        Возвращает текущий рабочий статус преподавателя.

        Args:
            obj (EmployeeProfile): Профиль сотрудника-преподавателя.

        Returns:
            str: Код статуса (`active`, `vacation`, `sick_leave` или `archived`).
        """
        return self._status_pair(obj)[0]

    def get_active_unavailability(self, obj: EmployeeProfile) -> dict | None:
        """
        Возвращает данные активного отпуска или больничного, если они действуют сейчас.

        Args:
            obj (EmployeeProfile): Профиль сотрудника-преподавателя.

        Returns:
            dict | None: Сериализованная запись отсутствия или `None`.
        """
        audit = self._status_pair(obj)[1]
        if audit is None:
            return None
        return TeacherUnavailabilityAuditSerializer(audit).data


class TeacherDetailSerializer(TeacherListSerializer):
    """Детальный сериализатор паспорта преподавателя."""

    groups_count = serializers.IntegerField(read_only=True, default=0)

    class Meta(TeacherListSerializer.Meta):
        fields = (*TeacherListSerializer.Meta.fields, "groups_count")


class TeacherCreateSerializer(serializers.Serializer):
    """Входной сериализатор создания карточки преподавателя."""

    first_name = serializers.CharField(max_length=48, allow_blank=False, trim_whitespace=True)
    last_name = serializers.CharField(max_length=48, allow_blank=False, trim_whitespace=True)
    middle_name = serializers.CharField(
        max_length=64,
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
        trim_whitespace=True,
    )
    birth_date = serializers.DateField()
    phone = serializers.CharField(
        max_length=32,
        allow_blank=False,
        validators=[validate_russian_phone],
    )
    email = serializers.EmailField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default=None,
    )
    qualifications = TeacherQualificationInputSerializer(
        many=True,
        required=False,
        default=list,
    )


class TeacherUpdateSerializer(serializers.Serializer):
    """Входной сериализатор обновления персональных и контактных данных преподавателя."""

    first_name = serializers.CharField(
        max_length=48,
        required=False,
        allow_blank=False,
        trim_whitespace=True,
    )
    last_name = serializers.CharField(
        max_length=48,
        required=False,
        allow_blank=False,
        trim_whitespace=True,
    )
    middle_name = serializers.CharField(
        max_length=64,
        required=False,
        allow_blank=True,
        allow_null=True,
        trim_whitespace=True,
    )
    birth_date = serializers.DateField(required=False)
    phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=False,
        validators=[validate_russian_phone],
    )
    email = serializers.EmailField(
        required=False,
        allow_blank=True,
        allow_null=True,
    )


class TeacherStatusChangeSerializer(serializers.Serializer):
    """Входной сериализатор изменения рабочего статуса преподавателя."""

    status = serializers.ChoiceField(
        choices=("active", "vacation", "sick_leave", "archived"),
    )
    unavailable_from = serializers.DateTimeField(required=False, allow_null=True, default=None)
    unavailable_to = serializers.DateTimeField(required=False, allow_null=True, default=None)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
