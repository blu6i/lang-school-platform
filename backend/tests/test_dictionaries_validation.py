"""Comprehensive validation tests for all dictionary endpoints."""

from collections.abc import Callable

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.dictionaries.models import ContactType
from src.users.models import EmployeeProfile, EmployeeRole

User = get_user_model()

pytestmark = pytest.mark.django_db


def _auth_admin_client(api_client: APIClient, user_factory: Callable[..., User]) -> APIClient:
    """Authenticate an API client as an active CRM admin."""
    admin = user_factory(email="dict-admin@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=admin, role=EmployeeRole.ADMIN, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": admin.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}", HTTP_X_PORTAL="crm")
    return api_client


# ---------------------------------------------------------------------------
# 1. School Info (/api/dictionaries/school-info/)
# ---------------------------------------------------------------------------


def _valid_school_info_payload() -> dict:
    return {
        "full_name": "Школа иностранных языков",
        "short_name": "ШИЯ",
        "address": "ул. Ленина, д. 1",
        "postal_code": "111111",
    }


@pytest.mark.parametrize(
    ("field", "value", "expected_status"),
    [
        ("full_name", "   ", 400),
        ("full_name", None, 400),
        ("full_name", "А" * 255, 200),
        ("full_name", "А" * 256, 400),
        ("short_name", "   ", 400),
        ("short_name", None, 400),
        ("short_name", "Б" * 150, 200),
        ("short_name", "Б" * 151, 400),
        ("address", "   ", 400),
        ("address", None, 400),
        ("address", "В" * 255, 200),
        ("address", "В" * 256, 400),
        ("postal_code", "   ", 400),
        ("postal_code", None, 400),
        ("postal_code", "ААААААА", 400),
        ("postal_code", "АААААА", 400),
        ("postal_code", "1111111", 400),
        ("postal_code", "11111", 400),
        ("postal_code", " 11111", 400),
        ("postal_code", "11 111", 400),
        ("postal_code", "111111", 200),
    ],
)
def test_school_info_field_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    field: str,
    value: str | None,
    expected_status: int,
) -> None:
    """Validate school info text fields and postal_code format."""
    client = _auth_admin_client(api_client, user_factory)
    payload = _valid_school_info_payload()
    if value is None:
        payload.pop(field)
    else:
        payload[field] = value

    resp = client.put("/api/dictionaries/school-info/", payload, format="json")
    assert resp.status_code == expected_status


def test_school_info_contact_missing_type_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Providing contact value without contact_type returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    payload = _valid_school_info_payload()
    payload["contacts"] = [{"value": "+79991112233"}]
    resp = client.put("/api/dictionaries/school-info/", payload, format="json")
    assert resp.status_code == 400


def test_school_info_contact_missing_value_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Providing contact_type without value returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    ct = ContactType.objects.create(code="phone", name="Телефон", validation_type="phone")
    payload = _valid_school_info_payload()
    payload["contacts"] = [{"contact_type_id": ct.pk}]
    resp = client.put("/api/dictionaries/school-info/", payload, format="json")
    assert resp.status_code == 400


# ---------------------------------------------------------------------------
# 2. Languages (/api/dictionaries/languages/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("code", "name", "expected_status"),
    [
        ("   ", "Английский", 400),
        (None, "Английский", 400),
        ("A" * 16, "Английский", 201),
        ("A" * 17, "Английский", 400),
        ("en", "   ", 400),
        ("en", None, 400),
        ("en", "Б" * 100, 201),
        ("en", "Б" * 101, 400),
    ],
)
def test_languages_field_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    code: str | None,
    name: str | None,
    expected_status: int,
) -> None:
    """Validate code and name for languages."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {}
    if code is not None:
        payload["code"] = code
    if name is not None:
        payload["name"] = name
    resp = client.post("/api/dictionaries/languages/", payload, format="json")
    assert resp.status_code == expected_status


def test_languages_duplicate_code_or_name_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Duplicate language code or name returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(
        "/api/dictionaries/languages/",
        {"code": "de", "name": "Немецкий"},
        format="json",
    ).status_code == 201

    assert client.post(
        "/api/dictionaries/languages/",
        {"code": "de", "name": "Другой"},
        format="json",
    ).status_code == 400

    assert client.post(
        "/api/dictionaries/languages/",
        {"code": "de2", "name": "Немецкий"},
        format="json",
    ).status_code == 400


# ---------------------------------------------------------------------------
# 3. Levels (/api/dictionaries/levels/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("code", "name", "expected_status"),
    [
        ("   ", "Beginner", 400),
        (None, "Beginner", 400),
        ("A" * 8, "Beginner", 201),
        ("A" * 9, "Beginner", 400),
        ("a1", "   ", 400),
        ("a1", None, 400),
        ("a1", "Б" * 100, 201),
        ("a1", "Б" * 101, 400),
    ],
)
def test_levels_field_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    code: str | None,
    name: str | None,
    expected_status: int,
) -> None:
    """Validate code and name for levels."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {"order": 0}
    if code is not None:
        payload["code"] = code
    if name is not None:
        payload["name"] = name
    resp = client.post("/api/dictionaries/levels/", payload, format="json")
    assert resp.status_code == expected_status


def test_levels_duplicate_code_or_name_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Duplicate level code or name returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(
        "/api/dictionaries/levels/",
        {"code": "b1", "name": "Intermediate", "order": 0},
        format="json",
    ).status_code == 201

    assert client.post(
        "/api/dictionaries/levels/",
        {"code": "b1", "name": "Другой", "order": 1},
        format="json",
    ).status_code == 400

    assert client.post(
        "/api/dictionaries/levels/",
        {"code": "b2", "name": "Intermediate", "order": 1},
        format="json",
    ).status_code == 400


def test_levels_order_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Validate level order rules (no negative, no gap on 1 without 0, duplicate 0 allowed)."""
    client = _auth_admin_client(api_client, user_factory)

    # order = -1 -> 400
    assert client.post(
        "/api/dictionaries/levels/",
        {"code": "l1", "name": "Level 1", "order": -1},
        format="json",
    ).status_code == 400

    # order = 1 when 0 does not exist -> 400
    assert client.post(
        "/api/dictionaries/levels/",
        {"code": "l2", "name": "Level 2", "order": 1},
        format="json",
    ).status_code == 400

    # order = 0 -> 201
    assert client.post(
        "/api/dictionaries/levels/",
        {"code": "l3", "name": "Level 3", "order": 0},
        format="json",
    ).status_code == 201

    # order = 0 again when 0 exists -> 201 (drag-and-drop)
    assert client.post(
        "/api/dictionaries/levels/",
        {"code": "l4", "name": "Level 4", "order": 0},
        format="json",
    ).status_code == 201


# ---------------------------------------------------------------------------
# 4. Age Categories (/api/dictionaries/age-categories/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("code", "name", "expected_status"),
    [
        ("   ", "Подростки", 400),
        (None, "Подростки", 400),
        ("A" * 32, "Подростки", 201),
        ("A" * 33, "Подростки", 400),
        ("teens", "   ", 400),
        ("teens", None, 400),
        ("teens", "Б" * 100, 201),
        ("teens", "Б" * 101, 400),
    ],
)
def test_age_categories_field_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    code: str | None,
    name: str | None,
    expected_status: int,
) -> None:
    """Validate code and name for age categories."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {"age_from": 12, "age_to": 17}
    if code is not None:
        payload["code"] = code
    if name is not None:
        payload["name"] = name
    resp = client.post("/api/dictionaries/age-categories/", payload, format="json")
    assert resp.status_code == expected_status


def test_age_categories_duplicate_code_or_name_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Duplicate age category code or name returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(
        "/api/dictionaries/age-categories/",
        {"code": "adults", "name": "Взрослые", "age_from": 18, "age_to": 99},
        format="json",
    ).status_code == 201

    assert client.post(
        "/api/dictionaries/age-categories/",
        {"code": "adults", "name": "Другие", "age_from": 12, "age_to": 17},
        format="json",
    ).status_code == 400

    assert client.post(
        "/api/dictionaries/age-categories/",
        {"code": "adults2", "name": "Взрослые", "age_from": 12, "age_to": 17},
        format="json",
    ).status_code == 400


@pytest.mark.parametrize(
    ("age_from", "age_to"),
    [
        (20, 15),
        (12, -1),
        (-1, 15),
        (12, 11),
        (12, "А"),
        ("А", 17),
        (12, "1.1"),
        ("1.1", 17),
        (12, "   "),
        ("   ", 17),
    ],
)
def test_age_categories_invalid_age_values_return_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    age_from: int | str,
    age_to: int | str,
) -> None:
    """Invalid age_from / age_to values return 400."""
    client = _auth_admin_client(api_client, user_factory)
    resp = client.post(
        "/api/dictionaries/age-categories/",
        {"code": "bad_age", "name": "Плохой возраст", "age_from": age_from, "age_to": age_to},
        format="json",
    )
    assert resp.status_code == 400


def test_age_categories_overlapping_ranges_return_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Overlapping or nested age ranges return 400."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(
        "/api/dictionaries/age-categories/",
        {"code": "range1", "name": "Диапазон 1", "age_from": 12, "age_to": 20},
        format="json",
    ).status_code == 201

    assert client.post(
        "/api/dictionaries/age-categories/",
        {"code": "range2", "name": "Диапазон 2", "age_from": 14, "age_to": 18},
        format="json",
    ).status_code == 400

    assert client.post(
        "/api/dictionaries/age-categories/",
        {"code": "range1", "name": "Диапазон 1", "age_from": 14, "age_to": 18},
        format="json",
    ).status_code == 400


# ---------------------------------------------------------------------------
# 5, 6, 7. Standard Code+Name Dictionaries:
#   - classroom-equipment
#   - checkpoint-types
#   - staff-positions
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "endpoint",
    [
        "/api/dictionaries/classroom-equipment/",
        "/api/dictionaries/checkpoint-types/",
        "/api/dictionaries/staff-positions/",
    ],
)
@pytest.mark.parametrize(
    ("code", "name", "expected_status"),
    [
        ("   ", "Название", 400),
        (None, "Название", 400),
        ("A" * 32, "Название", 201),
        ("A" * 33, "Название", 400),
        ("code_ok", "   ", 400),
        ("code_ok", None, 400),
        ("code_ok", "Б" * 150, 201),
        ("code_ok", "Б" * 151, 400),
    ],
)
def test_standard_code_name_dictionaries_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    endpoint: str,
    code: str | None,
    name: str | None,
    expected_status: int,
) -> None:
    """Validate code (max 32) and name (max 150) for standard dictionaries."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {}
    if code is not None:
        payload["code"] = code
    if name is not None:
        payload["name"] = name
    resp = client.post(endpoint, payload, format="json")
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    "endpoint",
    [
        "/api/dictionaries/classroom-equipment/",
        "/api/dictionaries/checkpoint-types/",
        "/api/dictionaries/staff-positions/",
    ],
)
def test_standard_code_name_dictionaries_duplicates_return_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    endpoint: str,
) -> None:
    """Duplicate code or name returns 400 for standard dictionaries."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(endpoint, {"code": "c1", "name": "N1"}, format="json").status_code == 201
    assert client.post(endpoint, {"code": "c1", "name": "N2"}, format="json").status_code == 400
    assert client.post(endpoint, {"code": "c2", "name": "N1"}, format="json").status_code == 400


# ---------------------------------------------------------------------------
# 8. Employment Types (/api/dictionaries/employment-types/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("code", "name", "expected_status"),
    [
        ("   ", "Ставка", 400),
        (None, "Ставка", 400),
        ("A" * 32, "Ставка", 201),
        ("A" * 33, "Ставка", 400),
        ("full", "   ", 400),
        ("full", None, 400),
        ("full", "Б" * 150, 201),
        ("full", "Б" * 151, 400),
    ],
)
def test_employment_types_code_name_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    code: str | None,
    name: str | None,
    expected_status: int,
) -> None:
    """Validate code and name for employment types."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {"hours_per_week": 40}
    if code is not None:
        payload["code"] = code
    if name is not None:
        payload["name"] = name
    resp = client.post("/api/dictionaries/employment-types/", payload, format="json")
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    "weekly_hours",
    [None, -1, "10a", "1-3", "1+4", "1*4", "1/4", "3.2", "   "],
)
def test_employment_types_invalid_weekly_hours_return_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    weekly_hours: int | str | None,
) -> None:
    """Invalid or missing weekly_hours returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {"code": "emp", "name": "Занятость"}
    if weekly_hours is not None:
        payload["hours_per_week"] = weekly_hours
    resp = client.post("/api/dictionaries/employment-types/", payload, format="json")
    assert resp.status_code == 400


# ---------------------------------------------------------------------------
# 9. Bell Schedules (/api/dictionaries/bell-schedules/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("lesson_number", "expected_status"),
    [
        ("   ", 400),
        (None, 400),
        (32768, 400),
        (32767, 201),
        (-1, 400),
        (4, 201),
    ],
)
def test_bell_schedules_lesson_number_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    lesson_number: int | str | None,
    expected_status: int,
) -> None:
    """Validate lesson_number for bell schedules."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {"start_time": "09:00", "end_time": "09:45"}
    if lesson_number is not None:
        payload["lesson_number"] = lesson_number
    resp = client.post("/api/dictionaries/bell-schedules/", payload, format="json")
    assert resp.status_code == expected_status


def test_bell_schedules_duplicate_lesson_number_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Duplicate lesson_number returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(
        "/api/dictionaries/bell-schedules/",
        {"lesson_number": 1, "start_time": "09:00", "end_time": "09:45"},
        format="json",
    ).status_code == 201

    assert client.post(
        "/api/dictionaries/bell-schedules/",
        {"lesson_number": 1, "start_time": "10:00", "end_time": "10:45"},
        format="json",
    ).status_code == 400


@pytest.mark.parametrize(
    ("start_time", "end_time"),
    [
        ("10:00", "09:00"),
        ("-1", "09:45"),
        ("09:00", "-1"),
        ("09:00", "09:30"),
        ("09:00", "10:00"),
        ("А", "09:45"),
        ("09:00", "А"),
        ("   ", "09:45"),
        ("09:00", "   "),
        ("1.1", "09:45"),
        ("09:00", "1.1"),
        ("1", "09:45"),
        ("09:00", "1"),
    ],
)
def test_bell_schedules_invalid_times_return_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    start_time: str,
    end_time: str,
) -> None:
    """Invalid start_time / end_time or duration != 45 min returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    resp = client.post(
        "/api/dictionaries/bell-schedules/",
        {"lesson_number": 2, "start_time": start_time, "end_time": end_time},
        format="json",
    )
    assert resp.status_code == 400


def test_bell_schedules_overlapping_ranges_return_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Overlapping bell schedule time ranges return 400."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(
        "/api/dictionaries/bell-schedules/",
        {"lesson_number": 1, "start_time": "09:00", "end_time": "09:45"},
        format="json",
    ).status_code == 201

    assert client.post(
        "/api/dictionaries/bell-schedules/",
        {"lesson_number": 2, "start_time": "09:15", "end_time": "10:00"},
        format="json",
    ).status_code == 400


# ---------------------------------------------------------------------------
# 10. Journal Special Symbols (/api/dictionaries/journal-special-symbols/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("symbol", "name", "expected_status"),
    [
        ("   ", "Болел", 400),
        (None, "Болел", 400),
        ("A" * 16, "Болел", 201),
        ("A" * 17, "Болел", 400),
        ("sick", "   ", 400),
        ("sick", None, 400),
        ("sick", "Б" * 150, 201),
        ("sick", "Б" * 151, 400),
    ],
)
def test_journal_special_symbols_field_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    symbol: str | None,
    name: str | None,
    expected_status: int,
) -> None:
    """Validate symbol (max 16) and name (max 150) for journal special symbols."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {}
    if symbol is not None:
        payload["symbol"] = symbol
    if name is not None:
        payload["name"] = name
    resp = client.post("/api/dictionaries/journal-special-symbols/", payload, format="json")
    assert resp.status_code == expected_status


def test_journal_special_symbols_comment_handling(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Comment is optional and whitespace-only comment is accepted."""
    client = _auth_admin_client(api_client, user_factory)
    assert client.post(
        "/api/dictionaries/journal-special-symbols/",
        {"symbol": "s1", "name": "Символ 1"},
        format="json",
    ).status_code == 201

    assert client.post(
        "/api/dictionaries/journal-special-symbols/",
        {"symbol": "s2", "name": "Символ 2", "comment": "Пояснение"},
        format="json",
    ).status_code == 201

    resp = client.post(
        "/api/dictionaries/journal-special-symbols/",
        {"symbol": "s3", "name": "Символ 3", "comment": "   "},
        format="json",
    )
    assert resp.status_code == 201


# ---------------------------------------------------------------------------
# 11. Contact Types (/api/dictionaries/contact-types/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("code", "name", "expected_status"),
    [
        ("   ", "Телефон", 400),
        (None, "Телефон", 400),
        ("A" * 32, "Телефон", 201),
        ("A" * 33, "Телефон", 400),
        ("phone", "   ", 400),
        ("phone", None, 400),
        ("phone", "Б" * 255, 201),
        ("phone", "Б" * 256, 400),
    ],
)
def test_contact_types_field_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    code: str | None,
    name: str | None,
    expected_status: int,
) -> None:
    """Validate code (max 32) and name (max 255) for contact types."""
    client = _auth_admin_client(api_client, user_factory)
    payload: dict = {"validation_type": "phone"}
    if code is not None:
        payload["code"] = code
    if name is not None:
        payload["name"] = name
    resp = client.post("/api/dictionaries/contact-types/", payload, format="json")
    assert resp.status_code == expected_status


def test_contact_types_missing_validation_type_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Missing validation_type returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    resp = client.post(
        "/api/dictionaries/contact-types/",
        {"code": "tg", "name": "Telegram"},
        format="json",
    )
    assert resp.status_code == 400
