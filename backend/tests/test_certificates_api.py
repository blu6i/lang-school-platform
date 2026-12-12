"""API, RBAC и throttle-тесты эндпоинтов цифровых сертификатов."""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from src.dictionaries.models import AgeCategory, Language, Level, RelationType
from src.education.models import Certificate, CertificateStatus, StudyGroup, StudyPlan
from src.users.models import (
    ClientProfile,
    ClientRelationship,
    EmployeeProfile,
    EmployeeRole,
    User,
)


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
    """Проверяет публичную верификацию по токену, статус отзыва и защиту от перебора ID."""
    cache.clear()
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

    # По криптостойкому verification_token отдаются публичные поля без внутренних ID и level_code
    res = api.get(f"/api/education/certificates/verify/{cert.verification_token}/")
    assert res.status_code == 200
    body = res.json()
    assert body["certificate_number"] == "CERT-2026-3001"
    assert body["status"] == CertificateStatus.ISSUED
    assert body["student_full_name"] == "Иванов Максим Иванович"
    assert "client_id" not in body
    assert "level_code" not in body

    # Аннулированный сертификат помечается как revoked с причиной
    cert.status = CertificateStatus.REVOKED
    cert.revoke_reason = "Пересчёт по журналу"
    cert.save(update_fields=["status", "revoke_reason", "updated_at"])

    res_revoked = api.get(f"/api/education/certificates/verify/{cert.verification_token}/")
    assert res_revoked.status_code == 200
    assert res_revoked.json()["status"] == CertificateStatus.REVOKED
    assert res_revoked.json()["revoke_reason"] == "Пересчёт по журналу"
