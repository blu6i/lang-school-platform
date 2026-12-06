"""Tests for electronic journal: grades (2-5, Н/У), comments, attendance %, audits, and RBAC."""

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
from src.education.models import (
    CheckpointGradeChangeAudit,
    ElectronicJournal,
    GradeAuditAction,
    GroupLessonCheckpoint,
    GroupLessonHomework,
    GroupMember,
    HomeworkGradeChangeAudit,
    LessonGradeChangeAudit,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
    StudyPlanCheckpoint,
    StudyPlanHomework,
    StudyPlanLesson,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole

User = get_user_model()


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
def journal_setup(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> dict:
    """Create a group with 1 past lesson (with 1 HW + 1 CP), 1 upcoming lesson, 2 teachers, and 2 students."""
    lang = Language.objects.create(code="en-j", name="Английский", is_active=True)
    level = Level.objects.create(code="B1-J", name="Intermediate", order=3, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="teens-j",
        name="Подростки",
        age_from=12,
        age_to=14,
        is_active=True,
    )
    plan = StudyPlan.objects.create(
        name="English B1",
        code="UP-J-1",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=10,
        is_active=True,
    )
    l1 = StudyPlanLesson.objects.create(study_plan=plan, lesson_number=1, topic="Lesson 1")
    StudyPlanHomework.objects.create(lesson=l1, title="HW 1")
    StudyPlanCheckpoint.objects.create(lesson=l1, title="CP 1")
    StudyPlanLesson.objects.create(study_plan=plan, lesson_number=2, topic="Lesson 2")

    classroom = Classroom.objects.create(name="Каб. 301", floor=3, capacity=12, is_active=True)
    slot = BellSchedule.objects.create(
        lesson_number=1,
        start_time=time(9, 0),
        end_time=time(10, 30),
        is_active=True,
    )

    t1_user = user_factory(email="j-t1@example.com", first_name="Анна", last_name="Иванова", password="StrongPassword99!")
    t1 = EmployeeProfile.objects.create(user=t1_user, role=EmployeeRole.TEACHER, is_active=True)
    t2_user = user_factory(email="j-t2@example.com", first_name="Борис", last_name="Смирнов", password="StrongPassword99!")
    t2 = EmployeeProfile.objects.create(user=t2_user, role=EmployeeRole.TEACHER, is_active=True)

    mgr_client, _mgr = _auth_crm(
        api_client,
        user_factory,
        email="j-mgr@example.com",
        role=EmployeeRole.MANAGER,
    )
    start = date.today() + timedelta(days=1)
    g_data = mgr_client.post(
        "/api/education/groups/",
        {
            "code": "EN-B1-J1",
            "study_plan_id": plan.id,
            "default_teacher_id": t1.id,
            "default_classroom_id": classroom.id,
            "start_date": start.isoformat(),
            "slots": [{"weekday": i, "bell_slot_id": slot.id} for i in range(7)],
        },
        format="json",
    ).json()
    group = StudyGroup.objects.get(pk=g_data["id"])

    schedules = list(Schedule.objects.filter(group=group).order_by("scheduled_start_at"))
    schedules[0].status = ScheduleStatus.COMPLETED
    schedules[0].save(update_fields=["status"])

    s1_user = user_factory(email="j-s1@example.com", first_name="Максим", last_name="Петров", password="StrongPassword99!")
    s1 = ClientProfile.objects.create(user=s1_user)
    s2_user = user_factory(email="j-s2@example.com", first_name="Дарья", last_name="Соколова", password="StrongPassword99!")
    s2 = ClientProfile.objects.create(user=s2_user)
    GroupMember.objects.create(group=group, client=s1, is_active=True)
    GroupMember.objects.create(group=group, client=s2, is_active=True)

    hw = GroupLessonHomework.objects.filter(group_lesson=schedules[0].group_lesson).first()
    cp = GroupLessonCheckpoint.objects.filter(group_lesson=schedules[0].group_lesson).first()

    return {
        "mgr_client": mgr_client,
        "group": group,
        "sched1": schedules[0],
        "sched2": schedules[1],
        "hw": hw,
        "cp": cp,
        "s1": s1,
        "s2": s2,
        "t1": t1,
        "t2": t2,
    }


def test_journal_permissions_own_vs_other_teacher_and_client(
    api_client: APIClient,
    user_factory: Callable[..., User],
    journal_setup: dict,
) -> None:
    """Own teacher can read & grade; other teacher gets 404; student gets 403; anon gets 401."""
    group = journal_setup["group"]
    sched1 = journal_setup["sched1"]
    s1 = journal_setup["s1"]

    # Own teacher
    t1_tokens = api_client.post(
        "/api/auth/login",
        {"email": journal_setup["t1"].user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {t1_tokens['access']}", HTTP_X_PORTAL="crm")
    assert api_client.get(f"/api/education/groups/{group.id}/journal/").status_code == 200
    assert (
        api_client.post(
            f"/api/education/groups/{group.id}/journal/grade/",
            {"schedule_id": sched1.id, "client_id": s1.id, "target_type": "lesson", "value": "5"},
            format="json",
        ).status_code
        == 200
    )

    # Other teacher -> 404
    t2_tokens = api_client.post(
        "/api/auth/login",
        {"email": journal_setup["t2"].user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {t2_tokens['access']}", HTTP_X_PORTAL="crm")
    assert api_client.get(f"/api/education/groups/{group.id}/journal/").status_code == 404

    # Student -> 403
    student_user = user_factory(email="j-forbidden@example.com", password="StrongPassword99!")
    ClientProfile.objects.create(user=student_user)
    api_client.force_authenticate(user=student_user)
    assert api_client.get(f"/api/education/groups/{group.id}/journal/").status_code == 403

    # Anon -> 401
    api_client.force_authenticate(user=None)
    api_client.credentials()
    assert api_client.get(f"/api/education/groups/{group.id}/journal/").status_code == 401


@pytest.mark.parametrize(
    ("value", "expected_status"),
    [
        ("2", 200),
        ("5", 200),
        ("Н", 200),
        ("У", 200),
        ("", 200),
        ("1", 400),
        ("6", 400),
        ("99", 400),
        ("X", 400),
    ],
)
def test_lesson_grade_validation_values(
    journal_setup: dict,
    value: str,
    expected_status: int,
) -> None:
    """Lesson grade accepts 2-5, Н, У, or clear, and rejects 1, 6, 99, X."""
    client = journal_setup["mgr_client"]
    group = journal_setup["group"]
    resp = client.post(
        f"/api/education/groups/{group.id}/journal/grade/",
        {
            "schedule_id": journal_setup["sched1"].id,
            "client_id": journal_setup["s1"].id,
            "target_type": "lesson",
            "value": value,
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize("target_type", ["homework", "checkpoint"])
@pytest.mark.parametrize(
    ("value", "expected_status"),
    [
        ("2", 200),
        ("5", 200),
        ("Н", 400),
        ("У", 400),
        ("1", 400),
    ],
)
def test_homework_and_checkpoint_reject_symbols(
    journal_setup: dict,
    target_type: str,
    value: str,
    expected_status: int,
) -> None:
    """Homework and checkpoint grades allow only 2-5 and reject Н/У."""
    client = journal_setup["mgr_client"]
    group = journal_setup["group"]
    target_id = journal_setup["hw"].id if target_type == "homework" else journal_setup["cp"].id
    resp = client.post(
        f"/api/education/groups/{group.id}/journal/grade/",
        {
            "schedule_id": journal_setup["sched1"].id,
            "client_id": journal_setup["s1"].id,
            "target_type": target_type,
            "target_id": target_id,
            "value": value,
        },
        format="json",
    )
    assert resp.status_code == expected_status


def test_journal_audits_attendance_percent_and_comments(
    journal_setup: dict,
) -> None:
    """Create/update/delete grades write audits, Н/У updates attendance %, and comments persist."""
    client = journal_setup["mgr_client"]
    group = journal_setup["group"]
    sched1 = journal_setup["sched1"]
    s1 = journal_setup["s1"]
    hw = journal_setup["hw"]
    cp = journal_setup["cp"]

    # Create -> Update -> Delete lesson grade
    assert (
        client.post(
            f"/api/education/groups/{group.id}/journal/grade/",
            {"schedule_id": sched1.id, "client_id": s1.id, "target_type": "lesson", "value": "5"},
            format="json",
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/education/groups/{group.id}/journal/grade/",
            {"schedule_id": sched1.id, "client_id": s1.id, "target_type": "lesson", "value": "Н"},
            format="json",
        ).status_code
        == 200
    )

    # Check attendance_percent = 0% (0/1 past lessons)
    mat = client.get(f"/api/education/groups/{group.id}/journal/?search=Петров")
    assert mat.status_code == 200
    assert len(mat.json()["students"]) == 1
    assert mat.json()["students"][0]["attended_lessons"] == 0
    assert mat.json()["students"][0]["total_past_lessons"] == 1
    assert mat.json()["students"][0]["attendance_percent"] == 0

    # Clear lesson grade -> restores attendance to 100% and writes DELETED audit
    assert (
        client.post(
            f"/api/education/groups/{group.id}/journal/grade/",
            {"schedule_id": sched1.id, "client_id": s1.id, "target_type": "lesson", "value": None},
            format="json",
        ).status_code
        == 200
    )
    actions = list(
        LessonGradeChangeAudit.objects.order_by("id").values_list("action_type", flat=True)
    )
    assert actions == [
        GradeAuditAction.CREATED,
        GradeAuditAction.UPDATED,
        GradeAuditAction.DELETED,
    ]

    # Homework & Checkpoint grades + audits
    client.post(
        f"/api/education/groups/{group.id}/journal/grade/",
        {"schedule_id": sched1.id, "client_id": s1.id, "target_type": "homework", "target_id": hw.id, "value": "4"},
        format="json",
    )
    client.post(
        f"/api/education/groups/{group.id}/journal/grade/",
        {"schedule_id": sched1.id, "client_id": s1.id, "target_type": "checkpoint", "target_id": cp.id, "value": "5"},
        format="json",
    )
    assert HomeworkGradeChangeAudit.objects.count() == 1
    assert CheckpointGradeChangeAudit.objects.count() == 1

    # Save comment
    c_resp = client.post(
        f"/api/education/groups/{group.id}/journal/comment/",
        {"schedule_id": sched1.id, "client_id": s1.id, "comment": "Отлично работал на уроке"},
        format="json",
    )
    assert c_resp.status_code == 200
    assert ElectronicJournal.objects.get(schedule=sched1, client=s1).comment == "Отлично работал на уроке"

    mat2 = client.get(f"/api/education/groups/{group.id}/journal/")
    s1_row = next(r for r in mat2.json()["students"] if r["client_id"] == s1.id)
    assert s1_row["attendance_percent"] == 100
    assert s1_row["cells"][str(sched1.id)]["homework_grades"][str(hw.id)] == "4"
    assert s1_row["cells"][str(sched1.id)]["checkpoint_grades"][str(cp.id)] == "5"
    assert s1_row["cells"][str(sched1.id)]["comment"] == "Отлично работал на уроке"

    # Archived group blocks grade/comment edits -> 409
    group.lifecycle_status = StudyGroupLifecycleStatus.ARCHIVED
    group.save(update_fields=["lifecycle_status"])
    assert (
        client.post(
            f"/api/education/groups/{group.id}/journal/grade/",
            {"schedule_id": sched1.id, "client_id": s1.id, "target_type": "lesson", "value": "5"},
            format="json",
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/education/groups/{group.id}/journal/comment/",
            {"schedule_id": sched1.id, "client_id": s1.id, "comment": "Поздно"},
            format="json",
        ).status_code
        == 409
    )
