"""Общие фикстуры pytest для тестирования эндпоинтов аутентификации."""
import uuid
from collections.abc import Callable

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APIClient

User = get_user_model()


@pytest.fixture(autouse=True)
def _clear_throttle_cache() -> None:
    """Очищает кэш перед каждым тестом, чтобы не пересекались счётчики throttle."""
    cache.clear()


@pytest.fixture
def api_client() -> APIClient:
    """Возвращает экземпляр DRF APIClient."""
    return APIClient()


@pytest.fixture
def user_factory(db: object) -> Callable[..., User]:
    """
    Фабрика для создания тестовых пользователей в БД.

    Args:
        db (object): Фикстура pytest-django для доступа к БД.

    Returns:
        Callable[..., User]: Функция создания пользователя.
    """

    def _create_user(
        email: str | None = None,
        password: str = "StrongPass123!",
        is_active: bool = True,
        **extra_fields: object,
    ) -> User:
        resolved_email = email or f"user-{uuid.uuid4().hex[:8]}@example.com"
        return User.objects.create_user(
            email=resolved_email,
            password=password,
            is_active=is_active,
            **extra_fields,
        )

    return _create_user
