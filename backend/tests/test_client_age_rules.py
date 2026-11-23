"""Тесты возрастных ограничений (с 12 лет) и обязательности родителя для несовершеннолетних."""
from collections.abc import Callable
from datetime import date

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.dictionaries.models import RelationType
from src.users.models import EmployeeProfile, EmployeeRole

User = get_user_model()


def _birth_date_for_age(years: int) -> str:
    today = date.today()
    return date(today.year - years, today.month, min(today.day, 28)).isoformat()


def _auth_manager_client(api_client: APIClient, user_factory: Callable[..., User]) -> APIClient:
    manager = user_factory(email="age-manager@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=manager, role=EmployeeRole.MANAGER, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": manager.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}", HTTP_X_PORTAL="crm")
    return api_client


def test_cannot_register_child_under_12_years_old(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Ученика младше 12 лет нельзя создать ни с родителем, ни без него."""
    client = _auth_manager_client(api_client, user_factory)
    rel = RelationType.objects.create(name="Мать")

    # 3 года без родителя -> 400
    resp_no_parent = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Николай",
            "last_name": "Смирнов",
            "birth_date": _birth_date_for_age(3),
            "phone": "+79991112233",
        },
        format="json",
    )
    assert resp_no_parent.status_code == 400

    # 10 лет с родителем -> 400
    resp_with_parent = client.post(
        "/api/users/clients/",
        {
            "is_child": True,
            "first_name": "Николай",
            "last_name": "Смирнов",
            "birth_date": _birth_date_for_age(10),
            "relation_type_id": rel.pk,
            "parent": {
                "first_name": "Елена",
                "last_name": "Смирнова",
                "birth_date": _birth_date_for_age(35),
                "phone": "+79991112234",
            },
        },
        format="json",
    )
    assert resp_with_parent.status_code == 400


def test_minor_12_to_17_requires_parent_and_works_with_parent(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Подростка 12–17 лет нельзя создать без родителя, но можно с родителем."""
    client = _auth_manager_client(api_client, user_factory)
    rel = RelationType.objects.create(name="Отец")

    # 15 лет без родителя -> 400
    resp_no_parent = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Артём",
            "last_name": "Иванов",
            "birth_date": _birth_date_for_age(15),
            "phone": "+79991112235",
        },
        format="json",
    )
    assert resp_no_parent.status_code == 400

    # 12 лет с родителем -> 201
    resp_ok = client.post(
        "/api/users/clients/",
        {
            "is_child": True,
            "first_name": "Артём",
            "last_name": "Иванов",
            "birth_date": _birth_date_for_age(12),
            "relation_type_id": rel.pk,
            "parent": {
                "first_name": "Сергей",
                "last_name": "Иванов",
                "birth_date": _birth_date_for_age(40),
                "phone": "+79991112236",
            },
        },
        format="json",
    )
    assert resp_ok.status_code == 201
    assert resp_ok.json()["client"]["user"]["first_name"] == "Артём"
    assert resp_ok.json()["parent"]["user"]["first_name"] == "Сергей"


def test_adult_cannot_be_patched_to_minor_without_parent(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Нельзя через PATCH изменить дату рождения взрослого без родителя на < 18 лет."""
    client = _auth_manager_client(api_client, user_factory)
    create_resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Ольга",
            "last_name": "Петрова",
            "birth_date": _birth_date_for_age(25),
            "phone": "+79991112237",
        },
        format="json",
    )
    assert create_resp.status_code == 201
    client_id = create_resp.json()["client"]["id"]

    patch_minor = client.patch(
        f"/api/users/clients/{client_id}/",
        {"birth_date": _birth_date_for_age(16)},
        format="json",
    )
    assert patch_minor.status_code == 400
