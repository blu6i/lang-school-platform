"""Представления справочников для селектов фронтенда."""
from rest_framework import permissions, status, viewsets
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.permissions import IsManager
from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    CheckpointType,
    Classroom,
    ClassroomEquipment,
    ContactType,
    JournalSpecialSymbol,
    Language,
    Level,
    RelationType,
    SchoolInfo,
    StaffPosition,
    StudyFormat,
    TeacherEmploymentType,
)
from src.dictionaries.serializers import (
    AgeCategorySerializer,
    BellScheduleSerializer,
    CheckpointTypeSerializer,
    ClassroomEquipmentSerializer,
    ClassroomSerializer,
    ContactTypeSerializer,
    JournalSpecialSymbolSerializer,
    LanguageSerializer,
    LevelSerializer,
    RelationTypeSerializer,
    SchoolInfoSerializer,
    StaffPositionSerializer,
    StudyFormatSerializer,
    TeacherEmploymentTypeSerializer,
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


class AgeCategoryViewSet(BaseDictionaryViewSet):
    """Справочник возрастных категорий."""

    queryset = AgeCategory.objects.filter(is_active=True)
    serializer_class = AgeCategorySerializer


class ClassroomEquipmentViewSet(BaseDictionaryViewSet):
    """Справочник оснащения кабинетов."""

    queryset = ClassroomEquipment.objects.filter(is_active=True)
    serializer_class = ClassroomEquipmentSerializer


class CheckpointTypeViewSet(BaseDictionaryViewSet):
    """Справочник типов контрольных точек."""

    queryset = CheckpointType.objects.filter(is_active=True)
    serializer_class = CheckpointTypeSerializer


class StaffPositionViewSet(BaseDictionaryViewSet):
    """Справочник административных должностей."""

    queryset = StaffPosition.objects.filter(is_active=True)
    serializer_class = StaffPositionSerializer


class TeacherEmploymentTypeViewSet(BaseDictionaryViewSet):
    """Справочник занятости преподавателей."""

    queryset = TeacherEmploymentType.objects.filter(is_active=True)
    serializer_class = TeacherEmploymentTypeSerializer


class BellScheduleViewSet(BaseDictionaryViewSet):
    """Справочник расписания звонков."""

    queryset = BellSchedule.objects.filter(is_active=True)
    serializer_class = BellScheduleSerializer


class SchoolInfoView(APIView):
    """Просмотр и обновление информации о языковой школе."""

    def get_permissions(self) -> list[permissions.BasePermission]:
        """Чтение доступно всем, изменение — менеджерам и администраторам."""
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [IsManager()]

    def _get_singleton(self) -> SchoolInfo:
        """Возвращает единственную запись SchoolInfo (создаёт при первом обращении)."""
        obj, _ = SchoolInfo.objects.prefetch_related("contacts__contact_type").get_or_create(
            pk=1
        )
        return obj

    def get(self, request: Request) -> Response:
        """Возвращает информацию о школе и её контакты."""
        school = self._get_singleton()
        return Response(SchoolInfoSerializer(school).data, status=status.HTTP_200_OK)

    def _save_school_info(self, request: Request, *, partial: bool) -> Response:
        """Проверяет и сохраняет информацию о школе и её контакты."""
        school = self._get_singleton()
        serializer = SchoolInfoSerializer(school, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        refreshed = SchoolInfo.objects.prefetch_related("contacts__contact_type").get(
            pk=updated.pk
        )
        return Response(SchoolInfoSerializer(refreshed).data, status=status.HTTP_200_OK)

    def patch(self, request: Request) -> Response:
        """Частично обновляет информацию о школе и её контакты."""
        return self._save_school_info(request, partial=True)

    def put(self, request: Request) -> Response:
        """Полностью обновляет информацию о школе и её контакты."""
        return self._save_school_info(request, partial=False)


class JournalSpecialSymbolViewSet(BaseDictionaryViewSet):
    """Справочник специальных символов журнала."""

    queryset = JournalSpecialSymbol.objects.filter(is_active=True)
    serializer_class = JournalSpecialSymbolSerializer
