"""Validation tests for classroom creation and update endpoints."""

from collections.abc import Callable

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.dictionaries.models import Classroom, ClassroomEquipment
from src.users.models import EmployeeProfile, EmployeeRole

User = get_user_model()

pytestmark = pytest.mark.django_db


def _auth_admin_client(api_client: APIClient, user_factory: Callable[..., User]) -> APIClient:
    """Authenticate an API client as an active CRM admin."""
    admin = user_factory(email="classroom-admin@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=admin, role=EmployeeRole.ADMIN, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": admin.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}", HTTP_X_PORTAL="crm")
    return api_client


def _base_classroom_payload() -> dict:
    return {
        "name": "Кабинет 101",
        "area_sqm": "35.00",
        "capacity": 12,
        "floor": 1,
    }


# ---------------------------------------------------------------------------
# Name validation (create & update)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("name", "expected_create_status", "expected_update_status"),
    [
        (None, 400, 400),
        ("А" * 100, 201, 200),
        ("А" * 101, 400, 400),
        ("   ", 400, 400),
    ],
)
def test_classroom_name_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    name: str | None,
    expected_create_status: int,
    expected_update_status: int,
) -> None:
    """Validate classroom name on create (POST) and update (PUT)."""
    client = _auth_admin_client(api_client, user_factory)
    existing = Classroom.objects.create(name="Базовый", area_sqm="35.00", capacity=12, floor=1)

    create_payload = _base_classroom_payload()
    if name is None:
        create_payload.pop("name")
    else:
        create_payload["name"] = name
    assert (
        client.post("/api/dictionaries/classrooms/", create_payload, format="json").status_code
        == expected_create_status
    )

    update_payload = _base_classroom_payload()
    if name is None:
        update_payload.pop("name")
    elif name == "А" * 100:
        update_payload["name"] = "Б" * 100
    else:
        update_payload["name"] = name
    assert (
        client.put(
            f"/api/dictionaries/classrooms/{existing.pk}/",
            update_payload,
            format="json",
        ).status_code
        == expected_update_status
    )


def test_classroom_duplicate_name_create_409_and_self_update_200(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a duplicate classroom name returns 409; updating with own name returns 200."""
    client = _auth_admin_client(api_client, user_factory)
    created = client.post("/api/dictionaries/classrooms/", _base_classroom_payload(), format="json")
    assert created.status_code == 201
    classroom_id = created.json()["id"]

    dup = client.post("/api/dictionaries/classrooms/", _base_classroom_payload(), format="json")
    assert dup.status_code == 409

    self_update = client.put(
        f"/api/dictionaries/classrooms/{classroom_id}/",
        _base_classroom_payload(),
        format="json",
    )
    assert self_update.status_code == 200


# ---------------------------------------------------------------------------
# Area (area_sqm) validation (create & update)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("area_sqm", "expected_create_status", "expected_update_status"),
    [
        (None, 400, 400),
        ("-10.00", 400, 400),
        ("АА.АА", 400, 400),
        ("999999.99", 201, 200),
        ("1000000.00", 400, 400),
        ("12a.50", 400, 400),
    ],
)
def test_classroom_area_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    area_sqm: str | None,
    expected_create_status: int,
    expected_update_status: int,
) -> None:
    """Validate classroom area_sqm on create and update."""
    client = _auth_admin_client(api_client, user_factory)
    existing = Classroom.objects.create(name="Площадь-База", area_sqm="35.00", capacity=12, floor=1)

    create_payload = _base_classroom_payload()
    create_payload["name"] = f"Площадь-{area_sqm}"
    create_payload.pop("capacity")
    if area_sqm is None:
        create_payload.pop("area_sqm")
    else:
        create_payload["area_sqm"] = area_sqm
    assert (
        client.post("/api/dictionaries/classrooms/", create_payload, format="json").status_code
        == expected_create_status
    )

    update_payload = _base_classroom_payload()
    update_payload["name"] = "Площадь-База"
    update_payload.pop("capacity")
    if area_sqm is None:
        update_payload.pop("area_sqm")
    else:
        update_payload["area_sqm"] = area_sqm
    assert (
        client.put(
            f"/api/dictionaries/classrooms/{existing.pk}/",
            update_payload,
            format="json",
        ).status_code
        == expected_update_status
    )


# ---------------------------------------------------------------------------
# Capacity validation (create & update)
# ---------------------------------------------------------------------------


def test_classroom_without_capacity_returns_201_and_null_in_db(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Omitting capacity creates classroom with capacity=None in DB."""
    client = _auth_admin_client(api_client, user_factory)
    payload = _base_classroom_payload()
    payload.pop("capacity")
    resp = client.post("/api/dictionaries/classrooms/", payload, format="json")
    assert resp.status_code == 201
    assert resp.json()["capacity"] is None


@pytest.mark.parametrize(
    "capacity",
    [
        -1,
        10**16,
        15,  # > 35.00 / 2.5 = 14 (SanPiN: >= 2.5 sqm per student)
        "текст",
        "10.1",
        "   ",
        "1 1",
    ],
)
def test_classroom_invalid_capacity_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    capacity: int | str,
) -> None:
    """Invalid capacity values return 400 on both create and update."""
    client = _auth_admin_client(api_client, user_factory)
    existing = Classroom.objects.create(
        name="Вместимость-База", area_sqm="35.00", capacity=14, floor=1
    )

    create_payload = _base_classroom_payload()
    create_payload["name"] = f"Вместимость-{capacity}"
    create_payload["capacity"] = capacity
    assert (
        client.post("/api/dictionaries/classrooms/", create_payload, format="json").status_code
        == 400
    )

    update_payload = _base_classroom_payload()
    update_payload["name"] = "Вместимость-База"
    update_payload["capacity"] = capacity
    assert (
        client.put(
            f"/api/dictionaries/classrooms/{existing.pk}/",
            update_payload,
            format="json",
        ).status_code
        == 400
    )


def test_classroom_sanpin_frontal_norm_2_5_sqm_per_student(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Frontal classes require at least 2.5 sqm per student (capacity <= S / 2.5)."""
    client = _auth_admin_client(api_client, user_factory)

    # Large room with few seats is valid (123 / 5 = 24.6 >= 2.5 sqm/student)
    large_ok = client.post(
        "/api/dictionaries/classrooms/",
        {"name": "СанПиН-123-5", "area_sqm": "123.00", "capacity": 5},
        format="json",
    )
    assert large_ok.status_code == 201

    # Exact boundary: 35.00 / 2.5 = 14 seats
    boundary_ok = client.post(
        "/api/dictionaries/classrooms/",
        {"name": "СанПиН-35-14", "area_sqm": "35.00", "capacity": 14},
        format="json",
    )
    assert boundary_ok.status_code == 201

    # Exceeding SanPiN max seats: 35.00 / 15 = 2.33 < 2.5 sqm/student
    over_limit = client.post(
        "/api/dictionaries/classrooms/",
        {"name": "СанПиН-35-15", "area_sqm": "35.00", "capacity": 15},
        format="json",
    )
    assert over_limit.status_code == 400
    assert "2,5" in str(over_limit.json()["capacity"])


# ---------------------------------------------------------------------------
# Floor validation (create & update)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("floor", "expected_create_status", "expected_update_status"),
    [
        (None, 201, 200),
        (-1, 400, 400),
        (0, 201, 200),
        (10**16, 400, 400),
        ("1.1", 400, 400),
        ("А.АА", 400, 400),
        ("1 1", 400, 400),
        ("   ", 400, 400),
    ],
)
def test_classroom_floor_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    floor: int | str | None,
    expected_create_status: int,
    expected_update_status: int,
) -> None:
    """Validate classroom floor on create and update."""
    client = _auth_admin_client(api_client, user_factory)
    existing = Classroom.objects.create(name="Этаж-База", area_sqm="35.00", capacity=12, floor=1)

    create_payload = _base_classroom_payload()
    create_payload["name"] = f"Этаж-{floor}"
    if floor is None:
        create_payload.pop("floor")
    else:
        create_payload["floor"] = floor
    assert (
        client.post("/api/dictionaries/classrooms/", create_payload, format="json").status_code
        == expected_create_status
    )

    update_payload = _base_classroom_payload()
    update_payload["name"] = "Этаж-База"
    if floor is None:
        update_payload.pop("floor")
    else:
        update_payload["floor"] = floor
    assert (
        client.put(
            f"/api/dictionaries/classrooms/{existing.pk}/",
            update_payload,
            format="json",
        ).status_code
        == expected_update_status
    )


# ---------------------------------------------------------------------------
# Equipment link validation (/api/dictionaries/classrooms/<id>/equipment/)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "quantity",
    [-1, 0, None, 10**16, "10.1", "   ", "1 1"],
)
def test_classroom_equipment_invalid_quantity_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    quantity: int | str | None,
) -> None:
    """Invalid or missing equipment quantity returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    classroom = Classroom.objects.create(name="Оснащение-1", area_sqm="35.00", capacity=12, floor=1)
    eq = ClassroomEquipment.objects.create(code="proj", name="Проектор")

    payload: dict = {"equipment_type": eq.pk}
    if quantity is not None:
        payload["quantity"] = quantity

    resp = client.post(
        f"/api/dictionaries/classrooms/{classroom.pk}/equipment/",
        payload,
        format="json",
    )
    assert resp.status_code == 400


def test_classroom_equipment_quantity_without_equipment_type_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Providing equipment quantity without equipment_type returns 400."""
    client = _auth_admin_client(api_client, user_factory)
    classroom = Classroom.objects.create(name="Оснащение-2", area_sqm="35.00", capacity=12, floor=1)

    resp = client.post(
        f"/api/dictionaries/classrooms/{classroom.pk}/equipment/",
        {"quantity": 2},
        format="json",
    )
    assert resp.status_code == 400
