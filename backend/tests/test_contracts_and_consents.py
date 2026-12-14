"""Тесты масок номеров договоров, версионности документов и раздельных согласий 152-ФЗ / 63-ФЗ."""
from collections.abc import Callable
from datetime import UTC, datetime

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.admissions.models import ApplicationConsentAudit, ConsentType
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    ConsentActionType,
    ContractStatus,
    ContractType,
    EmployeeProfile,
    EmployeeRole,
    LegalDocumentType,
    LegalDocumentVersion,
)
from src.users.services import generate_contract_number

User = get_user_model()


def _auth_manager_client(api_client: APIClient, user_factory: Callable[..., User]) -> APIClient:
    manager = user_factory(email="contracts-manager@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=manager, role=EmployeeRole.MANAGER, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": manager.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}", HTTP_X_PORTAL="crm")
    return api_client


def test_generate_contract_number_masks_per_prefix_and_year(
    db: object,
    user_factory: Callable[..., User],
) -> None:
    """Номера договоров формируются по маске `<ПРЕФИКС>-<ГОД>/<НОМЕР>` независимо по типам."""
    user = user_factory(email="mask-client@example.com", password="StrongPassword99!")
    client_profile = ClientProfile.objects.create(user=user, lifecycle_status=ClientLifecycleStatus.ACTIVE)

    assert generate_contract_number(ContractType.PDN, year=2026) == "ПДн-2026/1"
    assert generate_contract_number(ContractType.EDUCATION, year=2026) == "ОБр-2026/1"
    assert generate_contract_number(ContractType.MARKETING, year=2026) == "Рекл-2026/1"

    from django.utils import timezone

    from src.users.models import ClientContract

    ClientContract.objects.create(
        client=client_profile,
        subject_client=client_profile,
        contract_number="ПДн-2026/1",
        contract_type=ContractType.PDN,
        status=ContractStatus.ACTIVE,
        valid_from=timezone.now(),
    )
    assert generate_contract_number(ContractType.PDN, year=2026) == "ПДн-2026/2"
    assert generate_contract_number(ContractType.PDN, year=2027) == "ПДн-2027/1"
    assert generate_contract_number(ContractType.EDUCATION, year=2026) == "ОБр-2026/1"


def test_marketing_consent_does_not_mark_pdn_confirmed_and_revoke_works(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Согласие на рекламу не подменяет ПДн (152-ФЗ), а отзыв ПДн переводит договор в terminated."""
    crm = _auth_manager_client(api_client, user_factory)
    student_user = user_factory(email="student-consent@example.com", password="StrongPassword99!")
    student = ClientProfile.objects.create(user=student_user, lifecycle_status=ClientLifecycleStatus.ACTIVE)

    pdn_doc = LegalDocumentVersion.objects.create(
        doc_type=LegalDocumentType.PDN,
        version="v2.4",
        title="Согласие на обработку ПДн",
        content="Текст согласия ПДн",
        effective_from=datetime(2026, 9, 1, 0, 0, tzinfo=UTC),
        is_active=True,
    )
    LegalDocumentVersion.objects.create(
        doc_type=LegalDocumentType.MARKETING,
        version="v1.1",
        title="Согласие на рекламу",
        content="Текст согласия на рекламу",
        effective_from=datetime(2026, 9, 1, 0, 0, tzinfo=UTC),
        is_active=True,
    )

    # Публичный список документов доступен без авторизации
    anon = APIClient()
    docs_resp = anon.get("/api/users/legal-documents/", {"doc_type": "pdn"})
    assert docs_resp.status_code == 200
    assert len(docs_resp.json()) == 1
    assert docs_resp.json()[0]["version"] == "v2.4"

    # Подтверждаем только рекламу -> pdn_confirmed должен остаться False
    mkt_resp = crm.post(
        f"/api/users/clients/{student.pk}/confirm-consent/",
        {"contract_type": "marketing", "sign_method": "sms_code", "document_version": "v1.1"},
        format="json",
    )
    assert mkt_resp.status_code == 201
    assert mkt_resp.json()["contract_number"].startswith("Рекл-")
    assert mkt_resp.json()["contract_type"] == "marketing"

    detail_before_pdn = crm.get(f"/api/users/clients/{student.pk}/").json()
    assert detail_before_pdn["pdn_confirmed"] is False

    # Подтверждаем ПДн через ПЭП и дополнительно на бумаге -> оба аудита доступны одновременно
    pdn_resp = crm.post(
        f"/api/users/clients/{student.pk}/confirm-consent/",
        {"contract_type": "pdn", "sign_method": "sms_code", "document_version": "v2.4"},
        format="json",
    )
    assert pdn_resp.status_code == 201
    assert pdn_resp.json()["contract_number"].startswith("ПДн-")
    assert pdn_resp.json()["document_effective_from"] is not None

    paper_resp = crm.post(
        f"/api/users/clients/{student.pk}/confirm-consent/",
        {
            "contract_type": "pdn",
            "sign_method": "paper",
            "performed_at": "2026-02-12T10:00:00Z",
        },
        format="json",
    )
    assert paper_resp.status_code == 201

    contracts_resp = crm.get(f"/api/users/clients/{student.pk}/contracts/")
    assert contracts_resp.status_code == 200
    assert len(contracts_resp.json()) == 2
    pdn_contract = next(c for c in contracts_resp.json() if c["contract_type"] == "pdn")
    assert pdn_contract["pep_audit"]["document_version"] == pdn_doc.version
    assert pdn_contract["pep_audit"]["sign_method"] == "sms_code"
    assert pdn_contract["paper_audit"]["sign_method"] == "paper"
    assert pdn_contract["paper_audit"]["performed_at"].startswith("2026-02-12")
    assert pdn_contract["client_case_number"] == student.case_number
    assert student.case_number.startswith("ЛД-")

    detail_after_pdn = crm.get(f"/api/users/clients/{student.pk}/").json()
    assert detail_after_pdn["pdn_confirmed"] is True
    assert detail_after_pdn["case_number"] == student.case_number

    # Отзываем ПДн -> pdn_confirmed снова False, договор terminated
    revoke_resp = crm.post(
        f"/api/users/clients/{student.pk}/revoke-consent/",
        {"contract_type": "pdn", "sign_method": "paper"},
        format="json",
    )
    assert revoke_resp.status_code == 200
    # 2 аудита ПДн + 1 каскадный отзыв маркетинга
    assert len(revoke_resp.json()) == 3
    assert revoke_resp.json()[0]["action_type"] == ConsentActionType.REVOKED

    detail_after_revoke = crm.get(f"/api/users/clients/{student.pk}/").json()
    assert detail_after_revoke["pdn_confirmed"] is False


def test_public_application_creates_separate_pdn_and_marketing_audits(db: object) -> None:
    """Гостевая заявка с флагом рекламы создаёт две раздельные записи аудита (pdn и marketing)."""
    anon = APIClient()
    resp = anon.post(
        "/api/admissions/applications/public/",
        {
            "first_name": "Иван",
            "phone": "+79991234567",
            "consent_accepted": True,
            "marketing_consent_accepted": True,
            "sign_method": "checkbox",
            "document_version": "1.0",
            "marketing_document_version": "1.0",
        },
        format="json",
    )
    assert resp.status_code == 201
    guest_id = resp.json()["guest_applicant"]["id"]
    audits = ApplicationConsentAudit.objects.filter(guest_applicant_id=guest_id)
    assert audits.filter(consent_type=ConsentType.PDN).count() == 1
    assert audits.filter(consent_type=ConsentType.MARKETING).count() == 1
