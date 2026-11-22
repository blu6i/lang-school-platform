"""Модели пользователей, профилей клиентов и сотрудников."""
from typing import ClassVar

from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.db import models

from src.core.models import TimestampedModel


class EmployeeRole(models.TextChoices):
    """Роли сотрудников языковой школы."""

    ADMIN = "admin", "Admin"
    MANAGER = "manager", "Manager"
    TEACHER = "teacher", "Teacher"


class ClientLifecycleStatus(models.TextChoices):
    """Этапы жизненного цикла клиента в языковой школе."""

    LEAD = "lead", "Lead"
    ACTIVE = "active", "Active"
    ALUMNI = "alumni", "Alumni"
    ARCHIVED = "archived", "Archived"


class UserManager(BaseUserManager):
    """Кастомный менеджер пользователей с аутентификацией по email."""

    use_in_migrations = True

    def _create_user(self, email: str, password: str | None, **extra_fields: object) -> User:
        """
        Создаёт и сохраняет пользователя с нормализованным email и паролем.

        Args:
            email (str): Адрес электронной почты пользователя.
            password (str | None): Пароль в открытом виде или None.
            **extra_fields (object): Дополнительные поля модели User.

        Returns:
            User: Созданный экземпляр пользователя.
        """
        if not email:
            raise ValueError("Необходимо указать email.")
        normalized_email = self.normalize_email(email)
        user = self.model(email=normalized_email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(
        self,
        email: str,
        password: str | None = None,
        **extra_fields: object,
    ) -> User:
        """
        Создаёт и сохраняет обычного пользователя с указанными email и паролем.

        Args:
            email (str): Адрес электронной почты пользователя.
            password (str | None): Пароль в открытом виде или None.
            **extra_fields (object): Дополнительные поля модели User.

        Returns:
            User: Созданный экземпляр пользователя.
        """
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(
        self,
        email: str,
        password: str | None = None,
        **extra_fields: object,
    ) -> User:
        """
        Создаёт и сохраняет суперпользователя с указанными email и паролем.

        Args:
            email (str): Адрес электронной почты суперпользователя.
            password (str | None): Пароль в открытом виде или None.
            **extra_fields (object): Дополнительные поля модели User.

        Returns:
            User: Созданный экземпляр суперпользователя.
        """
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Суперпользователь должен иметь is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Суперпользователь должен иметь is_superuser=True.")

        return self._create_user(email, password, **extra_fields)


class User(AbstractUser):
    """Объединённая модель физического лица и учётной записи (persons + user_accounts)."""

    password = models.CharField(
        "password",
        max_length=128,
        db_column="hash_password",
    )
    username = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
    )
    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=48, blank=True)
    last_name = models.CharField(max_length=48, blank=True)
    middle_name = models.CharField(max_length=64, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    primary_phone = models.CharField(max_length=32, blank=True)
    token_version = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: ClassVar[list[str]] = []

    class Meta:
        db_table = "persons"

    @property
    def phone(self) -> str:
        """Псевдоним для обратной совместимости с полем primary_phone."""
        return self.primary_phone

    def __str__(self) -> str:
        """Возвращает email пользователя в качестве строкового представления."""
        return self.email


class ClientProfile(TimestampedModel):
    """Профиль клиента (ученика), связанный 1-к-1 с пользователем."""

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="client_profile",
    )
    lifecycle_status = models.CharField(
        max_length=32,
        choices=ClientLifecycleStatus.choices,
        default=ClientLifecycleStatus.LEAD,
    )
    notes = models.TextField(blank=True)

    class Meta:
        db_table = "client_profiles"

    def __str__(self) -> str:
        """Возвращает строковое представление профиля клиента."""
        return f"Client: {self.user.email}"


class EmployeeProfile(TimestampedModel):
    """Профиль сотрудника (Admin, Manager, Teacher), связанный 1-к-1 с пользователем."""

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
    hire_date = models.DateField(null=True, blank=True)
    fire_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "employee_profiles"

    def __str__(self) -> str:
        """Возвращает строковое представление профиля сотрудника."""
        return f"{self.get_role_display()}: {self.user.email}"
