"""Конфигурация админ-панели Django для пользователей и профилей."""
from typing import ClassVar

from django import forms
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.forms import UserChangeForm, UserCreationForm

from src.users.models import (
    ClientProfile,
    EmployeeProfile,
    TeacherQualification,
    TeacherUnavailabilityAudit,
    User,
)


class CustomUserChangeForm(UserChangeForm):
    """Форма редактирования User в админке, корректно обрабатывающая пустые nullable-поля."""

    class Meta(UserChangeForm.Meta):
        model = User
        fields = "__all__"
        field_classes: ClassVar[dict[str, type[forms.Field]]] = {"email": forms.EmailField}

    def clean_email(self) -> str | None:
        """Возвращает нормализованный email или `None` для пустого значения.

        Returns:
            str | None: Email в нижнем регистре либо `None`.
        """
        value = (self.cleaned_data.get("email") or "").strip().lower()
        return value or None

    def clean_username(self) -> str | None:
        """Возвращает `username` или `None`, чтобы избежать конфликта уникальности пустых строк.

        Returns:
            str | None: Логин либо `None`.
        """
        value = (self.cleaned_data.get("username") or "").strip()
        return value or None

    def clean_primary_phone(self) -> str | None:
        """Возвращает телефон или `None`, чтобы избежать конфликта уникальности пустых строк.

        Returns:
            str | None: Телефон либо `None`.
        """
        value = (self.cleaned_data.get("primary_phone") or "").strip()
        return value or None


class CustomUserCreationForm(UserCreationForm):
    """Форма создания User в админке с входом по email."""

    class Meta(UserCreationForm.Meta):
        model = User
        fields = ("email",)
        field_classes: ClassVar[dict[str, type[forms.Field]]] = {"email": forms.EmailField}

    def clean_email(self) -> str | None:
        """Возвращает нормализованный email или `None` для пустого значения.

        Returns:
            str | None: Email в нижнем регистре либо `None`.
        """
        value = (self.cleaned_data.get("email") or "").strip().lower()
        return value or None


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Настройка админ-панели для модели User с входом по email."""

    form = CustomUserChangeForm
    add_form = CustomUserCreationForm

    ordering = ("email",)
    list_display = ("email", "first_name", "last_name", "is_active", "is_staff")
    search_fields = ("email", "first_name", "last_name", "primary_phone")
    fieldsets = (
        (None, {"fields": ("email", "password", "token_version")}),
        (
            "Персональные данные",
            {
                "fields": (
                    "first_name",
                    "last_name",
                    "middle_name",
                    "birth_date",
                    "primary_phone",
                    "username",
                )
            },
        ),
        (
            "Права доступа",
            {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Важные даты", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "password1", "password2"),
            },
        ),
    )


admin.site.register(ClientProfile)
admin.site.register(EmployeeProfile)
admin.site.register(TeacherQualification)
admin.site.register(TeacherUnavailabilityAudit)
