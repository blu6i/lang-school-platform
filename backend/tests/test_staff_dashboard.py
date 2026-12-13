"""Тесты API рабочего стола сотрудников CRM (`GET /api/education/dashboard/`)."""

from datetime import datetime, time, timedelta

import pytest
from django.utils import timezone

from src.admissions.models import ApplicationStatus, GroupApplication
from src.dictionaries.models import AgeCategory, Classroom, Language, Level
from src.education.models import (
    AttendanceStatus,
    ElectronicJournal,
    GroupLesson,
    GroupMember,
    LessonGrade,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
    StudyPlanLesson,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole


@pytest.fixture
def dashboard_seed(db, user_factory):
    """Создаёт базовые данные школы, сотрудников всех ролей, группу и ученика."""
    lang = Language.objects.create(code="en", name="Английский", is_active=True)
    level = Level.objects.create(code="A2", name="Базовый", order=1, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="adults", name="Взрослые", age_from=18, age_to=99, is_active=True
    )
    classroom = Classroom.objects.create(name="Каб. 101", capacity=10, is_active=True)
    plan = StudyPlan.objects.create(
        name="Английский A2",
        code="UP-EN-A2",
        language=lang,
        level=level,
        age_category=age_cat,
        is_active=True,
    )
    StudyPlanLesson.objects.create(study_plan=plan, lesson_number=1, topic="Введение")

    employees = {}
    for role, username in [
        (EmployeeRole.ADMIN, "dash_admin"),
        (EmployeeRole.MANAGER, "dash_manager"),
        (EmployeeRole.METHODIST, "dash_methodist"),
        (EmployeeRole.TEACHER, "dash_teacher"),
    ]:
        u = user_factory(username=username, first_name="Иван", last_name="Тестов")
        employees[role] = EmployeeProfile.objects.create(
            user=u, role=role, is_active=True
        )

    today = timezone.localdate()
    active_group = StudyGroup.objects.create(
        code="GRP-EN-1",
        name="Английский 1",
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=employees[EmployeeRole.TEACHER],
        default_classroom=classroom,
        study_plan=plan,
        start_date=today - timedelta(days=10),
        end_date=today + timedelta(days=5),
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
        is_enrollment_open=False,
    )
    open_group = StudyGroup.objects.create(
        code="GRP-EN-OPEN",
        name="Английский набор",
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=employees[EmployeeRole.TEACHER],
        default_classroom=classroom,
        study_plan=plan,
        start_date=today + timedelta(days=2),
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
        is_enrollment_open=True,
    )

    student_user = user_factory(username="dash_student", first_name="Максим", last_name="Иванов")
    student = ClientProfile.objects.create(user=student_user)
    GroupMember.objects.create(group=active_group, client=student, is_active=True)

    gl = GroupLesson.objects.create(group=active_group, lesson_number=1, topic="Урок 1")
    now = timezone.now()
    lesson_today = Schedule.objects.create(
        group=active_group,
        group_lesson=gl,
        actual_teacher=employees[EmployeeRole.TEACHER],
        actual_classroom=classroom,
        scheduled_start_at=timezone.make_aware(
            datetime.combine(today, time(10, 0))
        ),
        scheduled_end_at=timezone.make_aware(
            datetime.combine(today, time(11, 30))
        ),
        status=ScheduleStatus.PLANNED,
    )
    # Добавим 3 пропуска подряд для проверки триггера прогулов
    for offset in (3, 2, 1):
        past_dt = now - timedelta(days=offset)
        past_sched = Schedule.objects.create(
            group=active_group,
            group_lesson=gl,
            actual_teacher=employees[EmployeeRole.TEACHER],
            actual_classroom=classroom,
            scheduled_start_at=past_dt - timedelta(hours=1),
            scheduled_end_at=past_dt,
            status=ScheduleStatus.COMPLETED,
        )
        ej = ElectronicJournal.objects.create(
            schedule=past_sched,
            client=student,
            attendance_status=AttendanceStatus.ABSENT_UNEXCUSED,
        )
        LessonGrade.objects.create(electronic_journal=ej, special_symbol="Н")

    GroupApplication.objects.create(
        client_applicant=student,
        target_group=open_group,
        current_status=ApplicationStatus.NEW,
    )

    return {
        "employees": employees,
        "student_user": student_user,
        "active_group": active_group,
        "open_group": open_group,
        "lesson_today": lesson_today,
    }


def test_dashboard_manager_returns_notifications_and_open_groups(api_client, dashboard_seed):
    """Администратор (`manager`) получает KPI, уведомления (заявки, прогулы, выпуск) и наборы."""
    manager = dashboard_seed["employees"][EmployeeRole.MANAGER]
    api_client.force_authenticate(user=manager.user)
    resp = api_client.get("/api/education/dashboard/", HTTP_X_PORTAL="crm")
    assert resp.status_code == 200
    data = resp.json()
    assert data["role"] == EmployeeRole.MANAGER
    assert len(data["kpis"]) == 5
    categories = {item["category"] for item in data["notifications"]}
    assert "application" in categories
    assert "truancy" in categories
    assert "graduation" in categories
    assert len(data["open_groups"]) == 1
    assert data["open_groups"][0]["code"] == "GRP-EN-OPEN"


def test_dashboard_teacher_returns_today_lessons_and_unfilled(api_client, dashboard_seed):
    """Преподаватель (`teacher`) получает уроки на сегодня и список к заполнению."""
    teacher = dashboard_seed["employees"][EmployeeRole.TEACHER]
    api_client.force_authenticate(user=teacher.user)
    resp = api_client.get("/api/education/dashboard/", HTTP_X_PORTAL="crm")
    assert resp.status_code == 200
    data = resp.json()
    assert data["role"] == EmployeeRole.TEACHER
    assert len(data["kpis"]) == 2
    assert len(data["today_lessons"]) == 1
    assert data["today_lessons"][0]["group_code"] == "GRP-EN-1"
    assert isinstance(data["unfilled_journals"], list)


def test_dashboard_director_returns_directions_open_groups_and_decisions(
    api_client, dashboard_seed
):
    """Руководитель (`admin`) получает сводку по школе, направлениям, наборам и решениям."""
    admin_emp = dashboard_seed["employees"][EmployeeRole.ADMIN]
    api_client.force_authenticate(user=admin_emp.user)
    resp = api_client.get("/api/education/dashboard/", HTTP_X_PORTAL="crm")
    assert resp.status_code == 200
    data = resp.json()
    assert data["role"] == EmployeeRole.ADMIN
    assert len(data["kpis"]) == 3
    assert len(data["directions"]) == 1
    assert len(data["open_groups"]) == 1
    assert len(data["active_students"]) == 1
    assert len(data["active_groups_fill"]) == 1
    assert len(data["conversion_applications"]) == 1
    assert any(d["type_label"] == "Пустая группа" for d in data["decisions"])


def test_dashboard_methodist_returns_risk_groups_and_study_plans(api_client, dashboard_seed):
    """Методист (`methodist`) получает группы в зоне риска и учебные планы."""
    methodist = dashboard_seed["employees"][EmployeeRole.METHODIST]
    api_client.force_authenticate(user=methodist.user)
    resp = api_client.get("/api/education/dashboard/", HTTP_X_PORTAL="crm")
    assert resp.status_code == 200
    data = resp.json()
    assert data["role"] == EmployeeRole.METHODIST
    assert len(data["kpis"]) == 2
    assert len(data["risk_groups"]) == 1
    assert len(data["study_plans"]) == 1


def test_dashboard_forbidden_for_client_user(api_client, dashboard_seed):
    """Клиент (не сотрудник CRM) не имеет доступа к рабочему столу."""
    api_client.force_authenticate(user=dashboard_seed["student_user"])
    resp = api_client.get("/api/education/dashboard/", HTTP_X_PORTAL="crm")
    assert resp.status_code == 403
