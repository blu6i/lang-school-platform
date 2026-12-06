"""Тесты серверных проверок коллизий, общего календаря, дневного расписания и занятости."""

from datetime import date, datetime, time, timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    Classroom,
    Language,
    Level,
)
from src.education.models import (
    AttendanceStatus,
    ElectronicJournal,
    GroupMember,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
    StudyPlanLesson,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole


@pytest.fixture
def overview_setup(db, user_factory):
    """Создаёт набор данных для проверки общего расписания, коллизий и ролей."""
    mgr_user = user_factory(email="ov-mgr@example.com")
    mgr = EmployeeProfile.objects.create(user=mgr_user, role=EmployeeRole.MANAGER)

    admin_user = user_factory(email="ov-admin@example.com")
    admin = EmployeeProfile.objects.create(user=admin_user, role=EmployeeRole.ADMIN)

    t1_user = user_factory(email="ov-t1@example.com", last_name="Иванов", first_name="Иван")
    t1 = EmployeeProfile.objects.create(user=t1_user, role=EmployeeRole.TEACHER)

    t2_user = user_factory(email="ov-t2@example.com", last_name="Петрова", first_name="Анна")
    t2 = EmployeeProfile.objects.create(user=t2_user, role=EmployeeRole.TEACHER)

    student_user = user_factory(email="ov-student@example.com")
    student = ClientProfile.objects.create(user=student_user)

    lang = Language.objects.create(name="English", code="EN")
    level = Level.objects.create(code="A1", name="Beginner")
    age_cat = AgeCategory.objects.create(name="Teens", age_from=12, age_to=17)

    room_big = Classroom.objects.create(name="Каб. 401", capacity=10)
    room_small = Classroom.objects.create(name="Каб. 402", capacity=1)
    room_free = Classroom.objects.create(name="Каб. 403", capacity=10)

    slot1 = BellSchedule.objects.create(lesson_number=1, start_time=time(9, 0), end_time=time(9, 45))
    slot2 = BellSchedule.objects.create(lesson_number=2, start_time=time(10, 0), end_time=time(10, 45))

    plan = StudyPlan.objects.create(
        name="EN A1",
        code="UP-OV-1",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=10,
    )
    l1 = StudyPlanLesson.objects.create(study_plan=plan, lesson_number=1, topic="Урок 1")
    l2 = StudyPlanLesson.objects.create(study_plan=plan, lesson_number=2, topic="Урок 2")

    target_date = timezone.localdate() + timedelta(days=5)
    g1 = StudyGroup.objects.create(
        code="EN-A1-1",
        name="EN-A1-1",
        study_plan=plan,
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=t1,
        default_classroom=room_big,
        start_date=target_date,
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    g2 = StudyGroup.objects.create(
        code="EN-A1-2",
        name="EN-A1-2",
        study_plan=plan,
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=t2,
        default_classroom=room_free,
        start_date=target_date,
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )

    # В g1 запишем 2 активных учеников (превысит вместимость room_small=1)
    c2_user = user_factory(email="ov-c2@example.com")
    c2 = ClientProfile.objects.create(user=c2_user)
    GroupMember.objects.create(group=g1, client=student, is_active=True)
    GroupMember.objects.create(group=g1, client=c2, is_active=True)

    tz = timezone.get_current_timezone()
    s1 = Schedule.objects.create(
        group=g1,
        actual_teacher=t1,
        actual_classroom=room_big,
        bell_slot=slot1,
        scheduled_start_at=timezone.make_aware(datetime.combine(target_date, slot1.start_time), tz),
        scheduled_end_at=timezone.make_aware(datetime.combine(target_date, slot1.end_time), tz),
        status=ScheduleStatus.PLANNED,
    )
    s2 = Schedule.objects.create(
        group=g1,
        actual_teacher=t1,
        actual_classroom=room_big,
        bell_slot=slot2,
        scheduled_start_at=timezone.make_aware(datetime.combine(target_date, slot2.start_time), tz),
        scheduled_end_at=timezone.make_aware(datetime.combine(target_date, slot2.end_time), tz),
        status=ScheduleStatus.PLANNED,
    )
    s3 = Schedule.objects.create(
        group=g2,
        actual_teacher=t2,
        actual_classroom=room_free,
        bell_slot=slot1,
        scheduled_start_at=timezone.make_aware(datetime.combine(target_date, slot1.start_time), tz),
        scheduled_end_at=timezone.make_aware(datetime.combine(target_date, slot1.end_time), tz),
        status=ScheduleStatus.PLANNED,
    )

    ElectronicJournal.objects.create(
        schedule=s1,
        client=student,
        attendance_status=AttendanceStatus.PRESENT,
    )
    ElectronicJournal.objects.create(
        schedule=s1,
        client=c2,
        attendance_status=AttendanceStatus.ABSENT_UNEXCUSED,
    )

    def _client(u):
        c = APIClient()
        c.force_authenticate(user=u)
        return c

    return {
        "mgr_client": _client(mgr_user),
        "admin_client": _client(admin_user),
        "t1_client": _client(t1_user),
        "student_client": _client(student_user),
        "anon_client": APIClient(),
        "mgr": mgr,
        "admin": admin,
        "t1": t1,
        "t2": t2,
        "room_big": room_big,
        "room_small": room_small,
        "room_free": room_free,
        "slot1": slot1,
        "slot2": slot2,
        "target_date": target_date,
        "g1": g1,
        "g2": g2,
        "s1": s1,
        "s2": s2,
        "s3": s3,
        "l1": l1,
        "l2": l2,
    }


def test_server_collision_checks_group_busy_and_capacity(overview_setup: dict) -> None:
    """Проверяет серверные коллизии: занятость группы, превышение вместимости кабинета."""
    api = overview_setup["admin_client"]
    target_date = overview_setup["target_date"]
    s1 = overview_setup["s1"]

    # 1. Группа g1 уже имеет занятие s2 на slot2 -> перенос s1 на slot2 (даже с другим учителем/кабинетом) даёт group_busy
    chk_group = api.post(
        f"/api/education/schedules/{s1.id}/check-collisions/",
        {
            "date": target_date.isoformat(),
            "bell_slot_id": overview_setup["slot2"].id,
            "teacher_id": overview_setup["t2"].id,
            "classroom_id": overview_setup["room_free"].id,
        },
        format="json",
    )
    assert chk_group.status_code == 200
    assert chk_group.json()["has_collisions"] is True
    assert any(c["type"] == "group_busy" for c in chk_group.json()["collisions"])

    # 2. Размер группы g1 (2 ученика) > вместимости room_small (1 место) -> classroom_capacity_exceeded + 409 при переносе
    next_day = target_date + timedelta(days=1)
    chk_cap = api.post(
        f"/api/education/schedules/{s1.id}/check-collisions/",
        {
            "date": next_day.isoformat(),
            "bell_slot_id": overview_setup["slot1"].id,
            "teacher_id": overview_setup["t1"].id,
            "classroom_id": overview_setup["room_small"].id,
        },
        format="json",
    )
    assert chk_cap.status_code == 200
    assert chk_cap.json()["has_collisions"] is True
    assert any(c["type"] == "classroom_capacity_exceeded" for c in chk_cap.json()["collisions"])

    res_cap = api.post(
        f"/api/education/schedules/{s1.id}/reschedule/",
        {
            "date": next_day.isoformat(),
            "bell_slot_id": overview_setup["slot1"].id,
            "teacher_id": overview_setup["t1"].id,
            "classroom_id": overview_setup["room_small"].id,
        },
        format="json",
    )
    assert res_cap.status_code == 409


def test_schedule_overview_endpoints_rbac_and_boundaries(overview_setup: dict) -> None:
    """Проверяет RBAC и граничные данные для календаря, дневного расписания и матрицы занятости."""
    target_date: date = overview_setup["target_date"]
    month_str = target_date.strftime("%Y-%m")

    # Аноним и ученик не имеют доступа
    assert overview_setup["anon_client"].get("/api/education/schedule/calendar/").status_code == 401
    assert overview_setup["student_client"].get("/api/education/schedule/calendar/").status_code == 403
    assert overview_setup["student_client"].get("/api/education/schedule/day/").status_code == 403
    assert overview_setup["student_client"].get("/api/education/schedule/occupancy/").status_code == 403

    # Невалидные даты и месяцы -> 400
    mgr = overview_setup["mgr_client"]
    assert mgr.get("/api/education/schedule/calendar/?month=bad").status_code == 400
    assert mgr.get("/api/education/schedule/calendar/?month=2026-13").status_code == 400
    assert mgr.get("/api/education/schedule/day/?date=not-a-date").status_code == 400
    assert mgr.get("/api/education/schedule/occupancy/?date=2026-99-99").status_code == 400

    # Менеджер/админ видит все 3 урока в этот день
    cal_mgr = mgr.get(f"/api/education/schedule/calendar/?month={month_str}")
    assert cal_mgr.status_code == 200
    day_entry = next(d for d in cal_mgr.json()["days"] if d["date"] == target_date.isoformat())
    assert day_entry["lessons_count"] == 3

    day_mgr = mgr.get(f"/api/education/schedule/day/?date={target_date.isoformat()}")
    assert day_mgr.status_code == 200
    assert day_mgr.json()["count"] == 3
    s1_item = next(r for r in day_mgr.json()["results"] if r["id"] == overview_setup["s1"].id)
    assert s1_item["attendance_present"] == 1
    assert s1_item["attendance_total"] == 2
    assert s1_item["attendance_percent"] == 50

    occ_mgr = mgr.get(f"/api/education/schedule/occupancy/?date={target_date.isoformat()}")
    assert occ_mgr.status_code == 200
    assert len(occ_mgr.json()["classrooms"]) == 3
    assert len(occ_mgr.json()["teachers"]) == 2
    assert len(occ_mgr.json()["lessons"]) == 3

    # Преподаватель t1 видит только свои 2 урока, без чужих аудиторий и чужих преподавателей
    t1_api = overview_setup["t1_client"]
    cal_t1 = t1_api.get(f"/api/education/schedule/calendar/?month={month_str}")
    assert cal_t1.status_code == 200
    t1_day_entry = next(d for d in cal_t1.json()["days"] if d["date"] == target_date.isoformat())
    assert t1_day_entry["lessons_count"] == 2

    day_t1 = t1_api.get(f"/api/education/schedule/day/?date={target_date.isoformat()}")
    assert day_t1.status_code == 200
    assert day_t1.json()["count"] == 2

    occ_t1 = t1_api.get(f"/api/education/schedule/occupancy/?date={target_date.isoformat()}")
    assert occ_t1.status_code == 200
    assert occ_t1.json()["classrooms"] == []
    assert len(occ_t1.json()["teachers"]) == 1
    assert len(occ_t1.json()["lessons"]) == 2
