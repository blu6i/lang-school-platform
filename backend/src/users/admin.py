"""Конфигурация админ-панели Django для пользователей и профилей."""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from src.users.models import (
    ClientProfile,
    EmployeeProfile,
    TeacherQualification,
    TeacherUnavailabilityAudit,
    User,
)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Настройка админ-панели для модели User с входом по email."""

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
