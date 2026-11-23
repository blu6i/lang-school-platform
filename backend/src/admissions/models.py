"""Модели приёма и обработки заявок, гостевых заявителей и аудита согласий."""
from typing import ClassVar

from django.conf import settings
from django.db import models

from src.dictionaries.models import Language, Level, RelationType
from src.education.models import StudyGroup
from src.users.models import (
    ClientProfile,
    ConsentActionType,
    ConsentSignMethod,
    EmployeeProfile,
)


class SubmissionChannel(models.TextChoices):
    """Канал подачи заявки на обучение."""

    WEBSITE = "website", "Website"
    CABINET = "cabinet", "Cabinet"
    CRM = "crm", "CRM"


class ApplicationStatus(models.TextChoices):
    """Статусы обработки заявки на обучение."""

    NEW = "new", "New"
    IN_REVIEW = "in_review", "In review"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    CANCELED = "canceled", "Canceled"


class GuestApplicant(models.Model):
    """Гостевой заявитель без учётной записи в системе (`guest_applicants`)."""

    first_name = models.CharField(max_length=96)
    last_name = models.CharField(max_length=48, blank=True)
    middle_name = models.CharField(max_length=64, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    phone = models.CharField(max_length=32)
    email = models.EmailField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "guest_applicants"

    def __str__(self) -> str:
        """Возвращает ФИО и телефон гостевого заявителя."""
        return f"{self.last_name} {self.first_name} ({self.phone})"


class GuestChild(models.Model):
    """Данные ребёнка в гостевой заявке (`guest_children`)."""

    guest_applicant = models.ForeignKey(
        GuestApplicant,
        on_delete=models.CASCADE,
        related_name="children",
    )
    first_name = models.CharField(max_length=96)
    last_name = models.CharField(max_length=48, blank=True)
    middle_name = models.CharField(max_length=64, blank=True)
    birth_date = models.DateField()
    relation_type = models.ForeignKey(
        RelationType,
        on_delete=models.PROTECT,
        related_name="guest_children",
    )

    class Meta:
        db_table = "guest_children"

    def __str__(self) -> str:
        """Возвращает ФИО ребёнка из гостевой заявки."""
        return f"{self.last_name} {self.first_name}"


class ApplicationConsentAudit(models.Model):
    """Аудит согласия на обработку персональных данных по заявке (`applications_consent_audits`)."""

    guest_applicant = models.ForeignKey(
        GuestApplicant,
        on_delete=models.CASCADE,
        related_name="consent_audits",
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
        db_table = "applications_consent_audits"

    def __str__(self) -> str:
        """Возвращает запись аудита согласия гостевого заявителя."""
        return f"AppConsent({self.guest_applicant_id}, {self.action_type})"


class GroupApplication(models.Model):
    """Заявка на обучение в учебной группе (`group_applications`)."""

    guest_applicant = models.ForeignKey(
        GuestApplicant,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="applications",
    )
    client_applicant = models.ForeignKey(
        ClientProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="submitted_applications",
    )
    target_guest_child = models.ForeignKey(
        GuestChild,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="applications",
    )
    target_client_child = models.ForeignKey(
        ClientProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="child_applications",
    )
    converted_client = models.ForeignKey(
        ClientProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="converted_applications",
    )
    submission_channel = models.CharField(
        max_length=16,
        choices=SubmissionChannel.choices,
        default=SubmissionChannel.WEBSITE,
    )
    created_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_applications",
    )
    target_language = models.ForeignKey(
        Language,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="applications",
    )
    target_level = models.ForeignKey(
        Level,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="applications",
    )
    client_description = models.TextField(blank=True)
    target_group = models.ForeignKey(
        StudyGroup,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="applications",
    )
    current_status = models.CharField(
        max_length=32,
        choices=ApplicationStatus.choices,
        default=ApplicationStatus.NEW,
    )
    rejection_reason = models.TextField(blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "group_applications"
        ordering = ("-submitted_at",)

    def __str__(self) -> str:
        """Возвращает идентификатор и статус заявки."""
        return f"Application #{self.pk} ({self.current_status})"


class GroupApplicationAudit(models.Model):
    """Журнал переходов статусов заявки (`group_application_audits`)."""

    application = models.ForeignKey(
        GroupApplication,
        on_delete=models.CASCADE,
        related_name="audits",
    )
    previous_status = models.CharField(
        max_length=32,
        choices=ApplicationStatus.choices,
        null=True,
        blank=True,
    )
    new_status = models.CharField(
        max_length=32,
        choices=ApplicationStatus.choices,
    )
    rejection_reason = models.TextField(blank=True)
    description = models.TextField(blank=True)
    changed_employee = models.ForeignKey(
        EmployeeProfile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="application_audits",
    )
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "group_application_audits"
        ordering = ("-changed_at",)

    def __str__(self) -> str:
        """Возвращает описание смены статуса заявки."""
        return f"Audit({self.application_id}: {self.previous_status} -> {self.new_status})"


class ApplicationView(models.Model):
    """Фиксация факта просмотра заявки сотрудником (`group_application_views`)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="viewed_applications",
    )
    application = models.ForeignKey(
        GroupApplication,
        on_delete=models.CASCADE,
        related_name="views",
    )
    viewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "group_application_views"
        constraints: ClassVar[list[models.BaseConstraint]] = [
            models.UniqueConstraint(
                fields=["user", "application"],
                name="uq_application_view_user_app",
            ),
        ]

    def __str__(self) -> str:
        """Возвращает строковое представление просмотра заявки."""
        return f"View(user={self.user_id}, app={self.application_id})"
