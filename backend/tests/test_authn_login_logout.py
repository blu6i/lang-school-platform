"""Тесты входа, выхода, управления сессиями, throttling и защиты /api/users/me/."""
from collections.abc import Callable

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from rest_framework.test import APIClient

User = get_user_model()


def test_login_success_and_me_endpoint(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет успешный вход по email/паролю и доступ к /api/users/me/."""
    user = user_factory(
        email="student@example.com",
        password="StrongPassword99!",
        first_name="Иван",
        last_name="Петров",
        middle_name="Сергеевич",
        primary_phone="+79991234567",
    )

    resp = api_client.post(
        "/api/auth/login",
        {"email": "student@example.com", "password": "StrongPassword99!"},
        format="json",
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "access" in data
    assert "refresh" in data
    assert "expires_in" in data
    assert "sid" in data

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {data['access']}")
    me_resp = api_client.get("/api/users/me/")
    assert me_resp.status_code == 200
    me_data = me_resp.json()
    assert me_data["email"] == user.email
    assert me_data["first_name"] == "Иван"
    assert me_data["middle_name"] == "Сергеевич"
    assert me_data["primary_phone"] == "+79991234567"


def test_login_case_insensitive_email(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет вход при разном регистре символов в email."""
    user_factory(email="Student.Case@Example.com", password="StrongPassword99!")

    resp = api_client.post(
        "/api/auth/login",
        {"email": "student.case@example.com", "password": "StrongPassword99!"},
        format="json",
    )
    assert resp.status_code == 200
    assert "access" in resp.json()


def test_login_caps_lock_password_fails(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет отказ во входе при неверном регистре пароля (Caps Lock)."""
    user_factory(email="caps@example.com", password="StrongPassword99!")

    resp = api_client.post(
        "/api/auth/login",
        {"email": "caps@example.com", "password": "sTRONGpASSWORD99!"},
        format="json",
    )
    assert resp.status_code == 401
    assert resp.json()["detail"] == "Invalid credentials."


def test_login_wrong_password_and_missing_user_uniform_error(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет единое сообщение 401 для неверного пароля и несуществующего email."""
    user_factory(email="exists@example.com", password="StrongPassword99!")

    wrong_pw = api_client.post(
        "/api/auth/login",
        {"email": "exists@example.com", "password": "WrongPassword1!"},
        format="json",
    )
    missing_user = api_client.post(
        "/api/auth/login",
        {"email": "nonexistent@example.com", "password": "WrongPassword1!"},
        format="json",
    )

    assert wrong_pw.status_code == 401
    assert missing_user.status_code == 401
    assert wrong_pw.json() == missing_user.json()


def test_login_empty_or_whitespace_fields(api_client: APIClient) -> None:
    """Проверяет валидацию пустых и пробельных полей при входе."""
    empty_resp = api_client.post("/api/auth/login", {}, format="json")
    assert empty_resp.status_code == 400

    spaces_resp = api_client.post(
        "/api/auth/login",
        {"email": "   ", "password": "   "},
        format="json",
    )
    assert spaces_resp.status_code == 400


def test_login_pbkdf2_transparent_rehash_to_argon2(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет прозрачное перехэширование PBKDF2 в Argon2id при успешном входе."""
    user = user_factory(email="legacy@example.com", password="StrongPassword99!")
    legacy_hash = make_password("StrongPassword99!", hasher="pbkdf2_sha256")
    User.objects.filter(pk=user.pk).update(password=legacy_hash)

    resp = api_client.post(
        "/api/auth/login",
        {"email": "legacy@example.com", "password": "StrongPassword99!"},
        format="json",
    )
    assert resp.status_code == 200

    user.refresh_from_db()
    assert user.password.startswith("argon2$")


def test_login_rate_limit_bruteforce_protection(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет срабатывание throttling (429) при превышении 5 попыток входа в минуту."""
    user_factory(email="brute@example.com", password="StrongPassword99!")

    for _ in range(5):
        resp = api_client.post(
            "/api/auth/login",
            {"email": "brute@example.com", "password": "WrongPassword1!"},
            format="json",
        )
        assert resp.status_code == 401

    blocked = api_client.post(
        "/api/auth/login",
        {"email": "brute@example.com", "password": "StrongPassword99!"},
        format="json",
    )
    assert blocked.status_code == 429


def test_logout_revokes_access_and_refresh_idempotently(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет, что после /logout старые access и refresh получают 401."""
    user_factory(email="logout@example.com", password="StrongPassword99!")

    login_resp = api_client.post(
        "/api/auth/login",
        {"email": "logout@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_resp['access']}")
    logout_resp = api_client.post(
        "/api/auth/logout",
        {"refresh": login_resp["refresh"]},
        format="json",
    )
    assert logout_resp.status_code == 204

    # Старый access должен быть отклонён
    assert api_client.get("/api/users/me/").status_code == 401

    # Старый refresh должен быть отклонён
    api_client.credentials()
    refresh_resp = api_client.post(
        "/api/auth/refresh",
        {"refresh": login_resp["refresh"]},
        format="json",
    )
    assert refresh_resp.status_code == 401


def test_sessions_list_and_revoke_single_and_all(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет список активных сессий, отзыв одной сессии и /logout-all."""
    user_factory(email="sessions@example.com", password="StrongPassword99!")
    other_user = user_factory(email="other@example.com", password="StrongPassword99!")

    s1 = api_client.post(
        "/api/auth/login",
        {"email": "sessions@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()
    s2 = api_client.post(
        "/api/auth/login",
        {"email": "sessions@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()
    other_session = api_client.post(
        "/api/auth/login",
        {"email": other_user.email, "password": "StrongPassword99!"},
        format="json",
    ).json()

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {s1['access']}")
    list_resp = api_client.get("/api/auth/sessions")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) == 2
    assert any(item["sid"] == s1["sid"] and item["is_current"] for item in items)

    # Чужая сессия -> 404
    assert api_client.delete(f"/api/auth/sessions/{other_session['sid']}").status_code == 404

    # Удаляем вторую сессию текущего пользователя -> 204
    assert api_client.delete(f"/api/auth/sessions/{s2['sid']}").status_code == 204

    # Вторая сессия больше невалидна
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {s2['access']}")
    assert api_client.get("/api/users/me/").status_code == 401

    # Выход со всех устройств из первой сессии
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {s1['access']}")
    assert api_client.post("/api/auth/logout-all").status_code == 204
    assert api_client.get("/api/users/me/").status_code == 401
