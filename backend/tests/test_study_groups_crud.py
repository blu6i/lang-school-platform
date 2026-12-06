"""Tests for study groups CRUD, code generation, collision checking, RBAC, and archiving."""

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
    ClassroomUnavailabilityAudit,
    Language,
    Level,
)
from src.education.models import (
    GroupLesson,
    Schedule,
    StudyGroupLifecycleStatus,
    StudyPlan,
    StudyPlanHomework,
    StudyPlanLesson,
)
from src.users.models import (
    ClientProfile,
    EmployeeProfile,
    EmployeeRole,
    TeacherUnavailabilityAudit,
    TeacherUnavailabilityType,
)

User = get_user_model()


def _auth_crm_user(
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
def group_prereqs(user_factory: Callable[..., User]) -> dict:
    """Create language, level, age category, study plan (3 lessons), classroom, bell slots, and teacher."""
    lang = Language.objects.create(code="en", name="Английский", is_active=True)
    level = Level.objects.create(code="B2", name="Upper-Intermediate", order=4, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="teens",
        name="Подростки",
        age_from=12,
        age_to=14,
        is_active=True,
    )
    plan = StudyPlan.objects.create(
        name="English B2 Teens",
        code="UP-EN-B2",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=10,
        is_active=True,
    )
    for idx in range(1, 4):
        lesson = StudyPlanLesson.objects.create(
            study_plan=plan,
            lesson_number=idx,
            topic=f"Lesson {idx}",
        )
        StudyPlanHomework.objects.create(lesson=lesson, title=f"HW {idx}")

    classroom = Classroom.objects.create(name="Каб. 101", floor=1, capacity=12, is_active=True)
    other_classroom = Classroom.objects.create(name="Каб. 102", floor=1, capacity=12, is_active=True)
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

    t1_user = user_factory(
        email="grp-teacher-1@example.com",
        first_name="Иван",
        last_name="Иванов",
        password="StrongPassword99!",
    )
    t1 = EmployeeProfile.objects.create(user=t1_user, role=EmployeeRole.TEACHER, is_active=True)

    t2_user = user_factory(
        email="grp-teacher-2@example.com",
        first_name="Пётр",
        last_name="Петров",
        password="StrongPassword99!",
    )
    t2 = EmployeeProfile.objects.create(user=t2_user, role=EmployeeRole.TEACHER, is_active=True)

    return {
        "lang": lang,
        "level": level,
        "age_cat": age_cat,
        "plan": plan,
        "classroom": classroom,
        "other_classroom": other_classroom,
        "slot1": slot1,
        "slot2": slot2,
        "teacher1": t1,
        "teacher2": t2,
    }


def _next_monday() -> date:
    """Return the upcoming Monday date."""
    today = date.today()
    days_ahead = (7 - today.weekday()) % 7 or 7
    return today + timedelta(days=days_ahead)


def test_study_groups_anonymous_returns_401(api_client: APIClient) -> None:
    """Anonymous requests to study groups endpoints return 401."""
    assert api_client.get("/api/education/groups/").status_code == 401
    assert api_client.post("/api/education/groups/", {}, format="json").status_code == 401
    assert api_client.get("/api/education/groups/next-code/").status_code == 401


def test_study_groups_client_forbidden_403(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Client portal users are forbidden from accessing study groups endpoints."""
    student_user = user_factory(email="grp-student@example.com", password="StrongPassword99!")
    ClientProfile.objects.create(user=student_user)
    api_client.force_authenticate(user=student_user)
    assert api_client.get("/api/education/groups/").status_code == 403
    assert api_client.post("/api/education/groups/", {}, format="json").status_code == 403


def test_study_groups_teacher_reads_only_own_groups(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
) -> None:
    """A teacher can read only their own groups and cannot create or archive groups."""
    mgr_client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-mgr-scope@example.com",
        role=EmployeeRole.MANAGER,
    )
    monday = _next_monday()
    g1_id = mgr_client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-1",
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    ).json()["id"]
    g2_id = mgr_client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-2",
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher2"].id,
            "default_classroom_id": group_prereqs["other_classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 1, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    ).json()["id"]

    t1_tokens = api_client.post(
        "/api/auth/login",
        {"email": group_prereqs["teacher1"].user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {t1_tokens['access']}",
        HTTP_X_PORTAL="crm",
    )

    t1_list = api_client.get("/api/education/groups/")
    assert t1_list.status_code == 200
    assert t1_list.json()["count"] == 1
    assert t1_list.json()["results"][0]["id"] == g1_id

    assert api_client.get(f"/api/education/groups/{g1_id}/").status_code == 200
    assert api_client.get(f"/api/education/groups/{g2_id}/").status_code == 404
    assert api_client.post("/api/education/groups/", {}, format="json").status_code == 403
    assert api_client.post(f"/api/education/groups/{g1_id}/archive/", {}, format="json").status_code == 403


@pytest.mark.parametrize("role", [EmployeeRole.ADMIN, EmployeeRole.MANAGER])
def test_admin_and_manager_can_create_and_generate_next_code(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
    role: str,
) -> None:
    """Admin and manager can auto-generate next code, create a group, and read its passport."""
    client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email=f"grp-{role}@example.com",
        role=role,
    )
    plan = group_prereqs["plan"]
    next_1 = client.get(f"/api/education/groups/next-code/?study_plan={plan.id}")
    assert next_1.status_code == 200
    assert next_1.json()["code"] == "EN-B2-1"
    assert client.get("/api/education/groups/next-code/").status_code == 400

    monday = _next_monday()
    create_resp = client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-1",
            "study_plan_id": plan.id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [
                {"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id},
                {"weekday": 2, "bell_slot_id": group_prereqs["slot1"].id},
            ],
            "lifecycle_status": StudyGroupLifecycleStatus.ACTIVE,
        },
        format="json",
    )
    assert create_resp.status_code == 201
    body = create_resp.json()
    assert body["code"] == "EN-B2-1"
    assert body["capacity"] == 10
    assert body["lessons_count"] == 3
    assert body["end_date"] == (monday + timedelta(days=7)).isoformat()
    assert GroupLesson.objects.filter(group_id=body["id"]).count() == 3
    assert Schedule.objects.filter(group_id=body["id"]).count() == 3

    next_2 = client.get(f"/api/education/groups/next-code/?study_plan={plan.id}")
    assert next_2.json()["code"] == "EN-B2-2"


def test_group_detail_blocks_edit_with_405(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
) -> None:
    """Editing study plan or base parameters after creation returns 405 Method Not Allowed."""
    client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-noedit@example.com",
        role=EmployeeRole.MANAGER,
    )
    monday = _next_monday()
    group_id = client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-LOCK",
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    ).json()["id"]

    assert client.patch(f"/api/education/groups/{group_id}/", {"code": "NEW"}, format="json").status_code == 405
    assert client.put(f"/api/education/groups/{group_id}/", {}, format="json").status_code == 405


@pytest.mark.parametrize(
    ("code", "expected_status"),
    [
        ("A" * 64, 201),
        ("A" * 65, 400),
        ("   ", 400),
        ("", 400),
    ],
)
def test_group_code_length_and_blank_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
    code: str,
    expected_status: int,
) -> None:
    """Validate group code max_length=64 and non-blank constraints."""
    client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-code-val@example.com",
        role=EmployeeRole.MANAGER,
    )
    resp = client.post(
        "/api/education/groups/",
        {
            "code": code,
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": _next_monday().isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("slots_fn", "expected_status"),
    [
        (lambda s1, _s2: [], 400),
        (lambda s1, _s2: [{"weekday": -1, "bell_slot_id": s1}], 400),
        (lambda s1, _s2: [{"weekday": 7, "bell_slot_id": s1}], 400),
        (lambda s1, _s2: [{"weekday": 0, "bell_slot_id": s1}, {"weekday": 0, "bell_slot_id": s1}], 400),
        (lambda s1, _s2: [{"weekday": 6, "bell_slot_id": s1}], 201),
    ],
)
def test_group_slots_boundaries_and_duplicates(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
    slots_fn: Callable[[int, int], list[dict]],
    expected_status: int,
) -> None:
    """Validate weekday 0..6 range, non-empty slots, and duplicate slot rejection."""
    client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-slots-val@example.com",
        role=EmployeeRole.MANAGER,
    )
    resp = client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-SLOTS",
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": _next_monday().isoformat(),
            "slots": slots_fn(group_prereqs["slot1"].id, group_prereqs["slot2"].id),
        },
        format="json",
    )
    assert resp.status_code == expected_status


def test_group_duplicate_code_returns_409(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
) -> None:
    """Creating a group with an existing code returns 409 Conflict."""
    client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-dup-code@example.com",
        role=EmployeeRole.MANAGER,
    )
    monday = _next_monday()
    payload = {
        "code": "EN-B2-DUP",
        "study_plan_id": group_prereqs["plan"].id,
        "default_teacher_id": group_prereqs["teacher1"].id,
        "default_classroom_id": group_prereqs["classroom"].id,
        "start_date": monday.isoformat(),
        "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
    }
    assert client.post("/api/education/groups/", payload, format="json").status_code == 201
    dup = client.post(
        "/api/education/groups/",
        {**payload, "slots": [{"weekday": 3, "bell_slot_id": group_prereqs["slot2"].id}]},
        format="json",
    )
    assert dup.status_code == 409


def test_group_busy_teacher_and_classroom_collisions(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
) -> None:
    """Detect teacher_busy and classroom_busy collisions and block group creation with 409."""
    client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-col-busy@example.com",
        role=EmployeeRole.MANAGER,
    )
    monday = _next_monday()
    assert (
        client.post(
            "/api/education/groups/",
            {
                "code": "EN-B2-1",
                "study_plan_id": group_prereqs["plan"].id,
                "default_teacher_id": group_prereqs["teacher1"].id,
                "default_classroom_id": group_prereqs["classroom"].id,
                "start_date": monday.isoformat(),
                "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
            },
            format="json",
        ).status_code
        == 201
    )

    chk_teacher = client.post(
        "/api/education/groups/check-collisions/",
        {
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["other_classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    )
    assert chk_teacher.status_code == 200
    assert chk_teacher.json()["has_collisions"] is True
    assert chk_teacher.json()["collisions"][0]["type"] == "teacher_busy"

    g2_fail = client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-2",
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher2"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    )
    assert g2_fail.status_code == 409
    assert g2_fail.json()["collisions"][0]["type"] == "classroom_busy"


def test_group_unavailability_collisions_and_archive_filters(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
) -> None:
    """Detect teacher_unavailable and classroom_unavailable, archive group, and filter list."""
    client, mgr = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-col-unav@example.com",
        role=EmployeeRole.MANAGER,
    )
    monday = _next_monday()
    tuesday = monday + timedelta(days=1)
    tz = timezone.get_current_timezone()

    TeacherUnavailabilityAudit.objects.create(
        teacher_employee=group_prereqs["teacher2"],
        unavailability_type=TeacherUnavailabilityType.VACATION,
        unavailable_from=timezone.make_aware(datetime.combine(tuesday, time(8, 0)), tz),
        unavailable_to=timezone.make_aware(datetime.combine(tuesday, time(13, 0)), tz),
        registered_employee=mgr,
    )
    ClassroomUnavailabilityAudit.objects.create(
        classroom=group_prereqs["other_classroom"],
        unavailable_from=timezone.make_aware(datetime.combine(tuesday, time(8, 0)), tz),
        unavailable_to=timezone.make_aware(datetime.combine(tuesday, time(13, 0)), tz),
        employee=mgr,
        description="Ремонт",
    )

    chk_unav = client.post(
        "/api/education/groups/check-collisions/",
        {
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher2"].id,
            "default_classroom_id": group_prereqs["other_classroom"].id,
            "start_date": tuesday.isoformat(),
            "slots": [{"weekday": 1, "bell_slot_id": group_prereqs["slot2"].id}],
        },
        format="json",
    )
    assert chk_unav.status_code == 200
    assert {c["type"] for c in chk_unav.json()["collisions"]} >= {
        "teacher_unavailable",
        "classroom_unavailable",
    }

    g_id = client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-ARCH",
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    ).json()["id"]

    arch1 = client.post(f"/api/education/groups/{g_id}/archive/", {}, format="json")
    assert arch1.status_code == 200
    assert arch1.json()["lifecycle_status"] == "archived"
    assert client.post(f"/api/education/groups/{g_id}/archive/", {}, format="json").status_code == 409

    lst = client.get(
        f"/api/education/groups/?status=archived&language={group_prereqs['lang'].id}"
        f"&level={group_prereqs['level'].id}&age_category={group_prereqs['age_cat'].id}&search=ARCH",
    )
    assert lst.status_code == 200
    assert lst.json()["count"] == 1
    assert lst.json()["counts"]["archived"] == 1


def test_occupied_slots_pre_highlight_and_rbac(
    api_client: APIClient,
    user_factory: Callable[..., User],
    group_prereqs: dict,
) -> None:
    """Проверяет эндпоинт заранее занятых слотов и ограничение прав доступа."""
    teacher_client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-occ-teacher@example.com",
        role=EmployeeRole.TEACHER,
    )
    monday = _next_monday()
    forbidden = teacher_client.post(
        "/api/education/groups/occupied-slots/",
        {
            "start_date": monday.isoformat(),
            "default_teacher_id": group_prereqs["teacher1"].id,
        },
        format="json",
    )
    assert forbidden.status_code == 403

    client, _ = _auth_crm_user(
        api_client,
        user_factory,
        email="grp-occ-mgr@example.com",
        role=EmployeeRole.MANAGER,
    )
    create_resp = client.post(
        "/api/education/groups/",
        {
            "code": "EN-B2-OCC",
            "study_plan_id": group_prereqs["plan"].id,
            "default_teacher_id": group_prereqs["teacher1"].id,
            "default_classroom_id": group_prereqs["classroom"].id,
            "start_date": monday.isoformat(),
            "slots": [{"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id}],
        },
        format="json",
    )
    assert create_resp.status_code == 201

    res_teacher = client.post(
        "/api/education/groups/occupied-slots/",
        {
            "start_date": monday.isoformat(),
            "default_teacher_id": group_prereqs["teacher1"].id,
        },
        format="json",
    )
    assert res_teacher.status_code == 200
    assert {"weekday": 0, "bell_slot_id": group_prereqs["slot1"].id} in res_teacher.json()[
        "occupied_slots"
    ]

    res_other = client.post(
        "/api/education/groups/occupied-slots/",
        {
            "start_date": monday.isoformat(),
            "default_teacher_id": group_prereqs["teacher2"].id,
            "default_classroom_id": group_prereqs["other_classroom"].id,
        },
        format="json",
    )
    assert res_other.status_code == 200
    assert res_other.json()["occupied_slots"] == []
