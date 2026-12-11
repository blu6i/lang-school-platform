"""Сервисный слой регистрации, управления и приглашения внутренних сотрудников CRM."""
import hashlib
import secrets
from datetime import date, timedelta

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.authn.models import RevocationReason
from src.authn.services import revoke_all_for_user
from src.users.models import (
    EmployeeInviteToken,
    EmployeeProfile,
    EmployeeRole,
    TeacherQualification,
    User,
)
from src.users.services import _attach_person_contacts, normalize_phone
from src.users.teacher_services import (
    DuplicateTeacherError,
    QualificationInput,
    _ensure_unique_contacts,
    validate_teacher_birth_date,
)

INVITE_TTL_HOURS = 48


class StaffServiceError(Exception):
    """Базовое исключение сервиса управления сотрудниками CRM."""


class DuplicateStaffError(StaffServiceError):
    """Выбрасывается при совпадении телефона или email с существующим пользователем."""


class InviteTokenError(StaffServiceError):
    """Выбрасывается при невалидном, использованном или просроченном токене приглашения."""


def _hash_invite_token(raw_token: str) -> str:
    """Вычисляет SHA-256 хеш от сырого токена приглашения.

    Args:
        raw_token (str): Исходный токен из ссылки-приглашения.

    Returns:
        str: Шестнадцатеричный SHA-256 хеш длиной 64 символа.
    """
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def resolve_employee_account_status(employee: EmployeeProfile) -> str:
    """Определяет статус учётной записи сотрудника для отображения в CRM.

    Args:
        employee (EmployeeProfile): Профиль сотрудника.

    Returns:
        str: Один из статусов: `active`, `pending`, `deactivated`.
    """
    if not employee.is_active or not employee.user.is_active:
        return "deactivated"
    if not employee.user.has_usable_password():
        return "pending"
    return "active"


def send_staff_invite_email(employee: EmployeeProfile, raw_token: str) -> None:
    """Отправляет на email сотрудника ссылку-приглашение для активации учётной записи CRM.

    Args:
        employee (EmployeeProfile): Профиль приглашённого сотрудника.
        raw_token (str): Одноразовый токен активации.
    """
    recipient = (employee.user.email or "").strip()
    if not recipient:
        return

    crm_domain = getattr(settings, "CRM_DOMAIN", "").strip()
    base_url = f"https://{crm_domain}" if crm_domain else ""
    invite_link = f"{base_url}/crm/activate?token={raw_token}"
    role_label = employee.get_role_display()
    send_mail(
        subject="Приглашение в CRM языковой школы",
        message=(
            f"Здравствуйте, {employee.user.first_name or 'коллега'}!\n\n"
            f"Для вас создана учётная запись в CRM (роль: {role_label}).\n"
            f"Для установки пароля и входа перейдите по одноразовой ссылке "
            f"(действительна {INVITE_TTL_HOURS} часов):\n{invite_link}\n"
        ),
        from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@lang-school.local"),
        recipient_list=[recipient],
        fail_silently=True,
    )


@transaction.atomic
def issue_employee_invite(
    employee: EmployeeProfile,
    *,
    created_by: User | None = None,
) -> tuple[EmployeeInviteToken, str]:
    """Создаёт новый одноразовый токен приглашения и отзывает предыдущие неиспользованные.

    Args:
        employee (EmployeeProfile): Профиль сотрудника, для которого выпускается приглашение.
        created_by (User | None): Пользователь-инициатор (руководитель).

    Returns:
        tuple[EmployeeInviteToken, str]: Созданная запись токена и сырой токен для ссылки.

    Raises:
        ValidationError: Если сотрудник деактивирован или уже активировал аккаунт.
    """
    if not employee.is_active or not employee.user.is_active:
        raise ValidationError(
            {"detail": "Нельзя выпустить приглашение для деактивированного сотрудника."}
        )
    if employee.user.has_usable_password():
        raise ValidationError(
            {"detail": "Учётная запись сотрудника уже активирована."}
        )

    EmployeeInviteToken.objects.filter(employee=employee, used_at__isnull=True).delete()

    raw_token = secrets.token_urlsafe(32)
    invite = EmployeeInviteToken.objects.create(
        employee=employee,
        token_hash=_hash_invite_token(raw_token),
        expires_at=timezone.now() + timedelta(hours=INVITE_TTL_HOURS),
        created_by=created_by,
    )
    send_staff_invite_email(employee, raw_token)
    return invite, raw_token


@transaction.atomic
def create_employee(
    *,
    first_name: str,
    last_name: str,
    middle_name: str = "",
    birth_date: date | None = None,
    phone: str | None = None,
    email: str,
    role: str,
    hire_date: date | None = None,
    qualifications: list[QualificationInput] | None = None,
    created_by: User | None = None,
) -> tuple[EmployeeProfile, str]:
    """Создаёт учётную запись сотрудника без пароля и формирует токен приглашения.

    Args:
        first_name (str): Имя сотрудника.
        last_name (str): Фамилия сотрудника.
        middle_name (str): Отчество сотрудника.
        birth_date (date | None): Дата рождения (обязательна для роли `teacher`).
        phone (str): Контактный номер телефона.
        email (str): Адрес электронной почты для входа в CRM.
        role (str): Назначаемая роль из `EmployeeRole`.
        hire_date (date | None): Дата найма.
        qualifications (list[QualificationInput] | None): Языковые компетенции преподавателя.
        created_by (User | None): Руководитель, создавший сотрудника.

    Returns:
        tuple[EmployeeProfile, str]: Профиль сотрудника и сырой токен приглашения.

    Raises:
        DuplicateStaffError: Если телефон или email уже заняты.
        ValidationError: При некорректной роли или нарушении правил профиля преподавателя.
    """
    if role not in EmployeeRole.values:
        raise ValidationError({"role": "Указана недопустимая роль сотрудника."})
    if role == EmployeeRole.TEACHER:
        raise ValidationError(
            {"role": "Преподавателя необходимо создавать в разделе «Преподаватели»."}
        )

    if role == EmployeeRole.TEACHER:
        validate_teacher_birth_date(birth_date)
        seen_languages: set[int] = set()
        for item in qualifications or []:
            if item.language.id in seen_languages:
                raise ValidationError(
                    {"qualifications": "По одному языку можно указать только один уровень."}
                )
            seen_languages.add(item.language.id)
    elif birth_date is not None and birth_date > date.today():
        raise ValidationError({"birth_date": "Дата рождения не может быть в будущем."})

    normalized_phone = normalize_phone(phone) if phone and phone.strip() else None
    normalized_email = email.strip().lower()
    if not normalized_email:
        raise ValidationError({"email": "Укажите email сотрудника для входа в CRM."})

    try:
        _ensure_unique_contacts(phone=normalized_phone, email=normalized_email)
    except DuplicateTeacherError as exc:
        raise DuplicateStaffError(str(exc)) from exc

    try:
        user = User.objects.create_user(
            email=normalized_email,
            password=None,
            first_name=first_name.strip(),
            last_name=last_name.strip(),
            middle_name=middle_name.strip(),
            birth_date=birth_date,
            primary_phone=normalized_phone,
            is_active=True,
        )
    except IntegrityError as exc:
        raise DuplicateStaffError(
            "Пользователь с таким телефоном или email уже существует."
        ) from exc

    _attach_person_contacts(user, normalized_phone, normalized_email)

    employee = EmployeeProfile.objects.create(
        user=user,
        role=role,
        hire_date=hire_date,
        is_active=True,
    )

    if role == EmployeeRole.TEACHER and qualifications:
        TeacherQualification.objects.bulk_create(
            [
                TeacherQualification(
                    employee=employee,
                    language=item.language,
                    level=item.level,
                )
                for item in qualifications
            ]
        )

    _, raw_token = issue_employee_invite(employee, created_by=created_by)
    return employee, raw_token


@transaction.atomic
def update_employee(
    employee: EmployeeProfile,
    *,
    actor: User,
    first_name: str,
    last_name: str,
    middle_name: str = "",
    birth_date: date | None = None,
    phone: str | None = None,
    email: str,
    role: str,
    hire_date: date | None = None,
) -> EmployeeProfile:
    """Обновляет профиль, контакты и роль сотрудника с проверкой инвариантов безопасности.

    Args:
        employee (EmployeeProfile): Редактируемый профиль сотрудника.
        actor (User): Текущий руководитель, выполняющий изменение.
        first_name (str): Новое имя.
        last_name (str): Новая фамилия.
        middle_name (str): Новое отчество.
        birth_date (date | None): Дата рождения.
        phone (str): Контактный телефон.
        email (str): Электронная почта.
        role (str): Новая роль сотрудника.
        hire_date (date | None): Дата найма.

    Returns:
        EmployeeProfile: Обновлённый профиль сотрудника.

    Raises:
        DuplicateStaffError: Если телефон или email заняты другим пользователем.
        ValidationError: При попытке изменить собственную роль или нарушении ограничений.
    """
    if role not in EmployeeRole.values:
        raise ValidationError({"role": "Указана недопустимая роль сотрудника."})
    if role == EmployeeRole.TEACHER:
        raise ValidationError(
            {"role": "Преподавателя необходимо создавать в разделе «Преподаватели»."}
        )

    if employee.user_id == actor.id and role != employee.role:
        raise ValidationError({"role": "Нельзя изменить собственную роль."})

    if role == EmployeeRole.TEACHER and birth_date is not None:
        validate_teacher_birth_date(birth_date)
    elif birth_date is not None and birth_date > date.today():
        raise ValidationError({"birth_date": "Дата рождения не может быть в будущем."})

    normalized_phone = normalize_phone(phone) if phone and phone.strip() else None
    normalized_email = email.strip().lower()
    if not normalized_email:
        raise ValidationError({"email": "Укажите email сотрудника."})

    try:
        _ensure_unique_contacts(
            phone=normalized_phone,
            email=normalized_email,
            exclude_user_id=employee.user_id,
        )
    except DuplicateTeacherError as exc:
        raise DuplicateStaffError(str(exc)) from exc

    user = employee.user
    user.first_name = first_name.strip()
    user.last_name = last_name.strip()
    user.middle_name = middle_name.strip()
    if birth_date is not None:
        user.birth_date = birth_date
    user.primary_phone = normalized_phone
    user.email = normalized_email
    user.save(
        update_fields=[
            "first_name",
            "last_name",
            "middle_name",
            "birth_date",
            "primary_phone",
            "email",
        ]
    )

    _attach_person_contacts(user, normalized_phone, normalized_email)

    role_changed = employee.role != role
    employee.role = role
    employee.hire_date = hire_date
    employee.save(update_fields=["role", "hire_date", "updated_at"])

    # При смене роли сбрасываем текущие сессии, чтобы пользователь переподключился с новой ролью.
    if role_changed:
        revoke_all_for_user(user, reason=RevocationReason.ADMIN)

    return employee


@transaction.atomic
def deactivate_employee(employee: EmployeeProfile, *, actor: User) -> EmployeeProfile:
    """Деактивирует сотрудника и немедленно отзывает все его активные сессии.

    Args:
        employee (EmployeeProfile): Профиль сотрудника для блокировки.
        actor (User): Текущий руководитель.

    Returns:
        EmployeeProfile: Деактивированный профиль сотрудника.

    Raises:
        ValidationError: При попытке деактивировать собственный аккаунт или последнего руководителя.
    """
    if employee.user_id == actor.id:
        raise ValidationError({"detail": "Нельзя деактивировать собственный аккаунт."})

    if employee.role == EmployeeRole.ADMIN and employee.is_active:
        has_other_admin = (
            EmployeeProfile.objects.select_for_update()
            .filter(role=EmployeeRole.ADMIN, is_active=True, user__is_active=True)
            .exclude(pk=employee.pk)
            .exists()
        )
        if not has_other_admin:
            raise ValidationError(
                {"detail": "В системе должен оставаться хотя бы один активный руководитель."}
            )

    employee.is_active = False
    if employee.fire_date is None:
        employee.fire_date = date.today()
    employee.save(update_fields=["is_active", "fire_date", "updated_at"])

    employee.user.is_active = False
    employee.user.save(update_fields=["is_active"])

    revoke_all_for_user(employee.user, reason=RevocationReason.DEACTIVATE)
    return employee


@transaction.atomic
def restore_employee(employee: EmployeeProfile) -> EmployeeProfile:
    """Восстанавливает доступ ранее деактивированного сотрудника в CRM.

    Args:
        employee (EmployeeProfile): Профиль сотрудника.

    Returns:
        EmployeeProfile: Активированный профиль сотрудника.
    """
    employee.is_active = True
    employee.fire_date = None
    employee.save(update_fields=["is_active", "fire_date", "updated_at"])

    employee.user.is_active = True
    employee.user.save(update_fields=["is_active"])
    return employee


def reset_employee_sessions(employee: EmployeeProfile) -> None:
    """Принудительно завершает все активные JWT-сессии сотрудника.

    Args:
        employee (EmployeeProfile): Профиль сотрудника.
    """
    revoke_all_for_user(employee.user, reason=RevocationReason.ADMIN)


def validate_invite_token(raw_token: str) -> EmployeeInviteToken:
    """Проверяет валидность и актуальность одноразового токена приглашения.

    Args:
        raw_token (str): Сырой токен из URL приглашения.

    Returns:
        EmployeeInviteToken: Валидный объект приглашения с предзагруженным сотрудником.

    Raises:
        InviteTokenError: Если токен не найден, использован, истёк или сотрудник заблокирован.
    """
    cleaned = raw_token.strip()
    if not cleaned:
        raise InviteTokenError("Ссылка недействительна или устарела.")

    invite = (
        EmployeeInviteToken.objects.select_related("employee__user")
        .filter(token_hash=_hash_invite_token(cleaned))
        .first()
    )
    if invite is None or invite.used_at is not None or invite.expires_at <= timezone.now():
        raise InviteTokenError("Ссылка недействительна или устарела.")

    employee = invite.employee
    if not employee.is_active or not employee.user.is_active:
        raise InviteTokenError("Учётная запись сотрудника деактивирована.")

    return invite


@transaction.atomic
def accept_invite_token(raw_token: str, password: str) -> EmployeeProfile:
    """Устанавливает пароль сотрудника по одноразовому токену и завершает активацию.

    Args:
        raw_token (str): Сырой токен приглашения.
        password (str): Новый пароль сотрудника.

    Returns:
        EmployeeProfile: Активированный профиль сотрудника.

    Raises:
        InviteTokenError: Если токен невалиден, просрочен или уже использован.
        ValidationError: Если пароль не соответствует требованиям безопасности.
    """
    cleaned = raw_token.strip()
    if not cleaned:
        raise InviteTokenError("Ссылка недействительна или устарела.")

    invite = (
        EmployeeInviteToken.objects.select_for_update()
        .select_related("employee__user")
        .filter(token_hash=_hash_invite_token(cleaned))
        .first()
    )
    if invite is None or invite.used_at is not None or invite.expires_at <= timezone.now():
        raise InviteTokenError("Ссылка недействительна или устарела.")

    employee = invite.employee
    user = employee.user
    if not employee.is_active or not user.is_active:
        raise InviteTokenError("Учётная запись сотрудника деактивирована.")

    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise ValidationError({"password": list(exc.messages)}) from exc

    user.set_password(password)
    user.save(update_fields=["password"])

    invite.used_at = timezone.now()
    invite.save(update_fields=["used_at"])
    return employee
