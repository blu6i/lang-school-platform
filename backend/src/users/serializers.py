"""Сериализаторы пользователей и профилей."""
from rest_framework import serializers

from src.dictionaries.models import RelationType
from src.users.models import ClientProfile, User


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


class ParentInputSerializer(serializers.Serializer):
    """Сериализатор данных родителя/представителя при создании ребёнка."""

    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField(required=False, allow_null=True, default=None)
    phone = serializers.CharField(max_length=32)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True, default=None)


class CreateClientSerializer(serializers.Serializer):
    """Сериализатор создания клиента без пароля (взрослого или ребёнка)."""

    is_child = serializers.BooleanField(default=False)
    first_name = serializers.CharField(max_length=48)
    last_name = serializers.CharField(max_length=48)
    middle_name = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    birth_date = serializers.DateField(required=False, allow_null=True, default=None)
    phone = serializers.CharField(max_length=32, required=False, allow_blank=True, allow_null=True)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    relation_type_id = serializers.PrimaryKeyRelatedField(
        queryset=RelationType.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    parent = ParentInputSerializer(required=False, allow_null=True)

    def validate(self, attrs: dict) -> dict:
        """
        Проверяет обязательность данных родителя для ребёнка и контактов для взрослого.

        Args:
            attrs (dict): Валидируемые поля входного запроса.

        Returns:
            dict: Провалидированные данные.
        """
        is_child = attrs.get("is_child", False)
        if is_child:
            if not attrs.get("birth_date"):
                raise serializers.ValidationError({"birth_date": "Для ребёнка укажите дату рождения."})
            if not attrs.get("parent"):
                raise serializers.ValidationError({"parent": "Для ребёнка укажите данные родителя."})
            if not attrs.get("relation_type_id"):
                raise serializers.ValidationError(
                    {"relation_type_id": "Укажите тип родственной связи."}
                )
        else:
            if not attrs.get("phone") and not attrs.get("email"):
                raise serializers.ValidationError(
                    {"phone": "Укажите телефон или электронную почту клиента."}
                )
        return attrs


class ClientProfileSerializer(serializers.ModelSerializer):
    """Сериализатор карточки созданного клиента."""

    user = UserSerializer(read_only=True)

    class Meta:
        model = ClientProfile
        fields = ("id", "lifecycle_status", "user")
        read_only_fields = fields
