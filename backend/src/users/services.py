"""Сервисный слой для создания клиентов без пароля и управления родственными связями."""
import re
from dataclasses import dataclass
from datetime import date, datetime

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.request import Request

from src.core.request_metadata import hash_request_ip
from src.dictionaries.models import ContactType, RelationType
from src.users.models import (
    ClientContract,
    ClientLifecycleStatus,
    ClientProfile,
    ClientRelationship,
    ConsentActionType,
    ConsentSignMethod,
    ContractConsentAudit,
    ContractStatus,
    ContractType,
    LegalDocumentVersion,
    PersonContact,
    User,
)
from src.users.pdn_revocation_services import (
    apply_pdn_matrix_cleanup,
    build_consent_audit_meta,
    collect_cascade_contract_types,
)


class ClientServiceError(Exception):
    """Базовое исключение сервиса клиентов."""


class DuplicateClientError(ClientServiceError):
    """Выбрасывается при попытке создать дубликат пользователя по телефону или email."""


MIN_STUDENT_AGE = 12
ADULT_AGE = 18


def calculate_age(birth_date: date | None) -> int | None:
    """
    Вычисляет возраст в полных годах по дате рождения.

    Args:
        birth_date (date | None): Дата рождения или None.

    Returns:
        int | None: Возраст в годах или None.
    """
    if birth_date is None:
        return None
    today = date.today()
    return today.year - birth_date.year - (
        (today.month, today.day) < (birth_date.month, birth_date.day)
    )


def validate_student_age(birth_date: date | None, *, has_parent: bool) -> None:
    """
    Проверяет возрастные ограничения: регистрация с 12 лет, до 18 лет — только с родителем.

    Args:
        birth_date (date | None): Дата рождения ученика.
        has_parent (bool): Признак наличия родителя / законного представителя.

    Raises:
        ClientServiceError: При нарушении минимального возраста или отсутствии родителя у 12–17.
    """
    if birth_date is None:
        raise ClientServiceError("Укажите дату рождения клиента.")
    age = calculate_age(birth_date)
    assert age is not None
    if age < MIN_STUDENT_AGE:
        raise ClientServiceError("Регистрация учеников возможна только с 12 лет.")
    if age < ADULT_AGE and not has_parent:
        raise ClientServiceError(
            "Несовершеннолетних (до 18 лет) нельзя регистрировать без родителя."
        )


@dataclass(frozen=True, slots=True)
class PersonInput:
    """Входные персональные данные для создания или поиска физического лица."""

    first_name: str
    last_name: str
    middle_name: str = ""
    birth_date: date | None = None
    phone: str | None = None
    email: str | None = None


def normalize_phone(raw_phone: str | None) -> str | None:
    """
    Нормализует номер телефона к единому формату для уникального поиска.

    Args:
        raw_phone (str | None): Исходная строка с номером телефона или None.

    Returns:
        str | None: Нормализованный номер (например, `+79991234567`) или None.
    """
    if not raw_phone:
        return None
    digits = re.sub(r"\D", "", raw_phone)
    if not digits:
        return None
    if len(digits) == 11 and digits.startswith("8"):
        digits = f"7{digits[1:]}"
    elif len(digits) == 10:
        digits = f"7{digits}"
    return f"+{digits}"


def _attach_person_contacts(user: User, phone: str | None, email: str | None) -> None:
    """
    Добавляет записи в `person_contacts`, если соответствующие типы есть в словаре.

    Args:
        user (User): Пользователь, которому добавляются контакты.
        phone (str | None): Нормализованный номер телефона или None.
        email (str | None): Нормализованный email или None.
    """
    if phone:
        phone_type = ContactType.objects.filter(name__iexact="phone", is_active=True).first()
        if phone_type is not None:
            PersonContact.objects.get_or_create(
                person=user,
                contact_type=phone_type,
                value=phone,
                defaults={"is_preferred": True, "is_verified": False},
            )
    if email:
        email_type = ContactType.objects.filter(name__iexact="email", is_active=True).first()
        if email_type is not None:
            PersonContact.objects.get_or_create(
                person=user,
                contact_type=email_type,
                value=email,
                defaults={"is_preferred": not bool(phone), "is_verified": False},
            )


def _get_or_create_adult_client(
    data: PersonInput,
    *,
    reuse_existing: bool,
    lifecycle_status: str,
) -> ClientProfile:
    """
    Находит по уникальному телефону или создаёт взрослого пользователя без пароля и профиль.

    Args:
        data (PersonInput): Персональные данные взрослого клиента.
        reuse_existing (bool): Возвращать существующего пользователя при совпадении телефона.
        lifecycle_status (str): Начальный статус жизненного цикла клиента.

    Returns:
        ClientProfile: Профиль взрослого клиента.

    Raises:
        DuplicateClientError: Если пользователь с таким телефоном/email уже существует,
            а `reuse_existing=False`.
    """
    normalized_phone = normalize_phone(data.phone)
    normalized_email = data.email.strip().lower() if data.email and data.email.strip() else None

    existing_user = None
    if normalized_phone:
        existing_user = (
            User.objects.select_for_update().filter(primary_phone=normalized_phone).first()
        )
    if existing_user is None and normalized_email:
        existing_user = (
            User.objects.select_for_update().filter(email__iexact=normalized_email).first()
        )

    if existing_user is not None:
        if not reuse_existing:
            raise DuplicateClientError("Пользователь с таким телефоном или email уже существует.")
        profile, _ = ClientProfile.objects.get_or_create(
            user=existing_user,
            defaults={"lifecycle_status": lifecycle_status},
        )
        return profile

    user = User.objects.create_user(
        email=normalized_email,
        password=None,
        first_name=data.first_name.strip(),
        last_name=data.last_name.strip(),
        middle_name=data.middle_name.strip(),
        birth_date=data.birth_date,
        primary_phone=normalized_phone,
        is_active=True,
    )
    _attach_person_contacts(user, normalized_phone, normalized_email)
    return ClientProfile.objects.create(user=user, lifecycle_status=lifecycle_status)


def create_client_without_password(
    *,
    client_data: PersonInput,
    parent_data: PersonInput | None = None,
    relation_type: RelationType | None = None,
    reuse_existing_parent: bool = True,
    reuse_existing_adult: bool = False,
    lifecycle_status: str = ClientLifecycleStatus.ACTIVE,
) -> tuple[ClientProfile, ClientProfile | None]:
    """
    Создаёт клиента в системе без пароля (взрослого или ребёнка с родителем).

    Если передан `parent_data`, ребёнок создаётся только с ФИО и датой рождения
    (без email и телефона), а родитель ищется по уникальному номеру телефона
    (или создаётся без пароля) и связывается через `ClientRelationship`.

    Args:
        client_data (PersonInput): Данные клиента (или ребёнка, если указан `parent_data`).
        parent_data (PersonInput | None): Данные родителя/представителя для ребёнка.
        relation_type (RelationType | None): Тип родственной связи из словаря.
        reuse_existing_parent (bool): Использовать существующего родителя при совпадении телефона.
        reuse_existing_adult (bool): Использовать существующего взрослого при совпадении телефона.
        lifecycle_status (str): Статус жизненного цикла создаваемого клиента.

    Returns:
        tuple[ClientProfile, ClientProfile | None]: Кортеж `(client_profile, parent_profile)`.

    Raises:
        ClientServiceError: Если для ребёнка не указан `relation_type`.
        DuplicateClientError: При конфликте уникальности телефона или email.
    """
    with transaction.atomic():
        if parent_data is None:
            validate_student_age(client_data.birth_date, has_parent=False)
            adult_profile = _get_or_create_adult_client(
                client_data,
                reuse_existing=reuse_existing_adult,
                lifecycle_status=lifecycle_status,
            )
            return adult_profile, None

        validate_student_age(client_data.birth_date, has_parent=True)
        if parent_data.birth_date is not None:
            parent_age = calculate_age(parent_data.birth_date)
            if parent_age is not None and parent_age < ADULT_AGE:
                raise ClientServiceError(
                    "Родитель (законный представитель) должен быть совершеннолетним (18+)."
                )

        if relation_type is None:
            raise ClientServiceError("Для создания ребёнка необходимо указать тип родственной связи.")

        parent_profile = _get_or_create_adult_client(
            parent_data,
            reuse_existing=reuse_existing_parent,
            lifecycle_status=lifecycle_status,
        )

        child_user = User.objects.create_user(
            email=None,
            password=None,
            first_name=client_data.first_name.strip(),
            last_name=client_data.last_name.strip(),
            middle_name=client_data.middle_name.strip(),
            birth_date=client_data.birth_date,
            primary_phone=None,
            is_active=True,
        )
        child_profile = ClientProfile.objects.create(
            user=child_user,
            lifecycle_status=lifecycle_status,
        )
        ClientRelationship.objects.create(
            parent_client=parent_profile,
            child_client=child_profile,
            relation_type=relation_type,
        )
        return child_profile, parent_profile


def update_client_profile(
    client_profile: ClientProfile,
    *,
    validated_data: dict,
) -> ClientProfile:
    """
    Обновляет персональные данные и статус клиента в рамках транзакции.

    Args:
        client_profile (ClientProfile): Редактируемый профиль клиента.
        validated_data (dict): Провалидированные поля пользователя и профиля.

    Returns:
        ClientProfile: Обновлённый профиль клиента.

    Raises:
        ClientServiceError: Если профиль клиента находится в архиве.
        DuplicateClientError: Если указанный email или телефон заняты другим пользователем.
    """
    if client_profile.lifecycle_status == ClientLifecycleStatus.ARCHIVED:
        raise ClientServiceError("Нельзя изменять данные клиента в архиве.")

    user = client_profile.user
    with transaction.atomic():
        if "email" in validated_data:
            raw_email = validated_data["email"]
            normalized_email = raw_email.strip().lower() if raw_email and raw_email.strip() else None
            if (
                normalized_email
                and User.objects.exclude(pk=user.pk).filter(email__iexact=normalized_email).exists()
            ):
                raise DuplicateClientError("Указанный email уже используется другим пользователем.")
            user.email = normalized_email

        if "primary_phone" in validated_data:
            normalized_phone = normalize_phone(validated_data["primary_phone"])
            if (
                normalized_phone
                and User.objects.exclude(pk=user.pk)
                .filter(primary_phone=normalized_phone)
                .exists()
            ):
                raise DuplicateClientError("Указанный телефон уже используется другим пользователем.")
            user.primary_phone = normalized_phone

        for field in ("first_name", "last_name", "middle_name", "birth_date"):
            if field in validated_data:
                val = validated_data[field]
                if field == "birth_date":
                    has_parent = client_profile.parent_relationships.exists()
                    validate_student_age(val, has_parent=has_parent)
                setattr(user, field, val.strip() if isinstance(val, str) else val)

        user.save()

        profile_fields = []
        if "lifecycle_status" in validated_data:
            client_profile.lifecycle_status = validated_data["lifecycle_status"]
            profile_fields.append("lifecycle_status")
        if "notes" in validated_data:
            client_profile.notes = validated_data["notes"]
            profile_fields.append("notes")
        if profile_fields:
            client_profile.save(update_fields=profile_fields)

    return client_profile


CONTRACT_TYPE_PREFIXES: dict[str, str] = {
    ContractType.PDN: "ПДн",
    ContractType.EDUCATION: "ОБр",
    ContractType.MARKETING: "Рекл",
    ContractType.CERTIFICATE_PUBLICATION: "Серт",
}


def is_minor_client(client_profile: ClientProfile) -> bool:
    """Определяет, является ли клиент несовершеннолетним (младше 18 или с представителем).

    Args:
        client_profile (ClientProfile): Профиль клиента.

    Returns:
        bool: True, если клиент несовершеннолетний.
    """
    age = calculate_age(client_profile.user.birth_date)
    if age is not None and age < 18:
        return True
    return client_profile.parent_relationships.exists()


def has_active_consent(client_profile: ClientProfile, contract_type: str) -> bool:
    """Проверяет наличие действующего согласия указанного типа для клиента.

    Args:
        client_profile (ClientProfile): Профиль субъекта ПДн.
        contract_type (str): Тип согласия из `ContractType`.

    Returns:
        bool: True, если есть активная запись согласия без отзыва.
    """
    return ContractConsentAudit.objects.filter(
        contract__subject_client=client_profile,
        contract__contract_type=contract_type,
        action_type=ConsentActionType.GRANTED,
        revoked_at__isnull=True,
    ).exists()


def get_missing_required_consents(client_profile: ClientProfile) -> list[str]:
    """Возвращает список отсутствующих обязательных согласий (152-ФЗ и 63-ФЗ) для допуска к урокам.

    Args:
        client_profile (ClientProfile): Профиль ученика.

    Returns:
        list[str]: Список названий неподписанных обязательных документов.
    """
    missing: list[str] = []
    if not has_active_consent(client_profile, ContractType.PDN):
        missing.append("152-ФЗ (согласие на обработку ПДн)")
    if not has_active_consent(client_profile, ContractType.EDUCATION):
        missing.append("63-ФЗ (договор на обучение / ПЭП)")
    return missing


def sync_client_group_access_by_consents(client_profile: ClientProfile) -> None:
    """Синхронизирует блокировку доступа к активным учебным группам по наличию 63-ФЗ и 152-ФЗ.

    Args:
        client_profile (ClientProfile): Профиль ученика, для которого изменились согласия.
    """
    from src.education.models import (
        GroupMember,
        GroupMembershipAction,
        GroupMembershipAudit,
        StudyGroupLifecycleStatus,
    )

    missing = get_missing_required_consents(client_profile)
    if not missing:
        blocked_members = list(
            GroupMember.objects.filter(
                client=client_profile,
                is_active=True,
                is_access_blocked=True,
            ).select_related("group")
        )
        for member in blocked_members:
            member.is_access_blocked = False
            member.access_blocked_reason = ""
            member.save(update_fields=["is_access_blocked", "access_blocked_reason"])
            GroupMembershipAudit.objects.create(
                group_member=member,
                action_type=GroupMembershipAction.UNBLOCKED,
                to_group=member.group,
                reason="Доступ разблокирован: подписаны 63-ФЗ и 152-ФЗ.",
            )
        return

    reason = f"Не подписаны: {', '.join(missing)}"
    active_members = list(
        GroupMember.objects.filter(
            client=client_profile,
            is_active=True,
            is_access_blocked=False,
            group__lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
        ).select_related("group")
    )
    for member in active_members:
        member.is_access_blocked = True
        member.access_blocked_reason = reason[:255]
        member.save(update_fields=["is_access_blocked", "access_blocked_reason"])
        GroupMembershipAudit.objects.create(
            group_member=member,
            action_type=GroupMembershipAction.BLOCKED,
            to_group=member.group,
            reason=reason,
        )


def can_show_certificate_public_name(client_profile: ClientProfile) -> bool:
    """Проверяет, разрешено ли отображать ФИО при проверке сертификата по QR-коду.

    Требуется одновременное наличие действующего базового согласия на обработку ПДн
    (152-ФЗ) и отдельного согласия на публикацию ФИО в сертификатах.

    Args:
        client_profile (ClientProfile): Профиль владельца сертификата.

    Returns:
        bool: True, если ФИО можно показывать на публичной странице проверки.
    """
    if client_profile.anonymized_at is not None:
        return False
    return has_active_consent(client_profile, ContractType.PDN) and has_active_consent(
        client_profile, ContractType.CERTIFICATE_PUBLICATION
    )


def generate_contract_number(contract_type: str, year: int | None = None) -> str:
    """
    Генерирует следующий порядковый номер договора по маске `<ПРЕФИКС>-<ГОД>/<НОМЕР>`.

    Args:
        contract_type (str): Тип договора из `ContractType`.
        year (int | None): Календарный год (по умолчанию текущий).

    Returns:
        str: Уникальный номер договора вида `ПДн-2026/1`.
    """
    prefix = CONTRACT_TYPE_PREFIXES.get(contract_type, "ДОГ")
    target_year = year or timezone.now().year
    pattern = f"{prefix}-{target_year}/"

    existing_numbers = (
        ClientContract.objects.select_for_update()
        .filter(contract_number__startswith=pattern)
        .values_list("contract_number", flat=True)
    )
    max_seq = 0
    for number in existing_numbers:
        tail = number[len(pattern) :]
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))
    return f"{pattern}{max_seq + 1}"


def resolve_legal_document(
    doc_type: str,
    version: str | None = None,
) -> LegalDocumentVersion | None:
    """
    Возвращает версию юридического документа по типу и опциональной версии.

    Args:
        doc_type (str): Тип документа из `LegalDocumentType`.
        version (str | None): Конкретная строка версии или None для активной.

    Returns:
        LegalDocumentVersion | None: Найденная запись версии документа или None.
    """
    if version:
        doc = LegalDocumentVersion.objects.filter(
            doc_type=doc_type,
            version=version,
        ).first()
        if doc is not None:
            return doc
    return (
        LegalDocumentVersion.objects.filter(doc_type=doc_type, is_active=True)
        .order_by("-effective_from", "-id")
        .first()
    )


def confirm_client_consent(
    client_profile: ClientProfile,
    *,
    contract_type: str = ContractType.PDN,
    subject_client: ClientProfile | None = None,
    sign_method: str = ConsentSignMethod.PAPER,
    document_version: str = "1.0",
    sign_identifier: str = "",
    performed_at: datetime | None = None,
    request: Request | None = None,
) -> ContractConsentAudit:
    """
    Фиксирует подтверждение согласия или подписание договора (152-ФЗ / 63-ФЗ).

    Args:
        client_profile (ClientProfile): Клиент-подписант (взрослый или представитель).
        contract_type (str): Тип документа (`pdn`, `education`, `marketing`).
        subject_client (ClientProfile | None): Субъект договора (по умолчанию `client_profile`).
        sign_method (str): Способ подписания (`checkbox`, `sms_code`, `paper`).
        document_version (str): Версия документа согласия.
        sign_identifier (str): Идентификатор подписанта (по умолчанию телефон или email).
        performed_at (datetime | None): Дата и время подписания (по умолчанию текущее время).
        request (Request | None): HTTP-запрос для фиксации хэша IP и User-Agent.

    Returns:
        ContractConsentAudit: Созданная запись аудита согласия.
    """
    effective_dt = performed_at or timezone.now()
    target_subject = subject_client or client_profile
    if contract_type == ContractType.CERTIFICATE_PUBLICATION:
        if not has_active_consent(target_subject, ContractType.PDN):
            raise ValidationError(
                {"detail": "Сначала необходимо оформить базовое согласие на обработку ПДн (152-ФЗ)."}
            )
        if is_minor_client(target_subject):
            if client_profile.id == target_subject.id:
                raise ValidationError(
                    {
                        "detail": (
                            "Для несовершеннолетнего согласие на публикацию ФИО "
                            "может подписать только законный представитель."
                        )
                    }
                )
            if not ClientRelationship.objects.filter(
                parent_client=client_profile,
                child_client=target_subject,
            ).exists():
                raise ValidationError(
                    {"detail": "Подписант не является законным представителем ученика."}
                )
        elif client_profile.id != target_subject.id:
            raise ValidationError(
                {"detail": "Совершеннолетний клиент подписывает согласие самостоятельно."}
            )
    with transaction.atomic():
        contract = (
            ClientContract.objects.filter(
                client=client_profile,
                subject_client=target_subject,
                contract_type=contract_type,
                status=ContractStatus.ACTIVE,
            )
            .order_by("-id")
            .first()
        )
        if contract is None:
            contract = ClientContract.objects.create(
                client=client_profile,
                subject_client=target_subject,
                contract_number=generate_contract_number(contract_type, year=effective_dt.year),
                contract_type=contract_type,
                status=ContractStatus.ACTIVE,
                valid_from=effective_dt,
            )

        document = resolve_legal_document(contract_type, document_version)
        resolved_version = document.version if document is not None else document_version
        resolved_identifier = (
            sign_identifier.strip()
            or client_profile.user.primary_phone
            or client_profile.user.email
            or f"client#{client_profile.pk}"
        )
        user_agent = str(request.META.get("HTTP_USER_AGENT", "")) if request else ""
        audit = ContractConsentAudit.objects.create(
            contract=contract,
            document=document,
            action_type=ConsentActionType.GRANTED,
            performed_at=effective_dt,
            sign_method=sign_method,
            sign_identifier=resolved_identifier,
            hash_ip=hash_request_ip(request),
            user_agent=user_agent,
            document_version=resolved_version,
        )
        sync_client_group_access_by_consents(target_subject)
        return audit


def confirm_client_pdn(
    client_profile: ClientProfile,
    *,
    sign_method: str = ConsentSignMethod.PAPER,
    document_version: str = "1.0",
    sign_identifier: str = "",
    request: Request | None = None,
) -> ContractConsentAudit:
    """
    Фиксирует подтверждение согласия на обработку ПДн (152-ФЗ / 63-ФЗ) для клиента.

    Args:
        client_profile (ClientProfile): Профиль клиента, для которого подтверждается ПДн.
        sign_method (str): Способ подписания согласия (`checkbox`, `sms_code`, `paper`).
        document_version (str): Версия документа согласия.
        sign_identifier (str): Идентификатор подписанта (по умолчанию телефон или email).
        request (Request | None): HTTP-запрос для фиксации хэша IP и User-Agent.

    Returns:
        ContractConsentAudit: Созданная запись аудита согласия.
    """
    return confirm_client_consent(
        client_profile,
        contract_type=ContractType.PDN,
        sign_method=sign_method,
        document_version=document_version,
        sign_identifier=sign_identifier,
        request=request,
    )


def revoke_client_consent(
    client_profile: ClientProfile,
    *,
    contract_type: str = ContractType.PDN,
    subject_client: ClientProfile | None = None,
    sign_method: str = ConsentSignMethod.PAPER,
    sign_identifier: str = "",
    request: Request | None = None,
) -> list[ContractConsentAudit]:
    """
    Отзывает активные согласия клиента по указанному типу договора (152-ФЗ).

    При отзыве `pdn` каскадно отзывает `marketing` и `certificate_publication`,
    затем применяет матрицу правовых оснований (частичная очистка или полная анонимизация).

    Args:
        client_profile (ClientProfile): Клиент-инициатор отзыва.
        contract_type (str): Тип документа (`pdn`, `marketing`, `education`).
        subject_client (ClientProfile | None): Субъект согласия (по умолчанию `client_profile`).
        sign_method (str): Способ фиксации отзыва.
        sign_identifier (str): Идентификатор подписанта.
        request (Request | None): HTTP-запрос для фиксации хэша IP и User-Agent.

    Returns:
        list[ContractConsentAudit]: Созданные записи аудита об отзыве.
    """
    now = timezone.now()
    target_subject = subject_client or client_profile
    revoked_records: list[ContractConsentAudit] = []
    types_to_revoke = collect_cascade_contract_types(contract_type)

    with transaction.atomic():
        # Блокируем профиль субъекта для защиты от гонок при конкурентном отзыве.
        ClientProfile.objects.select_for_update().get(pk=target_subject.pk)
        active_audits = list(
            ContractConsentAudit.objects.select_related("contract", "document")
            .filter(
                contract__subject_client=target_subject,
                contract__contract_type__in=types_to_revoke,
                action_type=ConsentActionType.GRANTED,
                revoked_at__isnull=True,
            )
            .order_by("-performed_at", "-id")
        )
        active_contracts = ClientContract.objects.filter(
            subject_client=target_subject,
            contract_type__in=types_to_revoke,
            status=ContractStatus.ACTIVE,
        )
        if not active_audits and not active_contracts.exists():
            apply_pdn_matrix_cleanup(target_subject)
            return []

        audit_meta = build_consent_audit_meta(client_profile, sign_identifier, request)
        hashed_ip = hash_request_ip(request)

        touched_contract_ids: set[int] = set(active_contracts.values_list("id", flat=True))
        for audit in active_audits:
            audit.revoked_at = now
            audit.save(update_fields=["revoked_at"])
            touched_contract_ids.add(audit.contract_id)
            revoked_records.append(
                ContractConsentAudit.objects.create(
                    contract=audit.contract,
                    document=audit.document,
                    action_type=ConsentActionType.REVOKED,
                    performed_at=now,
                    revoked_at=now,
                    sign_method=sign_method,
                    sign_identifier=audit_meta["sign_identifier"],
                    hash_ip=hashed_ip,
                    user_agent=audit_meta["user_agent"],
                    document_version=audit.document_version,
                )
            )

        if touched_contract_ids:
            ClientContract.objects.filter(pk__in=touched_contract_ids).update(
                status=ContractStatus.TERMINATED,
                valid_to=now,
            )

        sync_client_group_access_by_consents(target_subject)
        apply_pdn_matrix_cleanup(target_subject)

    return revoked_records


def archive_client_profile(client_profile: ClientProfile) -> ClientProfile:
    """
    Переводит профиль клиента в архивный статус.

    Args:
        client_profile (ClientProfile): Архивируемый профиль клиента.

    Returns:
        ClientProfile: Обновлённый профиль со статусом `archived`.
    """
    with transaction.atomic():
        client_profile.lifecycle_status = ClientLifecycleStatus.ARCHIVED
        client_profile.save(update_fields=["lifecycle_status"])
    return client_profile


def archive_and_revoke_client_profile(
    client_profile: ClientProfile,
    *,
    actor_user: User | None = None,
    request: Request | None = None,
) -> ClientProfile:
    """
    Отзывает все активные документы клиента, обезличивает ПДн и архивирует профиль.

    Args:
        client_profile (ClientProfile): Архивируемый профиль клиента.
        actor_user (User | None): Сотрудник CRM, инициировавший архивацию.
        request (Request | None): HTTP-запрос для аудита отзыва согласий.

    Returns:
        ClientProfile: Обновлённый и обезличенный архивный профиль клиента.
    """
    now = timezone.now()
    sign_identifier = f"crm_archive:{actor_user.pk}" if actor_user else "crm_archive:system"
    contract_types = (
        ContractType.EDUCATION,
        ContractType.PDN,
        ContractType.MARKETING,
        ContractType.CERTIFICATE_PUBLICATION,
    )

    with transaction.atomic():
        locked = (
            ClientProfile.objects.select_for_update()
            .select_related("user")
            .get(pk=client_profile.pk)
        )
        for ct in contract_types:
            revoke_client_consent(
                locked,
                contract_type=ct,
                subject_client=locked,
                sign_method=ConsentSignMethod.PAPER,
                sign_identifier=sign_identifier,
                request=request,
            )

        # Закрываем возможные активные договоры без записей аудита, чтобы не осталось оснований.
        ClientContract.objects.filter(
            client=locked,
            status=ContractStatus.ACTIVE,
        ).update(
            status=ContractStatus.TERMINATED,
            valid_to=now,
        )

        sync_client_group_access_by_consents(locked)
        apply_pdn_matrix_cleanup(locked)

        locked.refresh_from_db()
        if locked.lifecycle_status != ClientLifecycleStatus.ARCHIVED:
            locked.lifecycle_status = ClientLifecycleStatus.ARCHIVED
            locked.save(update_fields=["lifecycle_status"])

    return locked


def create_child_for_existing_parent(
    *,
    parent_profile: ClientProfile,
    child_data: PersonInput,
    relation_type: RelationType,
    lifecycle_status: str = ClientLifecycleStatus.ACTIVE,
) -> ClientProfile:
    """
    Создаёт профиль ребёнка без пароля и связывает его с существующим родителем.

    Args:
        parent_profile (ClientProfile): Существующий профиль родителя/представителя.
        child_data (PersonInput): ФИО и дата рождения ребёнка.
        relation_type (RelationType): Тип родственной связи из словаря.
        lifecycle_status (str): Начальный статус жизненного цикла ребёнка.

    Returns:
        ClientProfile: Созданный профиль ребёнка.
    """
    validate_student_age(child_data.birth_date, has_parent=True)
    normalized_phone = normalize_phone(child_data.phone)
    normalized_email = (
        child_data.email.strip().lower()
        if child_data.email and child_data.email.strip()
        else None
    )

    with transaction.atomic():
        if normalized_phone and User.objects.select_for_update().filter(primary_phone=normalized_phone).exists():
            raise DuplicateClientError("Пользователь с таким телефоном или email уже существует.")
        if normalized_email and User.objects.select_for_update().filter(email__iexact=normalized_email).exists():
            raise DuplicateClientError("Пользователь с таким телефоном или email уже существует.")

        child_user = User.objects.create_user(
            email=normalized_email,
            password=None,
            first_name=child_data.first_name.strip(),
            last_name=child_data.last_name.strip(),
            middle_name=child_data.middle_name.strip(),
            birth_date=child_data.birth_date,
            primary_phone=normalized_phone,
            is_active=True,
        )
        child_profile = ClientProfile.objects.create(
            user=child_user,
            lifecycle_status=lifecycle_status,
        )
        ClientRelationship.objects.create(
            parent_client=parent_profile,
            child_client=child_profile,
            relation_type=relation_type,
        )
    return child_profile
