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
    ConsentType,
    GroupApplication,
    GroupApplicationAudit,
    GuestApplicant,
    GuestChild,
    SubmissionChannel,
)
from src.dictionaries.models import Language, Level, RelationType
from src.education.models import GroupMember, StudyGroup
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    ConsentActionType,
    ConsentSignMethod,
    ContractConsentAudit,
    ContractType,
    EmployeeProfile,
    LegalDocumentType,
)
from src.users.services import (
    PersonInput,
    create_client_without_password,
    normalize_phone,
    resolve_legal_document,
)


class ApplicationServiceError(Exception):
    """Базовое исключение сервиса заявок."""


class InvalidStatusTransitionError(ApplicationServiceError):
    """Выбрасывается при недопустимом переходе статуса заявки."""


class ApplicationLockedError(ApplicationServiceError):
    """Выбрасывается при попытке изменить заявку, не взятую текущим сотрудником в работу."""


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
    marketing_consent_accepted: bool = False,
    marketing_document_version: str = "1.0",
    request: Request | None = None,
) -> GroupApplication:
    """
    Создаёт гостевую заявку с сайта, запись ребёнка и аудит согласий.

    Args:
        applicant (PersonInput): Персональные данные гостевого заявителя.
        target_language (Language | None): Выбранный язык обучения.
        target_level (Level | None): Желаемый уровень владения языком.
        target_group (StudyGroup | None): Целевая учебная группа (если выбрана).
        client_description (str): Комментарий заявителя.
        child (GuestChildInput | None): Данные ребёнка, если заявка подаётся на ребёнка.
        sign_method (str): Способ подтверждения согласия на обработку ПДн.
        document_version (str): Версия документа согласия на обработку ПДн.
        marketing_consent_accepted (bool): Принято ли согласие на рассылки.
        marketing_document_version (str): Версия документа маркетингового согласия.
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

        client_ip_hash = _hash_client_ip(request)
        user_agent = _extract_user_agent(request)
        sign_id = normalized_phone or normalized_email

        pdn_doc = resolve_legal_document(LegalDocumentType.GUEST_PDN, document_version)
        ApplicationConsentAudit.objects.create(
            guest_applicant=guest,
            consent_type=ConsentType.PDN,
            document=pdn_doc,
            action_type=ConsentActionType.GRANTED,
            performed_at=now,
            sign_method=sign_method,
            sign_identifier=sign_id,
            hash_ip=client_ip_hash,
            user_agent=user_agent,
            document_version=pdn_doc.version if pdn_doc is not None else document_version,
        )

        if marketing_consent_accepted:
            marketing_doc = resolve_legal_document(
                LegalDocumentType.GUEST_MARKETING,
                marketing_document_version,
            )
            ApplicationConsentAudit.objects.create(
                guest_applicant=guest,
                consent_type=ConsentType.MARKETING,
                document=marketing_doc,
                action_type=ConsentActionType.GRANTED,
                performed_at=now,
                sign_method=sign_method,
                sign_identifier=sign_id,
                hash_ip=client_ip_hash,
                user_agent=user_agent,
                document_version=(
                    marketing_doc.version
                    if marketing_doc is not None
                    else marketing_document_version
                ),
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


def _assert_can_modify_application(application: GroupApplication, actor: object | None) -> None:
    """
    Проверяет, что заявка взята в работу именно текущим пользователем.

    Args:
        application (GroupApplication): Проверяемая заявка.
        actor (object | None): Текущий пользователь (`request.user`).

    Raises:
        ApplicationLockedError: Если заявка не взята в работу или занята другим.
    """
    if actor is None:
        return
    actor_pk = getattr(actor, "pk", None)
    if application.locked_by_id is None:
        raise ApplicationLockedError(
            "Заявка открыта в режиме просмотра. Нажмите «Взять в работу» для редактирования."
        )
    if application.locked_by_id != actor_pk:
        raise ApplicationLockedError("Заявка находится в работе у другого сотрудника.")


def take_application_in_work(
    *,
    application_id: int,
    user: object,
    employee: EmployeeProfile | None = None,
) -> GroupApplication:
    """
    Закрепляет заявку за текущим сотрудником («Взять в работу»).

    Args:
        application_id (int): Идентификатор заявки.
        user (object): Текущий пользователь (`request.user`).
        employee (EmployeeProfile | None): Профиль сотрудника для аудита.

    Returns:
        GroupApplication: Обновлённая заявка с установленным `locked_by`.

    Raises:
        ApplicationServiceError: Если заявка не найдена.
        ApplicationLockedError: Если заявка уже взята в работу другим сотрудником.
    """
    with transaction.atomic():
        application = GroupApplication.objects.select_for_update().filter(pk=application_id).first()
        if application is None:
            raise ApplicationServiceError("Заявка не найдена.")

        user_pk = getattr(user, "pk", None)
        if application.locked_by_id is not None and application.locked_by_id != user_pk:
            raise ApplicationLockedError("Заявка уже взята в работу другим сотрудником.")

        if application.locked_by_id != user_pk:
            previous_status = application.current_status
            application.locked_by = user
            application.locked_at = timezone.now()
            update_fields = ["locked_by", "locked_at"]

            if previous_status in (ApplicationStatus.NEW, ApplicationStatus.ON_HOLD):
                application.current_status = ApplicationStatus.IN_REVIEW
                update_fields.append("current_status")

            application.save(update_fields=update_fields)
            GroupApplicationAudit.objects.create(
                application=application,
                previous_status=previous_status,
                new_status=application.current_status,
                description="Заявка взята в работу.",
                changed_employee=employee,
            )

    return application


def release_application_lock(
    *,
    application_id: int,
    user: object,
    employee: EmployeeProfile | None = None,
) -> GroupApplication:
    """
    Освобождает заявку из работы (только взявшим её сотрудником или администратором).

    Args:
        application_id (int): Идентификатор заявки.
        user (object): Текущий пользователь (`request.user`).
        employee (EmployeeProfile | None): Профиль сотрудника для аудита.

    Returns:
        GroupApplication: Обновлённая заявка со сброшенным `locked_by`.

    Raises:
        ApplicationServiceError: Если заявка не найдена.
        ApplicationLockedError: Если заявку пытается освободить другой менеджер без прав admin.
    """
    with transaction.atomic():
        application = GroupApplication.objects.select_for_update().filter(pk=application_id).first()
        if application is None:
            raise ApplicationServiceError("Заявка не найдена.")

        user_pk = getattr(user, "pk", None)
        is_admin = bool(
            getattr(user, "is_superuser", False)
            or (employee is not None and employee.role == "admin")
        )
        if (
            application.locked_by_id is not None
            and application.locked_by_id != user_pk
            and not is_admin
        ):
            raise ApplicationLockedError("Нельзя снять блокировку другого сотрудника.")

        if application.locked_by_id is not None:
            application.locked_by = None
            application.locked_at = None
            application.save(update_fields=["locked_by", "locked_at"])
            GroupApplicationAudit.objects.create(
                application=application,
                previous_status=application.current_status,
                new_status=application.current_status,
                description="Заявка освобождена из работы.",
                changed_employee=employee,
            )

    return application


def transition_application_status(
    *,
    application_id: int,
    new_status: str,
    changed_employee: EmployeeProfile | None = None,
    actor_user: object | None = None,
    description: str = "",
    release_lock: bool = False,
) -> GroupApplication:
    """
    Изменяет статус заявки и фиксирует запись в `group_application_audits`.

    Статус является только указателем этапа воронки и не создаёт клиента
    автоматически. Передача текущего статуса (`new_status == previous_status`)
    разрешена для добавления заметки в историю аудита. При `release_lock=True`
    менеджер освобождает заявку в общий пул (например, при переводе в `on_hold`).

    Args:
        application_id (int): Идентификатор заявки.
        new_status (str): Новый (или текущий) статус из `ApplicationStatus`.
        changed_employee (EmployeeProfile | None): Сотрудник, изменивший статус.
        actor_user (object | None): Текущий пользователь для проверки блокировки.
        description (str): Комментарий/заметка к изменению статуса (обязателен для `rejected`).
        release_lock (bool): Освободить ли заявку из работы после смены статуса.

    Returns:
        GroupApplication: Обновлённая заявка.

    Raises:
        InvalidStatusTransitionError: Если заявка не найдена, финализирована
            при попытке смены статуса или не указана причина отказа для `rejected`.
    """
    with transaction.atomic():
        application = (
            GroupApplication.objects.select_for_update()
            .filter(pk=application_id)
            .first()
        )
        if application is None:
            raise InvalidStatusTransitionError("Заявка не найдена.")

        _assert_can_modify_application(application, actor_user)

        previous_status = application.current_status
        is_same_status = new_status == previous_status

        if not is_same_status and previous_status in (
            ApplicationStatus.APPROVED,
            ApplicationStatus.REJECTED,
            ApplicationStatus.CANCELED,
        ):
            raise InvalidStatusTransitionError("Заявка уже находится в финальном статусе.")

        if not is_same_status and new_status == ApplicationStatus.REJECTED and not description.strip():
            raise InvalidStatusTransitionError("Для отклонения заявки укажите причину в комментарии.")

        update_fields: list[str] = []
        if not is_same_status:
            application.current_status = new_status
            update_fields.append("current_status")

        if release_lock and application.locked_by_id is not None:
            application.locked_by = None
            application.locked_at = None
            update_fields.extend(["locked_by", "locked_at"])

        if update_fields:
            application.save(update_fields=update_fields)

        status_label = {
            ApplicationStatus.NEW: "Новый",
            ApplicationStatus.IN_REVIEW: "В работе",
            ApplicationStatus.ON_HOLD: "Ожидание",
            ApplicationStatus.APPROVED: "Одобрен",
            ApplicationStatus.REJECTED: "Отказ",
            ApplicationStatus.CANCELED: "Отменён",
        }.get(new_status, new_status)

        GroupApplicationAudit.objects.create(
            application=application,
            previous_status=previous_status,
            new_status=new_status,
            description=description.strip()
            or ("Добавлена заметка." if is_same_status else f"Статус изменён на «{status_label}»."),
            changed_employee=changed_employee,
        )

    return application


def add_application_note(
    *,
    application_id: int,
    description: str,
    changed_employee: EmployeeProfile | None = None,
    actor_user: object | None = None,
) -> GroupApplicationAudit:
    """
    Добавляет текстовую заметку в аудит заявки без изменения её статуса.

    Args:
        application_id (int): Идентификатор заявки.
        description (str): Текст заметки администратора.
        changed_employee (EmployeeProfile | None): Сотрудник, добавивший заметку.
        actor_user (object | None): Текущий пользователь для проверки блокировки.

    Returns:
        GroupApplicationAudit: Созданная запись аудита.

    Raises:
        InvalidStatusTransitionError: Если заявка не найдена.
    """
    with transaction.atomic():
        application = GroupApplication.objects.select_for_update().filter(pk=application_id).first()
        if application is None:
            raise InvalidStatusTransitionError("Заявка не найдена.")
        _assert_can_modify_application(application, actor_user)
        return GroupApplicationAudit.objects.create(
            application=application,
            previous_status=application.current_status,
            new_status=application.current_status,
            description=description.strip(),
            changed_employee=changed_employee,
        )


def create_client_from_application(
    *,
    application_id: int,
    client_data: PersonInput,
    parent_data: PersonInput | None = None,
    relation_type: RelationType | None = None,
    changed_employee: EmployeeProfile | None = None,
    actor_user: object | None = None,
) -> tuple[GroupApplication, ClientProfile, ClientProfile | None]:
    """
    Создаёт профиль клиента (взрослого или ребёнка) по заявке и привязывает к ней.

    Args:
        application_id (int): Идентификатор заявки.
        client_data (PersonInput): Уточнённые данные клиента (или ребёнка).
        parent_data (PersonInput | None): Данные родителя, если клиент — ребёнок.
        relation_type (RelationType | None): Тип родственной связи для ребёнка.
        changed_employee (EmployeeProfile | None): Сотрудник CRM.
        actor_user (object | None): Текущий пользователь для проверки блокировки.

    Returns:
        tuple[GroupApplication, ClientProfile, ClientProfile | None]: Заявка, клиент и родитель.

    Raises:
        ApplicationServiceError: Если заявка не найдена.
    """
    with transaction.atomic():
        application = GroupApplication.objects.select_for_update().filter(pk=application_id).first()
        if application is None:
            raise ApplicationServiceError("Заявка не найдена.")
        _assert_can_modify_application(application, actor_user)

        client_profile, parent_profile = create_client_without_password(
            client_data=client_data,
            parent_data=parent_data,
            relation_type=relation_type,
            reuse_existing_parent=True,
            reuse_existing_adult=True,
            lifecycle_status=ClientLifecycleStatus.LEAD,
        )

        if parent_profile is not None:
            application.client_applicant = parent_profile
            application.target_client_child = client_profile
        else:
            application.client_applicant = client_profile
        application.converted_client = client_profile
        application.save(
            update_fields=["client_applicant", "target_client_child", "converted_client"]
        )

        GroupApplicationAudit.objects.create(
            application=application,
            previous_status=application.current_status,
            new_status=application.current_status,
            description=f"Создан и привязан профиль клиента #{client_profile.pk}.",
            changed_employee=changed_employee,
        )

    return application, client_profile, parent_profile


def enroll_application_client(
    *,
    application_id: int,
    group: StudyGroup | None = None,
    client_profile: ClientProfile | None = None,
    changed_employee: EmployeeProfile | None = None,
    actor_user: object | None = None,
) -> tuple[GroupMember, bool]:
    """
    Зачисляет клиента по заявке в учебную группу (`group_members`) и проверяет ПДн.

    Допуск к занятиям по 152-ФЗ (`has_pdn_consent`) определяется по наличию
    активного согласия в `contract_consent_audits`.

    Args:
        application_id (int): Идентификатор заявки.
        group (StudyGroup | None): Целевая группа (если не передана — из заявки).
        client_profile (ClientProfile | None): Зачисляемый клиент (если не передан — из заявки).
        changed_employee (EmployeeProfile | None): Сотрудник CRM.
        actor_user (object | None): Текущий пользователь для проверки блокировки.

    Returns:
        tuple[GroupMember, bool]: Созданная запись участника группы и флаг `has_pdn_consent`.

    Raises:
        ApplicationServiceError: Если заявка не найдена, нет клиента/группы или нет мест.
    """
    with transaction.atomic():
        application = (
            GroupApplication.objects.select_for_update()
            .select_related("target_group", "converted_client", "target_client_child", "client_applicant")
            .filter(pk=application_id)
            .first()
        )
        if application is None:
            raise ApplicationServiceError("Заявка не найдена.")
        _assert_can_modify_application(application, actor_user)

        target_group = group or application.target_group
        if target_group is None:
            raise ApplicationServiceError("Не выбрана учебная группа для зачисления.")

        target_client = (
            client_profile
            or application.converted_client
            or application.target_client_child
            or application.client_applicant
        )
        if target_client is None:
            raise ApplicationServiceError("Сначала создайте или привяжите профиль клиента.")

        existing_member = GroupMember.objects.filter(
            client=target_client,
            group=target_group,
        ).first()
        if existing_member is None:
            active_count = GroupMember.objects.filter(group=target_group, is_active=True).count()
            if active_count >= target_group.capacity:
                raise ApplicationServiceError("В выбранной группе нет свободных мест.")
            member = GroupMember.objects.create(
                client=target_client,
                group=target_group,
                application=application,
                is_active=True,
            )
        else:
            member = existing_member
            if not member.is_active:
                member.is_active = True
                member.application = application
                member.save(update_fields=["is_active", "application"])

        if application.target_group_id != target_group.pk:
            application.target_group = target_group
            application.save(update_fields=["target_group"])

        GroupApplicationAudit.objects.create(
            application=application,
            previous_status=application.current_status,
            new_status=application.current_status,
            description=f"Клиент #{target_client.pk} зачислен в группу «{target_group.name}».",
            changed_employee=changed_employee,
        )

        has_pdn_consent = ContractConsentAudit.objects.filter(
            contract__subject_client=target_client,
            contract__contract_type=ContractType.PDN,
            action_type=ConsentActionType.GRANTED,
            revoked_at__isnull=True,
        ).exists()

    return member, has_pdn_consent


def duplicate_application(
    *,
    application_id: int,
    created_employee: EmployeeProfile | None = None,
) -> GroupApplication:
    """
    Создаёт дубликат заявки в статусе `new` без копирования истории аудита.

    Args:
        application_id (int): Идентификатор исходной заявки.
        created_employee (EmployeeProfile | None): Сотрудник CRM, создающий дубликат.

    Returns:
        GroupApplication: Новая заявка со статусом `new`.

    Raises:
        ApplicationServiceError: Если исходная заявка не найдена.
    """
    with transaction.atomic():
        source = GroupApplication.objects.filter(pk=application_id).first()
        if source is None:
            raise ApplicationServiceError("Исходная заявка не найдена.")

        copy_app = GroupApplication.objects.create(
            guest_applicant=source.guest_applicant,
            client_applicant=source.client_applicant,
            target_guest_child=source.target_guest_child,
            target_client_child=source.target_client_child,
            converted_client=source.converted_client,
            submission_channel=source.submission_channel,
            created_employee=created_employee,
            target_language=source.target_language,
            target_level=source.target_level,
            client_description=source.client_description,
            target_group=source.target_group,
            current_status=ApplicationStatus.NEW,
        )
        GroupApplicationAudit.objects.create(
            application=copy_app,
            previous_status=None,
            new_status=ApplicationStatus.NEW,
            description=f"Создан дубликат заявки #{source.pk}.",
            changed_employee=created_employee,
        )
    return copy_app


def update_application_details(
    *,
    application: GroupApplication,
    validated_data: dict,
    changed_employee: EmployeeProfile | None = None,
    actor_user: object | None = None,
) -> GroupApplication:
    """
    Обновляет поля заявки (группу, язык, уровень, комментарий) и пишет запись аудита.

    Args:
        application (GroupApplication): Редактируемая заявка.
        validated_data (dict): Провалидированные изменяемые поля.
        changed_employee (EmployeeProfile | None): Сотрудник, внесший изменения.
        actor_user (object | None): Текущий пользователь для проверки блокировки.

    Returns:
        GroupApplication: Обновлённая заявка.
    """
    field_mapping = {
        "target_group_id": "target_group",
        "target_language_id": "target_language",
        "target_level_id": "target_level",
        "client_description": "client_description",
        "client_applicant_id": "client_applicant",
        "target_client_child_id": "target_client_child",
        "converted_client_id": "converted_client",
    }
    changed_fields: list[str] = []
    with transaction.atomic():
        locked_app = (
            GroupApplication.objects.select_for_update().filter(pk=application.pk).first()
        )
        if locked_app is None:
            raise ApplicationServiceError("Заявка не найдена.")
        _assert_can_modify_application(locked_app, actor_user)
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
        .select_related(
            "guest_applicant",
            "target_guest_child",
            "target_group",
            "client_applicant__user",
        )
        .order_by("-submitted_at")
    )
