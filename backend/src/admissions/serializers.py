"""Сериализаторы модуля приёма и обработки заявок."""
from rest_framework import serializers

from src.admissions.models import (
    ApplicationStatus,
    GroupApplication,
    GroupApplicationAudit,
    GuestApplicant,
    GuestChild,
)
from src.admissions.services import get_related_applications
from src.core.validators import validate_russian_phone
from src.dictionaries.models import Language, Level, RelationType
from src.education.models import StudyGroup
from src.users.models import ClientProfile, ConsentSignMethod, User
from src.users.serializers import (
    ClientDetailSerializer,
    ParentInputSerializer,
)
from src.users.services import normalize_phone


class GuestChildInputSerializer(serializers.Serializer):
    """Сериализатор данных ребёнка при подаче гостевой заявки."""

    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField()
    relation_type_id = serializers.PrimaryKeyRelatedField(
        queryset=RelationType.objects.filter(is_active=True),
    )


class PublicApplicationCreateSerializer(serializers.Serializer):
    """Сериализатор публичной (гостевой) заявки с сайта."""

    first_name = serializers.CharField(max_length=96)
    last_name = serializers.CharField(max_length=48, required=False, allow_blank=True, default="")
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField(required=False, allow_null=True, default=None)
    phone = serializers.CharField(max_length=32, validators=[validate_russian_phone])
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    target_language_id = serializers.PrimaryKeyRelatedField(
        queryset=Language.objects.filter(is_active=True),
        required=False,
        allow_null=True,
        default=None,
    )
    target_level_id = serializers.PrimaryKeyRelatedField(
        queryset=Level.objects.filter(is_active=True),
        required=False,
        allow_null=True,
        default=None,
    )
    target_group_id = serializers.PrimaryKeyRelatedField(
        queryset=StudyGroup.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    client_description = serializers.CharField(required=False, allow_blank=True, default="")
    consent_accepted = serializers.BooleanField()
    sign_method = serializers.ChoiceField(
        choices=ConsentSignMethod.choices,
        default=ConsentSignMethod.CHECKBOX,
    )
    document_version = serializers.CharField(max_length=20, default="1.0")
    marketing_consent_accepted = serializers.BooleanField(required=False, default=False)
    marketing_document_version = serializers.CharField(
        max_length=20,
        required=False,
        default="1.0",
    )
    child = GuestChildInputSerializer(required=False, allow_null=True, default=None)

    def validate_consent_accepted(self, value: bool) -> bool:
        """
        Проверяет, что заявитель дал согласие на обработку персональных данных.

        Args:
            value (bool): Флаг согласия пользователя.

        Returns:
            bool: Подтверждённое значение True.
        """
        if not value:
            raise serializers.ValidationError("Необходимо согласие на обработку персональных данных.")
        return value


class InternalApplicationCreateSerializer(serializers.Serializer):
    """Сериализатор создания заявки из личного кабинета или CRM."""

    client_applicant_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    target_client_child_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    target_language_id = serializers.PrimaryKeyRelatedField(
        queryset=Language.objects.filter(is_active=True),
    )
    target_level_id = serializers.PrimaryKeyRelatedField(
        queryset=Level.objects.filter(is_active=True),
        required=False,
        allow_null=True,
        default=None,
    )
    target_group_id = serializers.PrimaryKeyRelatedField(
        queryset=StudyGroup.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    client_description = serializers.CharField(required=False, allow_blank=True, default="")


class ApplicationStatusTransitionSerializer(serializers.Serializer):
    """Сериализатор перевода заявки в новый статус в CRM."""

    new_status = serializers.ChoiceField(choices=ApplicationStatus.choices)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    release_lock = serializers.BooleanField(required=False, default=False)


class GuestApplicantSerializer(serializers.ModelSerializer):
    """Сериализатор гостевого заявителя."""

    class Meta:
        model = GuestApplicant
        fields = (
            "id",
            "first_name",
            "last_name",
            "middle_name",
            "birth_date",
            "phone",
            "email",
            "created_at",
        )


class GuestChildSerializer(serializers.ModelSerializer):
    """Сериализатор ребёнка в гостевой заявке."""

    class Meta:
        model = GuestChild
        fields = ("id", "first_name", "last_name", "middle_name", "birth_date", "relation_type")


class GroupApplicationAuditSerializer(serializers.ModelSerializer):
    """Сериализатор записи аудита смены статуса заявки."""

    changed_employee_name = serializers.SerializerMethodField()

    class Meta:
        model = GroupApplicationAudit
        fields = (
            "id",
            "previous_status",
            "new_status",
            "description",
            "changed_employee",
            "changed_employee_name",
            "changed_at",
        )

    def get_changed_employee_name(self, obj: GroupApplicationAudit) -> str | None:
        """
        Возвращает ФИО или email сотрудника, оставившего запись аудита.

        Args:
            obj (GroupApplicationAudit): Запись аудита заявки.

        Returns:
            str | None: ФИО сотрудника или None, если изменение системное.
        """
        if obj.changed_employee is None:
            return None
        u = obj.changed_employee.user
        return f"{u.last_name} {u.first_name} {u.middle_name}".strip() or u.email or str(u)


class GroupApplicationSerializer(serializers.ModelSerializer):
    """Сериализатор заявки на обучение."""

    guest_applicant = GuestApplicantSerializer(read_only=True)
    target_guest_child = GuestChildSerializer(read_only=True)
    audits = GroupApplicationAuditSerializer(many=True, read_only=True)
    locked_by_name = serializers.SerializerMethodField()
    is_locked_by_me = serializers.SerializerMethodField()
    can_take_in_work = serializers.SerializerMethodField()
    is_readonly = serializers.SerializerMethodField()

    class Meta:
        model = GroupApplication
        fields = (
            "id",
            "guest_applicant",
            "client_applicant",
            "target_guest_child",
            "target_client_child",
            "converted_client",
            "submission_channel",
            "created_employee",
            "target_language",
            "target_level",
            "client_description",
            "target_group",
            "current_status",
            "submitted_at",
            "locked_by",
            "locked_by_name",
            "locked_at",
            "is_locked_by_me",
            "can_take_in_work",
            "is_readonly",
            "audits",
        )

    def get_locked_by_name(self, obj: GroupApplication) -> str | None:
        """
        Возвращает ФИО или email сотрудника, взявшего заявку в работу.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            str | None: ФИО сотрудника или None, если заявка свободна.
        """
        if obj.locked_by is None:
            return None
        u = obj.locked_by
        return f"{u.last_name} {u.first_name} {u.middle_name}".strip() or u.email or str(u)

    def get_is_locked_by_me(self, obj: GroupApplication) -> bool:
        """
        Возвращает True, если заявка взята в работу текущим пользователем.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            bool: Признак владения блокировкой текущим пользователем.
        """
        request = self.context.get("request")
        if request is None or not getattr(request.user, "is_authenticated", False):
            return False
        return obj.locked_by_id == request.user.pk

    def get_can_take_in_work(self, obj: GroupApplication) -> bool:
        """
        Возвращает True, если заявка свободна и её можно взять в работу.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            bool: Доступность кнопки «Взять в работу».
        """
        return obj.locked_by_id is None

    def get_is_readonly(self, obj: GroupApplication) -> bool:
        """
        Возвращает True, если заявка должна открываться только в режиме просмотра.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            bool: True, когда заявка свободна или занята другим сотрудником.
        """
        return not self.get_is_locked_by_me(obj)


class ApplicationUpdateSerializer(serializers.Serializer):
    """Сериализатор частичного обновления полей заявки в CRM."""

    target_group_id = serializers.PrimaryKeyRelatedField(
        queryset=StudyGroup.objects.all(),
        required=False,
        allow_null=True,
    )
    target_language_id = serializers.PrimaryKeyRelatedField(
        queryset=Language.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    target_level_id = serializers.PrimaryKeyRelatedField(
        queryset=Level.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    client_description = serializers.CharField(required=False, allow_blank=True)
    client_applicant_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        required=False,
        allow_null=True,
    )
    target_client_child_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        required=False,
        allow_null=True,
    )
    converted_client_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        required=False,
        allow_null=True,
    )


class ApplicationCreateClientSerializer(serializers.Serializer):
    """Сериализатор создания и привязки профиля клиента из контекста заявки."""

    is_child = serializers.BooleanField(default=False)
    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField()
    phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=True,
        allow_null=True,
        validators=[validate_russian_phone],
    )
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    relation_type_id = serializers.PrimaryKeyRelatedField(
        queryset=RelationType.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    parent = ParentInputSerializer(required=False, allow_null=True)

    def validate(self, attrs: dict) -> dict:
        """
        Проверяет корректность данных взрослого или ребёнка с родителем.

        Args:
            attrs (dict): Валидируемые поля запроса.

        Returns:
            dict: Провалидированные данные.
        """
        if attrs.get("is_child"):
            if not attrs.get("birth_date"):
                raise serializers.ValidationError({"birth_date": "Для ребёнка укажите дату рождения."})
            if not attrs.get("parent"):
                raise serializers.ValidationError({"parent": "Для ребёнка укажите данные родителя."})
            if not attrs.get("relation_type_id"):
                raise serializers.ValidationError(
                    {"relation_type_id": "Укажите тип родственной связи."}
                )
        elif not attrs.get("phone") and not attrs.get("email"):
            raise serializers.ValidationError(
                {"phone": "Укажите телефон или электронную почту клиента."}
            )
        return attrs


class ApplicationEnrollSerializer(serializers.Serializer):
    """Сериализатор зачисления клиента по заявке в учебную группу."""

    group_id = serializers.PrimaryKeyRelatedField(
        queryset=StudyGroup.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )
    client_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        required=False,
        allow_null=True,
        default=None,
    )


class ApplicationNoteSerializer(serializers.Serializer):
    """Сериализатор добавления заметки в историю аудита заявки."""

    description = serializers.CharField(min_length=1)


class RelatedApplicationBriefSerializer(serializers.ModelSerializer):
    """Краткий сериализатор связанной заявки."""

    target_group_name = serializers.CharField(
        source="target_group.name",
        read_only=True,
        default=None,
    )
    applicant_name = serializers.SerializerMethodField()

    class Meta:
        model = GroupApplication
        fields = (
            "id",
            "current_status",
            "submission_channel",
            "target_language",
            "target_level",
            "target_group",
            "target_group_name",
            "applicant_name",
            "submitted_at",
        )

    def get_applicant_name(self, obj: GroupApplication) -> str:
        """
        Возвращает отображаемое имя заявителя (клиента из базы или гостя).

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            str: ФИО или имя заявителя.
        """
        if obj.client_applicant is not None:
            u = obj.client_applicant.user
            full = " ".join(part for part in (u.last_name, u.first_name, u.middle_name) if part)
            return full or u.primary_phone or ""
        if obj.guest_applicant is not None:
            g = obj.guest_applicant
            full = " ".join(part for part in (g.last_name, g.first_name, g.middle_name) if part)
            return full or g.phone or ""
        return ""


class GroupApplicationDetailSerializer(GroupApplicationSerializer):
    """Детальный сериализатор заявки с признаком клиента в базе, группой и связанными заявками."""

    target_group_name = serializers.CharField(
        source="target_group.name",
        read_only=True,
        default=None,
    )
    has_existing_client = serializers.SerializerMethodField()
    matched_client_id = serializers.SerializerMethodField()
    matched_client = serializers.SerializerMethodField()
    related_applications = serializers.SerializerMethodField()

    class Meta(GroupApplicationSerializer.Meta):
        fields = (
            *GroupApplicationSerializer.Meta.fields,
            "target_group_name",
            "has_existing_client",
            "matched_client_id",
            "matched_client",
            "related_applications",
        )

    def _resolve_matched_client(self, obj: GroupApplication) -> ClientProfile | None:
        """
        Возвращает привязанный или найденный по телефону/email `ClientProfile`.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            ClientProfile | None: Найденный профиль клиента или None.
        """
        if obj.client_applicant_id is not None:
            return obj.client_applicant
        if obj.converted_client_id is not None:
            return obj.converted_client
        if obj.guest_applicant is None:
            return None

        phone = normalize_phone(obj.guest_applicant.phone)
        email = obj.guest_applicant.email.strip().lower() if obj.guest_applicant.email else ""
        user = None
        if phone:
            user = User.objects.filter(primary_phone=phone).first()
        if user is None and email:
            user = User.objects.filter(email__iexact=email).first()
        if user is None:
            return None
        return getattr(user, "client_profile", None)

    def get_has_existing_client(self, obj: GroupApplication) -> bool:
        """
        Определяет, есть ли заявитель уже в базе пользователей/клиентов.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            bool: True, если клиент с таким контактом уже существует.
        """
        return self._resolve_matched_client(obj) is not None

    def get_matched_client_id(self, obj: GroupApplication) -> int | None:
        """
        Возвращает ID найденного или привязанного клиента.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            int | None: ID профиля клиента или None.
        """
        client = self._resolve_matched_client(obj)
        return client.pk if client is not None else None

    def get_matched_client(self, obj: GroupApplication) -> dict | None:
        """
        Возвращает карточку найденного/привязанного клиента со списком детей.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            dict | None: Данные клиента для карточки «Клиент есть в базе» или None.
        """
        client = self._resolve_matched_client(obj)
        if client is None:
            return None
        loaded = (
            ClientProfile.objects.select_related("user")
            .prefetch_related(
                "user__contacts__contact_type",
                "group_memberships__group",
                "parent_relationships__parent_client__user",
                "parent_relationships__relation_type",
                "child_relationships__child_client__user",
                "child_relationships__relation_type",
            )
            .get(pk=client.pk)
        )
        return ClientDetailSerializer(loaded).data

    def get_related_applications(self, obj: GroupApplication) -> list[dict]:
        """
        Возвращает список связанных заявок по тем же контактным данным.

        Args:
            obj (GroupApplication): Экземпляр заявки.

        Returns:
            list[dict]: Сериализованный список связанных заявок.
        """
        related = get_related_applications(obj)
        return RelatedApplicationBriefSerializer(related, many=True).data
