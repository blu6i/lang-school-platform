"""Сериализаторы пользователей, клиентов, контактов и согласий."""
from rest_framework import serializers

from src.core.validators import validate_russian_phone
from src.dictionaries.models import RelationType
from src.education.models import GroupMember
from src.users.models import (
    AccountRecoveryRequest,
    ClientContract,
    ClientLifecycleStatus,
    ClientProfile,
    ClientRelationship,
    ConsentSignMethod,
    ContractConsentAudit,
    ContractType,
    LegalDocumentVersion,
    PersonContact,
    User,
)
from src.users.services import (
    calculate_age,
    can_show_certificate_public_name,
    has_active_consent,
)


class UserSerializer(serializers.ModelSerializer):
    """Сериализатор базовой информации о пользователе и его эффективной роли."""

    role = serializers.SerializerMethodField()
    employee_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "middle_name",
            "birth_date",
            "primary_phone",
            "phone",
            "role",
            "employee_id",
        )
        read_only_fields = fields

    def get_employee_id(self, obj: User) -> int | None:
        """
        Возвращает идентификатор профиля сотрудника, если он связан с пользователем.

        Args:
            obj (User): Экземпляр пользователя.

        Returns:
            int | None: ID профиля сотрудника или `None`, если профиль отсутствует.
        """
        employee_profile = getattr(obj, "employee_profile", None)
        if employee_profile is not None:
            return employee_profile.id
        return None

    def get_role(self, obj: User) -> str:
        """
        Возвращает эффективную роль пользователя на платформе.

        Args:
            obj (User): Экземпляр пользователя.

        Returns:
            str: Название эффективной роли пользователя.
        """
        if obj.is_superuser:
            return "admin"
        employee_profile = getattr(obj, "employee_profile", None)
        if employee_profile is not None and employee_profile.is_active:
            return employee_profile.role
        if hasattr(obj, "client_profile"):
            return "student"
        return "user"


class ParentInputSerializer(serializers.Serializer):
    """Сериализатор данных родителя/представителя при создании ребёнка."""

    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField(required=False, allow_null=True, default=None)
    phone = serializers.CharField(max_length=32, validators=[validate_russian_phone])
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True, default=None)


class CreateClientSerializer(serializers.Serializer):
    """Сериализатор создания клиента без пароля (взрослого или ребёнка)."""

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
    application_id = serializers.IntegerField(required=False, allow_null=True, default=None)

    def validate(self, attrs: dict) -> dict:
        """
        Проверяет обязательность данных родителя для ребёнка и контактов для взрослого.

        Args:
            attrs (dict): Валидируемые поля входного запроса.

        Returns:
            dict: Провалидированные данные.
        """
        is_child = attrs.get("is_child", False)
        if is_child:
            if not attrs.get("birth_date"):
                raise serializers.ValidationError({"birth_date": "Для ребёнка укажите дату рождения."})
            if not attrs.get("parent"):
                raise serializers.ValidationError({"parent": "Для ребёнка укажите данные родителя."})
            if not attrs.get("relation_type_id"):
                raise serializers.ValidationError(
                    {"relation_type_id": "Укажите тип родственной связи."}
                )
        else:
            if not attrs.get("phone") and not attrs.get("email"):
                raise serializers.ValidationError(
                    {"phone": "Укажите телефон или электронную почту клиента."}
                )
        return attrs


class ClientProfileSerializer(serializers.ModelSerializer):
    """Сериализатор карточки созданного клиента."""

    user = UserSerializer(read_only=True)

    class Meta:
        model = ClientProfile
        fields = ("id", "case_number", "lifecycle_status", "user")
        read_only_fields = fields


class PersonContactSerializer(serializers.ModelSerializer):
    """Сериализатор дополнительного контакта пользователя."""

    contact_type_name = serializers.CharField(source="contact_type.name", read_only=True)

    class Meta:
        model = PersonContact
        fields = ("id", "contact_type", "contact_type_name", "value", "is_preferred", "is_verified")


class ClientGroupMembershipSerializer(serializers.ModelSerializer):
    """Сериализатор участия клиента в учебной группе с проверкой допуска по 152-ФЗ."""

    group_name = serializers.CharField(source="group.name", read_only=True)
    group_status = serializers.CharField(source="group.lifecycle_status", read_only=True)
    schedule_summary = serializers.CharField(source="group.schedule_summary", read_only=True)
    has_pdn_consent = serializers.SerializerMethodField()

    class Meta:
        model = GroupMember
        fields = (
            "id",
            "group",
            "group_name",
            "group_status",
            "schedule_summary",
            "is_active",
            "has_pdn_consent",
        )

    def get_has_pdn_consent(self, obj: GroupMember) -> bool:
        """
        Проверяет наличие активного согласия ПДн в `contract_consent_audits` (152-ФЗ).

        Args:
            obj (GroupMember): Запись участия клиента в группе.

        Returns:
            bool: True, если клиент допущен к занятиям (согласие ПДн подписано).
        """
        return ContractConsentAudit.objects.filter(
            contract__subject_client=obj.client,
            contract__contract_type=ContractType.PDN,
            action_type="granted",
            revoked_at__isnull=True,
        ).exists()


class LegalDocumentVersionSerializer(serializers.ModelSerializer):
    """Сериализатор версии юридического документа или согласия."""

    class Meta:
        model = LegalDocumentVersion
        fields = (
            "id",
            "doc_type",
            "version",
            "title",
            "content",
            "content_hash",
            "effective_from",
            "is_active",
        )


class ContractConsentAuditSerializer(serializers.ModelSerializer):
    """Сериализатор записи аудита согласий 152-ФЗ / 63-ФЗ."""

    contract_number = serializers.CharField(source="contract.contract_number", read_only=True)
    contract_type = serializers.CharField(source="contract.contract_type", read_only=True)
    document_effective_from = serializers.DateTimeField(
        source="document.effective_from",
        read_only=True,
        default=None,
    )

    class Meta:
        model = ContractConsentAudit
        fields = (
            "id",
            "contract_number",
            "contract_type",
            "action_type",
            "performed_at",
            "revoked_at",
            "sign_method",
            "sign_identifier",
            "document_version",
            "document_effective_from",
        )


class ClientContractSerializer(serializers.ModelSerializer):
    """Сериализатор договора или согласия клиента с разделением ПЭП и бумажного аудита."""

    latest_audit = serializers.SerializerMethodField()
    pep_audit = serializers.SerializerMethodField()
    paper_audit = serializers.SerializerMethodField()
    client_case_number = serializers.CharField(
        source="subject_client.case_number",
        read_only=True,
    )

    class Meta:
        model = ClientContract
        fields = (
            "id",
            "contract_number",
            "contract_type",
            "status",
            "valid_from",
            "valid_to",
            "client",
            "subject_client",
            "client_case_number",
            "latest_audit",
            "pep_audit",
            "paper_audit",
        )

    def get_latest_audit(self, obj: ClientContract) -> dict | None:
        """
        Возвращает последнюю запись аудита согласия по договору.

        Args:
            obj (ClientContract): Экземпляр договора или согласия.

        Returns:
            dict | None: Данные последнего аудита или None.
        """
        audit = obj.consent_audits.select_related("contract", "document").order_by(
            "-performed_at",
            "-id",
        ).first()
        if audit is None:
            return None
        return ContractConsentAuditSerializer(audit).data

    def get_pep_audit(self, obj: ClientContract) -> dict | None:
        """
        Возвращает актуальный ПЭП-аудит (`sms_code` или `checkbox`) по договору.

        Args:
            obj (ClientContract): Экземпляр договора или согласия.

        Returns:
            dict | None: Данные ПЭП-аудита или None.
        """
        audit = (
            obj.consent_audits.select_related("contract", "document")
            .filter(
                sign_method__in=(ConsentSignMethod.SMS_CODE, ConsentSignMethod.CHECKBOX),
                action_type="granted",
                revoked_at__isnull=True,
            )
            .order_by("-performed_at", "-id")
            .first()
        )
        if audit is None:
            return None
        return ContractConsentAuditSerializer(audit).data

    def get_paper_audit(self, obj: ClientContract) -> dict | None:
        """
        Возвращает актуальный бумажный аудит (`paper`) по договору.

        Args:
            obj (ClientContract): Экземпляр договора или согласия.

        Returns:
            dict | None: Данные бумажного аудита или None.
        """
        audit = (
            obj.consent_audits.select_related("contract", "document")
            .filter(
                sign_method=ConsentSignMethod.PAPER,
                action_type="granted",
                revoked_at__isnull=True,
            )
            .order_by("-performed_at", "-id")
            .first()
        )
        if audit is None:
            return None
        return ContractConsentAuditSerializer(audit).data


class ClientListItemSerializer(serializers.ModelSerializer):
    """Сериализатор элемента списка клиентов и представителей."""

    user = UserSerializer(read_only=True)
    age = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    contacts = PersonContactSerializer(source="user.contacts", many=True, read_only=True)
    pdn_confirmed = serializers.SerializerMethodField()
    certificate_publication_confirmed = serializers.SerializerMethodField()
    certificate_publication_allowed = serializers.SerializerMethodField()
    groups = serializers.SerializerMethodField()
    groups_count = serializers.SerializerMethodField()

    class Meta:
        model = ClientProfile
        fields = (
            "id",
            "case_number",
            "lifecycle_status",
            "notes",
            "created_at",
            "user",
            "age",
            "category",
            "contacts",
            "pdn_confirmed",
            "certificate_publication_confirmed",
            "certificate_publication_allowed",
            "groups",
            "groups_count",
        )

    def get_age(self, obj: ClientProfile) -> int | None:
        """
        Возвращает возраст клиента в годах.

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            int | None: Возраст или None.
        """
        return calculate_age(obj.user.birth_date)

    def get_category(self, obj: ClientProfile) -> str:
        """
        Определяет возрастную категорию клиента (`child` или `adult`).

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            str: `child` (младше 18 или есть родительская связь) или `adult`.
        """
        age = calculate_age(obj.user.birth_date)
        if age is not None and age < 18:
            return "child"
        if obj.parent_relationships.exists():
            return "child"
        return "adult"

    def get_pdn_confirmed(self, obj: ClientProfile) -> bool:
        """
        Возвращает признак подтверждённого согласия на обработку ПДн.

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            bool: True, если есть активное согласие в аудите договоров.
        """
        return ContractConsentAudit.objects.filter(
            contract__subject_client=obj,
            contract__contract_type=ContractType.PDN,
            action_type="granted",
            revoked_at__isnull=True,
        ).exists()

    def get_certificate_publication_confirmed(self, obj: ClientProfile) -> bool:
        """Возвращает признак активного согласия на публикацию ФИО в сертификатах.

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            bool: True, если согласие оформлено и не отозвано.
        """
        return has_active_consent(obj, ContractType.CERTIFICATE_PUBLICATION)

    def get_certificate_publication_allowed(self, obj: ClientProfile) -> bool:
        """Возвращает итоговое разрешение публикации ФИО по QR-коду (ПДн + публикация).

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            bool: True, если ФИО разрешено отображать при проверке по QR-коду.
        """
        return can_show_certificate_public_name(obj)

    def get_groups(self, obj: ClientProfile) -> list[dict]:
        """
        Возвращает активные учебные группы клиента.

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            list[dict]: Список активных групп клиента.
        """
        active_memberships = [m for m in obj.group_memberships.all() if m.is_active]
        return ClientGroupMembershipSerializer(active_memberships, many=True).data

    def get_groups_count(self, obj: ClientProfile) -> int:
        """
        Возвращает количество активных учебных групп клиента.

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            int: Количество активных групп.
        """
        return sum(1 for m in obj.group_memberships.all() if m.is_active)


class ClientRelationshipBriefSerializer(serializers.ModelSerializer):
    """Краткий сериализатор родственной связи клиента."""

    relation_type_name = serializers.CharField(source="relation_type.name", read_only=True)
    parent_name = serializers.SerializerMethodField()
    parent_phone = serializers.CharField(source="parent_client.user.primary_phone", read_only=True)
    child_name = serializers.SerializerMethodField()

    class Meta:
        model = ClientRelationship
        fields = (
            "id",
            "relation_type",
            "relation_type_name",
            "parent_client",
            "parent_name",
            "parent_phone",
            "child_client",
            "child_name",
        )

    def get_parent_name(self, obj: ClientRelationship) -> str:
        """
        Возвращает ФИО родителя/представителя.

        Args:
            obj (ClientRelationship): Связь клиентов.

        Returns:
            str: ФИО или email/телефон родителя.
        """
        u = obj.parent_client.user
        return f"{u.last_name} {u.first_name} {u.middle_name}".strip() or str(u)

    def get_child_name(self, obj: ClientRelationship) -> str:
        """
        Возвращает ФИО ребёнка.

        Args:
            obj (ClientRelationship): Связь клиентов.

        Returns:
            str: ФИО или строковый идентификатор ребёнка.
        """
        u = obj.child_client.user
        return f"{u.last_name} {u.first_name} {u.middle_name}".strip() or str(u)


class ClientDetailSerializer(ClientListItemSerializer):
    """Детальная карточка клиента со связями, юридическим статусом и аудитом 152-ФЗ/63-ФЗ."""

    parents = ClientRelationshipBriefSerializer(
        source="parent_relationships",
        many=True,
        read_only=True,
    )
    children = ClientRelationshipBriefSerializer(
        source="child_relationships",
        many=True,
        read_only=True,
    )
    consent_audits = serializers.SerializerMethodField()

    class Meta(ClientListItemSerializer.Meta):
        fields = (
            *ClientListItemSerializer.Meta.fields,
            "parents",
            "children",
            "consent_audits",
        )

    def get_consent_audits(self, obj: ClientProfile) -> list[dict]:
        """
        Возвращает историю аудита согласий по договорам клиента (152-ФЗ / 63-ФЗ).

        Args:
            obj (ClientProfile): Профиль клиента.

        Returns:
            list[dict]: Записи аудита согласий.
        """
        audits = ContractConsentAudit.objects.filter(
            contract__subject_client=obj,
        ).order_by("-performed_at")
        return ContractConsentAuditSerializer(audits, many=True).data


class ClientUpdateSerializer(serializers.Serializer):
    """Сериализатор редактирования данных клиента в CRM."""

    first_name = serializers.CharField(max_length=48, required=False)
    last_name = serializers.CharField(max_length=48, required=False)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True)
    birth_date = serializers.DateField(required=False, allow_null=True)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    primary_phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=True,
        allow_null=True,
        validators=[validate_russian_phone],
    )
    lifecycle_status = serializers.ChoiceField(
        choices=ClientLifecycleStatus.choices,
        required=False,
    )
    notes = serializers.CharField(required=False, allow_blank=True)


class ConfirmPdnSerializer(serializers.Serializer):
    """Сериализатор подтверждения согласия на обработку ПДн."""

    sign_method = serializers.ChoiceField(
        choices=ConsentSignMethod.choices,
        default=ConsentSignMethod.PAPER,
    )
    document_version = serializers.CharField(max_length=20, default="1.0")
    sign_identifier = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )


class ClientConsentActionSerializer(serializers.Serializer):
    """Сериализатор подтверждения согласия или договора клиента."""

    contract_type = serializers.ChoiceField(
        choices=ContractType.choices,
        default=ContractType.PDN,
    )
    sign_method = serializers.ChoiceField(
        choices=ConsentSignMethod.choices,
        default=ConsentSignMethod.PAPER,
    )
    document_version = serializers.CharField(max_length=20, required=False, default="1.0")
    sign_identifier = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )
    performed_at = serializers.DateTimeField(required=False, allow_null=True, default=None)
    signer_client_id = serializers.IntegerField(required=False, allow_null=True, default=None)


class MyCertificatePublicationActionSerializer(serializers.Serializer):
    """Сериализатор управления согласием на публикацию ФИО по QR-коду через ПЭП."""

    subject_client_id = serializers.IntegerField(min_value=1)
    enabled = serializers.BooleanField()
    pep_code = serializers.CharField(
        max_length=16,
        required=False,
        allow_blank=True,
        default="",
    )


class ClientRevokeConsentSerializer(serializers.Serializer):
    """Сериализатор отзыва согласия клиента (152-ФЗ)."""

    contract_type = serializers.ChoiceField(
        choices=ContractType.choices,
        default=ContractType.PDN,
    )
    sign_method = serializers.ChoiceField(
        choices=ConsentSignMethod.choices,
        default=ConsentSignMethod.PAPER,
    )
    sign_identifier = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )


class AddChildToParentSerializer(serializers.Serializer):
    """Сериализатор добавления ребёнка к существующему родителю."""

    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField()
    phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=True,
        allow_null=True,
        default=None,
        validators=[validate_russian_phone],
    )
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True, default=None)
    relation_type_id = serializers.PrimaryKeyRelatedField(
        queryset=RelationType.objects.filter(is_active=True),
    )
    application_id = serializers.IntegerField(required=False, allow_null=True, default=None)


class ClientSelfRevokePdnSerializer(serializers.Serializer):
    """Сериализатор самостоятельного отзыва согласия на обработку ПДн клиентом."""

    subject_client_id = serializers.IntegerField(
        min_value=1,
        required=False,
        allow_null=True,
        default=None,
    )
    sign_method = serializers.ChoiceField(
        choices=ConsentSignMethod.choices,
        default=ConsentSignMethod.SMS_CODE,
    )


class RestoreAnonymizedAccountSerializer(serializers.Serializer):
    """Сериализатор восстановления обезличенного профиля клиента по email."""

    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=48, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=48, required=False, allow_blank=True, default="")
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    primary_phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=True,
        allow_null=True,
        default=None,
        validators=[validate_russian_phone],
    )
    password = serializers.CharField(
        min_length=8,
        max_length=128,
        required=False,
        allow_blank=True,
        default="",
        write_only=True,
    )


class AccountRecoveryRequestCreateSerializer(serializers.Serializer):
    """Сериализатор создания заявки на восстановление аккаунта с клиентского портала."""

    last_name = serializers.CharField(max_length=48)
    first_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    last_email = serializers.EmailField(required=False, allow_blank=True, default="")
    last_phone = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    contact = serializers.CharField(max_length=255)
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class AccountRecoveryRequestSerializer(serializers.ModelSerializer):
    """Сериализатор заявки на восстановление аккаунта для списка в CRM."""

    matched_client_id = serializers.IntegerField(read_only=True)
    matched_client_anonymized = serializers.SerializerMethodField()
    matched_client_purge_after = serializers.DateTimeField(
        source="matched_client.purge_after",
        read_only=True,
        allow_null=True,
    )
    reviewed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = AccountRecoveryRequest
        fields = (
            "id",
            "matched_client_id",
            "matched_client_anonymized",
            "matched_client_purge_after",
            "last_name",
            "first_name",
            "middle_name",
            "last_email",
            "last_phone",
            "contact",
            "comment",
            "status",
            "reviewed_by_name",
            "reviewed_at",
            "review_note",
            "created_at",
        )

    def get_matched_client_anonymized(self, obj: AccountRecoveryRequest) -> bool:
        """Возвращает True, если связанный профиль клиента обезличен.

        Args:
            obj (AccountRecoveryRequest): Экземпляр заявки на восстановление.

        Returns:
            bool: Признак обезличенного профиля клиента.
        """
        return bool(obj.matched_client and obj.matched_client.anonymized_at is not None)

    def get_reviewed_by_name(self, obj: AccountRecoveryRequest) -> str | None:
        """Возвращает ФИО сотрудника CRM, обработавшего заявку.

        Args:
            obj (AccountRecoveryRequest): Экземпляр заявки на восстановление.

        Returns:
            str | None: ФИО сотрудника или `None`, если заявка ещё не обработана.
        """
        if not obj.reviewed_by:
            return None
        parts = [
            obj.reviewed_by.last_name,
            obj.reviewed_by.first_name,
            obj.reviewed_by.middle_name,
        ]
        return " ".join(p for p in parts if p) or obj.reviewed_by.email


class ApproveRecoveryRequestSerializer(serializers.Serializer):
    """Сериализатор подтверждения заявки на восстановление аккаунта сотрудником CRM."""

    client_id = serializers.IntegerField(min_value=1, required=False, allow_null=True, default=None)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
    first_name = serializers.CharField(max_length=48, required=False, allow_blank=True, default="")
    last_name = serializers.CharField(max_length=48, required=False, allow_blank=True, default="")
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    primary_phone = serializers.CharField(
        max_length=32,
        required=False,
        allow_blank=True,
        allow_null=True,
        default=None,
        validators=[validate_russian_phone],
    )
    review_note = serializers.CharField(required=False, allow_blank=True, default="")


class RejectRecoveryRequestSerializer(serializers.Serializer):
    """Сериализатор отклонения заявки на восстановление аккаунта сотрудником CRM."""

    review_note = serializers.CharField(required=False, allow_blank=True, default="")
