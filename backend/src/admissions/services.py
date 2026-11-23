"""Сервисный слой приёма, аудита и конвертации заявок в клиентов."""
import hashlib
from dataclasses import dataclass
from datetime import date

from django.db import transaction
from django.db.models import Q, QuerySet
from django.utils import timezone
from rest_framework.request import Request

from src.admissions.models import (
    ApplicationConsentAudit,
    ApplicationStatus,
    GroupApplication,
    GroupApplicationAudit,
    GuestApplicant,
    GuestChild,
    SubmissionChannel,
)
from src.dictionaries.models import Language, Level, RelationType
from src.education.models import StudyGroup
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    ConsentActionType,
    ConsentSignMethod,
    EmployeeProfile,
)
from src.users.services import PersonInput, create_client_without_password, normalize_phone


class ApplicationServiceError(Exception):
    """Базовое исключение сервиса заявок."""


class InvalidStatusTransitionError(ApplicationServiceError):
    """Выбрасывается при недопустимом переходе статуса заявки."""


@dataclass(frozen=True, slots=True)
class GuestChildInput:
    """Данные ребёнка для гостевой заявки."""

    first_name: str
    last_name: str
    middle_name: str
    birth_date: date
    relation_type: RelationType


def _hash_client_ip(request: Request | None) -> str:
    """
    Возвращает SHA-256 хэш IP-адреса клиента для аудита согласий.

    Args:
        request (Request | None): Входящий HTTP-запрос DRF или None.

    Returns:
        str: Hex-дайджест IP-адреса или пустая строка.
    """
    if request is None:
        return ""
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    raw_ip = forwarded_for.split(",")[0].strip() if forwarded_for else request.META.get("REMOTE_ADDR")
    if not raw_ip:
        return ""
    return hashlib.sha256(raw_ip.encode("utf-8")).hexdigest()


def _extract_user_agent(request: Request | None) -> str:
    """
    Извлекает заголовок User-Agent из запроса.

    Args:
        request (Request | None): Входящий HTTP-запрос DRF или None.

    Returns:
        str: Строка User-Agent или пустая строка.
    """
    if request is None:
        return ""
    return str(request.META.get("HTTP_USER_AGENT", ""))


def submit_guest_application(
    *,
    applicant: PersonInput,
    target_language: Language | None = None,
    target_level: Level | None = None,
    target_group: StudyGroup | None = None,
    client_description: str = "",
    child: GuestChildInput | None = None,
    sign_method: str = ConsentSignMethod.CHECKBOX,
    document_version: str = "1.0",
    request: Request | None = None,
) -> GroupApplication:
    """
    Создаёт гостевую заявку с сайта (`website`), запись ребёнка (если указан) и аудит согласия.

    Args:
        applicant (PersonInput): Персональные данные гостевого заявителя.
        target_language (Language): Выбранный язык обучения.
        target_level (Level | None): Желаемый уровень владения языком.
        target_group (StudyGroup | None): Целевая учебная группа (если выбрана).
        client_description (str): Комментарий заявителя.
        child (GuestChildInput | None): Данные ребёнка, если заявка подаётся на ребёнка.
        sign_method (str): Способ подтверждения согласия на обработку ПДн.
        document_version (str): Версия документа согласия.
        request (Request | None): HTTP-запрос для фиксации хэша IP и User-Agent.

    Returns:
        GroupApplication: Созданная заявка в статусе `new`.
    """
    normalized_phone = normalize_phone(applicant.phone) or ""
    normalized_email = applicant.email.strip().lower() if applicant.email else ""
    now = timezone.now()

    with transaction.atomic():
        guest = GuestApplicant.objects.create(
            first_name=applicant.first_name.strip(),
            last_name=applicant.last_name.strip(),
            middle_name=applicant.middle_name.strip(),
            birth_date=applicant.birth_date,
            phone=normalized_phone,
            email=normalized_email,
        )

        guest_child = None
        if child is not None:
            guest_child = GuestChild.objects.create(
                guest_applicant=guest,
                first_name=child.first_name.strip(),
                last_name=child.last_name.strip(),
                middle_name=child.middle_name.strip(),
                birth_date=child.birth_date,
                relation_type=child.relation_type,
            )

        ApplicationConsentAudit.objects.create(
            guest_applicant=guest,
            action_type=ConsentActionType.GRANTED,
            performed_at=now,
            sign_method=sign_method,
            sign_identifier=normalized_phone or normalized_email,
            hash_ip=_hash_client_ip(request),
            user_agent=_extract_user_agent(request),
            document_version=document_version,
        )

        application = GroupApplication.objects.create(
            guest_applicant=guest,
            target_guest_child=guest_child,
            submission_channel=SubmissionChannel.WEBSITE,
            target_language=target_language,
            target_level=target_level,
            target_group=target_group,
            client_description=client_description.strip(),
            current_status=ApplicationStatus.NEW,
        )

        GroupApplicationAudit.objects.create(
            application=application,
            previous_status=None,
            new_status=ApplicationStatus.NEW,
            description="Публичная заявка принята.",
        )

    return application


def submit_internal_application(
    *,
    client_applicant: ClientProfile,
    target_language: Language,
    submission_channel: str,
    target_client_child: ClientProfile | None = None,
    created_employee: EmployeeProfile | None = None,
    target_level: Level | None = None,
    target_group: StudyGroup | None = None,
    client_description: str = "",
) -> GroupApplication:
    """
    Создаёт заявку от имени существующего клиента (из ЛК или CRM).

    Args:
        client_applicant (ClientProfile): Профиль клиента-заявителя.
        target_language (Language): Выбранный язык обучения.
        submission_channel (str): Канал подачи (`cabinet` или `crm`).
        target_client_child (ClientProfile | None): Профиль ребёнка, если заявка на него.
        created_employee (EmployeeProfile | None): Сотрудник CRM, оформивший заявку.
        target_level (Level | None): Желаемый уровень владения языком.
        target_group (StudyGroup | None): Целевая учебная группа.
        client_description (str): Комментарий к заявке.

    Returns:
        GroupApplication: Созданная заявка в статусе `new`.
    """
    with transaction.atomic():
        application = GroupApplication.objects.create(
            client_applicant=client_applicant,
            target_client_child=target_client_child,
            submission_channel=submission_channel,
            created_employee=created_employee,
            target_language=target_language,
            target_level=target_level,
            target_group=target_group,
            client_description=client_description.strip(),
            current_status=ApplicationStatus.NEW,
        )
        GroupApplicationAudit.objects.create(
            application=application,
            previous_status=None,
            new_status=ApplicationStatus.NEW,
            changed_employee=created_employee,
            description="Заявка создана в системе.",
        )
    return application


def transition_application_status(
    *,
    application_id: int,
    new_status: str,
    changed_employee: EmployeeProfile | None = None,
    rejection_reason: str = "",
    description: str = "",
) -> GroupApplication:
    """
    Изменяет статус заявки, фиксирует аудит и при `approved` конвертирует гостя в клиента.

    При одобрении гостевой заявки создаёт `User` без пароля (`set_unusable_password()`),
    `ClientProfile`, а при наличии `target_guest_child` ищет/создаёт родителя по
    уникальному телефону и связывает его с ребёнком через `ClientRelationship`.

    Args:
        application_id (int): Идентификатор заявки.
        new_status (str): Новый статус из `ApplicationStatus`.
        changed_employee (EmployeeProfile | None): Сотрудник, изменивший статус.
        rejection_reason (str): Причина отказа (для статуса `rejected`).
        description (str): Комментарий к изменению статуса.

    Returns:
        GroupApplication: Обновлённая заявка.

    Raises:
        InvalidStatusTransitionError: Если заявка не найдена, уже финализирована
            или не указана причина отказа для `rejected`.
    """
    with transaction.atomic():
        application = (
            GroupApplication.objects.select_for_update()
            .select_related(
                "guest_applicant",
                "target_guest_child__relation_type",
                "client_applicant",
                "target_client_child",
            )
            .filter(pk=application_id)
            .first()
        )
        if application is None:
            raise InvalidStatusTransitionError("Заявка не найдена.")

        if application.current_status in (
            ApplicationStatus.APPROVED,
            ApplicationStatus.REJECTED,
            ApplicationStatus.CANCELED,
        ):
            raise InvalidStatusTransitionError("Заявка уже находится в финальном статусе.")

        if new_status == ApplicationStatus.REJECTED and not rejection_reason.strip():
            raise InvalidStatusTransitionError("Для отклонения заявки укажите причину.")

        previous_status = application.current_status
        application.current_status = new_status
        if new_status == ApplicationStatus.REJECTED:
            application.rejection_reason = rejection_reason.strip()

        if new_status == ApplicationStatus.APPROVED and application.converted_client is None:
            if application.target_client_child is not None:
                application.converted_client = application.target_client_child
            elif application.client_applicant is not None:
                application.converted_client = application.client_applicant
            elif application.guest_applicant is not None:
                guest = application.guest_applicant
                parent_input = PersonInput(
                    first_name=guest.first_name,
                    last_name=guest.last_name,
                    middle_name=guest.middle_name,
                    birth_date=guest.birth_date,
                    phone=guest.phone,
                    email=guest.email or None,
                )
                if application.target_guest_child is not None:
                    g_child = application.target_guest_child
                    child_input = PersonInput(
                        first_name=g_child.first_name,
                        last_name=g_child.last_name,
                        middle_name=g_child.middle_name,
                        birth_date=g_child.birth_date,
                    )
                    converted, _ = create_client_without_password(
                        client_data=child_input,
                        parent_data=parent_input,
                        relation_type=g_child.relation_type,
                        reuse_existing_parent=True,
                        lifecycle_status=ClientLifecycleStatus.LEAD,
                    )
                else:
                    converted, _ = create_client_without_password(
                        client_data=parent_input,
                        reuse_existing_adult=True,
                        lifecycle_status=ClientLifecycleStatus.LEAD,
                    )
                application.converted_client = converted

        application.save(
            update_fields=["current_status", "rejection_reason", "converted_client"]
        )

        GroupApplicationAudit.objects.create(
            application=application,
            previous_status=previous_status,
            new_status=new_status,
            rejection_reason=rejection_reason.strip(),
            description=description.strip() or f"Статус изменён на {new_status}.",
            changed_employee=changed_employee,
        )

    return application


def update_application_details(
    *,
    application: GroupApplication,
    validated_data: dict,
    changed_employee: EmployeeProfile | None = None,
) -> GroupApplication:
    """
    Обновляет поля заявки (группу, язык, уровень, комментарий) и пишет запись аудита.

    Args:
        application (GroupApplication): Редактируемая заявка.
        validated_data (dict): Провалидированные изменяемые поля.
        changed_employee (EmployeeProfile | None): Сотрудник, внесший изменения.

    Returns:
        GroupApplication: Обновлённая заявка.
    """
    field_mapping = {
        "target_group_id": "target_group",
        "target_language_id": "target_language",
        "target_level_id": "target_level",
        "client_description": "client_description",
    }
    changed_fields: list[str] = []
    with transaction.atomic():
        for src_key, attr_name in field_mapping.items():
            if src_key in validated_data:
                setattr(application, attr_name, validated_data[src_key])
                changed_fields.append(attr_name)

        if changed_fields:
            application.save(update_fields=changed_fields)
            GroupApplicationAudit.objects.create(
                application=application,
                previous_status=application.current_status,
                new_status=application.current_status,
                description=f"Обновлены поля заявки: {', '.join(changed_fields)}.",
                changed_employee=changed_employee,
            )

    return application


def get_related_applications(application: GroupApplication) -> QuerySet[GroupApplication]:
    """
    Возвращает связанные заявки по совпадению телефона или email заявителя.

    Args:
        application (GroupApplication): Исходная заявка.

    Returns:
        QuerySet[GroupApplication]: Связанные заявки (исключая текущую).
    """
    phones: set[str] = set()
    emails: set[str] = set()

    if application.guest_applicant is not None:
        if application.guest_applicant.phone:
            phones.add(application.guest_applicant.phone)
        if application.guest_applicant.email:
            emails.add(application.guest_applicant.email.lower())

    if application.client_applicant is not None:
        u = application.client_applicant.user
        if u.primary_phone:
            phones.add(u.primary_phone)
        if u.email:
            emails.add(u.email.lower())

    if not phones and not emails:
        return GroupApplication.objects.none()

    contact_filter = Q()
    for phone in phones:
        contact_filter |= Q(guest_applicant__phone=phone) | Q(
            client_applicant__user__primary_phone=phone
        )
    for email in emails:
        contact_filter |= Q(guest_applicant__email__iexact=email) | Q(
            client_applicant__user__email__iexact=email
        )

    return (
        GroupApplication.objects.filter(contact_filter)
        .exclude(pk=application.pk)
        .select_related("guest_applicant", "target_guest_child", "target_group")
        .order_by("-submitted_at")
    )
