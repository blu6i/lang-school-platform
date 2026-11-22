"""Тесты ротации токенов, reuse detection, смены/сброса пароля и блокировки аккаунта."""
from collections.abc import Callable

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.test import APIClient

User = get_user_model()


def test_refresh_rotation_and_reuse_detection(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет ротацию refresh и отзыв всей сессии при повторном использовании."""
    user_factory(email="rotate@example.com", password="StrongPassword99!")
    login_data = api_client.post(
        "/api/auth/login",
        {"email": "rotate@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()

    r1 = api_client.post(
        "/api/auth/refresh",
        {"refresh": login_data["refresh"]},
        format="json",
    )
    assert r1.status_code == 200
    rotated_data = r1.json()
    assert rotated_data["refresh"] != login_data["refresh"]
    assert rotated_data["sid"] == login_data["sid"]

    # Повторное использование старого refresh -> 401 и отзыв всей сессии
    reuse_resp = api_client.post(
        "/api/auth/refresh",
        {"refresh": login_data["refresh"]},
        format="json",
    )
    assert reuse_resp.status_code == 401

    # Новый access этой же скомпрометированной сессии тоже должен получить 401
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {rotated_data['access']}")
    assert api_client.get("/api/users/me/").status_code == 401


def test_password_change_validation_and_session_preservation(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет валидацию пароля и сохранение текущей сессии при отзыве остальных."""
    user_factory(email="pwchange@example.com", password="StrongPassword99!")

    s1 = api_client.post(
        "/api/auth/login",
        {"email": "pwchange@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()
    s2 = api_client.post(
        "/api/auth/login",
        {"email": "pwchange@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {s1['access']}")

    # Слишком короткий / цифровой / частый пароль -> 400
    for weak in ("short1", "12345678", "password"):
        weak_resp = api_client.post(
            "/api/auth/password/change",
            {"old_password": "StrongPassword99!", "new_password": weak},
            format="json",
        )
        assert weak_resp.status_code == 400

    # Успешная смена пароля -> 204
    ok_resp = api_client.post(
        "/api/auth/password/change",
        {"old_password": "StrongPassword99!", "new_password": "NewStrongPassword77!"},
        format="json",
    )
    assert ok_resp.status_code == 204

    # Текущая сессия s1 остаётся живой
    assert api_client.get("/api/users/me/").status_code == 200

    # Другая сессия s2 должна быть отозвана
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {s2['access']}")
    assert api_client.get("/api/users/me/").status_code == 401


def test_password_reset_confirm_revokes_all_and_invalidates_token(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет сброс пароля по токену, отзыв всех сессий и одноразовость токена."""
    user = user_factory(email="reset@example.com", password="StrongPassword99!")
    session = api_client.post(
        "/api/auth/login",
        {"email": "reset@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()

    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)

    reset_resp = api_client.post(
        "/api/auth/password/reset/confirm",
        {"uid": uid, "token": token, "new_password": "BrandNewPassword88!"},
        format="json",
    )
    assert reset_resp.status_code == 204

    # Старая сессия должна быть отозвана
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {session['access']}")
    assert api_client.get("/api/users/me/").status_code == 401

    # Повторное использование того же токена сброса -> 400
    api_client.credentials()
    reuse_token = api_client.post(
        "/api/auth/password/reset/confirm",
        {"uid": uid, "token": token, "new_password": "AnotherPassword88!"},
        format="json",
    )
    assert reuse_token.status_code == 400

    # Вход с новым паролем успешен
    new_login = api_client.post(
        "/api/auth/login",
        {"email": "reset@example.com", "password": "BrandNewPassword88!"},
        format="json",
    )
    assert new_login.status_code == 200


def test_account_deactivate_and_restore_keeps_old_tokens_invalid(
    api_client: APIClient,
    user_factory: Callable[..., User],
) -> None:
    """Проверяет деактивацию и восстановление аккаунта с инвалидацией старых токенов."""
    user_factory(email="lifecycle@example.com", password="StrongPassword99!")
    session = api_client.post(
        "/api/auth/login",
        {"email": "lifecycle@example.com", "password": "StrongPassword99!"},
        format="json",
    ).json()

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {session['access']}")
    assert api_client.post("/api/auth/account/deactivate").status_code == 204

    # Логин деактивированного пользователя невозможен
    api_client.credentials()
    assert (
        api_client.post(
            "/api/auth/login",
            {"email": "lifecycle@example.com", "password": "StrongPassword99!"},
            format="json",
        ).status_code
        == 401
    )

    # Восстановление аккаунта
    restore_resp = api_client.post(
        "/api/auth/account/restore",
        {"email": "lifecycle@example.com", "password": "StrongPassword99!"},
        format="json",
    )
    assert restore_resp.status_code == 200

    # Старые токены до деактивации остаются невалидными из-за token_version
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {session['access']}")
    assert api_client.get("/api/users/me/").status_code == 401
