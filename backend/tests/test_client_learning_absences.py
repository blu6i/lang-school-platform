"""Тесты вкладки «Обучение» клиента, планируемых пропусков, отзыва и пагинации KPI-модалок."""

from datetime import datetime, time, timedelta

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
    ClientPlannedAbsence,
    ElectronicJournal,
    GroupMember,
    LessonGrade,
    PlannedAbsenceStatus,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole


@pytest.fixture
def learning_setup(db, user_factory):
    """Создаёт клиента в двух группах с прошедшими и будущими уроками."""
    mgr_user = user_factory(email="cl-mgr@example.com")
    mgr = EmployeeProfile.objects.create(user=mgr_user, role=EmployeeRole.MANAGER)

    teacher_user = user_factory(email="cl-teacher@example.com")
    teacher = EmployeeProfile.objects.create(user=teacher_user, role=EmployeeRole.TEACHER)

    client_user = user_factory(email="cl-student@example.com", last_name="Иванов", first_name="Максим")
    client = ClientProfile.objects.create(user=client_user)

    other_user = user_factory(email="cl-other@example.com")
    ClientProfile.objects.create(user=other_user)

    lang = Language.objects.create(name="Английский", code="EN")
    level = Level.objects.create(code="B1", name="Intermediate")
    age_cat = AgeCategory.objects.create(name="Teens", age_from=12, age_to=17)
    room = Classroom.objects.create(name="Каб. 101", capacity=10)
    slot = BellSchedule.objects.create(lesson_number=1, start_time=time(10, 0), end_time=time(10, 45))

    plan = StudyPlan.objects.create(
        name="EN B1",
        code="UP-CL-1",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=10,
    )
    today = timezone.localdate()
    g1 = StudyGroup.objects.create(
        code="ENG-MIDDLE-1",
        name="ENG-MIDDLE-1",
        study_plan=plan,
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=teacher,
        default_classroom=room,
        start_date=today - timedelta(days=10),
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    g2 = StudyGroup.objects.create(
        code="ENG-SPEAK-2",
        name="ENG-SPEAK-2",
        study_plan=plan,
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=teacher,
        default_classroom=room,
        start_date=today - timedelta(days=10),
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    g3_not_member = StudyGroup.objects.create(
        code="ENG-OTHER-3",
        name="ENG-OTHER-3",
        study_plan=plan,
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=teacher,
        default_classroom=room,
        start_date=today,
        capacity=10,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    GroupMember.objects.create(group=g1, client=client, is_active=True)
    GroupMember.objects.create(group=g2, client=client, is_active=True)

    tz = timezone.get_current_timezone()
    past_d1 = today - timedelta(days=5)
    past_d2 = today - timedelta(days=2)
    future_d1 = today + timedelta(days=2)
    future_d2 = today + timedelta(days=5)

    def _mk_sched(grp, d, st):
        return Schedule.objects.create(
            group=grp,
            actual_teacher=teacher,
            actual_classroom=room,
            bell_slot=slot,
            scheduled_start_at=timezone.make_aware(datetime.combine(d, slot.start_time), tz),
            scheduled_end_at=timezone.make_aware(datetime.combine(d, slot.end_time), tz),
            status=st,
        )

    s_g1_past_present = _mk_sched(g1, past_d1, ScheduleStatus.COMPLETED)
    s_g1_past_absent = _mk_sched(g1, past_d2, ScheduleStatus.COMPLETED)
    s_g1_future = _mk_sched(g1, future_d1, ScheduleStatus.PLANNED)
    s_g2_past = _mk_sched(g2, past_d1, ScheduleStatus.PLANNED)
    s_g2_future = _mk_sched(g2, future_d2, ScheduleStatus.PLANNED)

    j1 = ElectronicJournal.objects.create(
        schedule=s_g1_past_present,
        client=client,
        attendance_status=AttendanceStatus.PRESENT,
        comment="Молодец",
    )
    LessonGrade.objects.create(electronic_journal=j1, grade_value=5)

    j2 = ElectronicJournal.objects.create(
        schedule=s_g1_past_absent,
        client=client,
        attendance_status=AttendanceStatus.ABSENT_UNEXCUSED,
        comment="Пропустил без причины",
    )
    LessonGrade.objects.create(electronic_journal=j2, special_symbol="Н")

    def _client(u):
        c = APIClient()
        c.force_authenticate(user=u)
        return c

    return {
        "mgr_api": _client(mgr_user),
        "teacher_api": _client(teacher_user),
        "student_api": _client(client_user),
        "anon_api": APIClient(),
        "mgr": mgr,
        "client": client,
        "g1": g1,
        "g2": g2,
        "g3": g3_not_member,
        "s_g1_past_present": s_g1_past_present,
        "s_g1_past_absent": s_g1_past_absent,
        "s_g1_future": s_g1_future,
        "s_g2_past": s_g2_past,
        "s_g2_future": s_g2_future,
        "today": today,
    }


def test_client_learning_absences_rbac_and_validation(learning_setup: dict) -> None:
    """Проверяет RBAC и граничную валидацию дат/групп при оформлении пропуска."""
    client = learning_setup["client"]
    today = learning_setup["today"]

    assert learning_setup["anon_api"].get(f"/api/education/clients/{client.id}/learning/").status_code == 401
    assert learning_setup["teacher_api"].get(f"/api/education/clients/{client.id}/learning/").status_code == 403
    assert learning_setup["student_api"].get(f"/api/education/clients/{client.id}/learning/").status_code == 403

    mgr = learning_setup["mgr_api"]
    assert mgr.get(f"/api/education/clients/{client.id}/learning/?date_from=bad").status_code == 400
    assert (
        mgr.post(
            f"/api/education/clients/{client.id}/absences/",
            {
                "absent_from": (today + timedelta(days=5)).isoformat(),
                "absent_to": today.isoformat(),
                "group_ids": [learning_setup["g1"].id],
            },
            format="json",
        ).status_code
        == 400
    )
    # Группа, в которой клиент не состоит
    assert (
        mgr.post(
            f"/api/education/clients/{client.id}/absences/",
            {
                "absent_from": today.isoformat(),
                "absent_to": (today + timedelta(days=3)).isoformat(),
                "group_ids": [learning_setup["g3"].id],
            },
            format="json",
        ).status_code
        == 400
    )


def test_planned_absence_create_and_revoke_mistake_and_early_return(learning_setup: dict) -> None:
    """Проверяет оформление пропуска, отзыв как ошибочный и преждевременный выход."""
    mgr = learning_setup["mgr_api"]
    client = learning_setup["client"]
    g1 = learning_setup["g1"]
    g2 = learning_setup["g2"]
    today = learning_setup["today"]

    # 1. Оформляем пропуск только на группу g2 (прошлый незаполненный planned-урок + будущий)
    abs_from = today - timedelta(days=6)
    abs_to = today + timedelta(days=7)
    create_resp = mgr.post(
        f"/api/education/clients/{client.id}/absences/",
        {
            "absent_from": abs_from.isoformat(),
            "absent_to": abs_to.isoformat(),
            "group_ids": [g2.id],
            "description": "Семейный отпуск",
        },
        format="json",
    )
    assert create_resp.status_code == 201
    abs_id = create_resp.json()["id"]

    # В БД на уроках g2 проставлен авто-У, а g1 не тронута
    assert ElectronicJournal.objects.filter(
        schedule=learning_setup["s_g2_future"],
        client=client,
        attendance_status=AttendanceStatus.ABSENT_EXCUSED,
        is_auto_absence=True,
    ).exists()
    assert not ElectronicJournal.objects.filter(
        schedule=learning_setup["s_g1_future"],
        client=client,
    ).exists()

    # В обзоре обучения: g2 имеет has_active_absence=True, g1 — False
    ov = mgr.get(f"/api/education/clients/{client.id}/learning/").json()
    by_code = {g["code"]: g for g in ov["active_groups"]}
    assert by_code["ENG-SPEAK-2"]["has_active_absence"] is True
    assert by_code["ENG-MIDDLE-1"]["has_active_absence"] is False

    # 2. Отзыв «Преждевременный выход» -> absent_to=today, прошлый урок сохраняет У, будущий освобождается
    rev_early = mgr.post(
        f"/api/education/absences/{abs_id}/revoke/",
        {"reason_type": "early_return", "comment": "Вышел раньше"},
        format="json",
    )
    assert rev_early.status_code == 200
    assert rev_early.json()["status"] == PlannedAbsenceStatus.ENDED_EARLY
    assert rev_early.json()["absent_to"] == today.isoformat()
    assert ElectronicJournal.objects.filter(
        schedule=learning_setup["s_g2_past"],
        client=client,
        attendance_status=AttendanceStatus.ABSENT_EXCUSED,
    ).exists()
    assert not ElectronicJournal.objects.filter(
        schedule=learning_setup["s_g2_future"],
        client=client,
    ).exists()

    # Повторный отзыв -> 409
    assert (
        mgr.post(
            f"/api/education/absences/{abs_id}/revoke/",
            {"reason_type": "mistake"},
            format="json",
        ).status_code
        == 409
    )

    # 3. Оформляем новый пропуск и отзываем как «Ошибочное» -> авто-У полностью снимается
    abs2 = mgr.post(
        f"/api/education/clients/{client.id}/absences/",
        {
            "absent_from": today.isoformat(),
            "absent_to": (today + timedelta(days=4)).isoformat(),
            "group_ids": [g1.id],
            "description": "Ошибка",
        },
        format="json",
    ).json()["id"]
    assert ElectronicJournal.objects.filter(schedule=learning_setup["s_g1_future"], client=client).exists()

    rev_mistake = mgr.post(
        f"/api/education/absences/{abs2}/revoke/",
        {"reason_type": "mistake", "comment": "Ошибочно"},
        format="json",
    )
    assert rev_mistake.status_code == 200
    assert rev_mistake.json()["status"] == PlannedAbsenceStatus.CANCELED
    assert ClientPlannedAbsence.objects.get(pk=abs2).revoke_reason == "Ошибочно"
    assert not ElectronicJournal.objects.filter(schedule=learning_setup["s_g1_future"], client=client).exists()


def test_client_learning_lessons_pagination_and_filters(learning_setup: dict) -> None:
    """Проверяет пагинацию и фильтры KPI-модалок (category, group, date_from, date_to)."""
    mgr = learning_setup["mgr_api"]
    client = learning_setup["client"]
    g1 = learning_setup["g1"]

    all_p1 = mgr.get(f"/api/education/clients/{client.id}/learning/lessons/?category=all&page=1&page_size=1")
    assert all_p1.status_code == 200
    assert all_p1.json()["count"] == 3
    assert len(all_p1.json()["results"]) == 1

    present = mgr.get(f"/api/education/clients/{client.id}/learning/lessons/?category=present&group={g1.id}")
    assert present.status_code == 200
    assert present.json()["count"] == 1
    assert present.json()["results"][0]["attendance_status"] == AttendanceStatus.PRESENT

    unexcused = mgr.get(f"/api/education/clients/{client.id}/learning/lessons/?category=absent_unexcused")
    assert unexcused.status_code == 200
    assert unexcused.json()["count"] == 1

    today = learning_setup["today"]
    by_date = mgr.get(
        f"/api/education/clients/{client.id}/learning/lessons/"
        f"?date_from={(today - timedelta(days=3)).isoformat()}&date_to={today.isoformat()}"
    )
    assert by_date.status_code == 200
    assert by_date.json()["count"] == 1
