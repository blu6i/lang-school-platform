"""Тесты аутентификации и ротации токенов через HttpOnly-cookie с изоляцией порталов."""

from uuid import uuid4

import pytest
from rest_framework.test import APIClient

from src.users.models import ClientLifecycleStatus, ClientProfile, EmployeeProfile, EmployeeRole


@pytest.mark.django_db
def test_cookie_login_refresh_logout_and_portal_isolation(user_factory):
    """Проверяет вход, чтение профиля, refresh, изоляцию порталов и выход через HttpOnly-cookie."""
    password = "StrongCookiePassword123!"
    client_user = user_factory(
        email=f"cab_{uuid4().hex[:6]}@example.com",
        password=password,
        first_name="Анна",
        last_name="Смирнова",
    )
    ClientProfile.objects.create(
        user=client_user,
        lifecycle_status=ClientLifecycleStatus.ACTIVE,
    )

    staff_user = user_factory(
        email=f"crm_{uuid4().hex[:6]}@example.com",
        password=password,
        first_name="Иван",
        last_name="Менеджеров",
    )
    EmployeeProfile.objects.create(user=staff_user, role=EmployeeRole.MANAGER, is_active=True)

    browser = APIClient()

    # 1. Вход в клиентский портал — выставляются ls_cabinet_access и ls_cabinet_refresh.
    cab_login = browser.post(
        "/api/auth/login",
        {"email": client_user.email, "password": password, "portal": "cabinet"},
        format="json",
        HTTP_X_PORTAL="cabinet",
    )
    assert cab_login.status_code == 200
    assert "ls_cabinet_access" in cab_login.cookies
    assert "ls_cabinet_refresh" in cab_login.cookies
    assert cab_login.cookies["ls_cabinet_access"]["httponly"] is True
    assert cab_login.cookies["ls_cabinet_access"]["samesite"] == "Lax"
    assert cab_login.cookies["ls_cabinet_refresh"]["path"] == "/api/auth/"

    # 2. Вход в CRM в том же браузере не перезаписывает cookie клиентского портала.
    crm_login = browser.post(
        "/api/auth/login",
        {"email": staff_user.email, "password": password, "portal": "crm"},
        format="json",
        HTTP_X_PORTAL="crm",
    )
    assert crm_login.status_code == 200
    assert "ls_crm_access" in crm_login.cookies
    assert "ls_crm_refresh" in crm_login.cookies

    # 3. Запросы /api/users/me/ без Authorization-заголовка аутентифицируются по cookie портала.
    cab_me = browser.get("/api/users/me/", HTTP_X_PORTAL="cabinet")
    assert cab_me.status_code == 200
    assert cab_me.data["email"] == client_user.email

    crm_me = browser.get("/api/users/me/", HTTP_X_PORTAL="crm")
    assert crm_me.status_code == 200
    assert crm_me.data["email"] == staff_user.email

    # 4. Подмена cookie чужого портала должна отклоняться с 401.
    spoofed = APIClient()
    spoofed.cookies["ls_crm_access"] = cab_login.cookies["ls_cabinet_access"].value
    assert spoofed.get("/api/users/me/", HTTP_X_PORTAL="crm").status_code == 401

    # 5. Refresh по пустому телу читает refresh-cookie и обновляет пару cookie.
    old_access = browser.cookies["ls_cabinet_access"].value
    refresh_resp = browser.post(
        "/api/auth/refresh",
        {},
        format="json",
        HTTP_X_PORTAL="cabinet",
    )
    assert refresh_resp.status_code == 200
    assert "ls_cabinet_access" in refresh_resp.cookies
    assert refresh_resp.cookies["ls_cabinet_access"].value != old_access

    # 6. Logout по пустому телу отзывает сессию, очищает cookie и блокирует старый access-токен.
    saved_access = browser.cookies["ls_cabinet_access"].value
    logout_resp = browser.post(
        "/api/auth/logout",
        {},
        format="json",
        HTTP_X_PORTAL="cabinet",
    )
    assert logout_resp.status_code == 204
    assert logout_resp.cookies["ls_cabinet_access"].value == ""
    assert logout_resp.cookies["ls_cabinet_refresh"].value == ""

    reused = APIClient()
    reused.cookies["ls_cabinet_access"] = saved_access
    assert reused.get("/api/users/me/", HTTP_X_PORTAL="cabinet").status_code == 401


@pytest.mark.django_db
def test_cookie_secure_flag_respects_forwarded_proto(user_factory):
    """При X-Forwarded-Proto=https выставляется Secure=True, при HTTP — без Secure."""
    password = "StrongCookiePassword123!"
    user = user_factory(
        email=f"sec_{uuid4().hex[:6]}@example.com",
        password=password,
        first_name="Олег",
        last_name="Тестов",
    )
    ClientProfile.objects.create(user=user, lifecycle_status=ClientLifecycleStatus.ACTIVE)

    api = APIClient()
    http_resp = api.post(
        "/api/auth/login",
        {"email": user.email, "password": password, "portal": "cabinet"},
        format="json",
        HTTP_X_PORTAL="cabinet",
    )
    assert http_resp.status_code == 200
    assert not http_resp.cookies["ls_cabinet_access"]["secure"]

    https_resp = api.post(
        "/api/auth/login",
        {"email": user.email, "password": password, "portal": "cabinet"},
        format="json",
        HTTP_X_PORTAL="cabinet",
        HTTP_X_FORWARDED_PROTO="https",
    )
    assert https_resp.status_code == 200
    assert https_resp.cookies["ls_cabinet_access"]["secure"] is True
    assert https_resp.cookies["ls_cabinet_refresh"]["secure"] is True
