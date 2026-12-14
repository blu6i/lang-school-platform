"""Тесты прав доступа, архивации с отзывом, QR-проверки и 180-дневного восстановления."""

from datetime import date, timedelta
from uuid import uuid4

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from src.dictionaries.models import AgeCategory, Language, Level
from src.education.models import Certificate, StudyPlan
from src.users.models import (
    ClientContract,
    ClientLifecycleStatus,
    ClientProfile,
    ConsentSignMethod,
    ContractStatus,
    ContractType,
    EmployeeProfile,
    EmployeeRole,
)
from src.users.pdn_revocation_services import (
    compute_email_hash,
    purge_expired_anonymized_clients,
)
from src.users.services import archive_and_revoke_client_profile, confirm_client_consent


def _create_client(user_factory, *, email: str, first_name: str, last_name: str) -> ClientProfile:
    """Создаёт активного клиента для тестов прав доступа и восстановления."""
    user = user_factory(
        email=email,
        first_name=first_name,
        last_name=last_name,
        primary_phone=f"+7999{uuid4().hex[:7]}",
        birth_date=date(1992, 4, 10),
    )
    return ClientProfile.objects.create(
        user=user,
        lifecycle_status=ClientLifecycleStatus.ACTIVE,
    )


def _create_staff(user_factory, role: str) -> EmployeeProfile:
    """Создаёт сотрудника CRM заданной роли."""
    user = user_factory(
        email=f"staff_{role}_{uuid4().hex[:6]}@example.com",
        first_name="Сотрудник",
        last_name=role.capitalize(),
    )
    return EmployeeProfile.objects.create(user=user, role=role, is_active=True)


@pytest.mark.django_db
def test_client_self_revoke_pdn_access_and_scope(user_factory):
    """Проверяет доступ к /api/users/me/revoke-pdn/ для анонима, чужого клиента и владельца."""
    client_a = _create_client(
        user_factory,
        email=f"a_{uuid4().hex[:6]}@example.com",
        first_name="Анна",
        last_name="Иванова",
    )
    client_b = _create_client(
        user_factory,
        email=f"b_{uuid4().hex[:6]}@example.com",
        first_name="Борис",
        last_name="Петров",
    )
    confirm_client_consent(
        client_a,
        contract_type=ContractType.PDN,
        sign_method=ConsentSignMethod.SMS_CODE,
    )

    anon = APIClient()
    assert anon.post("/api/users/me/revoke-pdn/", {}, format="json").status_code == 401

    api = APIClient()
    api.force_authenticate(user=client_a.user)

    # Чужой субъект должен быть отклонён с 403.
    forbidden = api.post(
        "/api/users/me/revoke-pdn/",
        {"subject_client_id": client_b.id},
        format="json",
    )
    assert forbidden.status_code == 403

    # Отзыв собственного согласия ПДн без активного договора об обучении.
    ok = api.post("/api/users/me/revoke-pdn/", {}, format="json")
    assert ok.status_code == 200
    assert ok.data["anonymized"] is True
    assert ok.data["active_legal_bases"] == []

    client_a.refresh_from_db()
    assert client_a.lifecycle_status == ClientLifecycleStatus.ARCHIVED
    assert client_a.anonymized_at is not None


@pytest.mark.django_db
@pytest.mark.parametrize(
    "role",
    [EmployeeRole.TEACHER, EmployeeRole.METHODIST],
)
def test_crm_revoke_and_archive_forbidden_for_non_managers(user_factory, role):
    """Преподаватель и методист не могут отзывать согласия или архивировать клиентов."""
    staff = _create_staff(user_factory, role)
    client = _create_client(
        user_factory,
        email=f"c_{uuid4().hex[:6]}@example.com",
        first_name="Олег",
        last_name="Сидоров",
    )

    api = APIClient()
    api.force_authenticate(user=staff.user)

    r1 = api.post(
        f"/api/users/clients/{client.id}/revoke-consent/",
        {"contract_type": ContractType.PDN, "sign_method": ConsentSignMethod.PAPER},
        format="json",
    )
    r2 = api.post(f"/api/users/clients/{client.id}/archive/", {}, format="json")
    assert r1.status_code == 403
    assert r2.status_code == 403


@pytest.mark.django_db
def test_crm_archive_revokes_all_docs_and_anonymizes(user_factory):
    """Архивация в CRM отзывает все активные договоры/согласия и обезличивает ПДн."""
    manager = _create_staff(user_factory, EmployeeRole.MANAGER)
    original_email = f"archive_{uuid4().hex[:6]}@example.com"
    client = _create_client(
        user_factory,
        email=original_email,
        first_name="Мария",
        last_name="Соколова",
    )
    for ct in (
        ContractType.EDUCATION,
        ContractType.PDN,
        ContractType.MARKETING,
        ContractType.CERTIFICATE_PUBLICATION,
    ):
        confirm_client_consent(
            client,
            contract_type=ct,
            sign_method=ConsentSignMethod.PAPER,
        )

    api = APIClient()
    api.force_authenticate(user=manager.user)
    resp = api.post(f"/api/users/clients/{client.id}/archive/", {}, format="json")
    assert resp.status_code == 200

    client.refresh_from_db()
    assert client.lifecycle_status == ClientLifecycleStatus.ARCHIVED
    assert client.anonymized_at is not None
    assert client.purge_after is not None
    assert client.email_hash == compute_email_hash(original_email)
    assert client.user.email is None
    assert client.user.is_active is False
    assert (
        ClientContract.objects.filter(client=client, status=ContractStatus.ACTIVE).count() == 0
    )


@pytest.mark.django_db
def test_qr_certificate_verify_hides_name_after_pdn_revoke(user_factory):
    """После отзыва ПДн (при активном договоре об обучении) QR-проверка скрывает ФИО."""
    manager = _create_staff(user_factory, EmployeeRole.MANAGER)
    client = _create_client(
        user_factory,
        email=f"qr_{uuid4().hex[:6]}@example.com",
        first_name="Дарья",
        last_name="Волкова",
    )
    for ct in (
        ContractType.EDUCATION,
        ContractType.PDN,
        ContractType.CERTIFICATE_PUBLICATION,
    ):
        confirm_client_consent(
            client,
            contract_type=ct,
            sign_method=ConsentSignMethod.SMS_CODE,
        )

    lang = Language.objects.create(code="de", name="Немецкий", is_active=True)
    level = Level.objects.create(code="B1", name="Средний", order=2, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="adults", name="Взрослые", age_from=18, age_to=99, is_active=True
    )
    plan = StudyPlan.objects.create(
        name="Немецкий B1",
        code="UP-QR-1",
        language=lang,
        level=level,
        age_category=age_cat,
        is_active=True,
    )
    cert = Certificate.objects.create(
        certificate_number=f"CERT-{uuid4().hex[:6]}",
        verification_token=f"tok_{uuid4().hex}",
        client=client,
        study_plan=plan,
        student_full_name="Волкова Дарья",
        school_full_name="Языковая школа",
        school_short_name="ЯШ",
        study_plan_name=plan.name,
        language_name=lang.name,
        level_name=level.name,
    )

    anon = APIClient()
    before = anon.get(f"/api/education/certificates/verify/{cert.verification_token}/")
    assert before.status_code == 200
    assert before.data["is_personal_data_hidden"] is False
    assert before.data["student_full_name"] == "Волкова Дарья"

    # Отзываем ПДн от имени менеджера — договор об обучении остаётся, но публикация каскадно отозвана.
    crm = APIClient()
    crm.force_authenticate(user=manager.user)
    revoke_resp = crm.post(
        f"/api/users/clients/{client.id}/revoke-consent/",
        {"contract_type": ContractType.PDN, "sign_method": ConsentSignMethod.PAPER},
        format="json",
    )
    assert revoke_resp.status_code == 200

    after = anon.get(f"/api/education/certificates/verify/{cert.verification_token}/")
    assert after.status_code == 200
    assert after.data["is_personal_data_hidden"] is True
    assert after.data["student_full_name"] is None


@pytest.mark.django_db
def test_recovery_by_email_hash_prevents_scheduled_purge(user_factory):
    """Восстановление по email_hash в течение 180 дней отменяет окончательное удаление."""
    original_email = f"restore_{uuid4().hex[:6]}@example.com"
    client = _create_client(
        user_factory,
        email=original_email,
        first_name="Иван",
        last_name="Морозов",
    )
    confirm_client_consent(
        client,
        contract_type=ContractType.PDN,
        sign_method=ConsentSignMethod.SMS_CODE,
    )
    archive_and_revoke_client_profile(client)

    anon = APIClient()
    restore_resp = anon.post(
        "/api/users/restore-anonymized/",
        {
            "email": original_email.upper(),
            "first_name": "Иван",
            "last_name": "Морозов",
            "password": "NewStrongPassword123!",
        },
        format="json",
    )
    assert restore_resp.status_code == 200
    assert restore_resp.data["restored"] is True
    assert restore_resp.data["lifecycle_status"] == ClientLifecycleStatus.ACTIVE

    # Регламентная очистка спустя 200 дней не должна затронуть восстановленный профиль.
    purged = purge_expired_anonymized_clients(now=timezone.now() + timedelta(days=200))
    assert purged == 0

    client.refresh_from_db()
    assert client.lifecycle_status == ClientLifecycleStatus.ACTIVE
    assert client.anonymized_at is None
    assert client.purge_after is None
    assert client.user.email == original_email
    assert client.user.is_active is True


@pytest.mark.django_db
def test_expired_anonymized_profile_is_permanently_purged(user_factory):
    """После 180 дней email_hash уничтожается, и восстановление возвращает 404."""
    original_email = f"expired_{uuid4().hex[:6]}@example.com"
    client = _create_client(
        user_factory,
        email=original_email,
        first_name="Елена",
        last_name="Кузнецова",
    )
    confirm_client_consent(
        client,
        contract_type=ContractType.PDN,
        sign_method=ConsentSignMethod.SMS_CODE,
    )
    archive_and_revoke_client_profile(client)

    client.refresh_from_db()
    client.purge_after = timezone.now() - timedelta(days=1)
    client.save(update_fields=["purge_after"])

    purged = purge_expired_anonymized_clients()
    assert purged == 1

    client.refresh_from_db()
    assert client.email_hash == ""
    assert client.purge_after is None

    anon = APIClient()
    resp = anon.post(
        "/api/users/restore-anonymized/",
        {"email": original_email},
        format="json",
    )
    assert resp.status_code == 404


@pytest.mark.django_db
def test_archived_client_and_staff_cannot_be_edited(user_factory):
    """Архивный клиент и деактивированный сотрудник запрещены к редактированию через API."""
    admin = _create_staff(user_factory, EmployeeRole.ADMIN)
    target_staff = _create_staff(user_factory, EmployeeRole.TEACHER)
    target_staff.is_active = False
    target_staff.save(update_fields=["is_active"])

    client = _create_client(
        user_factory,
        email=f"locked_{uuid4().hex[:6]}@example.com",
        first_name="Ольга",
        last_name="Белова",
    )
    archive_and_revoke_client_profile(client)

    api = APIClient()
    api.force_authenticate(user=admin.user)

    client_patch = api.patch(
        f"/api/users/clients/{client.id}/",
        {"first_name": "НовоеИмя"},
        format="json",
    )
    assert client_patch.status_code == 400

    staff_patch = api.patch(
        f"/api/users/staff/{target_staff.id}/",
        {
            "first_name": "НовоеИмя",
            "last_name": "НоваяФамилия",
            "email": f"new_{uuid4().hex[:6]}@example.com",
            "role": EmployeeRole.TEACHER,
        },
        format="json",
    )
    assert staff_patch.status_code == 400


@pytest.mark.django_db
def test_recovery_request_submit_and_crm_approve_reject_workflow(user_factory):
    """Клиент подаёт заявку на восстановление, а сотрудник CRM подтверждает или отклоняет."""
    original_email = f"portal_rec_{uuid4().hex[:6]}@example.com"
    client = _create_client(
        user_factory,
        email=original_email,
        first_name="Елена",
        last_name="Морозова",
    )
    confirm_client_consent(
        client,
        contract_type=ContractType.PDN,
        sign_method=ConsentSignMethod.SMS_CODE,
    )
    archive_and_revoke_client_profile(client)

    anon = APIClient()
    submit_resp = anon.post(
        "/api/users/recovery-requests/",
        {
            "last_name": "Морозова",
            "first_name": "Елена",
            "middle_name": "Сергеевна",
            "last_email": original_email,
            "last_phone": "",
            "contact": "+79165550148",
            "comment": "Сменился номер телефона",
        },
        format="json",
    )
    assert submit_resp.status_code == 201
    req_id = submit_resp.data["id"]

    # Аноним и преподаватель не имеют доступа к списку/подтверждению заявок в CRM.
    assert anon.get("/api/users/recovery-requests/").status_code == 401
    teacher = _create_staff(user_factory, EmployeeRole.TEACHER)
    teacher_api = APIClient()
    teacher_api.force_authenticate(user=teacher.user)
    assert teacher_api.get("/api/users/recovery-requests/").status_code == 403
    assert teacher_api.post(f"/api/users/recovery-requests/{req_id}/approve/", {}, format="json").status_code == 403

    manager = _create_staff(user_factory, EmployeeRole.MANAGER)
    crm_api = APIClient()
    crm_api.force_authenticate(user=manager.user)

    list_resp = crm_api.get("/api/users/recovery-requests/")
    assert list_resp.status_code == 200
    assert list_resp.data["results"][0]["matched_client_id"] == client.id

    approve_resp = crm_api.post(
        f"/api/users/recovery-requests/{req_id}/approve/",
        {
            "email": original_email,
            "primary_phone": "+79165550148",
            "review_note": "Личность подтверждена",
        },
        format="json",
    )
    assert approve_resp.status_code == 200
    assert approve_resp.data["status"] == "approved"

    client.refresh_from_db()
    assert client.lifecycle_status == ClientLifecycleStatus.ACTIVE
    assert client.anonymized_at is None
    assert client.purge_after is None
    assert client.user.email == original_email
    assert client.user.is_active is True

    # Отклонённая заявка также фиксирует статус и рецензента.
    second_resp = anon.post(
        "/api/users/recovery-requests/",
        {
            "last_name": "Неизвестный",
            "first_name": "Тест",
            "contact": "test@example.com",
        },
        format="json",
    )
    assert second_resp.status_code == 201
    reject_resp = crm_api.post(
        f"/api/users/recovery-requests/{second_resp.data['id']}/reject/",
        {"review_note": "Данные не подтверждены"},
        format="json",
    )
    assert reject_resp.status_code == 200
    assert reject_resp.data["status"] == "rejected"
