"""Tests for client user creation validation and age/parent rules."""

from collections.abc import Callable
from datetime import date, timedelta

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.dictionaries.models import RelationType
from src.users.models import EmployeeProfile, EmployeeRole

User = get_user_model()


def _exact_years_ago(years: int) -> str:
    """Return ISO date string for the exact date `years` ago."""
    today = date.today()
    try:
        return today.replace(year=today.year - years).isoformat()
    except ValueError:
        # Handle Feb 29 on leap years.
        return date(today.year - years, 2, 28).isoformat()


def _auth_manager_client(api_client: APIClient, user_factory: Callable[..., User]) -> APIClient:
    """Authenticate an API client as an active CRM manager."""
    manager = user_factory(email="creation-manager@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=manager, role=EmployeeRole.MANAGER, is_active=True)
    tokens = api_client.post(
        "/api/auth/login",
        {"email": manager.email, "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    ).json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}", HTTP_X_PORTAL="crm")
    return api_client


@pytest.mark.parametrize(
    ("omitted_field", "expected_error_key"),
    [
        ("first_name", "first_name"),
        ("last_name", "last_name"),
        ("birth_date", "birth_date"),
    ],
)
def test_create_user_missing_required_fields_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    omitted_field: str,
    expected_error_key: str,
) -> None:
    """Creating a user without first_name, last_name, or birth_date returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    payload = {
        "is_child": False,
        "first_name": "Иван",
        "last_name": "Петров",
        "birth_date": _exact_years_ago(20),
        "phone": "+79990001122",
        "email": "ivan.petrov@example.com",
    }
    payload.pop(omitted_field)

    resp = client.post("/api/users/clients/", payload, format="json")
    assert resp.status_code == 400


@pytest.mark.parametrize(
    ("phone", "expected_status"),
    [
        ("+7999999999", 400),
        ("+79999999999", 201),
        ("АААААААААААА", 400),
        ("+7ААААААААААА", 400),
        ("8ААААААААААА", 400),
        ("+7++++++++++", 400),
        ("9999999999", 400),
        ("+799999999999", 400),
        ("89999999999", 201),
    ],
)
def test_create_user_phone_mask_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    phone: str,
    expected_status: int,
) -> None:
    """Validate phone number against +7DDDDDDDDDD / 8DDDDDDDDDD mask."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Телефон",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "phone": phone,
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("email", "expected_status"),
    [
        ("a@a.a", 400),
        ("aaaaa@", 400),
        (" @gmail.com", 400),
        ("@gmail.com", 400),
        ("@@@@gmail.com", 400),
        ("23121334@gmail.com", 201),
        ("helpoads@gmail.co", 201),
        ("helpoads@gmail.com", 201),
        ("helpoads@.com", 400),
    ],
)
def test_create_user_email_rfc5322_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    email: str,
    expected_status: int,
) -> None:
    """Validate email address format."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Почта",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "email": email,
        },
        format="json",
    )
    assert resp.status_code == expected_status
    assert expected_error_key in resp.json()


def test_create_user_without_middle_name_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user without middle_name succeeds with 201."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Анна",
            "last_name": "Сидорова",
            "birth_date": _exact_years_ago(22),
            "phone": "+79990001123",
            "email": "anna.sidorova@example.com",
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.json()["client"]["user"]["middle_name"] == ""


def test_create_user_without_email_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user without email succeeds with 201 when phone is provided."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Дмитрий",
            "last_name": "Козлов",
            "birth_date": _exact_years_ago(25),
            "phone": "+79990001124",
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.json()["client"]["user"]["email"] is None


def test_create_user_future_birth_date_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user with a future birth_date returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    future_date = (date.today() + timedelta(days=1)).isoformat()
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Будущий",
            "last_name": "Клиент",
            "birth_date": future_date,
            "phone": "+79990001125",
        },
        format="json",
    )
    assert resp.status_code == 400


@pytest.mark.parametrize(
    ("phone", "expected_status"),
    [
        ("+7999999999", 400),
        ("+79999999999", 201),
        ("АААААААААААА", 400),
        ("+7ААААААААААА", 400),
        ("8ААААААААААА", 400),
        ("+7++++++++++", 400),
        ("9999999999", 400),
        ("+799999999999", 400),
        ("89999999999", 201),
    ],
)
def test_create_user_phone_mask_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    phone: str,
    expected_status: int,
) -> None:
    """Validate phone number against +7DDDDDDDDDD / 8DDDDDDDDDD mask."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Телефон",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "phone": phone,
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("email", "expected_status"),
    [
        ("a@a.a", 400),
        ("aaaaa@", 400),
        (" @gmail.com", 400),
        ("@gmail.com", 400),
        ("@@@@gmail.com", 400),
        ("23121334@gmail.com", 201),
        ("helpoads@gmail.co", 201),
        ("helpoads@gmail.com", 201),
        ("helpoads@.com", 400),
    ],
)
def test_create_user_email_rfc5322_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    email: str,
    expected_status: int,
) -> None:
    """Validate email address format."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Почта",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "email": email,
        },
        format="json",
    )
    assert resp.status_code == expected_status


def test_create_user_under_12_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user younger than 12 years old returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    under_12_date = (date.today() - timedelta(days=365 * 11)).isoformat()
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Максим",
            "last_name": "Волков",
            "birth_date": under_12_date,
            "phone": "+79990001126",
        },
        format="json",
    )
    assert resp.status_code == 400


@pytest.mark.parametrize(
    ("phone", "expected_status"),
    [
        ("+7999999999", 400),
        ("+79999999999", 201),
        ("АААААААААААА", 400),
        ("+7ААААААААААА", 400),
        ("8ААААААААААА", 400),
        ("+7++++++++++", 400),
        ("9999999999", 400),
        ("+799999999999", 400),
        ("89999999999", 201),
    ],
)
def test_create_user_phone_mask_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    phone: str,
    expected_status: int,
) -> None:
    """Validate phone number against +7DDDDDDDDDD / 8DDDDDDDDDD mask."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Телефон",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "phone": phone,
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("email", "expected_status"),
    [
        ("a@a.a", 400),
        ("aaaaa@", 400),
        (" @gmail.com", 400),
        ("@gmail.com", 400),
        ("@@@@gmail.com", 400),
        ("23121334@gmail.com", 201),
        ("helpoads@gmail.co", 201),
        ("helpoads@gmail.com", 201),
        ("helpoads@.com", 400),
    ],
)
def test_create_user_email_rfc5322_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    email: str,
    expected_status: int,
) -> None:
    """Validate email address format."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Почта",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "email": email,
        },
        format="json",
    )
    assert resp.status_code == expected_status


def test_create_user_exactly_12_without_parent_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user aged exactly 12 without a parent/representative returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Егор",
            "last_name": "Морозов",
            "birth_date": _exact_years_ago(12),
            "phone": "+79990001127",
        },
        format="json",
    )
    assert resp.status_code == 400


@pytest.mark.parametrize(
    ("phone", "expected_status"),
    [
        ("+7999999999", 400),
        ("+79999999999", 201),
        ("АААААААААААА", 400),
        ("+7ААААААААААА", 400),
        ("8ААААААААААА", 400),
        ("+7++++++++++", 400),
        ("9999999999", 400),
        ("+799999999999", 400),
        ("89999999999", 201),
    ],
)
def test_create_user_phone_mask_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    phone: str,
    expected_status: int,
) -> None:
    """Validate phone number against +7DDDDDDDDDD / 8DDDDDDDDDD mask."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Телефон",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "phone": phone,
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("email", "expected_status"),
    [
        ("a@a.a", 400),
        ("aaaaa@", 400),
        (" @gmail.com", 400),
        ("@gmail.com", 400),
        ("@@@@gmail.com", 400),
        ("23121334@gmail.com", 201),
        ("helpoads@gmail.co", 201),
        ("helpoads@gmail.com", 201),
        ("helpoads@.com", 400),
    ],
)
def test_create_user_email_rfc5322_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    email: str,
    expected_status: int,
) -> None:
    """Validate email address format."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Почта",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "email": email,
        },
        format="json",
    )
    assert resp.status_code == expected_status


def test_create_user_exactly_12_with_parent_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user aged exactly 12 with a parent/representative succeeds with 201."""
    client = _auth_manager_client(api_client, user_factory)
    rel = RelationType.objects.create(name="Мать")
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": True,
            "first_name": "Егор",
            "last_name": "Морозов",
            "birth_date": _exact_years_ago(12),
            "relation_type_id": rel.pk,
            "parent": {
                "first_name": "Ольга",
                "last_name": "Морозова",
                "birth_date": _exact_years_ago(38),
                "phone": "+79990001128",
            },
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.json()["client"]["user"]["first_name"] == "Егор"
    assert resp.json()["parent"]["user"]["first_name"] == "Ольга"


def test_create_user_exactly_18_without_parent_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user aged exactly 18 without a parent/representative succeeds with 201."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Мария",
            "last_name": "Соколова",
            "birth_date": _exact_years_ago(18),
            "phone": "+79990001129",
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.json()["client"]["user"]["first_name"] == "Мария"


def test_create_user_exactly_18_with_parent_returns_201(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user aged exactly 18 with a representative succeeds with 201."""
    client = _auth_manager_client(api_client, user_factory)
    rel = RelationType.objects.create(name="Законный представитель")
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": True,
            "first_name": "Алексей",
            "last_name": "Лебедев",
            "birth_date": _exact_years_ago(18),
            "relation_type_id": rel.pk,
            "parent": {
                "first_name": "Ирина",
                "last_name": "Лебедева",
                "birth_date": _exact_years_ago(45),
                "phone": "+79990001130",
            },
        },
        format="json",
    )
    assert resp.status_code == 201
    assert resp.json()["client"]["user"]["first_name"] == "Алексей"
    assert resp.json()["parent"]["user"]["first_name"] == "Ирина"


@pytest.mark.parametrize(
    "invalid_birth_date",
    [
        "2002-02-30",
        "2002-02-29",
        "2002-11-31",
    ],
)
def test_create_user_nonexistent_birth_date_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
    invalid_birth_date: str,
) -> None:
    """Creating a user with a nonexistent calendar date returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Тест",
            "last_name": "Датов",
            "birth_date": invalid_birth_date,
            "phone": "+79990001131",
        },
        format="json",
    )
    assert resp.status_code == 400


@pytest.mark.parametrize(
    ("phone", "expected_status"),
    [
        ("+7999999999", 400),
        ("+79999999999", 201),
        ("АААААААААААА", 400),
        ("+7ААААААААААА", 400),
        ("8ААААААААААА", 400),
        ("+7++++++++++", 400),
        ("9999999999", 400),
        ("+799999999999", 400),
        ("89999999999", 201),
    ],
)
def test_create_user_phone_mask_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    phone: str,
    expected_status: int,
) -> None:
    """Validate phone number against +7DDDDDDDDDD / 8DDDDDDDDDD mask."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Телефон",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "phone": phone,
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("email", "expected_status"),
    [
        ("a@a.a", 400),
        ("aaaaa@", 400),
        (" @gmail.com", 400),
        ("@gmail.com", 400),
        ("@@@@gmail.com", 400),
        ("23121334@gmail.com", 201),
        ("helpoads@gmail.co", 201),
        ("helpoads@gmail.com", 201),
        ("helpoads@.com", 400),
    ],
)
def test_create_user_email_rfc5322_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    email: str,
    expected_status: int,
) -> None:
    """Validate email address format."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Почта",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "email": email,
        },
        format="json",
    )
    assert resp.status_code == expected_status
    assert "birth_date" in resp.json()


def test_create_user_with_existing_phone_returns_409(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user with an already registered phone returns 409 Conflict."""
    client = _auth_manager_client(api_client, user_factory)
    shared_phone = "+79990001199"

    first_resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Первый",
            "last_name": "Клиент",
            "birth_date": _exact_years_ago(25),
            "phone": shared_phone,
        },
        format="json",
    )
    assert first_resp.status_code == 201

    second_resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Второй",
            "last_name": "Клиент",
            "birth_date": _exact_years_ago(26),
            "phone": shared_phone,
        },
        format="json",
    )
    assert second_resp.status_code == 409


def test_create_user_with_existing_email_returns_409(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a user with an already registered email returns 409 Conflict."""
    client = _auth_manager_client(api_client, user_factory)
    shared_email = "shared.client@example.com"

    first_resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Первый",
            "last_name": "Почтовый",
            "birth_date": _exact_years_ago(25),
            "email": shared_email,
        },
        format="json",
    )
    assert first_resp.status_code == 201

    second_resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Второй",
            "last_name": "Почтовый",
            "birth_date": _exact_years_ago(26),
            "email": shared_email,
        },
        format="json",
    )
    assert second_resp.status_code == 409


def test_attach_nonexistent_parent_returns_error(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Attaching a child to a nonexistent parent profile returns 400 or 404."""
    client = _auth_manager_client(api_client, user_factory)
    rel = RelationType.objects.create(name="Отец")
    resp = client.post(
        "/api/users/clients/999999/children/",
        {
            "first_name": "Ребенок",
            "last_name": "Несуществующего",
            "birth_date": _exact_years_ago(14),
            "relation_type_id": rel.pk,
        },
        format="json",
    )
    assert resp.status_code in (400, 404)


def test_create_user_with_minor_parent_returns_400(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Creating a child with a parent younger than 18 returns 400."""
    client = _auth_manager_client(api_client, user_factory)
    rel = RelationType.objects.create(name="Опекун")
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": True,
            "first_name": "Денис",
            "last_name": "Новиков",
            "birth_date": _exact_years_ago(13),
            "relation_type_id": rel.pk,
            "parent": {
                "first_name": "Молодой",
                "last_name": "Родитель",
                "birth_date": _exact_years_ago(17),
                "phone": "+79990001198",
            },
        },
        format="json",
    )
    assert resp.status_code == 400


@pytest.mark.parametrize(
    ("phone", "expected_status"),
    [
        ("+7999999999", 400),
        ("+79999999999", 201),
        ("АААААААААААА", 400),
        ("+7ААААААААААА", 400),
        ("8ААААААААААА", 400),
        ("+7++++++++++", 400),
        ("9999999999", 400),
        ("+799999999999", 400),
        ("89999999999", 201),
    ],
)
def test_create_user_phone_mask_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    phone: str,
    expected_status: int,
) -> None:
    """Validate phone number against +7DDDDDDDDDD / 8DDDDDDDDDD mask."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Телефон",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "phone": phone,
        },
        format="json",
    )
    assert resp.status_code == expected_status


@pytest.mark.parametrize(
    ("email", "expected_status"),
    [
        ("a@a.a", 400),
        ("aaaaa@", 400),
        (" @gmail.com", 400),
        ("@gmail.com", 400),
        ("@@@@gmail.com", 400),
        ("23121334@gmail.com", 201),
        ("helpoads@gmail.co", 201),
        ("helpoads@gmail.com", 201),
        ("helpoads@.com", 400),
    ],
)
def test_create_user_email_rfc5322_validation(
    api_client: APIClient,
    user_factory: Callable[..., User],
    email: str,
    expected_status: int,
) -> None:
    """Validate email address format."""
    client = _auth_manager_client(api_client, user_factory)
    resp = client.post(
        "/api/users/clients/",
        {
            "is_child": False,
            "first_name": "Почта",
            "last_name": "Тестов",
            "birth_date": _exact_years_ago(25),
            "email": email,
        },
        format="json",
    )
    assert resp.status_code == expected_status
