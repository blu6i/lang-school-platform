"""Сервисы отзыва ПДн, проверки матрицы правовых оснований и обезличивания."""
from __future__ import annotations

import hashlib
import hmac
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.admissions.models import GroupApplication
from src.authn.models import UserSession
from src.education.models import (
    Certificate,
    GroupMember,
    GroupMembershipAction,
    GroupMembershipAudit,
)
from src.users.models import (
    AccountRecoveryRequest,
    ClientContract,
    ClientLifecycleStatus,
    ClientProfile,
    ClientRelationship,
    ConsentActionType,
    ContractConsentAudit,
    ContractStatus,
    ContractType,
    EmployeeProfile,
    LegalBasisDataCategory,
    PersonContact,
    RecoveryRequestStatus,
    User,
)

if TYPE_CHECKING:
    from rest_framework.request import Request


ANONYMIZED_PURGE_DAYS = 180


def compute_email_hash(email: str | None) -> str:
    """Вычисляет детерминированный HMAC-SHA256 хэш нормализованной почты.

    Args:
        email: Адрес электронной почты клиента.

    Returns:
        Шестнадцатеричный хэш или пустая строка, если email не задан.
    """
    normalized = (email or "").strip().lower()
    if not normalized:
        return ""
    secret = settings.SECRET_KEY.encode("utf-8")
    return hmac.new(secret, normalized.encode("utf-8"), hashlib.sha256).hexdigest()


def get_active_legal_bases(client_profile: ClientProfile) -> set[str]:
    """Возвращает множество активных правовых оснований (`ContractType`) для субъекта.

    Args:
        client_profile: Профиль субъекта персональных данных.

    Returns:
        Множество активных типов договоров/согласий (`education`, `pdn`, и т.д.).
    """
    active_by_audit = set(
        ContractConsentAudit.objects.filter(
            contract__subject_client=client_profile,
            action_type=ConsentActionType.GRANTED,
            revoked_at__isnull=True,
        ).values_list("contract__contract_type", flat=True)
    )
    active_by_contract = set(
        ClientContract.objects.filter(
            subject_client=client_profile,
            status=ContractStatus.ACTIVE,
        ).values_list("contract_type", flat=True)
    )
    return active_by_audit | active_by_contract


def get_allowed_pdn_categories(client_profile: ClientProfile) -> set[str]:
    """Определяет разрешённые категории ПДн по матрице `LegalBasisDataCategory`.

    Args:
        client_profile: Профиль субъекта персональных данных.

    Returns:
        Множество кодов категорий ПДн, разрешённых действующими основаниями.
    """
    active_bases = get_active_legal_bases(client_profile)
    if not active_bases:
        return set()
    return set(
        LegalBasisDataCategory.objects.filter(
            contract_type__in=active_bases
        ).values_list("category__code", flat=True)
    )


def _delete_certificate_files_safely(certificate: Certificate) -> None:
    """Удаляет сгенерированные PNG/PDF файлы сертификата с диска в пределах MEDIA_ROOT.

    Args:
        certificate: Экземпляр сертификата, файлы которого подлежат удалению.
    """
    media_root = Path(settings.MEDIA_ROOT).resolve()
    for rel_path in (certificate.png_path, certificate.pdf_path):
        if not rel_path:
            continue
        target = (media_root / rel_path).resolve()
        if target == media_root or media_root not in target.parents:
            continue
        target.unlink(missing_ok=True)


def _anonymize_related_applications(client_profile: ClientProfile) -> None:
    """Обезличивает текстовые и гостевые поля заявок, связанных с клиентом.

    Args:
        client_profile: Профиль клиента, по которому очищаются заявки.
    """
    apps = list(
        GroupApplication.objects.select_related("guest_applicant", "target_guest_child")
        .filter(client_applicant=client_profile)
        .union(
            GroupApplication.objects.select_related(
                "guest_applicant", "target_guest_child"
            ).filter(target_client_child=client_profile),
            GroupApplication.objects.select_related(
                "guest_applicant", "target_guest_child"
            ).filter(converted_client=client_profile),
        )
    )
    app_ids = [app.pk for app in apps]
    if not app_ids:
        return

    GroupApplication.objects.filter(pk__in=app_ids).update(client_description="")
    for app in apps:
        if app.guest_applicant_id and app.guest_applicant:
            guest = app.guest_applicant
            guest.first_name = "Обезличено"
            guest.last_name = f"Заявитель #{guest.pk}"
            guest.middle_name = ""
            guest.phone = ""
            guest.email = ""
            guest.save(
                update_fields=["first_name", "last_name", "middle_name", "phone", "email"]
            )
        if app.target_guest_child_id and app.target_guest_child:
            child = app.target_guest_child
            child.first_name = "Обезличено"
            child.last_name = f"Ученик #{child.pk}"
            child.middle_name = ""
            child.birth_date = date(1970, 1, 1)
            child.save(
                update_fields=["first_name", "last_name", "middle_name", "birth_date"]
            )


def apply_pdn_matrix_cleanup(client_profile: ClientProfile) -> dict[str, object]:
    """Применяет матрицу правовых оснований: частично чистит или полностью обезличивает ПДн.

    Args:
        client_profile: Профиль субъекта, для которого пересчитываются основания.

    Returns:
        Словарь с итогом обработки (`mode`: `full_anonymized` | `partial_cleanup` | `kept`).
    """
    with transaction.atomic():
        locked = (
            ClientProfile.objects.select_for_update()
            .select_related("user")
            .get(pk=client_profile.pk)
        )
        allowed_categories = get_allowed_pdn_categories(locked)

        # Пока есть хотя бы одно активное основание (например, EDUCATION или PDN):
        # удаляем только те категории, которые больше не покрыты ни одним основанием.
        if allowed_categories:
            cleaned_fields: list[str] = []
            if "other_contacts" not in allowed_categories:
                deleted_cnt, _ = PersonContact.objects.filter(person=locked.user).delete()
                if deleted_cnt:
                    cleaned_fields.append("other_contacts")

            is_child = ClientRelationship.objects.filter(child_client=locked).exists()
            if (
                "child_phone" not in allowed_categories
                and is_child
                and locked.user.primary_phone
            ):
                locked.user.primary_phone = None
                locked.user.save(update_fields=["primary_phone", "updated_at"])
                cleaned_fields.append("child_phone")

            return {
                "mode": "partial_cleanup" if cleaned_fields else "kept",
                "allowed_categories": sorted(allowed_categories),
                "cleaned_fields": cleaned_fields,
            }

        # Оба основания (PDN и EDUCATION) прекращены -> полная анонимизация и архивация.
        now = timezone.now()
        user = locked.user
        is_active_employee = EmployeeProfile.objects.filter(
            user=user, is_active=True
        ).exists()

        if not locked.email_hash and user.email:
            locked.email_hash = compute_email_hash(user.email)

        if not is_active_employee:
            user.first_name = "Удалён"
            user.last_name = f"Клиент #{locked.pk}"
            user.middle_name = ""
            user.birth_date = None
            user.email = None
            user.username = None
            user.primary_phone = None
            user.is_active = False
            user.set_unusable_password()
            user.token_version += 1
            user.save(
                update_fields=[
                    "first_name",
                    "last_name",
                    "middle_name",
                    "birth_date",
                    "email",
                    "username",
                    "primary_phone",
                    "is_active",
                    "password",
                    "token_version",
                    "updated_at",
                ]
            )
            UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
                revoked_at=now
            )
            PersonContact.objects.filter(person=user).delete()

        locked.notes = ""
        locked.lifecycle_status = ClientLifecycleStatus.ARCHIVED
        if not locked.anonymized_at:
            locked.anonymized_at = now
        locked.purge_after = locked.anonymized_at + timedelta(days=ANONYMIZED_PURGE_DAYS)
        locked.save(
            update_fields=[
                "notes",
                "lifecycle_status",
                "email_hash",
                "anonymized_at",
                "purge_after",
                "updated_at",
            ]
        )

        # Завершаем активные участия в группах, сохраняя историю оценок и посещаемости.
        active_members = list(
            GroupMember.objects.filter(client=locked, is_active=True).select_for_update()
        )
        for member in active_members:
            member.is_active = False
            member.is_access_blocked = True
            member.access_blocked_reason = "Персональные данные обезличены"
            member.save(
                update_fields=["is_active", "is_access_blocked", "access_blocked_reason"]
            )
            GroupMembershipAudit.objects.create(
                group_member=member,
                action_type=GroupMembershipAction.BLOCKED,
                reason="Отзыв ПДн и обезличивание профиля",
            )

        _anonymize_related_applications(locked)

        # Обезличиваем снапшоты сертификатов и удаляем сгенерированные файлы с диска.
        for cert in Certificate.objects.filter(client=locked):
            _delete_certificate_files_safely(cert)
            cert.student_full_name = "Персональные данные удалены"
            cert.png_path = ""
            cert.pdf_path = ""
            cert.save(
                update_fields=["student_full_name", "png_path", "pdf_path", "updated_at"]
            )

        # Обезличиваем открытый идентификатор подписанта, сохраняя сам факт аудита.
        ContractConsentAudit.objects.filter(contract__subject_client=locked).update(
            sign_identifier="anonymized"
        )

        return {
            "mode": "full_anonymized",
            "allowed_categories": [],
            "purge_after": locked.purge_after.isoformat(),
        }


def build_consent_audit_meta(
    actor_client: ClientProfile,
    sign_identifier: str,
    request: Request | None,
) -> dict[str, str]:
    """Формирует безопасные метаданные аудита отзыва без лишнего дублирования ПДн.

    Args:
        actor_client: Профиль инициатора операции.
        sign_identifier: Переданный идентификатор подписанта.
        request: HTTP-запрос для извлечения User-Agent.

    Returns:
        Словарь с `sign_identifier` и `user_agent`.
    """
    resolved_identifier = (
        sign_identifier.strip()
        or actor_client.user.primary_phone
        or actor_client.user.email
        or f"client#{actor_client.pk}"
    )
    user_agent = str(request.META.get("HTTP_USER_AGENT", "")) if request else ""
    return {
        "sign_identifier": resolved_identifier,
        "user_agent": user_agent,
    }


def collect_cascade_contract_types(contract_type: str) -> list[str]:
    """Возвращает список типов согласий, отзываемых вместе с `contract_type`.

    Args:
        contract_type: Исходный тип отзываемого согласия/договора.

    Returns:
        Упорядоченный список типов документов для отзыва.
    """
    if contract_type == ContractType.PDN:
        return [
            ContractType.PDN,
            ContractType.MARKETING,
            ContractType.CERTIFICATE_PUBLICATION,
        ]
    return [contract_type]


def restore_anonymized_client_by_email(
    *,
    email: str,
    first_name: str = "",
    last_name: str = "",
    middle_name: str = "",
    primary_phone: str | None = None,
    password: str | None = None,
) -> ClientProfile | None:
    """Восстанавливает обезличенный профиль клиента по HMAC-хэшу email в течение 180 дней.

    Args:
        email: Email-адрес клиента для сопоставления с `email_hash`.
        first_name: Новое имя пользователя (если передано).
        last_name: Новая фамилия пользователя (если передана).
        middle_name: Новое отчество пользователя (если передано).
        primary_phone: Новый основной телефон (если передан).
        password: Новый пароль для входа в личный кабинет (если передан).

    Returns:
        Восстановленный профиль клиента или `None`, если запись не найдена либо срок истёк.
    """
    normalized_email = email.strip().lower()
    if not normalized_email:
        return None

    target_hash = compute_email_hash(normalized_email)
    now = timezone.now()

    with transaction.atomic():
        if User.objects.select_for_update().filter(email=normalized_email).exists():
            raise ValidationError({"email": "Пользователь с таким email уже существует."})

        profile = (
            ClientProfile.objects.select_for_update()
            .select_related("user")
            .filter(
                email_hash=target_hash,
                anonymized_at__isnull=False,
            )
            .order_by("-anonymized_at")
            .first()
        )
        if profile is None:
            return None

        # Если 180-дневный срок хранения истёк, но фоновая очистка ещё не успела запуститься,
        # восстановление запрещено, а хэш очищается как истёкший.
        if profile.purge_after is not None and profile.purge_after <= now:
            profile.email_hash = ""
            profile.purge_after = None
            profile.save(update_fields=["email_hash", "purge_after"])
            return None

        user = profile.user
        normalized_phone = primary_phone.strip() if primary_phone else None
        if (
            normalized_phone
            and User.objects.select_for_update()
            .filter(primary_phone=normalized_phone)
            .exclude(pk=user.pk)
            .exists()
        ):
            raise ValidationError(
                {"primary_phone": "Пользователь с таким телефоном уже существует."}
            )

        user.email = normalized_email
        user.username = normalized_email
        user.is_active = True
        if first_name.strip():
            user.first_name = first_name.strip()
        if last_name.strip():
            user.last_name = last_name.strip()
        if middle_name.strip():
            user.middle_name = middle_name.strip()
        if normalized_phone:
            user.primary_phone = normalized_phone
        if password:
            user.set_password(password)
        user.save()

        # Очищаем purge_after, чтобы регламентная очистка не уничтожила восстановленный профиль.
        profile.lifecycle_status = ClientLifecycleStatus.ACTIVE
        profile.anonymized_at = None
        profile.purge_after = None
        profile.email_hash = ""
        profile.save(
            update_fields=[
                "lifecycle_status",
                "anonymized_at",
                "purge_after",
                "email_hash",
            ]
        )
        return profile


def purge_expired_anonymized_clients(now: datetime | None = None) -> int:
    """Окончательно очищает `email_hash` и `purge_after` у профилей старше 180 дней.

    Args:
        now: Опорная метка времени (по умолчанию текущее время).

    Returns:
        Количество окончательно очищенных обезличенных профилей.
    """
    cutoff = now or timezone.now()
    with transaction.atomic():
        expired_qs = ClientProfile.objects.select_for_update().filter(
            anonymized_at__isnull=False,
            purge_after__isnull=False,
            purge_after__lte=cutoff,
        )
        return expired_qs.update(email_hash="", purge_after=None)


def create_account_recovery_request(
    *,
    last_name: str,
    first_name: str,
    middle_name: str = "",
    last_email: str = "",
    last_phone: str = "",
    contact: str,
    comment: str = "",
) -> AccountRecoveryRequest:
    """Создаёт заявку на восстановление аккаунта и при возможности связывает её с профилем.

    Args:
        last_name: Фамилия клиента из анкеты.
        first_name: Имя клиента из анкеты.
        middle_name: Отчество клиента (необязательно).
        last_email: Последний известный email для поиска по `email_hash`.
        last_phone: Последний известный телефон.
        contact: Контактный телефон или email для связи.
        comment: Комментарий клиента (например, причина смены контактов).

    Returns:
        Созданная заявка `AccountRecoveryRequest`.
    """
    normalized_last_email = last_email.strip().lower()
    matched_client: ClientProfile | None = None
    now = timezone.now()

    if normalized_last_email:
        target_hash = compute_email_hash(normalized_last_email)
        candidate = (
            ClientProfile.objects.filter(
                email_hash=target_hash,
                anonymized_at__isnull=False,
            )
            .order_by("-anonymized_at")
            .first()
        )
        if candidate is not None and (
            candidate.purge_after is None or candidate.purge_after > now
        ):
            matched_client = candidate

    return AccountRecoveryRequest.objects.create(
        matched_client=matched_client,
        last_name=last_name.strip(),
        first_name=first_name.strip(),
        middle_name=middle_name.strip(),
        last_email=normalized_last_email,
        last_phone=last_phone.strip(),
        contact=contact.strip(),
        comment=comment.strip(),
    )


def approve_account_recovery_request(
    recovery_request: AccountRecoveryRequest,
    *,
    actor_user: User,
    client_id: int | None = None,
    email: str = "",
    first_name: str = "",
    last_name: str = "",
    middle_name: str = "",
    primary_phone: str | None = None,
    review_note: str = "",
) -> AccountRecoveryRequest:
    """Одобряет заявку на восстановление, разблокирует профиль клиента и снимает `purge_after`.

    Args:
        recovery_request: Обрабатываемая заявка на восстановление.
        actor_user: Сотрудник CRM, подтвердивший восстановление.
        client_id: Явный ID профиля клиента (если выбран сотрудником вручную).
        email: Email для восстановления входа (по умолчанию из заявки/профиля).
        first_name: Имя клиента для восстановления.
        last_name: Фамилия клиента для восстановления.
        middle_name: Отчество клиента для восстановления.
        primary_phone: Телефон клиента для восстановления.
        review_note: Комментарий сотрудника CRM.

    Returns:
        Обновлённая заявка `AccountRecoveryRequest` со статусом `approved`.
    """
    now = timezone.now()
    with transaction.atomic():
        locked_req = AccountRecoveryRequest.objects.select_for_update().get(
            pk=recovery_request.pk
        )
        if locked_req.status != RecoveryRequestStatus.PENDING:
            raise ValidationError({"detail": "Заявка на восстановление уже обработана."})

        resolved_client_id = client_id or locked_req.matched_client_id
        if not resolved_client_id:
            raise ValidationError(
                {"client_id": "Не найден профиль клиента. Укажите ID клиента вручную."}
            )

        profile = (
            ClientProfile.objects.select_for_update()
            .select_related("user")
            .filter(pk=resolved_client_id)
            .first()
        )
        if profile is None:
            raise ValidationError({"client_id": "Профиль клиента не найден."})

        if (
            profile.anonymized_at is not None
            and profile.purge_after is not None
            and profile.purge_after <= now
        ):
            raise ValidationError(
                {"detail": "Срок хранения обезличенных данных (180 дней) уже истёк."}
            )

        user = profile.user
        resolved_email = (
            email.strip().lower()
            or locked_req.last_email.strip().lower()
            or (user.email or "").strip().lower()
        )
        if (
            resolved_email
            and User.objects.select_for_update()
            .filter(email__iexact=resolved_email)
            .exclude(pk=user.pk)
            .exists()
        ):
            raise ValidationError({"email": "Пользователь с таким email уже существует."})

        resolved_phone = (
            primary_phone.strip()
            if primary_phone
            else (locked_req.last_phone.strip() or user.primary_phone)
        )
        if (
            resolved_phone
            and User.objects.select_for_update()
            .filter(primary_phone=resolved_phone)
            .exclude(pk=user.pk)
            .exists()
        ):
            raise ValidationError(
                {"primary_phone": "Пользователь с таким телефоном уже существует."}
            )

        if resolved_email:
            user.email = resolved_email
            user.username = resolved_email
        user.is_active = True
        if first_name.strip() or profile.anonymized_at is not None:
            user.first_name = first_name.strip() or locked_req.first_name
        if last_name.strip() or profile.anonymized_at is not None:
            user.last_name = last_name.strip() or locked_req.last_name
        if middle_name.strip() or profile.anonymized_at is not None:
            user.middle_name = middle_name.strip() or locked_req.middle_name
        if resolved_phone is not None:
            user.primary_phone = resolved_phone or None
        user.save()

        profile.lifecycle_status = ClientLifecycleStatus.ACTIVE
        profile.anonymized_at = None
        profile.purge_after = None
        profile.email_hash = ""
        profile.save(
            update_fields=[
                "lifecycle_status",
                "anonymized_at",
                "purge_after",
                "email_hash",
            ]
        )

        locked_req.matched_client = profile
        locked_req.status = RecoveryRequestStatus.APPROVED
        locked_req.reviewed_by = actor_user
        locked_req.reviewed_at = now
        locked_req.review_note = review_note.strip()
        locked_req.save(
            update_fields=[
                "matched_client",
                "status",
                "reviewed_by",
                "reviewed_at",
                "review_note",
            ]
        )
        return locked_req


def reject_account_recovery_request(
    recovery_request: AccountRecoveryRequest,
    *,
    actor_user: User,
    review_note: str = "",
) -> AccountRecoveryRequest:
    """Отклоняет заявку на восстановление аккаунта в CRM.

    Args:
        recovery_request: Обрабатываемая заявка на восстановление.
        actor_user: Сотрудник CRM, отклонивший заявку.
        review_note: Причина отклонения.

    Returns:
        Обновлённая заявка `AccountRecoveryRequest` со статусом `rejected`.
    """
    with transaction.atomic():
        locked_req = AccountRecoveryRequest.objects.select_for_update().get(
            pk=recovery_request.pk
        )
        if locked_req.status != RecoveryRequestStatus.PENDING:
            raise ValidationError({"detail": "Заявка на восстановление уже обработана."})
        locked_req.status = RecoveryRequestStatus.REJECTED
        locked_req.reviewed_by = actor_user
        locked_req.reviewed_at = timezone.now()
        locked_req.review_note = review_note.strip()
        locked_req.save(
            update_fields=[
                "status",
                "reviewed_by",
                "reviewed_at",
                "review_note",
            ]
        )
        return locked_req
