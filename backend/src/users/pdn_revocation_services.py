"""Сервисы отзыва ПДн, проверки матрицы правовых оснований и обезличивания."""
from __future__ import annotations

import hashlib
import hmac
from datetime import date, timedelta
from pathlib import Path
from typing import TYPE_CHECKING

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from src.admissions.models import GroupApplication
from src.authn.models import UserSession
from src.education.models import (
    Certificate,
    GroupMember,
    GroupMembershipAction,
    GroupMembershipAudit,
)
from src.users.models import (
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
