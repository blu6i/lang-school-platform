"""Сериализаторы пользователей и профилей."""
from rest_framework import serializers

from src.users.models import User


class UserSerializer(serializers.ModelSerializer):
    """Сериализатор базовой информации о пользователе и его роли."""

    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "phone", "role")
        read_only_fields = fields

    def get_role(self, obj: User) -> str:
        """Возвращает эффективную роль пользователя на платформе."""
        if obj.is_superuser:
            return "admin"
        employee_profile = getattr(obj, "employee_profile", None)
        if employee_profile is not None:
            return employee_profile.role
        if hasattr(obj, "client_profile"):
            return "student"
        return "user"
