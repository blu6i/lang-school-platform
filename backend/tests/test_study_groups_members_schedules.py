"""Tests for study group members, eligible clients, schedules, and lesson rescheduling."""

from collections.abc import Callable
from datetime import date, datetime, time, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    Classroom,
    Language,
    Level,
    RelationType,
)
from src.education.models import (
    GroupMembershipAction,
    GroupMembershipAudit,
    Schedule,
    ScheduleChangeAudit,
    ScheduleStatus,
    StudyGroup,
    StudyPlan,
    StudyPlanLesson,
)
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    ClientRelationship,
    EmployeeProfile,
    EmployeeRole,
    TeacherUnavailabilityAudit,
    TeacherUnavailabilityType,
)

User = get_user_model()


def _exact_years_ago(years: int) -> date:
    """Return exact date `years` ago."""
    today = date.today()
    try:
        return today.replace(year=today.year - years)
    except ValueError:
        return date(today.year - years, 2, 28)


def _next_monday() -> date:
    """Return upcoming Monday date."""
    today = date.today()
    days_ahead = (7 - today.weekday()) % 7 or 7
    return today + timedelta(days=days_ahead)


def _auth_crm(
    api_client: APIClient,
    user_factory: Callable[..., User],
    *,
    email: str,
    role: str,
) -> tuple[APIClient, EmployeeProfile]:
    """Create and authenticate a CRM employee."""
    user = user_factory(email=email, password="StrongPassword99!")
    emp = EmployeeProfile.objects.create(user=user, role=role, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        HTTP_X_PORTAL="crm",
    )
    return api_client, emp


@pytest.fixture
def group_setup(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> dict:
    """Create a group with capacity=2, age_category 12-14, 2 lessons, and 2 teachers."""
    lang = Language.objects.create(code="en-ms", name="Английский", is_active=True)
    level = Level.objects.create(code="A2-MS", name="Elementary", order=2, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="teens-ms",
        name="Подростки",
        age_from=12,
        age_to=14,
        is_active=True,
    )
    plan = StudyPlan.objects.create(
        name="English A2 Teens",
        code="UP-MS-1",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=2,
        is_active=True,
    )
    for idx in range(1, 3):
        StudyPlanLesson.objects.create(study_plan=plan, lesson_number=idx, topic=f"Topic {idx}")

    classroom = Classroom.objects.create(name="Каб. 201", floor=2, capacity=12, is_active=True)
    other_classroom = Classroom.objects.create(name="Каб. 202", floor=2, capacity=12, is_active=True)
    slot1 = BellSchedule.objects.create(
        lesson_number=1,
        start_time=time(9, 0),
        end_time=time(10, 30),
        is_active=True,
    )
    slot2 = BellSchedule.objects.create(
        lesson_number=2,
        start_time=time(10, 45),
        end_time=time(12, 15),
        is_active=True,
    )

    t1_user = user_factory(email="ms-t1@example.com", first_name="Олег", last_name="Орлов", password="StrongPassword99!")
    t1 = EmployeeProfile.objects.create(user=t1_user, role=EmployeeRole.TEACHER, is_active=True)
    t2_user = user_factory(email="ms-t2@example.com", first_name="Ирина", last_name="Белова", password="StrongPassword99!")
    t2 = EmployeeProfile.objects.create(user=t2_user, role=EmployeeRole.TEACHER, is_active=True)

    mgr_client, mgr = _auth_crm(
        api_client,
        user_factory,
        email="ms-mgr@example.com",
        role=EmployeeRole.MANAGER,
    )
    monday = _next_monday()
    group_data = mgr_client.post(
        "/api/education/groups/",
        {
            "code": "EN-A2-1",
            "study_plan_id": plan.id,
            "default_teacher_id": t1.id,
            "default_classroom_id": classroom.id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": slot1.id}],
        },
        format="json",
    ).json()
    group = StudyGroup.objects.get(pk=group_data["id"])

    return {
        "mgr_client": mgr_client,
        "mgr": mgr,
        "group": group,
        "plan": plan,
        "classroom": classroom,
        "other_classroom": other_classroom,
        "slot1": slot1,
        "slot2": slot2,
        "teacher1": t1,
        "teacher2": t2,
        "monday": monday,
    }


def _make_client(
    user_factory: Callable[..., User],
    *,
    email: str,
    age: int,
    phone: str = "+79990001122",
    first_name: str = "Максим",
    last_name: str = "Соколов",
    lifecycle_status: str = ClientLifecycleStatus.ACTIVE,
) -> ClientProfile:
    """Create a ClientProfile with exact age and lifecycle status."""
    user = user_factory(
        email=email,
        first_name=first_name,
        last_name=last_name,
        birth_date=_exact_years_ago(age),
        primary_phone=phone,
        password="StrongPassword99!",
    )
    return ClientProfile.objects.create(user=user, lifecycle_status=lifecycle_status)


def test_members_and_schedules_permissions(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_setup: dict,
) -> None:
    """Teacher can read own group members/schedules, cannot mutate; student gets 403; anon gets 401."""
    group = group_setup["group"]
    schedule = Schedule.objects.filter(group=group).first()

    # Teacher1 (assigned to group)
    t1_tokens = api_client.post(
        "/api/auth/login",
        {"email": group_setup["teacher1"].user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {t1_tokens['access']}", HTTP_X_PORTAL="crm")

    assert api_client.get(f"/api/education/groups/{group.id}/members/").status_code == 200
    assert api_client.get(f"/api/education/groups/{group.id}/schedules/").status_code == 200
    assert api_client.get(f"/api/education/groups/{group.id}/eligible-clients/").status_code == 403
    assert api_client.post(f"/api/education/groups/{group.id}/members/", {}, format="json").status_code == 403
    assert api_client.post(f"/api/education/schedules/{schedule.id}/reschedule/", {}, format="json").status_code == 403

    # Teacher2 (not assigned to group)
    t2_tokens = api_client.post(
        "/api/auth/login",
        {"email": group_setup["teacher2"].user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {t2_tokens['access']}", HTTP_X_PORTAL="crm")
    assert api_client.get(f"/api/education/groups/{group.id}/members/").status_code == 404
    assert api_client.get(f"/api/education/groups/{group.id}/schedules/").status_code == 404

    # Anonymous
    api_client.credentials()
    assert api_client.get(f"/api/education/groups/{group.id}/members/").status_code == 401


@pytest.mark.parametrize(
    ("age", "expected_status"),
    [
        (11, 400),
        (12, 201),
        (14, 201),
        (15, 400),
    ],
)
def test_add_member_age_category_boundaries(
    user_factory: Callable[..., User],
    group_setup: dict,
    age: int,
    expected_status: int,
) -> None:
    """Only clients within the group age category (12-14) can be enrolled."""
    client_api = group_setup["mgr_client"]
    group = group_setup["group"]
    student = _make_client(
        user_factory,
        email=f"age-{age}@example.com",
        age=age,
        phone=f"+799900011{age}",
    )
    resp = client_api.post(
        f"/api/education/groups/{group.id}/members/",
        {"client_id": student.id},
        format="json",
    )
    assert resp.status_code == expected_status


def test_eligible_clients_filtering_and_representative_phone(
    user_factory: Callable[..., User],
    group_setup: dict,
) -> None:
    """Eligible-clients excludes wrong age, archived, and already-enrolled; members show parent phone."""
    client_api = group_setup["mgr_client"]
    group = group_setup["group"]

    rel_type = RelationType.objects.create(name="Родитель", is_active=True)
    parent = _make_client(user_factory, email="parent-ms@example.com", age=38, phone="+79995550001")
    child_ok = _make_client(user_factory, email="child-ok@example.com", age=13, phone="+79995550002", last_name="Волков")
    ClientRelationship.objects.create(parent_client=parent, child_client=child_ok, relation_type=rel_type)

    _make_client(user_factory, email="child-young@example.com", age=10, phone="+79995550003")
    _make_client(
        user_factory,
        email="child-arch@example.com",
        age=13,
        phone="+79995550004",
        lifecycle_status=ClientLifecycleStatus.ARCHIVED,
    )

    eligible = client_api.get(f"/api/education/groups/{group.id}/eligible-clients/?search=Волков")
    assert eligible.status_code == 200
    assert eligible.json()["count"] == 1
    assert eligible.json()["results"][0]["id"] == child_ok.id

    add_resp = client_api.post(
        f"/api/education/groups/{group.id}/members/",
        {"client_id": child_ok.id},
        format="json",
    )
    assert add_resp.status_code == 201
    assert add_resp.json()["representative_phone"] == "+79995550001"

    # Already enrolled is excluded from eligible-clients
    eligible_after = client_api.get(f"/api/education/groups/{group.id}/eligible-clients/")
    assert eligible_after.json()["count"] == 0


def test_member_capacity_duplicate_remove_and_readd(
    user_factory: Callable[..., User],
    group_setup: dict,
) -> None:
    """Enforce capacity=2, duplicate 409, soft removal with audit, and re-enrollment."""
    client_api = group_setup["mgr_client"]
    group = group_setup["group"]

    s1 = _make_client(user_factory, email="cap-s1@example.com", age=12, phone="+79991110001")
    s2 = _make_client(user_factory, email="cap-s2@example.com", age=13, phone="+79991110002")
    s3 = _make_client(user_factory, email="cap-s3@example.com", age=14, phone="+79991110003")

    m1 = client_api.post(f"/api/education/groups/{group.id}/members/", {"client_id": s1.id}, format="json")
    assert m1.status_code == 201
    # Duplicate -> 409
    assert client_api.post(f"/api/education/groups/{group.id}/members/", {"client_id": s1.id}, format="json").status_code == 409

    assert client_api.post(f"/api/education/groups/{group.id}/members/", {"client_id": s2.id}, format="json").status_code == 201
    # Capacity=2 reached -> 409
    assert client_api.post(f"/api/education/groups/{group.id}/members/", {"client_id": s3.id}, format="json").status_code == 409

    # Remove m1 -> 204 & audit created
    del_resp = client_api.delete(f"/api/education/groups/{group.id}/members/{m1.json()['id']}/")
    assert del_resp.status_code == 204
    assert GroupMembershipAudit.objects.filter(
        group_member_id=m1.json()["id"],
        action_type=GroupMembershipAction.EXPELLED,
    ).exists()

    # После автозакрытия при 2/2 и отчисления ученика администратор снова открывает набор
    group.refresh_from_db()
    assert group.is_enrollment_open is False
    group.is_enrollment_open = True
    group.save(update_fields=["is_enrollment_open"])

    # Seat freed -> s3 can now enroll
    assert client_api.post(f"/api/education/groups/{group.id}/members/", {"client_id": s3.id}, format="json").status_code == 201


def test_group_schedules_filters_and_reschedule_with_collisions(
    group_setup: dict,
) -> None:
    """Filter schedules by status/date range and reschedule lessons with collision checks & audit."""
    client_api = group_setup["mgr_client"]
    group = group_setup["group"]
    monday = group_setup["monday"]
    tuesday = monday + timedelta(days=1)

    # Invalid date filter -> 400
    assert client_api.get(f"/api/education/groups/{group.id}/schedules/?date_from=bad").status_code == 400
    assert (
        client_api.get(
            f"/api/education/groups/{group.id}/schedules/?date_from={tuesday.isoformat()}&date_to={monday.isoformat()}",
        ).status_code
        == 400
    )

    list_resp = client_api.get(f"/api/education/groups/{group.id}/schedules/?status=upcoming")
    assert list_resp.status_code == 200
    assert list_resp.json()["count"] == 2
    assert list_resp.json()["counts"]["upcoming"] == 2
    sched_id = list_resp.json()["results"][0]["id"]

    # Create teacher1 vacation on Tuesday slot2 -> collision check returns True, reschedule returns 409
    tz = timezone.get_current_timezone()
    TeacherUnavailabilityAudit.objects.create(
        teacher_employee=group_setup["teacher1"],
        unavailability_type=TeacherUnavailabilityType.VACATION,
        unavailable_from=timezone.make_aware(datetime.combine(tuesday, time(8, 0)), tz),
        unavailable_to=timezone.make_aware(datetime.combine(tuesday, time(13, 0)), tz),
        registered_employee=group_setup["mgr"],
    )
    chk_fail = client_api.post(
        f"/api/education/schedules/{sched_id}/check-collisions/",
        {
            "date": tuesday.isoformat(),
            "bell_slot_id": group_setup["slot2"].id,
        },
        format="json",
    )
    assert chk_fail.status_code == 200
    assert chk_fail.json()["has_collisions"] is True

    res_fail = client_api.post(
        f"/api/education/schedules/{sched_id}/reschedule/",
        {
            "date": tuesday.isoformat(),
            "bell_slot_id": group_setup["slot2"].id,
        },
        format="json",
    )
    assert res_fail.status_code == 409

    # Reschedule with teacher2 & other_classroom on Tuesday slot2 -> 200 & reflected in passport
    res_ok = client_api.post(
        f"/api/education/schedules/{sched_id}/reschedule/",
        {
            "date": tuesday.isoformat(),
            "bell_slot_id": group_setup["slot2"].id,
            "teacher_id": group_setup["teacher2"].id,
            "classroom_id": group_setup["other_classroom"].id,
            "description": "Перенос из-за отпуска",
        },
        format="json",
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["is_rescheduled"] is True
    assert ScheduleChangeAudit.objects.filter(schedule_id=sched_id).exists()

    passport = client_api.get(f"/api/education/groups/{group.id}/")
    assert len(passport.json()["rescheduled_lessons"]) == 1
    assert passport.json()["rescheduled_lessons"][0]["description"] == "Перенос из-за отпуска"

    # Completed schedule cannot be rescheduled -> 409
    Schedule.objects.filter(pk=sched_id).update(status=ScheduleStatus.COMPLETED)
    assert (
        client_api.post(
            f"/api/education/schedules/{sched_id}/reschedule/",
            {
                "date": (tuesday + timedelta(days=1)).isoformat(),
                "bell_slot_id": group_setup["slot2"].id,
            },
            format="json",
        ).status_code
        == 409
    )


def test_reschedule_lesson_order_violation_flag(
    group_setup: dict,
) -> None:
    """Проверяет выставление `is_order_violated` при переносе урока 1 за урок 2."""
    client_api = group_setup["mgr_client"]
    group = group_setup["group"]
    monday = group.start_date

    initial = client_api.get(f"/api/education/groups/{group.id}/schedules/").json()["results"]
    assert len(initial) == 2
    assert initial[0]["lesson_number"] == 1
    assert initial[0]["is_order_violated"] is False
    assert initial[1]["lesson_number"] == 2
    assert initial[1]["is_order_violated"] is False

    lesson1_id = initial[0]["id"]
    after_lesson2 = monday + timedelta(days=10)
    reschedule_resp = client_api.post(
        f"/api/education/schedules/{lesson1_id}/reschedule/",
        {
            "date": after_lesson2.isoformat(),
            "bell_slot_id": group_setup["slot2"].id,
        },
        format="json",
    )
    assert reschedule_resp.status_code == 200
    assert reschedule_resp.json()["is_order_violated"] is True

    updated = client_api.get(f"/api/education/groups/{group.id}/schedules/").json()["results"]
    by_num = {item["lesson_number"]: item for item in updated}
    assert by_num[1]["is_order_violated"] is True
    assert by_num[2]["is_order_violated"] is False

    passport = client_api.get(f"/api/education/groups/{group.id}/").json()
    assert len(passport["rescheduled_lessons"]) == 1
    assert passport["rescheduled_lessons"][0]["is_order_violated"] is True


def test_cancel_and_restore_lesson_flow(
    group_setup: dict,
) -> None:
    """Проверяет отмену, восстановление в прежний слот, коллизии, RBAC и аудит."""
    mgr_api = group_setup["mgr_client"]
    teacher_api = APIClient()
    teacher_api.force_authenticate(user=group_setup["teacher1"].user)
    group = group_setup["group"]

    schedules = mgr_api.get(f"/api/education/groups/{group.id}/schedules/").json()["results"]
    sched1_id = schedules[0]["id"]
    sched2_id = schedules[1]["id"]

    # RBAC: преподаватель не может отменять/восстанавливать
    assert teacher_api.post(f"/api/education/schedules/{sched1_id}/cancel/", {}, format="json").status_code == 403
    assert teacher_api.post(f"/api/education/schedules/{sched1_id}/restore/", {}, format="json").status_code == 403

    # Отмена запланированного урока
    cancel_resp = mgr_api.post(
        f"/api/education/schedules/{sched1_id}/cancel/",
        {"description": "Болезнь преподавателя"},
        format="json",
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "canceled"
    assert ScheduleChangeAudit.objects.filter(
        schedule_id=sched1_id,
        change_type="canceled",
        description="Болезнь преподавателя",
    ).exists()

    # Повторная отмена или отмена completed -> 409
    assert mgr_api.post(f"/api/education/schedules/{sched1_id}/cancel/", {}, format="json").status_code == 409
    Schedule.objects.filter(pk=sched2_id).update(status=ScheduleStatus.COMPLETED)
    assert mgr_api.post(f"/api/education/schedules/{sched2_id}/cancel/", {}, format="json").status_code == 409
    Schedule.objects.filter(pk=sched2_id).update(status=ScheduleStatus.PLANNED)

    # Счётчик canceled в списке расписания
    list_resp = mgr_api.get(f"/api/education/groups/{group.id}/schedules/?status=canceled")
    assert list_resp.status_code == 200
    assert list_resp.json()["counts"]["canceled"] == 1
    assert len(list_resp.json()["results"]) == 1

    # Восстановление при блокировке преподавателя (отпуск) -> 409 с коллизиями
    sched1_obj = Schedule.objects.get(pk=sched1_id)
    unav = TeacherUnavailabilityAudit.objects.create(
        teacher_employee=group_setup["teacher1"],
        unavailability_type=TeacherUnavailabilityType.VACATION,
        unavailable_from=sched1_obj.scheduled_start_at - timedelta(minutes=15),
        unavailable_to=sched1_obj.scheduled_end_at + timedelta(minutes=15),
        registered_employee=group_setup["mgr"],
    )
    restore_fail = mgr_api.post(
        f"/api/education/schedules/{sched1_id}/restore/",
        {},
        format="json",
    )
    assert restore_fail.status_code == 409
    assert len(restore_fail.json()["collisions"]) >= 1
    unav.delete()

    # Слот свободен -> восстановление успешно, аудит recorded
    restore_ok = mgr_api.post(
        f"/api/education/schedules/{sched1_id}/restore/",
        {"description": "Преподаватель выздоровел"},
        format="json",
    )
    assert restore_ok.status_code == 200
    assert restore_ok.json()["status"] == "planned"
    assert ScheduleChangeAudit.objects.filter(
        schedule_id=sched1_id,
        change_type="restored",
        description="Преподаватель выздоровел",
    ).exists()


def test_restore_and_reschedule_canceled_past_forbidden_and_order_preserved(
    group_setup: dict,
) -> None:
    """Проверяет запрет восстановления на прошедшую дату и сохранение метки порядка при сдвиге."""
    mgr_api = group_setup["mgr_client"]
    group = group_setup["group"]
    monday = group.start_date
    past_date = timezone.localdate() - timedelta(days=2)
    tz = timezone.get_current_timezone()

    schedules = mgr_api.get(f"/api/education/groups/{group.id}/schedules/").json()["results"]
    sched1_id = schedules[0]["id"]

    # Отменяем 1-й урок
    assert mgr_api.post(f"/api/education/schedules/{sched1_id}/cancel/", {}, format="json").status_code == 200

    # Попытка сдвинуть отменённый урок на прошедшую дату -> 400
    assert (
        mgr_api.post(
            f"/api/education/schedules/{sched1_id}/check-collisions/",
            {"date": past_date.isoformat(), "bell_slot_id": group_setup["slot1"].id},
            format="json",
        ).status_code
        == 400
    )
    assert (
        mgr_api.post(
            f"/api/education/schedules/{sched1_id}/reschedule/",
            {"date": past_date.isoformat(), "bell_slot_id": group_setup["slot1"].id},
            format="json",
        ).status_code
        == 400
    )

    # Сдвиг отменённого 1-го урока на будущую дату позже 2-го урока -> planned + is_rescheduled + is_order_violated
    after_lesson2 = monday + timedelta(days=10)
    shifted = mgr_api.post(
        f"/api/education/schedules/{sched1_id}/reschedule/",
        {
            "date": after_lesson2.isoformat(),
            "bell_slot_id": group_setup["slot2"].id,
            "description": "Отработка отменённого урока",
        },
        format="json",
    )
    assert shifted.status_code == 200
    body = shifted.json()
    assert body["status"] == "planned"
    assert body["is_rescheduled"] is True
    assert body["is_order_violated"] is True
    assert ScheduleChangeAudit.objects.filter(schedule_id=sched1_id).count() >= 2

    # Восстановление отменённого урока, чья дата уже в прошлом -> 409
    assert mgr_api.post(f"/api/education/schedules/{sched1_id}/cancel/", {}, format="json").status_code == 200
    Schedule.objects.filter(pk=sched1_id).update(
        scheduled_start_at=timezone.make_aware(datetime.combine(past_date, time(9, 0)), tz),
        scheduled_end_at=timezone.make_aware(datetime.combine(past_date, time(9, 45)), tz),
    )
    assert mgr_api.post(f"/api/education/schedules/{sched1_id}/restore/", {}, format="json").status_code == 409

    # Архивная группа блокирует отмену и восстановление -> 409
    group.lifecycle_status = "archived"
    group.save(update_fields=["lifecycle_status"])
    assert mgr_api.post(f"/api/education/schedules/{sched1_id}/restore/", {}, format="json").status_code == 409
    assert mgr_api.post(f"/api/education/schedules/{schedules[1]['id']}/cancel/", {}, format="json").status_code == 409
