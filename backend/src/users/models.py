"""Модели пользователей, профилей, контактов, связей и договоров клиентов."""
from typing import ClassVar

from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.db import models, transaction
from django.utils import timezone

from src.core.models import TimestampedModel
from src.dictionaries.models import ContactType, RelationType


class EmployeeRole(models.TextChoices):
    """Роли сотрудников языковой школы."""

    ADMIN = "admin", "Admin"
    MANAGER = "manager", "Manager"
    METHODIST = "methodist", "Methodist"
    TEACHER = "teacher", "Teacher"


class ClientLifecycleStatus(models.TextChoices):
    """Этапы жизненного цикла клиента в языковой школе."""

    LEAD = "lead", "Lead"
    ACTIVE = "active", "Active"
    ALUMNI = "alumni", "Alumni"
    ARCHIVED = "archived", "Archived"


class ContractType(models.TextChoices):
    """Типы договоров и согласий с клиентом."""

    EDUCATION = "education", "Education"
    PDN = "pdn", "PDN"
    MARKETING = "marketing", "Marketing"
    CERTIFICATE_PUBLICATION = "certificate_publication", "Certificate publication"


class LegalDocumentType(models.TextChoices):
    """Типы версионируемых юридических документов."""

    EDUCATION = "education", "Education"
    PDN = "pdn", "PDN"
    MARKETING = "marketing", "Marketing"
    CERTIFICATE_PUBLICATION = "certificate_publication", "Certificate publication"
    GUEST_PDN = "guest_pdn", "Guest PDN"
    GUEST_MARKETING = "guest_marketing", "Guest Marketing"


class ContractStatus(models.TextChoices):
    """Статусы договора с клиентом."""

    DRAFT = "draft", "Draft"
    ACTIVE = "active", "Active"
    TERMINATED = "terminated", "Terminated"
    EXPIRED = "expired", "Expired"


class ConsentActionType(models.TextChoices):
    """Типы действий аудита согласий."""

    GRANTED = "granted", "Granted"
    REVOKED = "revoked", "Revoked"


class ConsentSignMethod(models.TextChoices):
    """Способы подписания/подтверждения согласий."""

    CHECKBOX = "checkbox", "Checkbox"
    SMS_CODE = "sms_code", "SMS code"
    PAPER = "paper", "Paper"


class UserManager(BaseUserManager):
    """Кастомный менеджер пользователей с аутентификацией по email и поддержкой создания без пароля."""

    use_in_migrations = True

    def _create_user(
        self,
        email: str | None,
        password: str | None,
        **extra_fields: object,
    ) -> User:
        """
        Создаёт и сохраняет пользователя с нормализованным email (или None) и паролем.

        Args:
            email (str | None): Адрес электронной почты пользователя или None.
            password (str | None): Пароль в открытом виде или None (вызывается set_unusable_password).
            **extra_fields (object): Дополнительные поля модели User.

        Returns:
            User: Созданный экземпляр пользователя.
        """
        normalized_email = self.normalize_email(email).lower() if email else None
        raw_phone = extra_fields.get("primary_phone")
        if raw_phone == "":
            extra_fields["primary_phone"] = None

        user = self.model(email=normalized_email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(
        self,
        email: str | None = None,
        password: str | None = None,
        **extra_fields: object,
    ) -> User:
        """
        Создаёт и сохраняет обычного пользователя (при password=None — с непригодным паролем).

        Args:
            email (str | None): Адрес электронной почты пользователя или None.
            password (str | None): Пароль в открытом виде или None.
            **extra_fields (object): Дополнительные поля модели User.

        Returns:
            User: Созданный экземпляр пользователя.
        """
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(
        self,
        email: str,
        password: str | None = None,
        **extra_fields: object,
    ) -> User:
        """
        Создаёт и сохраняет суперпользователя с указанными email и паролем.

        Args:
            email (str): Адрес электронной почты суперпользователя.
            password (str | None): Пароль в открытом виде или None.
            **extra_fields (object): Дополнительные поля модели User.

        Returns:
            User: Созданный экземпляр суперпользователя.
        """
        if not email:
            raise ValueError("Суперпользователь должен иметь email.")
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Суперпользователь должен иметь is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Суперпользователь должен иметь is_superuser=True.")

        return self._create_user(email, password, **extra_fields)


class User(AbstractUser):
    """Объединённая модель физического лица и учётной записи (persons + user_accounts)."""

    password = models.CharField(
        "password",
        max_length=128,
        db_column="hash_password",
    )
    username = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
    )
    email = models.EmailField(unique=True, null=True, blank=True)
    first_name = models.CharField(max_length=48, blank=True)
    last_name = models.CharField(max_length=48, blank=True)
    middle_name = models.CharField(max_length=64, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    primary_phone = models.CharField(max_length=32, unique=True, null=True, blank=True)
    token_version = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: ClassVar[list[str]] = []

    class Meta:
        db_table = "persons"

    @property
    def phone(self) -> str:
        """Псевдоним для обратной совместимости с полем primary_phone."""
        return self.primary_phone or ""

    def __str__(self) -> str:
        """Возвращает email, телефон или строковый идентификатор пользователя."""
        return self.email or self.primary_phone or f"Person#{self.pk}"


class PersonContact(models.Model):
    """Дополнительные и верифицированные контакты физического лица (`person_contacts`)."""

    person = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="contacts",
    )
    contact_type = models.ForeignKey(
        ContactType,
        on_delete=models.PROTECT,
        related_name="person_contacts",
    )
    value = models.CharField(max_length=255)
    is_preferred = models.BooleanField(default=False)
    is_verified = models.BooleanField(default=False)

    class Meta:
        db_table = "person_contacts"

    def __str__(self) -> str:
        """Возвращает строковое представление контакта."""
        return f"{self.contact_type.name}: {self.value}"


class ClientProfile(TimestampedModel):
    """Профиль клиента (ученика), связанный 1-к-1 с пользователем."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="client_profile",
    )
    lifecycle_status = models.CharField(
        max_length=32,
        choices=ClientLifecycleStatus.choices,
        default=ClientLifecycleStatus.LEAD,
    )
    case_number = models.CharField(max_length=32, unique=True, blank=True)
    notes = models.TextField(blank=True)
    email_hash = models.CharField(max_length=64, blank=True, default="", db_index=True)
    anonymized_at = models.DateTimeField(null=True, blank=True)
    purge_after = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "client_profiles"

    @classmethod
    def generate_case_number(cls, year: int | None = None) -> str:
        """
        Генерирует независимый от `id` номер личного дела по маске `ЛД-<ГОД>/<НОМЕР>`.

        Args:
            year (int | None): Календарный год (по умолчанию текущий).

        Returns:
            str: Уникальный номер личного дела.
        """
        target_year = year or timezone.now().year
        prefix = f"ЛД-{target_year}/"
        existing = (
            cls.objects.select_for_update()
            .filter(case_number__startswith=prefix)
            .values_list("case_number", flat=True)
        )
        max_seq = 0
        for val in existing:
            tail = val[len(prefix) :]
            if tail.isdigit():
                max_seq = max(max_seq, int(tail))
        return f"{prefix}{max_seq + 1}"

    def save(self, *args: object, **kwargs: object) -> None:
        """
        Сохраняет профиль клиента, генерируя `case_number` при его отсутствии.

        Args:
            *args (object): Позиционные аргументы `models.Model.save`.
            **kwargs (object): Именованные аргументы `models.Model.save`.
        """
        if not self.case_number:
            with transaction.atomic():
                if not self.case_number:
                    self.case_number = self.generate_case_number()
                super().save(*args, **kwargs)
            return
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        """Возвращает строковое представление профиля клиента."""
        return f"Client: {self.user}"


class ClientRelationship(models.Model):
    """Родственная или представительская связь между клиентами (`client_relationships`)."""

    parent_client = models.ForeignKey(
        ClientProfile,
        on_delete=models.CASCADE,
        related_name="child_relationships",
    )
    child_client = models.ForeignKey(
        ClientProfile,
        on_delete=models.CASCADE,
        related_name="parent_relationships",
    )
    relation_type = models.ForeignKey(
        RelationType,
        on_delete=models.PROTECT,
        related_name="client_relationships",
    )

    class Meta:
        db_table = "client_relationships"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["parent_client", "child_client", "relation_type"],
                name="uq_client_relationship",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает строковое представление связи родитель-ребёнок."""
        return f"{self.parent_client} -> {self.child_client} ({self.relation_type.name})"


class LegalDocumentVersion(models.Model):
    """Версия текста юридического документа или согласия (`legal_document_versions`)."""

    doc_type = models.CharField(
        max_length=32,
        choices=LegalDocumentType.choices,
    )
    version = models.CharField(max_length=20)
    title = models.CharField(max_length=255)
    content = models.TextField()
    content_hash = models.CharField(max_length=64, blank=True)
    effective_from = models.DateTimeField()
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "legal_document_versions"
        ordering = ("-effective_from", "-id")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["doc_type", "version"],
                name="uq_legal_document_version",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает тип и версию юридического документа."""
        return f"{self.doc_type} {self.version}"


class ClientContract(models.Model):
    """Договор или согласие клиента (`client_contracts`)."""

    client = models.ForeignKey(
        ClientProfile,
        on_delete=models.PROTECT,
        related_name="contracts",
    )
    subject_client = models.ForeignKey(
        ClientProfile,
        on_delete=models.PROTECT,
        related_name="subject_contracts",
    )
    contract_number = models.CharField(max_length=64, unique=True)
    contract_type = models.CharField(
        max_length=32,
        choices=ContractType.choices,
        default=ContractType.EDUCATION,
    )
    status = models.CharField(
        max_length=32,
        choices=ContractStatus.choices,
        default=ContractStatus.DRAFT,
    )
    valid_from = models.DateTimeField()
    valid_to = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "client_contracts"

    def __str__(self) -> str:
        """Возвращает номер и статус договора."""
        return f"Contract {self.contract_number} ({self.status})"


class ContractConsentAudit(models.Model):
    """Журнал аудита согласий по договору клиента (`contract_consent_audits`)."""

    contract = models.ForeignKey(
        ClientContract,
        on_delete=models.CASCADE,
        related_name="consent_audits",
    )
    document = models.ForeignKey(
        LegalDocumentVersion,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="contract_audits",
    )
    action_type = models.CharField(
        max_length=16,
        choices=ConsentActionType.choices,
    )
    performed_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    sign_method = models.CharField(
        max_length=16,
        choices=ConsentSignMethod.choices,
    )
    sign_identifier = models.CharField(max_length=255)
    hash_ip = models.CharField(max_length=255, blank=True)
    user_agent = models.TextField(blank=True)
    document_version = models.CharField(max_length=20)

    class Meta:
        db_table = "contract_consent_audits"

    def __str__(self) -> str:
        """Возвращает запись аудита согласия по договору."""
        return f"ContractConsent({self.contract_id}, {self.action_type})"


class PersonalDataCategory(models.Model):
    """Справочник категорий персональных данных (`personal_data_categories`)."""

    code = models.CharField(max_length=64, unique=True)
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default="")

    class Meta:
        db_table = "personal_data_categories"
        ordering = ("id",)

    def __str__(self) -> str:
        """Возвращает код и название категории персональных данных."""
        return f"{self.name} ({self.code})"


class LegalBasisDataCategory(models.Model):
    """Связь категории ПДн с типом договора/согласия и целью обработки."""

    category = models.ForeignKey(
        PersonalDataCategory,
        on_delete=models.CASCADE,
        related_name="legal_bases",
    )
    contract_type = models.CharField(
        max_length=32,
        choices=ContractType.choices,
    )
    purpose = models.CharField(max_length=255)

    class Meta:
        db_table = "legal_basis_data_categories"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["category", "contract_type"],
                name="uq_legal_basis_data_category",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает категорию ПДн, правовое основание и цель обработки."""
        return f"{self.category.code} -> {self.contract_type}: {self.purpose}"


class EmployeeProfile(TimestampedModel):
    """Профиль сотрудника (Admin, Manager, Methodist, Teacher), связанный 1-к-1 с пользователем."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="employee_profile",
    )
    role = models.CharField(
        max_length=20,
        choices=EmployeeRole.choices,
        default=EmployeeRole.TEACHER,
    )
    hire_date = models.DateField(null=True, blank=True)
    fire_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "employee_profiles"

    def __str__(self) -> str:
        """Возвращает строковое представление профиля сотрудника."""
        return f"{self.get_role_display()}: {self.user}"


class TeacherUnavailabilityType(models.TextChoices):
    """Причины временной недоступности преподавателя."""

    VACATION = "vacation", "В отпуске"
    SICK_LEAVE = "sick_leave", "На больничном"


class TeacherQualification(TimestampedModel):
    """Языковая компетенция преподавателя (`teacher_qualifications`)."""

    employee = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name="qualifications",
    )
    language = models.ForeignKey(
        "dictionaries.Language",
        on_delete=models.PROTECT,
        related_name="teacher_qualifications",
    )
    level = models.ForeignKey(
        "dictionaries.Level",
        on_delete=models.PROTECT,
        related_name="teacher_qualifications",
    )

    class Meta:
        db_table = "teacher_qualifications"
        ordering = ("language__name", "id")
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["employee", "language"],
                name="uq_teacher_qualification_employee_language",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает преподавателя, язык и уровень компетенции."""
        return f"{self.employee}: {self.language.name} ({self.level.code})"


class TeacherUnavailabilityAudit(TimestampedModel):
    """Аудит периодов отсутствия преподавателя (`teacher_unavailability_audits`)."""

    teacher_employee = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name="unavailability_audits",
    )
    unavailability_type = models.CharField(
        max_length=32,
        choices=TeacherUnavailabilityType.choices,
        default=TeacherUnavailabilityType.VACATION,
    )
    unavailable_from = models.DateTimeField()
    unavailable_to = models.DateTimeField()
    description = models.TextField(blank=True, default="")
    registered_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="registered_teacher_unavailability_audits",
    )

    class Meta:
        db_table = "teacher_unavailability_audits"
        ordering = ("-unavailable_from", "-id")

    def __str__(self) -> str:
        """Возвращает преподавателя, тип отсутствия и период."""
        return (
            f"{self.teacher_employee} ({self.get_unavailability_type_display()}): "
            f"{self.unavailable_from:%d.%m.%Y}–{self.unavailable_to:%d.%m.%Y}"
        )


class EmployeeInviteToken(models.Model):
    """Одноразовый токен приглашения для активации учётной записи сотрудника CRM."""

    employee = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name="invite_tokens",
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="issued_staff_invites",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "employee_invite_tokens"
        ordering = ("-created_at", "-id")

    def __str__(self) -> str:
        """Возвращает строковое представление токена приглашения сотрудника."""
        return f"Invite({self.employee_id}, expires={self.expires_at:%d.%m.%Y %H:%M})"


class RecoveryRequestStatus(models.TextChoices):
    """Статус заявки клиента на восстановление архивного/обезличенного аккаунта."""

    PENDING = "pending", "Ожидает рассмотрения"
    APPROVED = "approved", "Восстановлен"
    REJECTED = "rejected", "Отклонён"


class AccountRecoveryRequest(models.Model):
    """Заявка клиента на восстановление аккаунта из клиентского портала."""

    matched_client = models.ForeignKey(
        ClientProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="recovery_requests",
    )
    last_name = models.CharField(max_length=48)
    first_name = models.CharField(max_length=48)
    middle_name = models.CharField(max_length=64, blank=True, default="")
    last_email = models.EmailField(blank=True, default="")
    last_phone = models.CharField(max_length=32, blank=True, default="")
    contact = models.CharField(max_length=255)
    comment = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=16,
        choices=RecoveryRequestStatus.choices,
        default=RecoveryRequestStatus.PENDING,
    )
    reviewed_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_recovery_requests",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_note = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "account_recovery_requests"
        ordering = ("-created_at", "-id")

    def __str__(self) -> str:
        """Возвращает ФИО и статус заявки на восстановление."""
        return f"RecoveryRequest({self.last_name} {self.first_name}, {self.status})"
