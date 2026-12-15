"""Тесты management-команды create_superadmin."""

from io import StringIO
from uuid import uuid4

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from src.users.models import EmployeeProfile, EmployeeRole, User


@pytest.mark.django_db
def test_create_superadmin_creates_superuser_and_admin_profile():
    """Команда создаёт superuser и активный EmployeeProfile с ролью admin."""
    email = f"root_{uuid4().hex[:6]}@example.com"
    out = StringIO()

    call_command(
        "create_superadmin",
        email=email,
        password="VeryStrongSuperPassword123!",
        first_name="Иван",
        last_name="Админов",
        stdout=out,
    )

    user = User.objects.get(email=email)
    assert user.is_superuser is True
    assert user.is_staff is True
    assert user.is_active is True
    assert user.check_password("VeryStrongSuperPassword123!")

    profile = EmployeeProfile.objects.get(user=user)
    assert profile.role == EmployeeRole.ADMIN
    assert profile.is_active is True


@pytest.mark.django_db
def test_create_superadmin_rejects_weak_password():
    """Команда отклоняет слабый пароль по политике AUTH_PASSWORD_VALIDATORS."""
    with pytest.raises(CommandError):
        call_command(
            "create_superadmin",
            email=f"weak_{uuid4().hex[:6]}@example.com",
            password="123",
        )
