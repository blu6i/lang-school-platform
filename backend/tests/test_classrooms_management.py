"""Tests for classroom management API endpoints."""

from collections.abc import Callable
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from src.dictionaries.models import (
    BellSchedule,
    Classroom,
    ClassroomEquipment,
    Language,
    Level,
)
from src.education.models import StudyGroup
from src.users.models import EmployeeProfile, EmployeeRole

User = get_user_model()

pytestmark = pytest.mark.django_db


def _auth_manager(api_client: APIClient, user_factory: Callable[..., User]) -> APIClient:
    """Authenticate an API client as an active CRM manager."""
    manager = user_factory(email="classroom-mgr@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=manager, role=EmployeeRole.MANAGER, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": manager.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}", HTTP_X_PORTAL="crm")
    return api_client


def test_classroom_crud_and_filters(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Verify classroom creation with area_sqm, search, and repair/active filters."""
    client = _auth_manager(api_client, user_factory)
    create_resp = client.post(
        "/api/dictionaries/classrooms/",
        {"name": "Кабинет 101", "floor": 2, "area_sqm": "32.50", "capacity": 14},
        format="json",
    )
    assert create_resp.status_code == 201
    classroom_id = create_resp.json()["id"]
    assert create_resp.json()["floor"] == 2
    assert create_resp.json()["area_sqm"] == "32.50"
    assert create_resp.json()["is_under_repair"] is False

    archived = Classroom.objects.create(name="Кабинет 202", capacity=8, is_active=False)

    active_list = client.get("/api/dictionaries/classrooms/?search=101").json()
    assert [row["id"] for row in active_list] == [classroom_id]

    archived_list = client.get("/api/dictionaries/classrooms/?is_active=false").json()
    assert [row["id"] for row in archived_list] == [archived.id]


def test_classroom_equipment_and_unavailability_and_groups_and_availability(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Verify equipment links, unavailability audits, groups list, and availability matrix."""
    client = _auth_manager(api_client, user_factory)
    classroom = Classroom.objects.create(name="Кабинет 305", area_sqm="28.00", capacity=10)
    eq = ClassroomEquipment.objects.create(code="PROJ", name="Проектор")

    add_eq = client.post(
        f"/api/dictionaries/classrooms/{classroom.id}/equipment/",
        {"equipment_type": eq.id, "quantity": 2},
        format="json",
    )
    assert add_eq.status_code == 201
    assert add_eq.json()["quantity"] == 2
    link_id = add_eq.json()["id"]

    patch_eq = client.patch(
        f"/api/dictionaries/classrooms/{classroom.id}/equipment/{link_id}/",
        {"quantity": 3},
        format="json",
    )
    assert patch_eq.status_code == 200
    assert patch_eq.json()["quantity"] == 3

    dup_eq = client.post(
        f"/api/dictionaries/classrooms/{classroom.id}/equipment/",
        {"equipment_type": eq.id},
        format="json",
    )
    assert dup_eq.status_code == 400

    now = timezone.now()
    audit_resp = client.post(
        f"/api/dictionaries/classrooms/{classroom.id}/unavailability/",
        {
            "unavailable_from": (now - timedelta(hours=2)).isoformat(),
            "unavailable_to": (now + timedelta(days=2)).isoformat(),
            "description": "Покраска стен",
        },
        format="json",
    )
    assert audit_resp.status_code == 201
    assert audit_resp.json()["employee_name"] is not None

    repair_list = client.get("/api/dictionaries/classrooms/?under_repair=true").json()
    assert [row["id"] for row in repair_list] == [classroom.id]
    assert repair_list[0]["is_under_repair"] is True
    assert repair_list[0]["equipment_count"] == 1

    lang = Language.objects.create(code="en", name="Английский")
    lvl = Level.objects.create(code="A1", name="Beginner", order=0)
    StudyGroup.objects.create(
        name="ENG-A1-1",
        language=lang,
        level=lvl,
        default_classroom=classroom,
        capacity=10,
    )
    groups_resp = client.get(f"/api/dictionaries/classrooms/{classroom.id}/groups/?search=ENG")
    assert groups_resp.status_code == 200
    assert len(groups_resp.json()) == 1
    assert groups_resp.json()[0]["name"] == "ENG-A1-1"

    BellSchedule.objects.create(lesson_number=1, start_time="09:00", end_time="09:45")
    avail_resp = client.get(f"/api/dictionaries/classrooms/{classroom.id}/availability/")
    assert avail_resp.status_code == 200
    assert len(avail_resp.json()["rows"]) == 1

    del_eq = client.delete(f"/api/dictionaries/classrooms/{classroom.id}/equipment/{link_id}/")
    assert del_eq.status_code == 204
