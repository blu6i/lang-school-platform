"""Сервисный слой управления преподавателями, компетенциями и статусами."""
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.dictionaries.models import Language, Level
from src.users.models import (
    EmployeeProfile,
    EmployeeRole,
    TeacherQualification,
    TeacherUnavailabilityAudit,
    TeacherUnavailabilityType,
    User,
)
from src.users.services import (
    DuplicateClientError,
    _attach_person_contacts,
    calculate_age,
    normalize_phone,
)

MIN_TEACHER_AGE = 18


class TeacherServiceError(Exception):
    """Базовое исключение сервиса преподавателей."""


class DuplicateTeacherError(TeacherServiceError):
    """Выбрасывается при конфликте уникальных данных преподавателя (телефон, email, язык)."""


@dataclass(frozen=True, slots=True)
class QualificationInput:
    """Входные данные языковой компетенции преподавателя."""

    language: Language
    level: Level


def validate_teacher_birth_date(birth_date: date | None) -> None:
    """Проверяет дату рождения преподавателя (не в будущем и не младше 18 лет).

    Args:
        birth_date (date | None): Дата рождения преподавателя.

    Raises:
        ValidationError: Если дата отсутствует, в будущем или возраст меньше 18 лет.
    """
    if birth_date is None:
        raise ValidationError({"birth_date": "Укажите дату рождения преподавателя."})
    if birth_date > date.today():
        raise ValidationError({"birth_date": "Дата рождения не может быть в будущем."})
    age = calculate_age(birth_date)
    if age is None or age < MIN_TEACHER_AGE:
        raise ValidationError({"birth_date": "Возраст преподавателя должен быть не менее 18 лет."})


def resolve_teacher_status(
    teacher: EmployeeProfile,
    *,
    now: datetime | None = None,
) -> tuple[str, TeacherUnavailabilityAudit | None]:
    """Определяет текущий рабочий статус преподавателя и активное отсутствие.

    Args:
        teacher (EmployeeProfile): Профиль преподавателя.
        now (datetime | None): Момент времени для проверки (по умолчанию текущее время).

    Returns:
        tuple[str, TeacherUnavailabilityAudit | None]: Код статуса (`active`, `vacation`,
            `sick_leave`, `archived`) и активная запись отсутствия (если есть).
    """
    if not teacher.is_active:
        return "archived", None

    check_time = now or timezone.now()
    for audit in teacher.unavailability_audits.all():
        if audit.unavailable_from <= check_time <= audit.unavailable_to:
            return audit.unavailability_type, audit
    return "active", None


def _ensure_unique_contacts(
    *,
    phone: str | None,
    email: str | None,
    exclude_user_id: int | None = None,
) -> None:
    """Проверяет уникальность телефона и email среди пользователей.

    Args:
        phone (str | None): Нормализованный номер телефона.
        email (str | None): Нормализованный email.
        exclude_user_id (int | None): ID пользователя, исключаемый из проверки при обновлении.

    Raises:
        DuplicateTeacherError: Если телефон или email уже заняты другим пользователем.
    """
    if phone:
        qs = User.objects.select_for_update().filter(primary_phone=phone)
        if exclude_user_id is not None:
            qs = qs.exclude(pk=exclude_user_id)
        if qs.exists():
            raise DuplicateTeacherError("Пользователь с таким номером телефона уже существует.")
    if email:
        qs = User.objects.select_for_update().filter(email__iexact=email)
        if exclude_user_id is not None:
            qs = qs.exclude(pk=exclude_user_id)
        if qs.exists():
            raise DuplicateTeacherError("Пользователь с таким email уже существует.")


@transaction.atomic
def create_teacher(
    *,
    first_name: str,
    last_name: str,
    middle_name: str = "",
    birth_date: date,
    phone: str,
    email: str,
    qualifications: list[QualificationInput] | None = None,
) -> EmployeeProfile:
    """Создаёт учётную запись пользователя без пароля и профиль преподавателя.

    Args:
        first_name (str): Имя преподавателя.
        last_name (str): Фамилия преподавателя.
        middle_name (str): Отчество преподавателя.
        birth_date (date): Дата рождения преподавателя.
        phone (str): Номер телефона преподавателя.
        email (str | None): Электронная почта (опционально).
        qualifications (list[QualificationInput] | None): Начальные языковые компетенции.

    Returns:
        EmployeeProfile: Созданный профиль преподавателя.

    Raises:
        DuplicateTeacherError: При совпадении телефона или email с существующим пользователем.
        ValidationError: При нарушении бизнес-правил или дублировании языка в компетенциях.
    """
    validate_teacher_birth_date(birth_date)
    normalized_phone = normalize_phone(phone)
    normalized_email = email.strip().lower() if email and email.strip() else ""
    if not normalized_email:
        raise ValidationError({"email": "Укажите email преподавателя для доступа в CRM."})

    _ensure_unique_contacts(phone=normalized_phone, email=normalized_email)

    seen_languages: set[int] = set()
    for item in qualifications or []:
        if item.language.id in seen_languages:
            raise ValidationError(
                {"qualifications": "По одному языку можно указать только один уровень."}
            )
        seen_languages.add(item.language.id)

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
        raise DuplicateClientError(
            "Пользователь с таким телефоном или email уже существует."
        ) from exc

    _attach_person_contacts(user, normalized_phone, normalized_email)

    teacher = EmployeeProfile.objects.create(
        user=user,
        role=EmployeeRole.TEACHER,
        is_active=True,
    )

    if qualifications:
        TeacherQualification.objects.bulk_create(
            [
                TeacherQualification(
                    employee=teacher,
                    language=item.language,
                    level=item.level,
                )
                for item in qualifications
            ]
        )

    return teacher


@transaction.atomic
def update_teacher_personal_info(
    teacher: EmployeeProfile,
    *,
    validated_data: dict[str, Any],
) -> EmployeeProfile:
    """Обновляет персональные и контактные данные преподавателя.

    Args:
        teacher (EmployeeProfile): Профиль преподавателя.
        validated_data (dict[str, Any]): Проверенные поля для обновления.

    Returns:
        EmployeeProfile: Обновлённый профиль преподавателя.

    Raises:
        DuplicateTeacherError: Если новый телефон или email заняты другим пользователем.
    """
    user = User.objects.select_for_update().get(pk=teacher.user_id)

    if "birth_date" in validated_data:
        validate_teacher_birth_date(validated_data["birth_date"])
        user.birth_date = validated_data["birth_date"]

    new_phone = user.primary_phone
    if "phone" in validated_data:
        new_phone = normalize_phone(validated_data["phone"])
        user.primary_phone = new_phone

    new_email = user.email
    if "email" in validated_data:
        raw_email = validated_data["email"]
        new_email = raw_email.strip().lower() if raw_email and raw_email.strip() else None
        user.email = new_email

    _ensure_unique_contacts(
        phone=new_phone if "phone" in validated_data else None,
        email=new_email if "email" in validated_data else None,
        exclude_user_id=user.pk,
    )

    if "first_name" in validated_data:
        user.first_name = validated_data["first_name"].strip()
    if "last_name" in validated_data:
        user.last_name = validated_data["last_name"].strip()
    if "middle_name" in validated_data:
        user.middle_name = (validated_data["middle_name"] or "").strip()

    user.save()
    _attach_person_contacts(user, user.primary_phone, user.email)
    return teacher


@transaction.atomic
def change_teacher_status(
    teacher: EmployeeProfile,
    *,
    target_status: str,
    unavailable_from: datetime | None = None,
    unavailable_to: datetime | None = None,
    description: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> EmployeeProfile:
    """Изменяет рабочий статус преподавателя (`active`, `vacation`, `sick_leave`, `archived`).

    Args:
        teacher (EmployeeProfile): Профиль преподавателя.
        target_status (str): Целевой статус.
        unavailable_from (datetime | None): Начало периода отсутствия (для отпуска/больничного).
        unavailable_to (datetime | None): Окончание периода отсутствия.
        description (str): Причина или комментарий.
        actor_employee (EmployeeProfile | None): Сотрудник, выполняющий изменение.

    Returns:
        EmployeeProfile: Обновлённый профиль преподавателя.

    Raises:
        ValidationError: При некорректных датах периода отсутствия.
    """
    locked_teacher = EmployeeProfile.objects.select_for_update().get(pk=teacher.pk)
    user = User.objects.select_for_update().get(pk=locked_teacher.user_id)
    now = timezone.now()

    if target_status == "archived":
        locked_teacher.is_active = False
        locked_teacher.save(update_fields=["is_active", "updated_at"])
        user.is_active = False
        user.save(update_fields=["is_active"])
        return locked_teacher

    if target_status == "active":
        locked_teacher.is_active = True
        locked_teacher.save(update_fields=["is_active", "updated_at"])
        user.is_active = True
        user.save(update_fields=["is_active"])
        # Досрочно завершаем активные периоды отсутствия на текущий момент.
        locked_teacher.unavailability_audits.filter(
            unavailable_from__lte=now,
            unavailable_to__gte=now,
        ).update(unavailable_to=now)
        return locked_teacher

    if target_status in (TeacherUnavailabilityType.VACATION, TeacherUnavailabilityType.SICK_LEAVE):
        if unavailable_from is None or unavailable_to is None:
            raise ValidationError(
                {"detail": "Для отпуска и больничного укажите даты начала и окончания."}
            )
        if unavailable_to <= unavailable_from:
            raise ValidationError(
                {"unavailable_to": "Дата окончания должна быть позже даты начала."}
            )

        locked_teacher.is_active = True
        locked_teacher.save(update_fields=["is_active", "updated_at"])
        user.is_active = True
        user.save(update_fields=["is_active"])

        TeacherUnavailabilityAudit.objects.create(
            teacher_employee=locked_teacher,
            unavailability_type=target_status,
            unavailable_from=unavailable_from,
            unavailable_to=unavailable_to,
            description=(description or "").strip(),
            registered_employee=actor_employee,
        )
        return locked_teacher

    raise ValidationError({"status": "Недопустимый рабочий статус преподавателя."})
