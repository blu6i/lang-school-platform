"""Модели пользователей, профилей клиентов и сотрудников."""
from django.contrib.auth.models import AbstractUser
from django.db import models

from src.core.models import TimestampedModel


class EmployeeRole(models.TextChoices):
    """Роли сотрудников языковой школы."""

    ADMIN = "admin", "Admin"
    MANAGER = "manager", "Manager"
    TEACHER = "teacher", "Teacher"


class User(AbstractUser):
    """Базовая модель пользователя платформы."""

    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=32, blank=True)

    def __str__(self) -> str:
        return self.username


class ClientProfile(TimestampedModel):
    """Профиль клиента (ученика) языковой школы."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="client_profile",
    )
    birth_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)

    def __str__(self) -> str:
        return f"Client: {self.user.username}"


class EmployeeProfile(TimestampedModel):
    """Профиль сотрудника (Admin, Manager, Teacher)."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="employee_profile",
    )
    role = models.CharField(
        max_length=20,
        choices=EmployeeRole.choices,
        default=EmployeeRole.TEACHER,
    )

    def __str__(self) -> str:
        return f"{self.get_role_display()}: {self.user.username}"
