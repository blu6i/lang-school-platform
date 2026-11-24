"""Сериализаторы справочников."""
from rest_framework import serializers

from src.dictionaries.models import (
    AgeCategory,
    CheckpointType,
    Classroom,
    ClassroomEquipment,
    ContactType,
    Language,
    Level,
    RelationType,
    StaffPosition,
    StudyFormat,
)


class LanguageSerializer(serializers.ModelSerializer):
    """Сериализатор модели Language."""

    class Meta:
        model = Language
        fields = ("id", "code", "name", "is_active")


class LevelSerializer(serializers.ModelSerializer):
    """Сериализатор модели Level."""

    class Meta:
        model = Level
        fields = ("id", "code", "name", "order", "is_active")


class ClassroomSerializer(serializers.ModelSerializer):
    """Сериализатор модели Classroom."""

    class Meta:
        model = Classroom
        fields = ("id", "name", "capacity", "is_online", "is_active")


class StudyFormatSerializer(serializers.ModelSerializer):
    """Сериализатор модели StudyFormat."""

    class Meta:
        model = StudyFormat
        fields = ("id", "code", "name", "is_active")


class ContactTypeSerializer(serializers.ModelSerializer):
    """Сериализатор модели ContactType."""

    class Meta:
        model = ContactType
        fields = ("id", "name", "is_active")


class RelationTypeSerializer(serializers.ModelSerializer):
    """Сериализатор модели RelationType."""

    class Meta:
        model = RelationType
        fields = ("id", "name", "is_active")


class AgeCategorySerializer(serializers.ModelSerializer):
    """Сериализатор модели AgeCategory."""

    class Meta:
        model = AgeCategory
        fields = ("id", "code", "name", "age_from", "age_to", "is_active")

    def validate(self, attrs: dict) -> dict:
        """Проверяет, что нижняя граница возраста не превышает верхнюю."""
        age_from = attrs.get("age_from", getattr(self.instance, "age_from", None))
        age_to = attrs.get("age_to", getattr(self.instance, "age_to", None))
        if age_from is not None and age_to is not None and age_from > age_to:
            raise serializers.ValidationError(
                {"age_to": "Значение «Возраст до» должно быть не меньше «Возраст от»."}
            )
        return attrs


class ClassroomEquipmentSerializer(serializers.ModelSerializer):
    """Сериализатор модели ClassroomEquipment."""

    class Meta:
        model = ClassroomEquipment
        fields = ("id", "code", "name", "is_active")


class CheckpointTypeSerializer(serializers.ModelSerializer):
    """Сериализатор модели CheckpointType."""

    class Meta:
        model = CheckpointType
        fields = ("id", "code", "name", "is_active")


class StaffPositionSerializer(serializers.ModelSerializer):
    """Сериализатор модели StaffPosition."""

    class Meta:
        model = StaffPosition
        fields = ("id", "code", "name", "is_active")
