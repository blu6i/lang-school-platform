"""Сериализаторы модуля приёма и обработки заявок."""
from rest_framework import serializers

from src.admissions.models import (
    ApplicationStatus,
    GroupApplication,
    GroupApplicationAudit,
    GuestApplicant,
    GuestChild,
)
from src.dictionaries.models import Language, Level, RelationType
from src.education.models import StudyGroup
from src.users.models import ClientProfile, ConsentSignMethod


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

    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField(required=False, allow_null=True, default=None)
    phone = serializers.CharField(max_length=32)
    email = serializers.EmailField(required=False, allow_blank=True, default="")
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
    consent_accepted = serializers.BooleanField()
    sign_method = serializers.ChoiceField(
        choices=ConsentSignMethod.choices,
        default=ConsentSignMethod.CHECKBOX,
    )
    document_version = serializers.CharField(max_length=20, default="1.0")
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
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default="")
    description = serializers.CharField(required=False, allow_blank=True, default="")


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

    class Meta:
        model = GroupApplicationAudit
        fields = (
            "id",
            "previous_status",
            "new_status",
            "rejection_reason",
            "description",
            "changed_employee",
            "changed_at",
        )


class GroupApplicationSerializer(serializers.ModelSerializer):
    """Сериализатор заявки на обучение."""

    guest_applicant = GuestApplicantSerializer(read_only=True)
    target_guest_child = GuestChildSerializer(read_only=True)
    audits = GroupApplicationAuditSerializer(many=True, read_only=True)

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
            "rejection_reason",
            "submitted_at",
            "audits",
        )
