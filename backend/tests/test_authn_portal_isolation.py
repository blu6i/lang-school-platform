"""Тесты изоляции JWT-токенов по порталам и доменам (CRM vs Личный кабинет)."""
from collections.abc import Callable

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole

User = get_user_model()


def test_crm_token_rejected_on_cabinet_portal_and_domain(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Токен, выданный для CRM, отклоняется на портале и домене личного кабинета."""
    staff_user = user_factory(email="staff@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=staff_user, role=EmployeeRole.MANAGER, is_active=True)

    login_resp = api_client.post(
        "/api/auth/login",
        {"email": "staff@example.com", "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    )
    assert login_resp.status_code == 200
    tokens = login_resp.json()
    assert tokens["portal"] == "crm"

    # На своём портале CRM токен работает
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    assert api_client.get("/api/users/me/", HTTP_X_PORTAL="crm").status_code == 200

    # На портале ЛК (через X-Portal) токен отклоняется -> 401
    assert api_client.get("/api/users/me/", HTTP_X_PORTAL="cabinet").status_code == 401

    # На домене ЛК (через Host) токен отклоняется -> 401
    assert (
        api_client.get("/api/users/me/", HTTP_HOST="lk.lang-school.ru").status_code == 401
    )

    # Refresh от CRM тоже отклоняется на домене ЛК -> 401
    api_client.credentials()
    assert (
        api_client.post(
            "/api/auth/refresh",
            {"refresh": tokens["refresh"]},
            format="json",
            HTTP_HOST="lk.lang-school.ru",
        ).status_code
        == 401
    )


def test_cabinet_token_rejected_on_crm_portal_and_domain(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Токен, выданный для ЛК, отклоняется на портале и домене CRM."""
    student_user = user_factory(email="pupil@example.com", password="StrongPassword99!")
    ClientProfile.objects.create(user=student_user)

    login_resp = api_client.post(
        "/api/auth/login",
        {"email": "pupil@example.com", "password": "StrongPassword99!", "portal": "cabinet"},
        format="json",
    )
    assert login_resp.status_code == 200
    tokens = login_resp.json()
    assert tokens["portal"] == "cabinet"

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    assert api_client.get("/api/users/me/", HTTP_X_PORTAL="cabinet").status_code == 200
    assert api_client.get("/api/users/me/", HTTP_X_PORTAL="crm").status_code == 401
    assert (
        api_client.get("/api/users/me/", HTTP_HOST="crm.lang-school.ru").status_code == 401
    )


def test_role_enforcement_on_portal_login(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Ученик не может войти в CRM (403), а сотрудник без ClientProfile — в ЛК (403)."""
    student_user = user_factory(email="only-student@example.com", password="StrongPassword99!")
    ClientProfile.objects.create(user=student_user)

    staff_user = user_factory(email="only-staff@example.com", password="StrongPassword99!")
    EmployeeProfile.objects.create(user=staff_user, role=EmployeeRole.TEACHER, is_active=True)

    crm_denied = api_client.post(
        "/api/auth/login",
        {"email": "only-student@example.com", "password": "StrongPassword99!", "portal": "crm"},
        format="json",
    )
    assert crm_denied.status_code == 403

    cabinet_denied = api_client.post(
        "/api/auth/login",
        {"email": "only-staff@example.com", "password": "StrongPassword99!", "portal": "cabinet"},
        format="json",
    )
    assert cabinet_denied.status_code == 401
    assert cabinet_denied.json()["detail"] == "Неверные данные"
