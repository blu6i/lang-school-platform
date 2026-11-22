"""Сериализаторы пользователей и профилей."""
from rest_framework import serializers

from src.users.models import User


class UserSerializer(serializers.ModelSerializer):
    """Сериализатор базовой информации о пользователе и его эффективной роли."""

    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "middle_name",
            "birth_date",
            "primary_phone",
            "phone",
            "role",
        )
        read_only_fields = fields

    def get_role(self, obj: User) -> str:
        """
        Возвращает эффективную роль пользователя на платформе.

        Args:
            obj (User): Экземпляр пользователя.

        Returns:
            str: Название эффективной роли пользователя.
        """
        if obj.is_superuser:
            return "admin"
        employee_profile = getattr(obj, "employee_profile", None)
        if employee_profile is not None and employee_profile.is_active:
            return employee_profile.role
        if hasattr(obj, "client_profile"):
            return "student"
        return "user"
