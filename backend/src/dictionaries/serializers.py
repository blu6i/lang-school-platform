"""Сериализаторы справочников."""
from rest_framework import serializers

from src.dictionaries.models import (
    Classroom,
    ContactType,
    Language,
    Level,
    RelationType,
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
