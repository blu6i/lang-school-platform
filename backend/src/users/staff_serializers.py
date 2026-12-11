"""Сериализаторы управления внутренними сотрудниками CRM и их приглашениями."""
from rest_framework import serializers

from src.core.validators import validate_russian_phone
from src.dictionaries.models import Language, Level
from src.users.models import EmployeeProfile, EmployeeRole
from src.users.staff_services import resolve_employee_account_status
from src.users.teacher_services import QualificationInput


class StaffQualificationInputSerializer(serializers.Serializer):
    """Сериализатор языковой компетенции при создании сотрудника с ролью преподавателя."""

    language_id = serializers.PrimaryKeyRelatedField(
        queryset=Language.objects.all(),
        source="language",
    )
    level_id = serializers.PrimaryKeyRelatedField(
        queryset=Level.objects.all(),
        source="level",
    )


class StaffMemberSerializer(serializers.ModelSerializer):
    """Сериализатор карточки и строки таблицы сотрудника CRM."""

    user_id = serializers.IntegerField(source="user.id", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    middle_name = serializers.CharField(source="user.middle_name", read_only=True)
    full_name = serializers.SerializerMethodField()
    email = serializers.EmailField(source="user.email", read_only=True)
    phone = serializers.CharField(source="user.primary_phone", read_only=True)
    birth_date = serializers.DateField(source="user.birth_date", read_only=True)
    last_login = serializers.DateTimeField(source="user.last_login", read_only=True)
    account_status = serializers.SerializerMethodField()

    class Meta:
        model = EmployeeProfile
        fields = (
            "id",
            "user_id",
            "first_name",
            "last_name",
            "middle_name",
            "full_name",
            "email",
            "phone",
            "birth_date",
            "role",
            "hire_date",
            "fire_date",
            "is_active",
            "account_status",
            "last_login",
            "created_at",
        )
        read_only_fields = fields

    def get_full_name(self, obj: EmployeeProfile) -> str:
        """Возвращает полное ФИО сотрудника.

        Args:
            obj (EmployeeProfile): Профиль сотрудника.

        Returns:
            str: Строка формата «Фамилия Имя Отчество».
        """
        parts = [obj.user.last_name, obj.user.first_name, obj.user.middle_name]
        return " ".join(p for p in parts if p).strip()

    def get_account_status(self, obj: EmployeeProfile) -> str:
        """Возвращает статус учётной записи (`active`, `pending`, `deactivated`).

        Args:
            obj (EmployeeProfile): Профиль сотрудника.

        Returns:
            str: Статус учётной записи.
        """
        return resolve_employee_account_status(obj)


class StaffCreateSerializer(serializers.Serializer):
    """Сериализатор создания нового сотрудника CRM с формированием приглашения."""

    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(
        max_length=64,
        required=False,
        allow_blank=True,
        default="",
    )
    birth_date = serializers.DateField(required=False, allow_null=True, default=None)
    phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
        validators=[validate_russian_phone],
    )
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=EmployeeRole.choices)
    hire_date = serializers.DateField(required=False, allow_null=True, default=None)
    qualifications = StaffQualificationInputSerializer(
        many=True,
        required=False,
        default=list,
    )

    def validate_role(self, value: str) -> str:
        """Запрещает создание преподавателей в обход карточки преподавателя.

        Args:
            value (str): Выбранная роль сотрудника.

        Returns:
            str: Валидная административная или методическая роль.

        Raises:
            serializers.ValidationError: Если передана роль `teacher`.
        """
        if value == EmployeeRole.TEACHER:
            raise serializers.ValidationError(
                "Преподавателя необходимо создавать в разделе «Преподаватели»."
            )
        return value

    def to_qualification_inputs(self) -> list[QualificationInput]:
        """Преобразует валидированные компетенции в список dataclass `QualificationInput`.

        Returns:
            list[QualificationInput]: Список компетенций преподавателя.
        """
        raw = self.validated_data.get("qualifications") or []
        return [
            QualificationInput(language=item["language"], level=item["level"])
            for item in raw
        ]


class StaffUpdateSerializer(serializers.Serializer):
    """Сериализатор редактирования данных и роли сотрудника CRM."""

    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(
        max_length=64,
        required=False,
        allow_blank=True,
        default="",
    )
    birth_date = serializers.DateField(required=False, allow_null=True, default=None)
    phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
        validators=[validate_russian_phone],
    )
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=EmployeeRole.choices)
    hire_date = serializers.DateField(required=False, allow_null=True, default=None)


class StaffInviteAcceptSerializer(serializers.Serializer):
    """Сериализатор подтверждения приглашения и установки пароля сотрудника."""

    token = serializers.CharField(min_length=16, max_length=256)
    password = serializers.CharField(min_length=8, max_length=128, write_only=True)
    password_confirm = serializers.CharField(min_length=8, max_length=128, write_only=True)

    def validate(self, attrs: dict[str, str]) -> dict[str, str]:
        """Проверяет совпадение введённого пароля и подтверждения.

        Args:
            attrs (dict[str, str]): Входные данные формы активации.

        Returns:
            dict[str, str]: Провалидированные данные.

        Raises:
            serializers.ValidationError: Если пароли не совпадают.
        """
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError(
                {"password_confirm": "Пароли не совпадают."}
            )
        return attrs
