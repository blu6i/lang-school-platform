"""Comprehensive validation, boundary, and workflow tests for study plans."""

from collections.abc import Callable
from typing import Any

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.dictionaries.models import AgeCategory, ClassroomEquipment, Language, Level
from src.education.models import StudyGroup, StudyGroupLifecycleStatus, StudyPlan
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole

User = get_user_model()

pytestmark = pytest.mark.django_db

STUDY_PLANS_URL = "/api/education/study-plans/"


def _auth_manager_client(
    api_client: APIClient,
    user_factory: Callable[..., Any],
) -> APIClient:
    """Authenticate an API client as an active CRM manager."""
    manager = user_factory(
        email="study-plan-manager@example.com",
        password="StrongPassword99!",
    )
    EmployeeProfile.objects.create(
        user=manager,
        role=EmployeeRole.METHODIST,
        is_active=True,
    )
    tokens = api_client.post(
        "/api/auth/login",
        {"email": manager.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        HTTP_X_PORTAL="crm",
    )
    return api_client


def _create_dictionaries() -> dict[str, Any]:
    """Create minimal dictionary fixtures needed for study plan creation."""
    language = Language.objects.create(code="en", name="Английский язык")
    level = Level.objects.create(code="A1", name="Уровень 1", order=1)
    age_category = AgeCategory.objects.create(
        code="adult",
        name="Взрослые",
        age_from=18,
        age_to=99,
    )
    equipment = ClassroomEquipment.objects.create(
        code="smart_board",
        name="Интерактивная доска",
    )
    return {
        "language": language,
        "level": level,
        "age_category": age_category,
        "equipment": equipment,
    }


def _base_payload(dicts: dict[str, Any], code: str = "UP-ENG-A1-01") -> dict[str, Any]:
    """Build a valid full study plan creation payload."""
    return {
        "name": "Английский — Уровень 1",
        "code": code,
        "language": dicts["language"].id,
        "level": dicts["level"].id,
        "age_category": dicts["age_category"].id,
        "max_students": 12,
        "description": "Базовый курс английского языка.",
        "equipment_ids": [dicts["equipment"].id],
        "lessons": [
            {
                "topic": "Вводное занятие",
                "description": "Знакомство и диагностика.",
                "links": [
                    {
                        "title": "Диагностический тест",
                        "url": "https://example.com/materials/test.pdf",
                    }
                ],
                "homeworks": [
                    {
                        "title": "Практикум Present Simple",
                        "description": "Выполнить упражнения 1–4.",
                        "links": [
                            {
                                "title": "Рабочая тетрадь",
                                "url": "https://example.com/hw/unit1.pdf",
                            }
                        ],
                    }
                ],
                "checkpoints": [
                    {
                        "title": "Входное тестирование",
                        "description": "Порог зачёта 70%.",
                        "links": [
                            {
                                "title": "Вариант 1",
                                "url": "https://example.com/checkpoints/v1.pdf",
                            }
                        ],
                    }
                ],
            }
        ],
    }


# ---------------------------------------------------------------------------
# 1. Name validation & DB boundary (CharField max_length=255)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("name_value", "omit", "expected_status"),
    [
        (None, True, 400),
        (None, False, 400),
        ("", False, 400),
        ("   ", False, 400),
        ("А" * 255, False, 201),
        ("А" * 256, False, 400),
    ],
)
def test_study_plan_name_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    name_value: str | None,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 1: Missing/blank name returns 400; 255 chars returns 201; 256 returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload.pop("name")
    else:
        payload["name"] = name_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


# ---------------------------------------------------------------------------
# 2. Code validation, uniqueness & DB boundary (CharField max_length=64)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("code_value", "omit", "expected_status"),
    [
        (None, True, 400),
        (None, False, 400),
        ("", False, 400),
        ("   ", False, 400),
        ("C" * 64, False, 201),
        ("C" * 65, False, 400),
    ],
)
def test_study_plan_code_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    code_value: str | None,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 2: Missing/blank code returns 400; 64 chars returns 201; 65 returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload.pop("code")
    else:
        payload["code"] = code_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


def test_study_plan_duplicate_code_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., Any],
) -> None:
    """Duplicate study plan code violates unique constraint and returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts, code="UP-DUP-01")
    assert client.post(STUDY_PLANS_URL, payload, format="json").status_code == 201
    assert client.post(STUDY_PLANS_URL, payload, format="json").status_code == 400


# ---------------------------------------------------------------------------
# 3, 4, 5. Required ForeignKeys: language, level, age_category
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("field_name", ["language", "level", "age_category"])
@pytest.mark.parametrize("bad_value", ["__OMIT__", None, 999999])
def test_study_plan_required_fk_fields_return_400(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    field_name: str,
    bad_value: Any,
) -> None:
    """Cases 3, 4, 5: Missing, null, or nonexistent language/level/age_category returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if bad_value == "__OMIT__":
        payload.pop(field_name)
    else:
        payload[field_name] = bad_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == 400


# ---------------------------------------------------------------------------
# 6. Optional max_students & DB boundary (PositiveSmallIntegerField 1..32767)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("max_students", "omit", "expected_status"),
    [
        (None, True, 201),
        (None, False, 201),
        (1, False, 201),
        (32767, False, 201),
        (0, False, 400),
        (-5, False, 400),
        (32768, False, 400),
        ("abc", False, 400),
    ],
)
def test_study_plan_max_students_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    max_students: Any,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 6: Omitted/null max_students returns 201; boundary checks for 1..32767."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload.pop("max_students")
    else:
        payload["max_students"] = max_students

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status
    if expected_status == 201 and (omit or max_students is None):
        assert response.json()["max_students"] is None


# ---------------------------------------------------------------------------
# 7. Optional description
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("desc_value", ["__OMIT__", "", None])
def test_study_plan_without_description_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    desc_value: Any,
) -> None:
    """Case 7: Omitted, empty, or null study plan description returns 201."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if desc_value == "__OMIT__":
        payload.pop("description")
    else:
        payload["description"] = desc_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == 201
    assert response.json()["description"] == ""


# ---------------------------------------------------------------------------
# 8. Optional equipment
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("eq_value", ["__OMIT__", [], None])
def test_study_plan_without_equipment_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    eq_value: Any,
) -> None:
    """Case 8: Omitted, empty, or null equipment list returns 201."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if eq_value == "__OMIT__":
        payload.pop("equipment_ids")
    else:
        payload["equipment_ids"] = eq_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == 201
    assert response.json()["equipment"] == []


def test_study_plan_invalid_equipment_id_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., Any],
) -> None:
    """Nonexistent equipment ID returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    payload["equipment_ids"] = [999999]
    assert client.post(STUDY_PLANS_URL, payload, format="json").status_code == 400


# ---------------------------------------------------------------------------
# 9, 10. Lesson topic (required, max 255) & lesson description (optional)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("topic_value", "omit", "expected_status"),
    [
        (None, True, 400),
        (None, False, 400),
        ("", False, 400),
        ("   ", False, 400),
        ("Т" * 255, False, 201),
        ("Т" * 256, False, 400),
    ],
)
def test_lesson_topic_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    topic_value: str | None,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 9: Missing/blank lesson topic returns 400; 255 chars returns 201; 256 returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload["lessons"][0].pop("topic")
    else:
        payload["lessons"][0]["topic"] = topic_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


@pytest.mark.parametrize("desc_value", ["__OMIT__", "", None])
def test_lesson_without_description_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    desc_value: Any,
) -> None:
    """Case 10: Lesson without description returns 201."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if desc_value == "__OMIT__":
        payload["lessons"][0].pop("description")
    else:
        payload["lessons"][0]["description"] = desc_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == 201
    assert response.json()["lessons"][0]["description"] == ""


# ---------------------------------------------------------------------------
# 11, 12. Lesson material links validation & DB boundaries (255 / 2048)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("title_value", "omit", "expected_status"),
    [
        (None, True, 400),
        (None, False, 400),
        ("", False, 400),
        ("   ", False, 400),
        ("L" * 255, False, 201),
        ("L" * 256, False, 400),
    ],
)
def test_lesson_link_title_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    title_value: str | None,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 11: Lesson link without title returns 400; max_length=255 boundary enforced."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload["lessons"][0]["links"][0].pop("title")
    else:
        payload["lessons"][0]["links"][0]["title"] = title_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


@pytest.mark.parametrize(
    ("url_value", "omit", "expected_status"),
    [
        (None, True, 400),
        (None, False, 400),
        ("", False, 400),
        ("   ", False, 400),
        ("not-a-valid-url", False, 400),
        ("https://example.com/" + "a" * (2048 - len("https://example.com/")), False, 201),
        ("https://example.com/" + "a" * (2049 - len("https://example.com/")), False, 400),
    ],
)
def test_lesson_link_url_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    url_value: str | None,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 12: Lesson link without/invalid URL returns 400; max_length=2048 enforced."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload["lessons"][0]["links"][0].pop("url")
    else:
        payload["lessons"][0]["links"][0]["url"] = url_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


# ---------------------------------------------------------------------------
# 13, 14, 15, 16. Homework title, description, and links validation
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("title_value", "omit", "expected_status"),
    [
        (None, True, 400),
        (None, False, 400),
        ("", False, 400),
        ("   ", False, 400),
        ("Д" * 255, False, 201),
        ("Д" * 256, False, 400),
    ],
)
def test_homework_title_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    title_value: str | None,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 13: Homework without title returns 400; max_length=255 enforced."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload["lessons"][0]["homeworks"][0].pop("title")
    else:
        payload["lessons"][0]["homeworks"][0]["title"] = title_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


@pytest.mark.parametrize("desc_value", ["__OMIT__", "", None])
def test_homework_without_description_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    desc_value: Any,
) -> None:
    """Case 14: Homework without description returns 201."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if desc_value == "__OMIT__":
        payload["lessons"][0]["homeworks"][0].pop("description")
    else:
        payload["lessons"][0]["homeworks"][0]["description"] = desc_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == 201
    assert response.json()["lessons"][0]["homeworks"][0]["description"] == ""


@pytest.mark.parametrize("bad_title", ["__OMIT__", None, "", "   "])
def test_homework_link_without_title_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    bad_title: Any,
) -> None:
    """Case 15: Homework link without title returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if bad_title == "__OMIT__":
        payload["lessons"][0]["homeworks"][0]["links"][0].pop("title")
    else:
        payload["lessons"][0]["homeworks"][0]["links"][0]["title"] = bad_title

    assert client.post(STUDY_PLANS_URL, payload, format="json").status_code == 400


@pytest.mark.parametrize("bad_url", ["__OMIT__", None, "", "   ", "invalid-url"])
def test_homework_link_without_url_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    bad_url: Any,
) -> None:
    """Case 16: Homework link without/invalid URL returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if bad_url == "__OMIT__":
        payload["lessons"][0]["homeworks"][0]["links"][0].pop("url")
    else:
        payload["lessons"][0]["homeworks"][0]["links"][0]["url"] = bad_url

    assert client.post(STUDY_PLANS_URL, payload, format="json").status_code == 400


# ---------------------------------------------------------------------------
# 17, 18, 19, 20. Checkpoint title, description, and links validation
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("title_value", "omit", "expected_status"),
    [
        (None, True, 400),
        (None, False, 400),
        ("", False, 400),
        ("   ", False, 400),
        ("К" * 255, False, 201),
        ("К" * 256, False, 400),
    ],
)
def test_checkpoint_title_validation_and_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    title_value: str | None,
    omit: bool,
    expected_status: int,
) -> None:
    """Case 17: Checkpoint without title returns 400; max_length=255 enforced."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if omit:
        payload["lessons"][0]["checkpoints"][0].pop("title")
    else:
        payload["lessons"][0]["checkpoints"][0]["title"] = title_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


@pytest.mark.parametrize("desc_value", ["__OMIT__", "", None])
def test_checkpoint_without_description_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    desc_value: Any,
) -> None:
    """Case 18: Checkpoint without description returns 201."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if desc_value == "__OMIT__":
        payload["lessons"][0]["checkpoints"][0].pop("description")
    else:
        payload["lessons"][0]["checkpoints"][0]["description"] = desc_value

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == 201
    assert response.json()["lessons"][0]["checkpoints"][0]["description"] == ""


@pytest.mark.parametrize("bad_title", ["__OMIT__", None, "", "   "])
def test_checkpoint_link_without_title_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    bad_title: Any,
) -> None:
    """Case 19: Checkpoint link without title returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if bad_title == "__OMIT__":
        payload["lessons"][0]["checkpoints"][0]["links"][0].pop("title")
    else:
        payload["lessons"][0]["checkpoints"][0]["links"][0]["title"] = bad_title

    assert client.post(STUDY_PLANS_URL, payload, format="json").status_code == 400


@pytest.mark.parametrize("bad_url", ["__OMIT__", None, "", "   ", "invalid-url"])
def test_checkpoint_link_without_url_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    bad_url: Any,
) -> None:
    """Case 20: Checkpoint link without/invalid URL returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    if bad_url == "__OMIT__":
        payload["lessons"][0]["checkpoints"][0]["links"][0].pop("url")
    else:
        payload["lessons"][0]["checkpoints"][0]["links"][0]["url"] = bad_url

    assert client.post(STUDY_PLANS_URL, payload, format="json").status_code == 400


# ---------------------------------------------------------------------------
# Immutability, Archive, Deep Copy, Filters, and Attached Groups
# ---------------------------------------------------------------------------


def test_study_plan_is_immutable_after_creation(
    api_client: APIClient,
    user_factory: Callable[..., Any],
) -> None:
    """Editing or deleting a created study plan via PUT/PATCH/DELETE is forbidden (405)."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    created = client.post(STUDY_PLANS_URL, _base_payload(dicts), format="json")
    assert created.status_code == 201
    plan_id = created.json()["id"]
    detail_url = f"{STUDY_PLANS_URL}{plan_id}/"

    assert client.get(detail_url).status_code == 200
    assert client.put(detail_url, {"name": "New Name"}, format="json").status_code == 405
    assert client.patch(detail_url, {"name": "New Name"}, format="json").status_code == 405
    assert client.delete(detail_url).status_code == 405


def test_study_plan_archive_and_copy_workflow(
    api_client: APIClient,
    user_factory: Callable[..., Any],
) -> None:
    """Archiving marks plan inactive; copying deep-clones nested lessons, links, and equipment."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    created = client.post(STUDY_PLANS_URL, _base_payload(dicts), format="json").json()
    plan_id = created["id"]

    # Archive
    archive_resp = client.post(f"{STUDY_PLANS_URL}{plan_id}/archive/", format="json")
    assert archive_resp.status_code == 200
    assert archive_resp.json()["is_active"] is False
    assert archive_resp.json()["archived_at"] is not None

    # Second archive fails
    assert client.post(f"{STUDY_PLANS_URL}{plan_id}/archive/", format="json").status_code == 400

    # Deep copy from archived plan produces a fresh active plan with all nested items
    copy_resp = client.post(
        f"{STUDY_PLANS_URL}{plan_id}/copy/",
        {"name": "Английский — Уровень 1 (Копия)", "code": "UP-ENG-A1-01-COPY"},
        format="json",
    )
    assert copy_resp.status_code == 201
    cloned = copy_resp.json()
    assert cloned["id"] != plan_id
    assert cloned["is_active"] is True
    assert cloned["archived_at"] is None
    assert len(cloned["equipment"]) == 1
    assert len(cloned["lessons"]) == 1
    assert len(cloned["lessons"][0]["links"]) == 1
    assert len(cloned["lessons"][0]["homeworks"]) == 1
    assert len(cloned["lessons"][0]["homeworks"][0]["links"]) == 1
    assert len(cloned["lessons"][0]["checkpoints"]) == 1
    assert len(cloned["lessons"][0]["checkpoints"][0]["links"]) == 1

    # Duplicate code on copy returns 400
    dup_copy = client.post(
        f"{STUDY_PLANS_URL}{plan_id}/copy/",
        {"name": "Другая копия", "code": "UP-ENG-A1-01-COPY"},
        format="json",
    )
    assert dup_copy.status_code == 400


def test_study_plan_list_filters_tabs_and_attached_groups(
    api_client: APIClient,
    user_factory: Callable[..., Any],
) -> None:
    """List endpoint filters by status, search, language, level, age_category, and groups."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    lang_zh = Language.objects.create(code="zh", name="Китайский язык")

    plan1 = client.post(
        STUDY_PLANS_URL,
        _base_payload(dicts, code="UP-EN-01"),
        format="json",
    ).json()
    payload2 = _base_payload(dicts, code="UP-ZH-01")
    payload2["name"] = "Китайский ознакомительный"
    payload2["language"] = lang_zh.id
    plan2 = client.post(STUDY_PLANS_URL, payload2, format="json").json()
    client.post(f"{STUDY_PLANS_URL}{plan2['id']}/archive/", format="json")

    # Attach two groups to plan1
    plan1_obj = StudyPlan.objects.get(pk=plan1["id"])
    StudyGroup.objects.create(
        name="ENG-START-1",
        language=dicts["language"],
        level=dicts["level"],
        study_plan=plan1_obj,
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    StudyGroup.objects.create(
        name="ENG-ARCH-1",
        language=dicts["language"],
        level=dicts["level"],
        study_plan=plan1_obj,
        lifecycle_status=StudyGroupLifecycleStatus.ARCHIVED,
    )

    # All plans + tab counts
    all_resp = client.get(STUDY_PLANS_URL).json()
    assert all_resp["count"] == 2
    assert all_resp["counts"] == {"all": 2, "active": 1, "archived": 1}

    # Filter by status=active
    active_resp = client.get(f"{STUDY_PLANS_URL}?status=active").json()
    assert active_resp["count"] == 1
    assert active_resp["results"][0]["code"] == "UP-EN-01"
    assert active_resp["results"][0]["active_groups_count"] == 1
    assert active_resp["results"][0]["groups_count"] == 2

    # Filter by status=archived
    archived_resp = client.get(f"{STUDY_PLANS_URL}?status=archived").json()
    assert archived_resp["count"] == 1
    assert archived_resp["results"][0]["code"] == "UP-ZH-01"

    # Search by code
    search_resp = client.get(f"{STUDY_PLANS_URL}?search=UP-ZH").json()
    assert search_resp["count"] == 1

    # Filter by single and multiple languages
    lang_resp = client.get(f"{STUDY_PLANS_URL}?language={lang_zh.id}").json()
    assert lang_resp["count"] == 1
    multi_lang_resp = client.get(
        f"{STUDY_PLANS_URL}?language={dicts['language'].id},{lang_zh.id}"
    ).json()
    assert multi_lang_resp["count"] == 2

    # Attached groups endpoint with status (single & multiple) & search
    groups_all = client.get(f"{STUDY_PLANS_URL}{plan1['id']}/groups/").json()
    assert groups_all["count"] == 2

    groups_multi_status = client.get(
        f"{STUDY_PLANS_URL}{plan1['id']}/groups/?status=active,archived"
    ).json()
    assert groups_multi_status["count"] == 2

    groups_active = client.get(
        f"{STUDY_PLANS_URL}{plan1['id']}/groups/?status=active&search=START"
    ).json()
    assert groups_active["count"] == 1
    assert groups_active["results"][0]["name"] == "ENG-START-1"


# ---------------------------------------------------------------------------
# Additional DB boundary tests (nested links, copy payload, 404 handling)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("section", ["homeworks", "checkpoints"])
@pytest.mark.parametrize(
    ("title_len", "url_len", "expected_status"),
    [
        (255, 2048, 201),
        (256, 2048, 400),
        (255, 2049, 400),
    ],
)
def test_nested_task_link_db_length_boundaries(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    section: str,
    title_len: int,
    url_len: int,
    expected_status: int,
) -> None:
    """Enforce CharField(255) and URLField(2048) boundaries on homework and checkpoint links."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    payload = _base_payload(dicts)
    prefix = "https://example.com/"
    payload["lessons"][0][section][0]["links"][0] = {
        "title": "A" * title_len,
        "url": prefix + "x" * (url_len - len(prefix)),
    }

    response = client.post(STUDY_PLANS_URL, payload, format="json")
    assert response.status_code == expected_status


@pytest.mark.parametrize(
    ("name_value", "code_value", "expected_status"),
    [
        ("А" * 255, "C" * 64, 201),
        ("А" * 256, "UP-COPY-OK-1", 400),
        ("Копия плана", "C" * 65, 400),
        ("   ", "UP-COPY-OK-2", 400),
        ("Копия плана", "   ", 400),
    ],
)
def test_study_plan_copy_boundary_validation(
    api_client: APIClient,
    user_factory: Callable[..., Any],
    name_value: str,
    code_value: str,
    expected_status: int,
) -> None:
    """Enforce name(255), code(64), and non-blank boundaries on study plan copy endpoint."""
    client = _auth_manager_client(api_client, user_factory)
    dicts = _create_dictionaries()
    plan_id = client.post(STUDY_PLANS_URL, _base_payload(dicts), format="json").json()["id"]

    response = client.post(
        f"{STUDY_PLANS_URL}{plan_id}/copy/",
        {"name": name_value, "code": code_value},
        format="json",
    )
    assert response.status_code == expected_status


def test_study_plan_nonexistent_id_returns_404(
    api_client: APIClient,
    user_factory: Callable[..., Any],
) -> None:
    """Nonexistent study plan ID returns 404 across detail, archive, copy, and groups endpoints."""
    client = _auth_manager_client(api_client, user_factory)
    missing_id = 999999

    assert client.get(f"{STUDY_PLANS_URL}{missing_id}/").status_code == 404
    assert client.post(f"{STUDY_PLANS_URL}{missing_id}/archive/", format="json").status_code == 404
    assert (
        client.post(
            f"{STUDY_PLANS_URL}{missing_id}/copy/",
            {"name": "Copy", "code": "UP-404"},
            format="json",
        ).status_code
        == 404
    )
    assert client.get(f"{STUDY_PLANS_URL}{missing_id}/groups/").status_code == 404


# ---------------------------------------------------------------------------
# Access control (RBAC, unauthenticated, portal isolation)
# ---------------------------------------------------------------------------


def _login_client_with_role(
    user_factory: Callable[..., Any],
    *,
    email: str,
    portal: str,
    role: str | None = None,
    is_student: bool = False,
) -> APIClient:
    """Create a user with the requested profile and return an authenticated APIClient."""
    user = user_factory(email=email, password="StrongPassword99!")
    if role is not None:
        EmployeeProfile.objects.create(user=user, role=role, is_active=True)
    if is_student:
        ClientProfile.objects.create(user=user)

    client = APIClient()
    tokens = client.post(
        "/api/auth/login",
        {"email": user.email, "password": "StrongPassword99!", "portal": portal},
        format="json",
    ).json()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {tokens['access']}",
        HTTP_X_PORTAL="crm",
    )
    return client


def test_study_plans_unauthenticated_access_returns_401(
    user_factory: Callable[..., Any],
) -> None:
    """Unauthenticated requests are rejected with 401 on all study plan endpoints."""
    manager_client = _auth_manager_client(APIClient(), user_factory)
    dicts = _create_dictionaries()
    plan_id = manager_client.post(
        STUDY_PLANS_URL,
        _base_payload(dicts),
        format="json",
    ).json()["id"]

    anon = APIClient()
    assert anon.get(STUDY_PLANS_URL).status_code == 401
    assert anon.post(STUDY_PLANS_URL, _base_payload(dicts, code="UP-ANON"), format="json").status_code == 401
    assert anon.get(f"{STUDY_PLANS_URL}{plan_id}/").status_code == 401
    assert anon.post(f"{STUDY_PLANS_URL}{plan_id}/archive/", format="json").status_code == 401
    assert (
        anon.post(
            f"{STUDY_PLANS_URL}{plan_id}/copy/",
            {"name": "Copy", "code": "UP-ANON-COPY"},
            format="json",
        ).status_code
        == 401
    )
    assert anon.get(f"{STUDY_PLANS_URL}{plan_id}/groups/").status_code == 401


def test_study_plans_teacher_access_forbidden_returns_403(
    user_factory: Callable[..., Any],
) -> None:
    """Teachers on the CRM portal are denied access (403) to study plan management endpoints."""
    manager_client = _auth_manager_client(APIClient(), user_factory)
    dicts = _create_dictionaries()
    plan_id = manager_client.post(
        STUDY_PLANS_URL,
        _base_payload(dicts),
        format="json",
    ).json()["id"]

    teacher_client = _login_client_with_role(
        user_factory,
        email="study-plan-teacher@example.com",
        portal="crm",
        role=EmployeeRole.TEACHER,
    )
    assert teacher_client.get(STUDY_PLANS_URL).status_code == 403
    assert (
        teacher_client.post(
            STUDY_PLANS_URL,
            _base_payload(dicts, code="UP-TEACH"),
            format="json",
        ).status_code
        == 403
    )
    assert teacher_client.get(f"{STUDY_PLANS_URL}{plan_id}/").status_code == 403
    assert (
        teacher_client.post(f"{STUDY_PLANS_URL}{plan_id}/archive/", format="json").status_code
        == 403
    )
    assert (
        teacher_client.post(
            f"{STUDY_PLANS_URL}{plan_id}/copy/",
            {"name": "Copy", "code": "UP-TEACH-COPY"},
            format="json",
        ).status_code
        == 403
    )
    assert teacher_client.get(f"{STUDY_PLANS_URL}{plan_id}/groups/").status_code == 403


def test_study_plans_student_cabinet_token_rejected_on_crm_endpoints(
    user_factory: Callable[..., Any],
) -> None:
    """Student token issued for cabinet portal is rejected with 401/403 on study plan endpoints."""
    manager_client = _auth_manager_client(APIClient(), user_factory)
    dicts = _create_dictionaries()
    plan_id = manager_client.post(
        STUDY_PLANS_URL,
        _base_payload(dicts),
        format="json",
    ).json()["id"]

    student_client = _login_client_with_role(
        user_factory,
        email="study-plan-student@example.com",
        portal="cabinet",
        is_student=True,
    )
    assert student_client.get(STUDY_PLANS_URL).status_code in (401, 403)
    assert student_client.get(f"{STUDY_PLANS_URL}{plan_id}/").status_code in (401, 403)
    assert (
        student_client.post(
            STUDY_PLANS_URL,
            _base_payload(dicts, code="UP-STUD"),
            format="json",
        ).status_code
        in (401, 403)
    )


def test_study_plans_admin_access_allowed(
    user_factory: Callable[..., Any],
) -> None:
    """Admins on the CRM portal have full access to study plan management endpoints."""
    dicts = _create_dictionaries()
    admin_client = _login_client_with_role(
        user_factory,
        email="study-plan-admin@example.com",
        portal="crm",
        role=EmployeeRole.ADMIN,
    )
    created = admin_client.post(
        STUDY_PLANS_URL,
        _base_payload(dicts, code="UP-ADMIN-01"),
        format="json",
    )
    assert created.status_code == 201
    plan_id = created.json()["id"]
    assert admin_client.get(STUDY_PLANS_URL).status_code == 200
    assert admin_client.get(f"{STUDY_PLANS_URL}{plan_id}/").status_code == 200
    assert admin_client.get(f"{STUDY_PLANS_URL}{plan_id}/groups/").status_code == 200
    assert (
        admin_client.post(
            f"{STUDY_PLANS_URL}{plan_id}/copy/",
            {"name": "Admin Copy", "code": "UP-ADMIN-02"},
            format="json",
        ).status_code
        == 201
    )
    assert admin_client.post(f"{STUDY_PLANS_URL}{plan_id}/archive/", format="json").status_code == 200
