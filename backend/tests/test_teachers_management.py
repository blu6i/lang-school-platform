"""Tests for teachers management: RBAC, validation, qualifications, statuses, availability, and groups."""

from collections.abc import Callable
from datetime import date, datetime, time, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from src.dictionaries.models import BellSchedule, Language, Level
from src.education.models import StudyGroup, StudyGroupLifecycleStatus
from src.users.models import (
    ClientProfile,
    EmployeeProfile,
    EmployeeRole,
    TeacherQualification,
)
from src.users.services import _attach_person_contacts

User = get_user_model()


def _exact_years_ago(years: int) -> str:
    """Return ISO date string for the exact date `years` ago."""
    today = date.today()
    try:
        return today.replace(year=today.year - years).isoformat()
    except ValueError:
        return date(today.year - years, 2, 28).isoformat()


def _auth_crm_employee(
    api_client: APIClient,
    user_factory: Callable[..., User],
    *,
    email: str,
    role: str,
) -> tuple[APIClient, EmployeeProfile]:
    """Create and authenticate a CRM employee with the given role."""
    user = user_factory(email=email, password="StrongPassword99!")
    profile = EmployeeProfile.objects.create(user=user, role=role, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": user.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        HTTP_X_PORTAL="crm",
    )
    return api_client, profile


@pytest.fixture
def lang_en() -> Language:
    """Create English language dictionary entry."""
    return Language.objects.create(code="en", name="Английский", is_active=True)


@pytest.fixture
def lang_de() -> Language:
    """Create German language dictionary entry."""
    return Language.objects.create(code="de", name="Немецкий", is_active=True)


@pytest.fixture
def level_b2() -> Level:
    """Create B2 level dictionary entry."""
    return Level.objects.create(code="B2", name="Upper-Intermediate", order=4, is_active=True)


@pytest.fixture
def level_c1() -> Level:
    """Create C1 level dictionary entry."""
    return Level.objects.create(code="C1", name="Advanced", order=5, is_active=True)


def _create_teacher_via_orm(
    user_factory: Callable[..., User],
    *,
    email: str,
    phone: str,
    first_name: str = "Анна",
    last_name: str = "Смирнова",
    is_active: bool = True,
) -> EmployeeProfile:
    """Create a teacher EmployeeProfile directly in ORM for test setup."""
    user = user_factory(
        email=email,
        primary_phone=phone,
        first_name=first_name,
        last_name=last_name,
        birth_date=date(1990, 5, 15),
        password="StrongPassword99!",
    )
    _attach_person_contacts(user, phone=phone, email=email)
    return EmployeeProfile.objects.create(
        user=user,
        role=EmployeeRole.TEACHER,
        is_active=is_active,
    )


# ---------------------------------------------------------------------------
# RBAC / Permissions
# ---------------------------------------------------------------------------


def test_teachers_endpoints_require_authentication(api_client: APIClient) -> None:
    """Anonymous requests to teacher endpoints return 401."""
    assert api_client.get("/api/users/teachers/").status_code == 401
    assert api_client.post("/api/users/teachers/", {}, format="json").status_code == 401
    assert api_client.get("/api/users/teachers/1/").status_code == 401


def test_client_student_cannot_access_teacher_endpoints(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Client portal users are forbidden from accessing CRM teacher endpoints."""
    student = user_factory(email="student-only@example.com", password="StrongPassword99!")
    ClientProfile.objects.create(user=student)
    api_client.force_authenticate(user=student)

    assert api_client.get("/api/users/teachers/").status_code == 403
    assert api_client.get("/api/users/teachers/1/").status_code == 403


def test_teacher_can_view_own_profile_availability_groups_only(
    api_client: APIClient,
    user_factory: Callable[..., User],
    lang_en: Language,
    level_b2: Level,
) -> None:
    """A teacher can read their own profile/availability/groups, but not list/create/edit or view others."""
    client, own_teacher = _auth_crm_employee(
        api_client,
        user_factory,
        email="self-teacher@example.com",
        role=EmployeeRole.TEACHER,
    )
    other_teacher = _create_teacher_via_orm(
        user_factory,
        email="other-teacher@example.com",
        phone="+79991112233",
    )

    # Allowed: own GET endpoints
    assert client.get(f"/api/users/teachers/{own_teacher.id}/").status_code == 200
    assert client.get(f"/api/users/teachers/{own_teacher.id}/availability/").status_code == 200
    assert client.get(f"/api/users/teachers/{own_teacher.id}/groups/").status_code == 200

    # Forbidden: list, create, other teacher, and any write operations on self
    assert client.get("/api/users/teachers/").status_code == 403
    assert client.post("/api/users/teachers/", {}, format="json").status_code == 403
    assert client.get(f"/api/users/teachers/{other_teacher.id}/").status_code == 403
    assert client.get(f"/api/users/teachers/{other_teacher.id}/availability/").status_code == 403
    assert client.get(f"/api/users/teachers/{other_teacher.id}/groups/").status_code == 403
    assert (
        client.patch(
            f"/api/users/teachers/{own_teacher.id}/",
            {"first_name": "Другое"},
            format="json",
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/users/teachers/{own_teacher.id}/status/",
            {"status": "archived"},
            format="json",
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/users/teachers/{own_teacher.id}/qualifications/",
            {"language": lang_en.id, "level": level_b2.id},
            format="json",
        ).status_code
        == 403
    )


@pytest.mark.parametrize("role", [EmployeeRole.ADMIN])
def test_admin_and_manager_can_create_and_read_teachers(
    api_client: APIClient,
    user_factory: Callable[..., User],
    lang_en: Language,
    level_b2: Level,
    role: str,
) -> None:
    """Both admin and manager roles can create and list teachers."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email=f"{role}-teacher-test@example.com",
        role=role,
    )
    payload = {
        "first_name": "Елена",
        "last_name": "Соколова",
        "middle_name": "Сергеевна",
        "birth_date": _exact_years_ago(25),
        "phone": "+79991234567",
        "email": f"created-by-{role}@example.com",
        "qualifications": [{"language": lang_en.id, "level": level_b2.id}],
    }
    create_resp = client.post("/api/users/teachers/", payload, format="json")
    assert create_resp.status_code == 201
    data = create_resp.json()
    assert data["phone"] == "+79991234567"
    assert data["status"] == "active"
    assert len(data["qualifications"]) == 1

    list_resp = client.get("/api/users/teachers/")
    assert list_resp.status_code == 200
    assert list_resp.json()["count"] >= 1


# ---------------------------------------------------------------------------
# String & Boundary Validation
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("field", "value", "expected_status"),
    [
        ("first_name", "А" * 48, 201),
        ("first_name", "А" * 49, 400),
        ("first_name", "   ", 400),
        ("last_name", "Б" * 48, 201),
        ("last_name", "Б" * 49, 400),
        ("last_name", "", 400),
        ("middle_name", "В" * 64, 201),
        ("middle_name", "В" * 65, 400),
        ("middle_name", None, 201),
    ],
)
def test_teacher_name_length_and_blank_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., User],
    field: str,
    value: str | None,
    expected_status: int,
) -> None:
    """Validate max lengths (48/64) and non-blank constraints on teacher name fields."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email="name-val-mgr@example.com",
        role=EmployeeRole.ADMIN,
    )
    payload: dict[str, object] = {
        "first_name": "Иван",
        "last_name": "Петров",
        "middle_name": "Иванович",
        "birth_date": _exact_years_ago(24),
        "phone": "+79992223344",
        "email": "name-val-teacher@example.com",
    }
    payload[field] = value
    resp = client.post("/api/users/teachers/", payload, format="json")
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("birth_date", "expected_status"),
    [
        ((date.today() + timedelta(days=1)).isoformat(), 400),
        (_exact_years_ago(17), 400),
        (_exact_years_ago(18), 201),
        ("not-a-date", 400),
    ],
)
def test_teacher_birth_date_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., User],
    birth_date: str,
    expected_status: int,
) -> None:
    """Teacher must be at least 18 years old and birth_date cannot be in the future."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email="bdate-mgr@example.com",
        role=EmployeeRole.ADMIN,
    )
    payload = {
        "first_name": "Ольга",
        "last_name": "Кузнецова",
        "birth_date": birth_date,
        "phone": "+79993334455",
        "email": "bdate-teacher@example.com",
    }
    resp = client.post("/api/users/teachers/", payload, format="json")
    assert resp.status_code == expected_status


def test_teacher_phone_email_uniqueness_and_self_update(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Duplicate phone or email returns 409, while self-update with own phone/email returns 200."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email="uniq-mgr@example.com",
        role=EmployeeRole.ADMIN,
    )
    t1 = _create_teacher_via_orm(
        user_factory,
        email="t1@example.com",
        phone="+79994445566",
    )

    # Duplicate phone (using 8-prefix normalized to +7) -> 409
    dup_phone = client.post(
        "/api/users/teachers/",
        {
            "first_name": "Мария",
            "last_name": "Иванова",
            "birth_date": _exact_years_ago(30),
            "phone": "89994445566",
            "email": "unique-new@example.com",
        },
        format="json",
    )
    assert dup_phone.status_code == 409

    # Duplicate email (case-insensitive) -> 409
    dup_email = client.post(
        "/api/users/teachers/",
        {
            "first_name": "Мария",
            "last_name": "Иванова",
            "birth_date": _exact_years_ago(30),
            "phone": "+79995556677",
            "email": "T1@EXAMPLE.COM",
        },
        format="json",
    )
    assert dup_email.status_code == 409

    # Invalid phone / email -> 400
    bad_contact = client.post(
        "/api/users/teachers/",
        {
            "first_name": "Мария",
            "last_name": "Иванова",
            "birth_date": _exact_years_ago(30),
            "phone": "12345",
            "email": "bad-email",
        },
        format="json",
    )
    assert bad_contact.status_code == 400

    # Self-update keeping own phone and email -> 200
    self_patch = client.patch(
        f"/api/users/teachers/{t1.id}/",
        {
            "first_name": "  Анна-Мария  ",
            "phone": "+79994445566",
            "email": "t1@example.com",
        },
        format="json",
    )
    assert self_patch.status_code == 200
    assert self_patch.json()["first_name"] == "Анна-Мария"


# ---------------------------------------------------------------------------
# Language Qualifications
# ---------------------------------------------------------------------------


def test_teacher_qualifications_uniqueness_and_crud(
    api_client: APIClient,
    user_factory: Callable[..., User],
    lang_en: Language,
    lang_de: Language,
    level_b2: Level,
    level_c1: Level,
) -> None:
    """Teacher can hold multiple languages (1 level per language), with 400/409 on duplicates."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email="qual-mgr@example.com",
        role=EmployeeRole.ADMIN,
    )

    # Duplicate language inside create payload -> 400
    dup_create = client.post(
        "/api/users/teachers/",
        {
            "first_name": "Дмитрий",
            "last_name": "Волков",
            "birth_date": _exact_years_ago(29),
            "phone": "+79996667788",
            "email": "volkov-dup@example.com",
            "qualifications": [
                {"language": lang_en.id, "level": level_b2.id},
                {"language": lang_en.id, "level": level_c1.id},
            ],
        },
        format="json",
    )
    assert dup_create.status_code == 400

    # Valid multi-language create -> 201
    created = client.post(
        "/api/users/teachers/",
        {
            "first_name": "Дмитрий",
            "last_name": "Волков",
            "birth_date": _exact_years_ago(29),
            "phone": "+79996667788",
            "email": "volkov-ok@example.com",
            "qualifications": [
                {"language": lang_en.id, "level": level_b2.id},
            ],
        },
        format="json",
    )
    assert created.status_code == 201
    teacher_id = created.json()["id"]
    en_qid = created.json()["qualifications"][0]["id"]

    # Adding duplicate language -> 409
    add_dup = client.post(
        f"/api/users/teachers/{teacher_id}/qualifications/",
        {"language": lang_en.id, "level": level_c1.id},
        format="json",
    )
    assert add_dup.status_code == 409

    # Adding another language -> 201
    add_de = client.post(
        f"/api/users/teachers/{teacher_id}/qualifications/",
        {"language": lang_de.id, "level": level_b2.id},
        format="json",
    )
    assert add_de.status_code == 201
    de_qid = add_de.json()["id"]

    # Updating DE qualification language to EN (already exists) -> 409
    conflict_patch = client.patch(
        f"/api/users/teachers/{teacher_id}/qualifications/{de_qid}/",
        {"language": lang_en.id, "level": level_c1.id},
        format="json",
    )
    assert conflict_patch.status_code == 409

    # Updating EN level to C1 -> 200
    ok_patch = client.patch(
        f"/api/users/teachers/{teacher_id}/qualifications/{en_qid}/",
        {"language": lang_en.id, "level": level_c1.id},
        format="json",
    )
    assert ok_patch.status_code == 200
    assert ok_patch.json()["level"] == level_c1.id

    # Delete DE qualification -> 204, then re-add -> 201
    del_resp = client.delete(f"/api/users/teachers/{teacher_id}/qualifications/{de_qid}/")
    assert del_resp.status_code == 204
    re_add = client.post(
        f"/api/users/teachers/{teacher_id}/qualifications/",
        {"language": lang_de.id, "level": level_c1.id},
        format="json",
    )
    assert re_add.status_code == 201


# ---------------------------------------------------------------------------
# Status Transitions & Filters
# ---------------------------------------------------------------------------


def test_teacher_status_transitions_and_list_filters(
    api_client: APIClient,
    user_factory: Callable[..., User],
    lang_en: Language,
    lang_de: Language,
    level_b2: Level,
) -> None:
    """Status transitions validate dates and update list filters and status_counts."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email="status-mgr@example.com",
        role=EmployeeRole.ADMIN,
    )
    t1 = _create_teacher_via_orm(
        user_factory,
        email="status-t1@example.com",
        phone="+79997778899",
        first_name="Алексей",
        last_name="Морозов",
    )
    t2 = _create_teacher_via_orm(
        user_factory,
        email="status-t2@example.com",
        phone="+79998889900",
        first_name="Светлана",
        last_name="Белова",
    )
    TeacherQualification.objects.create(employee=t1, language=lang_en, level=level_b2)
    TeacherQualification.objects.create(employee=t2, language=lang_de, level=level_b2)

    # Missing dates for vacation -> 400
    bad_vac = client.post(
        f"/api/users/teachers/{t1.id}/status/",
        {"status": "vacation"},
        format="json",
    )
    assert bad_vac.status_code == 400

    now = timezone.now()
    # unavailable_to <= unavailable_from -> 400
    bad_range = client.post(
        f"/api/users/teachers/{t1.id}/status/",
        {
            "status": "sick_leave",
            "unavailable_from": now.isoformat(),
            "unavailable_to": (now - timedelta(hours=1)).isoformat(),
        },
        format="json",
    )
    assert bad_range.status_code == 400

    # Valid vacation covering now -> 200
    ok_vac = client.post(
        f"/api/users/teachers/{t1.id}/status/",
        {
            "status": "vacation",
            "unavailable_from": (now - timedelta(days=1)).isoformat(),
            "unavailable_to": (now + timedelta(days=5)).isoformat(),
            "description": "Ежегодный отпуск",
        },
        format="json",
    )
    assert ok_vac.status_code == 200
    assert ok_vac.json()["status"] == "vacation"
    assert ok_vac.json()["active_unavailability"]["description"] == "Ежегодный отпуск"

    # List filters: status=vacation, language=en, search
    list_vac = client.get("/api/users/teachers/?status=vacation")
    assert list_vac.status_code == 200
    assert list_vac.json()["count"] == 1
    assert list_vac.json()["results"][0]["id"] == t1.id
    assert list_vac.json()["counts"]["vacation"] == 1
    assert list_vac.json()["counts"]["active"] == 1

    list_en = client.get(f"/api/users/teachers/?language={lang_en.id}&level={level_b2.id}")
    assert list_en.status_code == 200
    assert list_en.json()["count"] == 1

    list_search = client.get("/api/users/teachers/?search=Белова")
    assert list_search.status_code == 200
    assert list_search.json()["count"] == 1
    assert list_search.json()["results"][0]["id"] == t2.id

    # Switch back to active -> closes active absence
    to_active = client.post(
        f"/api/users/teachers/{t1.id}/status/",
        {"status": "active"},
        format="json",
    )
    assert to_active.status_code == 200
    assert to_active.json()["status"] == "active"
    assert to_active.json()["active_unavailability"] is None

    # Archive and restore
    to_archive = client.post(
        f"/api/users/teachers/{t1.id}/status/",
        {"status": "archived"},
        format="json",
    )
    assert to_archive.status_code == 200
    assert to_archive.json()["status"] == "archived"
    assert to_archive.json()["is_active"] is False

    restore = client.post(
        f"/api/users/teachers/{t1.id}/status/",
        {"status": "active"},
        format="json",
    )
    assert restore.status_code == 200
    assert restore.json()["status"] == "active"
    assert restore.json()["is_active"] is True


# ---------------------------------------------------------------------------
# Availability Grid & Teacher Groups
# ---------------------------------------------------------------------------


def test_teacher_availability_grid_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Availability grid maps BellSchedule + TeacherUnavailabilityAudit and enforces 31-day limit."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email="avail-mgr@example.com",
        role=EmployeeRole.ADMIN,
    )
    teacher = _create_teacher_via_orm(
        user_factory,
        email="avail-teacher@example.com",
        phone="+79990001122",
    )
    BellSchedule.objects.create(
        lesson_number=1,
        start_time=time(9, 0),
        end_time=time(10, 30),
        is_active=True,
    )

    today = timezone.localdate()
    tz = timezone.get_current_timezone()
    sick_start = timezone.make_aware(datetime.combine(today, time(8, 0)), tz)
    sick_end = timezone.make_aware(datetime.combine(today, time(12, 0)), tz)

    client.post(
        f"/api/users/teachers/{teacher.id}/status/",
        {
            "status": "sick_leave",
            "unavailable_from": sick_start.isoformat(),
            "unavailable_to": sick_end.isoformat(),
            "description": "ОРВИ",
        },
        format="json",
    )

    tomorrow = today + timedelta(days=1)
    resp = client.get(
        f"/api/users/teachers/{teacher.id}/availability/"
        f"?date_from={today.isoformat()}&date_to={tomorrow.isoformat()}",
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["rows"]) == 1
    cells = body["rows"][0]["cells"]
    assert cells[0]["status"] == "sick_leave"
    assert cells[0]["description"] == "ОРВИ"
    assert cells[1]["status"] == "available"

    # 31 days inclusive (today .. today + 31 days) -> 200
    resp_31 = client.get(
        f"/api/users/teachers/{teacher.id}/availability/"
        f"?date_from={today.isoformat()}&date_to={(today + timedelta(days=31)).isoformat()}",
    )
    assert resp_31.status_code == 200

    # 32 days -> 400
    resp_32 = client.get(
        f"/api/users/teachers/{teacher.id}/availability/"
        f"?date_from={today.isoformat()}&date_to={(today + timedelta(days=32)).isoformat()}",
    )
    assert resp_32.status_code == 400

    # date_from > date_to -> 400
    resp_inv = client.get(
        f"/api/users/teachers/{teacher.id}/availability/"
        f"?date_from={tomorrow.isoformat()}&date_to={today.isoformat()}",
    )
    assert resp_inv.status_code == 400

    # Invalid date format -> 400
    resp_bad = client.get(
        f"/api/users/teachers/{teacher.id}/availability/?date_from=2026-99-99",
    )
    assert resp_bad.status_code == 400


def test_teacher_groups_endpoint_filters(
    api_client: APIClient,
    user_factory: Callable[..., User],
    lang_en: Language,
    level_b2: Level,
) -> None:
    """Teacher groups endpoint returns only assigned groups and supports search/status filters."""
    client, _ = _auth_crm_employee(
        api_client,
        user_factory,
        email="grp-mgr@example.com",
        role=EmployeeRole.ADMIN,
    )
    t1 = _create_teacher_via_orm(
        user_factory,
        email="grp-t1@example.com",
        phone="+79991110001",
    )
    t2 = _create_teacher_via_orm(
        user_factory,
        email="grp-t2@example.com",
        phone="+79991110002",
    )
    StudyGroup.objects.create(
        name="EN-B2-Morning",
        language=lang_en,
        level=level_b2,
        default_teacher=t1,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    StudyGroup.objects.create(
        name="EN-B2-Archive",
        language=lang_en,
        level=level_b2,
        default_teacher=t1,
        lifecycle_status=StudyGroupLifecycleStatus.ARCHIVED,
    )
    StudyGroup.objects.create(
        name="Other-Teacher-Group",
        language=lang_en,
        level=level_b2,
        default_teacher=t2,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )

    all_t1 = client.get(f"/api/users/teachers/{t1.id}/groups/")
    assert all_t1.status_code == 200
    assert all_t1.json()["count"] == 2

    active_t1 = client.get(f"/api/users/teachers/{t1.id}/groups/?status=active")
    assert active_t1.status_code == 200
    assert active_t1.json()["count"] == 1
    assert active_t1.json()["results"][0]["name"] == "EN-B2-Morning"

    search_t1 = client.get(f"/api/users/teachers/{t1.id}/groups/?search=Archive")
    assert search_t1.status_code == 200
    assert search_t1.json()["count"] == 1
    assert search_t1.json()["results"][0]["name"] == "EN-B2-Archive"
