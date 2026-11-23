"""Сервисный слой для создания клиентов без пароля и управления родственными связями."""
import re
from dataclasses import dataclass
from datetime import date

from django.db import transaction

from src.dictionaries.models import ContactType, RelationType
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    ClientRelationship,
    PersonContact,
    User,
)


class ClientServiceError(Exception):
    """Базовое исключение сервиса клиентов."""


class DuplicateClientError(ClientServiceError):
    """Выбрасывается при попытке создать дубликат пользователя по телефону или email."""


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
            adult_profile = _get_or_create_adult_client(
                client_data,
                reuse_existing=reuse_existing_adult,
                lifecycle_status=lifecycle_status,
            )
            return adult_profile, None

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
