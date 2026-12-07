"""Тесты ролевой матрицы доступа (Руководитель, Администратор, Методист, Преподаватель)."""

from collections.abc import Callable
from datetime import date, time, timedelta

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    Classroom,
    Language,
    Level,
)
from src.education.group_services import ScheduleSlotInput, create_study_group
from src.education.models import StudyGroupLifecycleStatus, StudyPlan, StudyPlanLesson
from src.users.models import EmployeeProfile, EmployeeRole

User = get_user_model()


def _auth_crm(
    user_factory: Callable[..., User],
    *,
    email: str,
    role: str,
) -> tuple[APIClient, EmployeeProfile]:
    """Создаёт сотрудника с указанной ролью и авторизует его на портале CRM."""
    client = APIClient()
    user = user_factory(email=email, password="StrongPassword99!")
    emp = EmployeeProfile.objects.create(user=user, role=role, is_active=True)
    resp = client.post(
        "/api/auth/login",
        {"email": user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    )
    assert resp.status_code == 200
    tokens = resp.json()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        HTTP_X_PORTAL="crm",
    )
    return client, emp


@pytest.fixture
def rbac_setup(db, user_factory: Callable[..., User]) -> dict:
    """Подготавливает тестовые данные и клиентов для всех 4 ролей CRM."""
    lang = Language.objects.create(code="fr", name="Французский", is_active=True)
    level = Level.objects.create(code="A1", name="Beginner", order=1, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="adults",
        name="Взрослые",
        age_from=18,
        age_to=99,
        is_active=True,
    )
    classroom = Classroom.objects.create(
        name="Каб. 401",
        floor=4,
        capacity=12,
        is_active=True,
    )
    bell = BellSchedule.objects.create(
        lesson_number=1,
        start_time=time(11, 0),
        end_time=time(11, 45),
        is_active=True,
    )
    plan = StudyPlan.objects.create(
        name="Французский A1",
        code="UP-FR-A1",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=10,
        is_active=True,
    )
    StudyPlanLesson.objects.create(study_plan=plan, lesson_number=1, topic="Урок 1")

    admin_c, _ = _auth_crm(user_factory, email="rbac_admin@example.com", role=EmployeeRole.ADMIN)
    mgr_c, _ = _auth_crm(user_factory, email="rbac_mgr@example.com", role=EmployeeRole.MANAGER)
    meth_c, _ = _auth_crm(user_factory, email="rbac_meth@example.com", role=EmployeeRole.METHODIST)
    tch_c, tch = _auth_crm(user_factory, email="rbac_tch@example.com", role=EmployeeRole.TEACHER)

    group = create_study_group(
        code="FR-RBAC-1",
        study_plan=plan,
        teacher=tch,
        classroom=classroom,
        start_date=date.today() + timedelta(days=3),
        slots=[ScheduleSlotInput(weekday=0, bell_slot=bell)],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
    )
    return {
        "admin": admin_c,
        "manager": mgr_c,
        "methodist": meth_c,
        "teacher": tch_c,
        "teacher_profile": tch,
        "plan": plan,
        "group": group,
        "lang": lang,
        "level": level,
        "age_cat": age_cat,
        "classroom": classroom,
        "bell": bell,
    }


@pytest.mark.django_db
def test_rbac_study_plans_access(rbac_setup: dict) -> None:
    """Учебные планы доступны методисту и руководителю, но закрыты администратору и преподавателю."""
    plan: StudyPlan = rbac_setup["plan"]
    assert rbac_setup["methodist"].get("/api/education/study-plans/").status_code == 200
    assert rbac_setup["admin"].get("/api/education/study-plans/").status_code == 200
    assert rbac_setup["manager"].get("/api/education/study-plans/").status_code == 403
    assert rbac_setup["teacher"].get("/api/education/study-plans/").status_code == 403

    copy_payload = {"name": "Французский A1 Копия", "code": "UP-FR-A1-COPY"}
    assert rbac_setup["manager"].post(f"/api/education/study-plans/{plan.id}/copy/", copy_payload, format="json").status_code == 403
    assert rbac_setup["methodist"].post(f"/api/education/study-plans/{plan.id}/copy/", copy_payload, format="json").status_code == 201


@pytest.mark.django_db
def test_rbac_groups_create_archive_and_read(rbac_setup: dict) -> None:
    """Создавать и архивировать группы может только руководитель; читать — все роли CRM."""
    group = rbac_setup["group"]
    for role_key in ("admin", "manager", "methodist", "teacher"):
        assert rbac_setup[role_key].get(f"/api/education/groups/{group.id}/").status_code == 200

    # Администратор, методист и преподаватель не могут создавать или архивировать группы
    create_payload = {
        "code": "FR-RBAC-2",
        "study_plan_id": rbac_setup["plan"].id,
        "default_teacher_id": rbac_setup["teacher_profile"].id,
        "default_classroom_id": rbac_setup["classroom"].id,
        "start_date": (date.today() + timedelta(days=4)).isoformat(),
        "slots": [{"weekday": 2, "bell_slot_id": rbac_setup["bell"].id}],
    }
    assert rbac_setup["manager"].post("/api/education/groups/", create_payload, format="json").status_code == 403
    assert rbac_setup["methodist"].post("/api/education/groups/", create_payload, format="json").status_code == 403
    assert rbac_setup["teacher"].post("/api/education/groups/", create_payload, format="json").status_code == 403
    assert rbac_setup["admin"].post("/api/education/groups/", create_payload, format="json").status_code == 201

    assert rbac_setup["manager"].post(f"/api/education/groups/{group.id}/archive/").status_code == 403
    assert rbac_setup["methodist"].post(f"/api/education/groups/{group.id}/archive/").status_code == 403
    assert rbac_setup["admin"].post(f"/api/education/groups/{group.id}/archive/").status_code == 200


@pytest.mark.django_db
def test_rbac_teachers_classrooms_clients_and_applications(rbac_setup: dict) -> None:
    """Проверяет матрицу доступа к преподавателям, кабинетам, клиентам и заявкам."""
    tch = rbac_setup["teacher_profile"]
    # Преподаватели: admin/manager/methodist читают список, teacher не читает список; меняет только admin
    assert rbac_setup["admin"].get("/api/users/teachers/").status_code == 200
    assert rbac_setup["manager"].get("/api/users/teachers/").status_code == 200
    assert rbac_setup["methodist"].get("/api/users/teachers/").status_code == 200
    assert rbac_setup["teacher"].get("/api/users/teachers/").status_code == 403

    assert rbac_setup["manager"].post(f"/api/users/teachers/{tch.id}/status/", {"status": "archived"}, format="json").status_code == 403
    assert rbac_setup["methodist"].post(f"/api/users/teachers/{tch.id}/status/", {"status": "archived"}, format="json").status_code == 403

    # Кабинеты/справочники: меняет только руководитель (admin)
    assert rbac_setup["manager"].post("/api/dictionaries/languages/", {"code": "es", "name": "Испанский"}, format="json").status_code == 403
    assert rbac_setup["methodist"].post("/api/dictionaries/languages/", {"code": "es", "name": "Испанский"}, format="json").status_code == 403
    assert rbac_setup["admin"].post("/api/dictionaries/languages/", {"code": "es", "name": "Испанский"}, format="json").status_code == 201

    # Клиенты и заявки: только руководитель и администратор (manager)
    assert rbac_setup["admin"].get("/api/users/clients/").status_code == 200
    assert rbac_setup["manager"].get("/api/users/clients/").status_code == 200
    assert rbac_setup["methodist"].get("/api/users/clients/").status_code == 403
    assert rbac_setup["teacher"].get("/api/users/clients/").status_code == 403

    assert rbac_setup["admin"].get("/api/admissions/applications/").status_code == 200
    assert rbac_setup["manager"].get("/api/admissions/applications/").status_code == 200
    assert rbac_setup["methodist"].get("/api/admissions/applications/").status_code == 403
    assert rbac_setup["teacher"].get("/api/admissions/applications/").status_code == 403
