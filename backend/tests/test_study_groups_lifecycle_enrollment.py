"""Тесты жизненного цикла учебной группы, управления набором и ограничений статусов."""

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
from src.education.models import (
    Schedule,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
    StudyPlanLesson,
)
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    EmployeeProfile,
    EmployeeRole,
)

User = get_user_model()


def _auth_crm(
    user_factory: Callable[..., User],
    *,
    email: str,
    role: str,
) -> tuple[APIClient, EmployeeProfile]:
    """Создаёт и авторизует сотрудника CRM в тестовом клиенте."""
    client = APIClient()
    user = user_factory(email=email, password="StrongPassword99!")
    emp = EmployeeProfile.objects.create(user=user, role=role, is_active=True)
    tokens = client.post(
        "/api/auth/login",
        {"email": user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        HTTP_X_PORTAL="crm",
    )
    return client, emp


def _make_student(user_factory: Callable[..., User], email: str, age_years: int = 13) -> ClientProfile:
    """Создаёт активного ученика подходящего возраста."""
    birth = date.today() - timedelta(days=age_years * 365 + 30)
    u = user_factory(
        email=email,
        password="StrongPassword99!",
        first_name="Иван",
        last_name="Тестов",
        birth_date=birth,
    )
    return ClientProfile.objects.create(
        user=u,
        lifecycle_status=ClientLifecycleStatus.ACTIVE,
    )


@pytest.fixture
def group_setup(db, user_factory: Callable[..., User]) -> dict:
    """Подготавливает справочники, план и группу с вместимостью 2 ученика."""
    lang = Language.objects.create(code="en", name="Английский", is_active=True)
    level = Level.objects.create(code="A1", name="Beginner", order=1, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="teens",
        name="Подростки",
        age_from=12,
        age_to=16,
        is_active=True,
    )
    classroom = Classroom.objects.create(
        name="Каб. 101",
        floor=1,
        capacity=12,
        is_active=True,
    )
    bell = BellSchedule.objects.create(
        lesson_number=1,
        start_time=time(10, 0),
        end_time=time(10, 45),
        is_active=True,
    )
    plan = StudyPlan.objects.create(
        name="Английский A1",
        code="UP-EN-A1",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=2,
        is_active=True,
    )
    StudyPlanLesson.objects.create(study_plan=plan, lesson_number=1, topic="Урок 1")
    StudyPlanLesson.objects.create(study_plan=plan, lesson_number=2, topic="Урок 2")

    teacher_user = user_factory(email="teacher_lc@example.com", password="StrongPassword99!")
    teacher = EmployeeProfile.objects.create(
        user=teacher_user,
        role=EmployeeRole.TEACHER,
        is_active=True,
    )
    group = create_study_group(
        code="EN-LC-1",
        study_plan=plan,
        teacher=teacher,
        classroom=classroom,
        start_date=date.today() + timedelta(days=2),
        slots=[ScheduleSlotInput(weekday=0, bell_slot=bell)],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
        is_enrollment_open=True,
    )
    return {"group": group, "plan": plan, "teacher": teacher, "classroom": classroom, "bell": bell}


@pytest.mark.django_db
def test_enrollment_rbac_admin_only(group_setup: dict, user_factory: Callable[..., User]) -> None:
    """Закрывать и открывать набор может только администратор, а не менеджер или преподаватель."""
    group: StudyGroup = group_setup["group"]
    manager_client, _ = _auth_crm(user_factory, email="mgr_lc@example.com", role=EmployeeRole.MANAGER)
    teacher_client, _ = _auth_crm(user_factory, email="tch_lc@example.com", role=EmployeeRole.TEACHER)
    admin_client, _ = _auth_crm(user_factory, email="adm_lc@example.com", role=EmployeeRole.ADMIN)

    assert manager_client.post(f"/api/education/groups/{group.id}/close-enrollment/").status_code == 403
    assert teacher_client.post(f"/api/education/groups/{group.id}/close-enrollment/").status_code == 403

    res_close = admin_client.post(f"/api/education/groups/{group.id}/close-enrollment/")
    assert res_close.status_code == 200
    assert res_close.json()["is_enrollment_open"] is False

    res_open = admin_client.post(f"/api/education/groups/{group.id}/open-enrollment/")
    assert res_open.status_code == 200
    assert res_open.json()["is_enrollment_open"] is True


@pytest.mark.django_db
def test_auto_close_enrollment_on_capacity_and_manual_block(
    group_setup: dict,
    user_factory: Callable[..., User],
) -> None:
    """Набор автоматически закрывается при заполнении группы и блокирует повторное открытие."""
    group: StudyGroup = group_setup["group"]
    admin_client, _ = _auth_crm(user_factory, email="adm_cap@example.com", role=EmployeeRole.ADMIN)
    s1 = _make_student(user_factory, "s1_cap@example.com")
    s2 = _make_student(user_factory, "s2_cap@example.com")

    # Зачисляем первого ученика — набор остаётся открытым (1/2)
    r1 = admin_client.post(f"/api/education/groups/{group.id}/members/", {"client_id": s1.id}, format="json")
    assert r1.status_code == 201
    group.refresh_from_db()
    assert group.is_enrollment_open is True

    # Зачисляем второго ученика — достигнута вместимость (2/2), набор закрывается автоматически
    r2 = admin_client.post(f"/api/education/groups/{group.id}/members/", {"client_id": s2.id}, format="json")
    assert r2.status_code == 201
    group.refresh_from_db()
    assert group.is_enrollment_open is False

    # Попытка открыть набор для заполненной группы возвращает 409
    r_open = admin_client.post(f"/api/education/groups/{group.id}/open-enrollment/")
    assert r_open.status_code == 409
    assert "заполнена" in r_open.json()["detail"].lower()


@pytest.mark.django_db
def test_closed_enrollment_blocks_member_addition(
    group_setup: dict,
    user_factory: Callable[..., User],
) -> None:
    """При закрытом наборе нельзя зачислить нового ученика, даже если есть свободные места."""
    group: StudyGroup = group_setup["group"]
    admin_client, _ = _auth_crm(user_factory, email="adm_blk@example.com", role=EmployeeRole.ADMIN)
    s1 = _make_student(user_factory, "s1_blk@example.com")

    assert admin_client.post(f"/api/education/groups/{group.id}/close-enrollment/").status_code == 200
    r_enroll = admin_client.post(
        f"/api/education/groups/{group.id}/members/",
        {"client_id": s1.id},
        format="json",
    )
    assert r_enroll.status_code == 409
    assert "набор" in r_enroll.json()["detail"].lower()


@pytest.mark.django_db
def test_completed_group_restrictions_and_journal_access(
    group_setup: dict,
    user_factory: Callable[..., User],
) -> None:
    """В завершённой группе запрещены набор и изменения расписания, но доступен журнал и архивация."""
    group: StudyGroup = group_setup["group"]
    admin_client, _ = _auth_crm(user_factory, email="adm_cmp@example.com", role=EmployeeRole.ADMIN)
    s1 = _make_student(user_factory, "s1_cmp@example.com")
    s2 = _make_student(user_factory, "s2_cmp@example.com")

    # Зачисляем первого ученика до завершения группы
    assert (
        admin_client.post(
            f"/api/education/groups/{group.id}/members/",
            {"client_id": s1.id},
            format="json",
        ).status_code
        == 201
    )

    group.lifecycle_status = StudyGroupLifecycleStatus.COMPLETED
    group.is_enrollment_open = False
    group.save(update_fields=["lifecycle_status", "is_enrollment_open"])

    # Нельзя открыть набор и зачислить нового ученика
    assert admin_client.post(f"/api/education/groups/{group.id}/open-enrollment/").status_code == 409
    assert (
        admin_client.post(
            f"/api/education/groups/{group.id}/members/",
            {"client_id": s2.id},
            format="json",
        ).status_code
        == 409
    )

    # Нельзя отменить урок
    sched = Schedule.objects.filter(group=group).order_by("scheduled_start_at").first()
    assert sched is not None
    assert admin_client.post(f"/api/education/schedules/{sched.id}/cancel/", {"description": "x"}, format="json").status_code == 409

    # Можно выставить оценку в журнале
    r_grade = admin_client.post(
        f"/api/education/groups/{group.id}/journal/grade/",
        {
            "schedule_id": sched.id,
            "client_id": s1.id,
            "target_type": "lesson",
            "value": "5",
        },
        format="json",
    )
    assert r_grade.status_code == 200

    # Можно перевести завершённую группу в архив
    r_arch = admin_client.post(f"/api/education/groups/{group.id}/archive/")
    assert r_arch.status_code == 200
    assert r_arch.json()["lifecycle_status"] == StudyGroupLifecycleStatus.ARCHIVED
    assert r_arch.json()["is_enrollment_open"] is False


@pytest.mark.django_db
def test_list_counts_and_enrollment_filter(
    group_setup: dict,
    user_factory: Callable[..., User],
) -> None:
    """Список групп возвращает счётчик completed и фильтрует по is_enrollment_open."""
    group: StudyGroup = group_setup["group"]
    admin_client, _ = _auth_crm(user_factory, email="adm_flt@example.com", role=EmployeeRole.ADMIN)

    res_open = admin_client.get("/api/education/groups/?is_enrollment_open=true")
    assert res_open.status_code == 200
    assert res_open.json()["count"] == 1
    assert "completed" in res_open.json()["counts"]

    group.is_enrollment_open = False
    group.save(update_fields=["is_enrollment_open"])

    res_open_after = admin_client.get("/api/education/groups/?is_enrollment_open=true")
    assert res_open_after.json()["count"] == 0
    res_closed = admin_client.get("/api/education/groups/?is_enrollment_open=false")
    assert res_closed.json()["count"] == 1
