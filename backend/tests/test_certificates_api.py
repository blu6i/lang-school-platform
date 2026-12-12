"""API, RBAC и throttle-тесты эндпоинтов цифровых сертификатов."""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from src.dictionaries.models import (
    AgeCategory,
    ContactType,
    Language,
    Level,
    RelationType,
    SchoolContact,
    SchoolInfo,
)
from src.education.models import Certificate, CertificateStatus, StudyGroup, StudyPlan
from src.users.models import (
    ClientProfile,
    ClientRelationship,
    ConsentSignMethod,
    ContractType,
    EmployeeProfile,
    EmployeeRole,
    User,
)
from src.users.services import confirm_client_consent, revoke_client_consent


def _create_staff(username: str, role: str) -> tuple[User, EmployeeProfile]:
    """Создаёт сотрудника с указанной ролью."""
    user = User.objects.create_user(
        username=username,
        email=f"{username}@example.com",
        password="StrongPassword123!",
        first_name="Имя",
        last_name="Фамилия",
    )
    emp = EmployeeProfile.objects.create(user=user, role=role)
    return user, emp


def _create_student(username: str, case_number: str) -> tuple[User, ClientProfile]:
    """Создаёт ученика с профилем клиента."""
    user = User.objects.create_user(
        username=username,
        email=f"{username}@example.com",
        password="StrongPassword123!",
        first_name="Ученик",
        last_name=username,
    )
    client = ClientProfile.objects.create(user=user, case_number=case_number)
    return user, client


@pytest.mark.django_db
def test_certificates_crm_rbac_and_revoke(settings, tmp_path: Path) -> None:
    """Проверяет RBAC CRM-эндпоинтов, отзыв руководителем и блокировку скачивания отзыва."""
    settings.MEDIA_ROOT = tmp_path
    cache.clear()

    admin_user, _ = _create_staff("cert_admin", EmployeeRole.ADMIN)
    manager_user, _ = _create_staff("cert_mgr", EmployeeRole.MANAGER)
    teacher_user, teacher_emp = _create_staff("cert_tch", EmployeeRole.TEACHER)
    other_teacher_user, _ = _create_staff("cert_tch2", EmployeeRole.TEACHER)
    student_user, client = _create_student("cert_stu", "CASE-API-1")

    lang = Language.objects.create(code="en_api", name="Англ API")
    level = Level.objects.create(code="B1A", name="Intermediate API", order=3)
    age = AgeCategory.objects.create(code="adult_api", name="Взрослые API", age_from=18, age_to=99)
    plan = StudyPlan.objects.create(
        name="General English B1",
        code="GE-B1-API",
        language=lang,
        level=level,
        age_category=age,
    )
    group = StudyGroup.objects.create(
        code="ENG-B1-1",
        name="Group B1",
        language=lang,
        level=level,
        age_category_ref=age,
        default_teacher=teacher_emp,
        study_plan=plan,
        start_date=date(2026, 9, 1),
        end_date=date(2026, 10, 1),
    )

    cert = Certificate.objects.create(
        certificate_number="CERT-2026-1001",
        client=client,
        group=group,
        study_plan=plan,
        language=lang,
        level=level,
        student_full_name="Ученик cert_stu",
        study_plan_name=plan.name,
        language_name=lang.name,
        level_code=level.code,
        level_name=level.name,
        group_code=group.code,
        group_name=group.name,
        final_grade=Decimal("4.50"),
    )

    api = APIClient()

    # Студент не может ходить в CRM-список клиента
    api.force_authenticate(user=student_user)
    assert api.get(f"/api/education/clients/{client.id}/certificates/").status_code == 403

    # Менеджер видит список клиента и группы
    api.force_authenticate(user=manager_user)
    res_client = api.get(f"/api/education/clients/{client.id}/certificates/")
    assert res_client.status_code == 200
    assert len(res_client.json()) == 1
    assert res_client.json()[0]["certificate_number"] == "CERT-2026-1001"

    res_group = api.get(f"/api/education/groups/{group.id}/certificates/")
    assert res_group.status_code == 200
    assert len(res_group.json()) == 1

    # Преподаватель своей группы видит сертификаты группы, чужой -> 404
    api.force_authenticate(user=teacher_user)
    assert api.get(f"/api/education/groups/{group.id}/certificates/").status_code == 200
    api.force_authenticate(user=other_teacher_user)
    assert api.get(f"/api/education/groups/{group.id}/certificates/").status_code == 404

    # Менеджер не может аннулировать (403), руководитель может (200)
    api.force_authenticate(user=manager_user)
    assert (
        api.post(
            f"/api/education/certificates/{cert.id}/revoke/",
            {"reason": "Ошибка"},
            format="json",
        ).status_code
        == 403
    )

    api.force_authenticate(user=admin_user)
    revoke_res = api.post(
        f"/api/education/certificates/{cert.id}/revoke/",
        {"reason": "Исправление ФИО в приказе"},
        format="json",
    )
    assert revoke_res.status_code == 200
    assert revoke_res.json()["status"] == CertificateStatus.REVOKED

    # Предпросмотр аннулированного доступен (200 PNG), скачивание PDF запрещено (409)
    preview_res = api.get(f"/api/education/certificates/{cert.id}/preview/")
    assert preview_res.status_code == 200
    assert preview_res["Content-Type"] == "image/png"

    dl_res = api.get(f"/api/education/certificates/{cert.id}/download/")
    assert dl_res.status_code == 409


@pytest.mark.django_db
def test_certificate_reissue_by_director_updates_snapshot(settings, tmp_path: Path) -> None:
    """Проверяет перевыпуск сертификата руководителем с подтягиванием новых ФИО."""
    settings.MEDIA_ROOT = tmp_path
    cache.clear()

    admin_user, _ = _create_staff("reissue_admin", EmployeeRole.ADMIN)
    manager_user, _ = _create_staff("reissue_mgr", EmployeeRole.MANAGER)
    _, client = _create_student("reissue_stu", "CASE-REI-1")
    client.user.last_name = "Старая"
    client.user.first_name = "Фамилия"
    client.user.save(update_fields=["last_name", "first_name"])

    cert = Certificate.objects.create(
        certificate_number="CERT-2026-4001",
        client=client,
        student_full_name="Старая Фамилия",
        study_plan_name="General English A2",
    )

    # Обновляем ФИО клиента в карточке
    client.user.last_name = "Новая"
    client.user.save(update_fields=["last_name"])

    api = APIClient()
    api.force_authenticate(user=manager_user)
    assert (
        api.post(
            f"/api/education/certificates/{cert.id}/reissue/",
            {"reason": "Смена фамилии"},
            format="json",
        ).status_code
        == 403
    )

    api.force_authenticate(user=admin_user)
    res = api.post(
        f"/api/education/certificates/{cert.id}/reissue/",
        {"reason": "Смена фамилии"},
        format="json",
    )
    assert res.status_code == 201
    new_data = res.json()
    assert new_data["student_full_name"] == "Новая Фамилия"
    assert new_data["status"] == CertificateStatus.ISSUED
    assert new_data["verification_token"] != cert.verification_token

    cert.refresh_from_db()
    assert cert.status == CertificateStatus.REVOKED
    assert cert.superseded_by_id == new_data["id"]

    # Повторный перевыпуск уже аннулированного сертификата запрещён (409)
    assert (
        api.post(
            f"/api/education/certificates/{cert.id}/reissue/",
            {"reason": "Повтор"},
            format="json",
        ).status_code
        == 409
    )


@pytest.mark.django_db
def test_client_portal_my_certificates_and_throttling(
    settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Проверяет доступ родителя/ученика к сертификатам и защиту от флуда (429)."""
    settings.MEDIA_ROOT = tmp_path
    cache.clear()

    parent_user, parent_client = _create_student("cert_parent", "CASE-P-1")
    child_user, child_client = _create_student("cert_child", "CASE-CH-1")
    stranger_user, stranger_client = _create_student("cert_stranger", "CASE-ST-1")
    rel_type = RelationType.objects.create(name="Мать")
    ClientRelationship.objects.create(
        parent_client=parent_client,
        child_client=child_client,
        relation_type=rel_type,
    )

    own_cert = Certificate.objects.create(
        certificate_number="CERT-2026-2001",
        client=parent_client,
        student_full_name="Родитель",
        study_plan_name="Course 1",
    )
    child_cert = Certificate.objects.create(
        certificate_number="CERT-2026-2002",
        client=child_client,
        student_full_name="Ребёнок",
        study_plan_name="Kids 1",
    )
    stranger_cert = Certificate.objects.create(
        certificate_number="CERT-2026-2003",
        client=stranger_client,
        student_full_name="Чужой",
        study_plan_name="Course 2",
    )

    api = APIClient()
    api.force_authenticate(user=parent_user)

    my_res = api.get("/api/education/my-certificates/")
    assert my_res.status_code == 200
    nums = {item["certificate_number"] for item in my_res.json()}
    assert nums == {"CERT-2026-2001", "CERT-2026-2002"}

    assert api.get(f"/api/education/certificates/{child_cert.id}/download/").status_code == 200
    assert (
        api.get(f"/api/education/certificates/{child_cert.id}/download/?unsigned=1").status_code
        == 403
    )
    assert api.get(f"/api/education/certificates/{stranger_cert.id}/download/").status_code == 403

    # Сотрудник может скачать версию без печати и подписи для ручного подписания
    _, mgr_emp = _create_staff("cert_dl_mgr", EmployeeRole.MANAGER)
    api.force_authenticate(user=mgr_emp.user)
    unsigned_res = api.get(f"/api/education/certificates/{child_cert.id}/download/?unsigned=1")
    assert unsigned_res.status_code == 200
    assert "-unsigned.pdf" in unsigned_res["Content-Disposition"]

    # Чужой ученик не может скачать ни родителя, ни ребёнка
    api.force_authenticate(user=stranger_user)
    assert api.get(f"/api/education/certificates/{own_cert.id}/preview/").status_code == 403

    # Проверяем троттлинг: при лимите 2/min третий запрос возвращает 429
    cache.clear()
    monkeypatch.setattr(
        "src.authn.throttles.CertificateDownloadThrottle.get_rate",
        lambda _self: "2/min",
    )
    api.force_authenticate(user=child_user)
    assert api.get(f"/api/education/certificates/{child_cert.id}/preview/").status_code == 200
    assert api.get(f"/api/education/certificates/{child_cert.id}/download/").status_code == 200
    assert api.get(f"/api/education/certificates/{child_cert.id}/download/").status_code == 429


@pytest.mark.django_db
def test_public_certificate_verification_by_hashed_token() -> None:
    """Проверяет публичную верификацию, скрытие ПДн по умолчанию, реквизиты и заголовки."""
    cache.clear()
    school, _ = SchoolInfo.objects.get_or_create(
        id=1,
        defaults={
            "full_name": "ООО «Языковая школа Прогресс»",
            "short_name": "Школа Прогресс",
            "address": "ул. Ленина, д. 1",
            "postal_code": "101000",
        },
    )
    phone_type, _ = ContactType.objects.get_or_create(
        code="phone_ver",
        defaults={"name": "Телефон", "validation_type": "phone"},
    )
    SchoolContact.objects.get_or_create(
        school=school,
        contact_type=phone_type,
        defaults={"value": "+7 999 123-45-67", "order": 1},
    )

    _, client = _create_student("verify_stu", "CASE-VER-1")
    cert = Certificate.objects.create(
        certificate_number="CERT-2026-3001",
        client=client,
        student_full_name="Иванов Максим Иванович",
        school_full_name="ООО «Языковая школа Прогресс»",
        study_plan_name="General English A2",
        language_name="Английский",
        level_code="A2",
        level_name="Elementary",
    )

    api = APIClient()
    # Перебор по числовому ID или номеру сертификата не работает (404)
    assert api.get(f"/api/education/certificates/verify/{cert.id}/").status_code == 404
    assert api.get(f"/api/education/certificates/verify/{cert.certificate_number}/").status_code == 404

    # По умолчанию ФИО скрыто (режим «Без ПДн»), присутствуют реквизиты и заголовки
    res = api.get(f"/api/education/certificates/verify/{cert.verification_token}/")
    assert res.status_code == 200
    assert res["X-Robots-Tag"] == "noindex, nofollow, noarchive"
    assert res["Referrer-Policy"] == "no-referrer"
    assert "no-store" in res["Cache-Control"]
    assert res["Pragma"] == "no-cache"

    body = res.json()
    assert body["certificate_number"] == "CERT-2026-3001"
    assert body["status"] == CertificateStatus.ISSUED
    assert body["is_personal_data_hidden"] is True
    assert body["student_full_name"] is None
    assert body["school_requisites"]["address"] == school.address
    assert len(body["school_requisites"]["contacts"]) >= 1
    assert "client_id" not in body
    assert "level_code" not in body

    # При оформлении ПДн + согласия на публикацию ФИО отображается
    confirm_client_consent(
        client,
        contract_type=ContractType.PDN,
        sign_method=ConsentSignMethod.SMS_CODE,
    )
    confirm_client_consent(
        client,
        contract_type=ContractType.CERTIFICATE_PUBLICATION,
        sign_method=ConsentSignMethod.SMS_CODE,
    )
    res_public = api.get(f"/api/education/certificates/verify/{cert.verification_token}/")
    assert res_public.status_code == 200
    assert res_public.json()["is_personal_data_hidden"] is False
    assert res_public.json()["student_full_name"] == "Иванов Максим Иванович"

    # При отзыве базового 152-ФЗ (PDN) публикация ФИО автоматически отключается
    revoke_client_consent(
        client,
        contract_type=ContractType.PDN,
        sign_method=ConsentSignMethod.SMS_CODE,
    )
    res_after_pdn_revoke = api.get(
        f"/api/education/certificates/verify/{cert.verification_token}/"
    )
    assert res_after_pdn_revoke.status_code == 200
    assert res_after_pdn_revoke.json()["is_personal_data_hidden"] is True
    assert res_after_pdn_revoke.json()["student_full_name"] is None

    # Аннулированный сертификат помечается как revoked с причиной
    cert.status = CertificateStatus.REVOKED
    cert.revoke_reason = "Пересчёт по журналу"
    cert.save(update_fields=["status", "revoke_reason", "updated_at"])

    res_revoked = api.get(f"/api/education/certificates/verify/{cert.verification_token}/")
    assert res_revoked.status_code == 200
    assert res_revoked.json()["status"] == CertificateStatus.REVOKED
    assert res_revoked.json()["revoke_reason"] == "Пересчёт по журналу"


@pytest.mark.django_db
def test_certificate_publication_pep_consent_for_adult_and_minor() -> None:
    """Проверяет ПЭП-согласие на публикацию ФИО: взрослый сам, за ребёнка — только представитель."""
    cache.clear()
    parent_user, parent_client = _create_student("pep_parent", "CASE-PEP-P")
    child_user, child_client = _create_student("pep_child", "CASE-PEP-CH")
    child_user.birth_date = date(2014, 5, 10)
    child_user.save(update_fields=["birth_date"])

    rel_type = RelationType.objects.create(name="Мать")
    ClientRelationship.objects.create(
        parent_client=parent_client,
        child_client=child_client,
        relation_type=rel_type,
    )
    confirm_client_consent(
        parent_client,
        contract_type=ContractType.PDN,
        subject_client=child_client,
        sign_method=ConsentSignMethod.PAPER,
    )

    api = APIClient()
    # Несовершеннолетний не может подписать согласие сам
    api.force_authenticate(user=child_user)
    assert api.get("/api/users/my-certificate-publication/").json() == []
    assert (
        api.post(
            "/api/users/my-certificate-publication/",
            {"subject_client_id": child_client.id, "enabled": True, "pep_code": "1234"},
            format="json",
        ).status_code
        == 400
    )

    # Представитель может подписать по ПЭП за ребёнка (без кода — 400, с кодом — 200)
    api.force_authenticate(user=parent_user)
    assert (
        api.post(
            "/api/users/my-certificate-publication/",
            {"subject_client_id": child_client.id, "enabled": True, "pep_code": ""},
            format="json",
        ).status_code
        == 400
    )
    res_grant = api.post(
        "/api/users/my-certificate-publication/",
        {"subject_client_id": child_client.id, "enabled": True, "pep_code": "123456"},
        format="json",
    )
    assert res_grant.status_code == 200
    child_row = next(r for r in res_grant.json() if r["client_id"] == child_client.id)
    assert child_row["can_show_public_name"] is True
    assert child_row["sign_method"] == ConsentSignMethod.SMS_CODE

    # Представитель отзывает согласие
    res_revoke = api.post(
        "/api/users/my-certificate-publication/",
        {"subject_client_id": child_client.id, "enabled": False},
        format="json",
    )
    assert res_revoke.status_code == 200
    child_row_after = next(r for r in res_revoke.json() if r["client_id"] == child_client.id)
    assert child_row_after["can_show_public_name"] is False
