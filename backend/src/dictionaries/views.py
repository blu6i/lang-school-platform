"""Представления справочников для селектов фронтенда."""
from rest_framework import permissions, viewsets

from src.core.permissions import IsManager
from src.dictionaries.models import (
    Classroom,
    ContactType,
    Language,
    Level,
    RelationType,
    StudyFormat,
)
from src.dictionaries.serializers import (
    ClassroomSerializer,
    ContactTypeSerializer,
    LanguageSerializer,
    LevelSerializer,
    RelationTypeSerializer,
    StudyFormatSerializer,
)


class BaseDictionaryViewSet(viewsets.ModelViewSet):
    """Базовый ViewSet для справочников: чтение всем, изменение менеджерам."""

    pagination_class = None

    def get_queryset(self):
        """Return active values publicly and all values to managers."""
        queryset = super().get_queryset()
        if self.action in ("list", "retrieve"):
            return queryset
        return self.queryset.model.objects.all()

    def get_permissions(self) -> list[permissions.BasePermission]:
        """Возвращает права доступа в зависимости от действия ViewSet."""
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsManager()]


class LanguageViewSet(BaseDictionaryViewSet):
    """Справочник языков."""

    queryset = Language.objects.filter(is_active=True)
    serializer_class = LanguageSerializer


class LevelViewSet(BaseDictionaryViewSet):
    """Справочник уровней (A1–C2)."""

    queryset = Level.objects.filter(is_active=True)
    serializer_class = LevelSerializer


class ClassroomViewSet(BaseDictionaryViewSet):
    """Справочник кабинетов."""

    queryset = Classroom.objects.filter(is_active=True)
    serializer_class = ClassroomSerializer


class StudyFormatViewSet(BaseDictionaryViewSet):
    """Справочник форматов обучения."""

    queryset = StudyFormat.objects.filter(is_active=True)
    serializer_class = StudyFormatSerializer


class ContactTypeViewSet(BaseDictionaryViewSet):
    """Справочник типов контактов."""

    queryset = ContactType.objects.filter(is_active=True)
    serializer_class = ContactTypeSerializer


class RelationTypeViewSet(BaseDictionaryViewSet):
    """Справочник типов родственных связей."""

    queryset = RelationType.objects.filter(is_active=True)
    serializer_class = RelationTypeSerializer
