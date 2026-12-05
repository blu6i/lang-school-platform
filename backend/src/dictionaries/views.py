"""Представления справочников для селектов фронтенда."""
from datetime import date, datetime, time, timedelta

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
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
    ClassroomEquipmentLink,
    ContactType,
    Language,
    Level,
    RelationType,
    SchoolInfo,
    StaffPosition,
    StudyFormat,
)
from src.dictionaries.serializers import (
    AgeCategorySerializer,
    BellScheduleSerializer,
    CheckpointTypeSerializer,
    ClassroomEquipmentLinkSerializer,
    ClassroomEquipmentSerializer,
    ClassroomSerializer,
    ClassroomUnavailabilityAuditSerializer,
    ContactTypeSerializer,
    LanguageSerializer,
    LevelSerializer,
    RelationTypeSerializer,
    SchoolInfoSerializer,
    StaffPositionSerializer,
    StudyFormatSerializer,
)


class BaseDictionaryViewSet(viewsets.ModelViewSet):
    """Базовый ViewSet для справочников: чтение всем, изменение менеджерам."""

    pagination_class = None

    def get_queryset(self):
        """Возвращает активные записи для чтения и все записи для менеджеров."""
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
    """Справочник и управление учебными кабинетами."""

    queryset = Classroom.objects.prefetch_related(
        "equipment_links__equipment_type",
        "unavailability_audits__employee__user",
        "study_groups",
    )
    serializer_class = ClassroomSerializer

    def get_queryset(self):
        """Фильтрует кабинеты по активности, поиску и статусу ремонта."""
        qs = self.queryset.all()
        if self.action != "list":
            return qs

        is_active_param = self.request.query_params.get("is_active")
        if is_active_param == "false":
            qs = qs.filter(is_active=False)
        elif is_active_param == "all":
            pass
        else:
            qs = qs.filter(is_active=True)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(name__icontains=search)

        under_repair = self.request.query_params.get("under_repair")
        if under_repair in ("true", "false"):
            now = timezone.now()
            repair_q = Q(
                unavailability_audits__unavailable_from__lte=now,
                unavailability_audits__unavailable_to__gte=now,
            )
            if under_repair == "true":
                qs = qs.filter(repair_q).distinct()
            else:
                qs = qs.exclude(repair_q).distinct()
        return qs

    def create(self, request: Request, *args, **kwargs) -> Response:
        """
        Создаёт учебный кабинет, возвращая 409 при дубликате названия.

        Args:
            request (Request): Входящий HTTP-запрос с данными нового кабинета.
            *args (Any): Дополнительные позиционные аргументы DRF ViewSet.
            **kwargs (Any): Дополнительные именованные аргументы маршрута.

        Returns:
            Response: Созданный кабинет (201) или ошибка конфликта имени (409).
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        name = serializer.validated_data["name"]
        if Classroom.objects.filter(name=name).exists():
            return Response(
                {"name": ["Кабинет с таким названием уже существует."]},
                status=status.HTTP_409_CONFLICT,
            )
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def update(self, request: Request, *args, **kwargs) -> Response:
        """
        Обновляет учебный кабинет, возвращая 409 при конфликте названия.

        Args:
            request (Request): Входящий HTTP-запрос с обновляемыми полями кабинета.
            *args (Any): Дополнительные позиционные аргументы DRF ViewSet.
            **kwargs (Any): Дополнительные именованные аргументы (включая `partial`).

        Returns:
            Response: Обновлённые данные кабинета (200) или ошибка конфликта (409).
        """
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        if "name" in serializer.validated_data:
            new_name = serializer.validated_data["name"]
            if Classroom.objects.filter(name=new_name).exclude(pk=instance.pk).exists():
                return Response(
                    {"name": ["Кабинет с таким названием уже существует."]},
                    status=status.HTTP_409_CONFLICT,
                )
        self.perform_update(serializer)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get", "post"], url_path="equipment")
    def equipment(self, request: Request, pk: str | None = None) -> Response:
        """
        Возвращает список оборудования кабинета или закрепляет новую позицию.

        Args:
            request (Request): HTTP-запрос (`GET` для списка, `POST` для привязки).
            pk (str | None): Идентификатор кабинета из URL.

        Returns:
            Response: Список оборудования (200), созданная связь (201) или ошибка (400).
        """
        classroom = self.get_object()
        if request.method == "GET":
            links = classroom.equipment_links.select_related("equipment_type").all()
            return Response(
                ClassroomEquipmentLinkSerializer(links, many=True).data,
                status=status.HTTP_200_OK,
            )
        serializer = ClassroomEquipmentLinkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        equipment_type = serializer.validated_data["equipment_type"]
        if classroom.equipment_links.filter(equipment_type=equipment_type).exists():
            return Response(
                {"equipment_type": ["Это оборудование уже закреплено за кабинетом."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            with transaction.atomic():
                link = ClassroomEquipmentLink.objects.create(
                    classroom=classroom,
                    equipment_type=equipment_type,
                    quantity=serializer.validated_data.get("quantity", 1),
                )
        except IntegrityError:
            return Response(
                {"equipment_type": ["Это оборудование уже закреплено за кабинетом."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            ClassroomEquipmentLinkSerializer(link).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["patch", "delete"],
        url_path=r"equipment/(?P<link_id>[^/.]+)",
    )
    def equipment_detail(
        self, request: Request, pk: str | None = None, link_id: str | None = None
    ) -> Response:
        """
        Обновляет количество оборудования или отвязывает его от кабинета.

        Args:
            request (Request): HTTP-запрос (`PATCH` для обновления, `DELETE` для удаления).
            pk (str | None): Идентификатор кабинета из URL.
            link_id (str | None): Идентификатор связи оборудования с кабинетом.

        Returns:
            Response: Обновлённая связь (200), пустой ответ (204) или 404.
        """
        classroom = self.get_object()
        link = classroom.equipment_links.filter(pk=link_id).first()
        if link is None:
            return Response(
                {"detail": "Оборудование не найдено."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if request.method == "DELETE":
            link.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        serializer = ClassroomEquipmentLinkSerializer(
            link, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(
            ClassroomEquipmentLinkSerializer(updated).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["get", "post"], url_path="unavailability")
    def unavailability(self, request: Request, pk: str | None = None) -> Response:
        """
        Возвращает историю недоступности кабинета или создаёт новую запись.

        Args:
            request (Request): HTTP-запрос (`GET` для списка, `POST` для создания).
            pk (str | None): Идентификатор кабинета из URL.

        Returns:
            Response: Список записей аудита (200) или созданная запись (201).
        """
        classroom = self.get_object()
        if request.method == "GET":
            audits = classroom.unavailability_audits.select_related(
                "employee__user"
            ).all()
            return Response(
                ClassroomUnavailabilityAuditSerializer(audits, many=True).data,
                status=status.HTTP_200_OK,
            )
        serializer = ClassroomUnavailabilityAuditSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        employee = getattr(request.user, "employee_profile", None)
        audit = serializer.save(classroom=classroom, employee=employee)
        return Response(
            ClassroomUnavailabilityAuditSerializer(audit).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["patch", "delete"],
        url_path=r"unavailability/(?P<audit_id>[^/.]+)",
    )
    def unavailability_detail(
        self, request: Request, pk: str | None = None, audit_id: str | None = None
    ) -> Response:
        """
        Обновляет или удаляет конкретную запись недоступности кабинета.

        Args:
            request (Request): HTTP-запрос (`PATCH` для правки, `DELETE` для удаления).
            pk (str | None): Идентификатор кабинета из URL.
            audit_id (str | None): Идентификатор записи аудита недоступности.

        Returns:
            Response: Обновлённая запись (200), пустой ответ (204) или 404.
        """
        classroom = self.get_object()
        audit = classroom.unavailability_audits.filter(pk=audit_id).first()
        if audit is None:
            return Response(
                {"detail": "Запись недоступности не найдена."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if request.method == "DELETE":
            audit.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        serializer = ClassroomUnavailabilityAuditSerializer(
            audit, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(
            ClassroomUnavailabilityAuditSerializer(updated).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["get"], url_path="groups")
    def groups(self, request: Request, pk: str | None = None) -> Response:
        """
        Возвращает список учебных групп, закреплённых за выбранным кабинетом.

        Args:
            request (Request): HTTP-запрос с опциональными фильтрами `search` и
                `lifecycle_status`.
            pk (str | None): Идентификатор кабинета из URL.

        Returns:
            Response: JSON-список кратких карточек учебных групп (200).
        """
        classroom = self.get_object()
        qs = (
            classroom.study_groups.select_related(
                "language",
                "level",
                "default_teacher__user",
            )
            .annotate(
                members_count=Count("members", filter=Q(members__is_active=True))
            )
            .order_by("name")
        )
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(name__icontains=search)
        lifecycle_status = request.query_params.get("lifecycle_status")
        if lifecycle_status:
            qs = qs.filter(lifecycle_status=lifecycle_status)

        data = []
        for group in qs:
            teacher_name = None
            if group.default_teacher is not None:
                u = group.default_teacher.user
                teacher_name = " ".join(
                    p for p in [u.last_name, u.first_name, u.middle_name] if p
                ).strip() or u.email
            data.append(
                {
                    "id": group.id,
                    "name": group.name,
                    "language_name": group.language.name if group.language else None,
                    "level_name": (
                        f"{group.level.code} — {group.level.name}"
                        if group.level
                        else None
                    ),
                    "teacher_name": teacher_name,
                    "schedule_summary": group.schedule_summary,
                    "capacity": group.capacity,
                    "members_count": group.members_count,
                    "lifecycle_status": group.lifecycle_status,
                }
            )
        return Response(data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get"], url_path="availability")
    def availability(self, request: Request, pk: str | None = None) -> Response:
        """
        Строит матрицу доступности кабинета по расписанию звонков за период.

        Args:
            request (Request): HTTP-запрос с параметрами `date_from` и `date_to`.
            pk (str | None): Идентификатор кабинета из URL.

        Returns:
            Response: Матрица слотов со статусами (`repair`/`unavailable`) или ошибка (400).
        """
        classroom = self.get_object()
        today = timezone.localdate()
        default_from = today - timedelta(days=today.weekday())
        default_to = default_from + timedelta(days=6)

        raw_from = request.query_params.get("date_from")
        raw_to = request.query_params.get("date_to")
        try:
            date_from = date.fromisoformat(raw_from) if raw_from else default_from
            date_to = date.fromisoformat(raw_to) if raw_to else default_to
        except ValueError:
            return Response(
                {"detail": "Неверный формат даты. Используйте YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if date_from > date_to:
            return Response(
                {"detail": "Дата начала не может быть позже даты окончания."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if (date_to - date_from).days > 31:
            return Response(
                {"detail": "Максимальный диапазон — 31 день."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        dates: list[date] = []
        cur = date_from
        while cur <= date_to:
            dates.append(cur)
            cur += timedelta(days=1)

        slots = list(BellSchedule.objects.filter(is_active=True).order_by("lesson_number"))
        tz = timezone.get_current_timezone()
        range_start = timezone.make_aware(datetime.combine(date_from, time.min), tz)
        range_end = timezone.make_aware(datetime.combine(date_to, time.max), tz)
        audits = list(
            classroom.unavailability_audits.filter(
                unavailable_from__lte=range_end,
                unavailable_to__gte=range_start,
            )
        )

        matrix = []
        for slot in slots:
            row_cells = []
            for d in dates:
                slot_start = timezone.make_aware(datetime.combine(d, slot.start_time), tz)
                slot_end = timezone.make_aware(datetime.combine(d, slot.end_time), tz)
                is_repair = any(
                    a.unavailable_from < slot_end and a.unavailable_to > slot_start
                    for a in audits
                )
                row_cells.append(
                    {
                        "date": d.isoformat(),
                        "status": "repair" if is_repair else "unavailable",
                    }
                )
            matrix.append(
                {
                    "slot_id": slot.id,
                    "lesson_number": slot.lesson_number,
                    "start_time": slot.start_time.strftime("%H:%M"),
                    "end_time": slot.end_time.strftime("%H:%M"),
                    "cells": row_cells,
                }
            )

        return Response(
            {
                "date_from": date_from.isoformat(),
                "date_to": date_to.isoformat(),
                "dates": [d.isoformat() for d in dates],
                "rows": matrix,
            },
            status=status.HTTP_200_OK,
        )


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
        """
        Возвращает информацию о школе и её контактные данные.

        Args:
            request (Request): Входящий HTTP GET-запрос.

        Returns:
            Response: Сериализованные реквизиты и контакты школы (200).
        """
        school = self._get_singleton()
        return Response(SchoolInfoSerializer(school).data, status=status.HTTP_200_OK)

    def _save_school_info(self, request: Request, *, partial: bool) -> Response:
        """
        Валидирует и сохраняет информацию о школе вместе с контактами.

        Args:
            request (Request): Входящий HTTP-запрос с данными школы.
            partial (bool): Признак частичного обновления (`True` для PATCH).

        Returns:
            Response: Обновлённые данные школы с предзагруженными контактами (200).
        """
        school = self._get_singleton()
        serializer = SchoolInfoSerializer(school, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        refreshed = SchoolInfo.objects.prefetch_related("contacts__contact_type").get(
            pk=updated.pk
        )
        return Response(SchoolInfoSerializer(refreshed).data, status=status.HTTP_200_OK)

    def patch(self, request: Request) -> Response:
        """
        Частично обновляет информацию о школе и её контакты.

        Args:
            request (Request): Входящий HTTP PATCH-запрос с изменяемыми полями.

        Returns:
            Response: Обновлённая информация о школе (200).
        """
        return self._save_school_info(request, partial=True)

    def put(self, request: Request) -> Response:
        """
        Полностью обновляет информацию о школе и её контакты.

        Args:
            request (Request): Входящий HTTP PUT-запрос с полным набором полей.

        Returns:
            Response: Обновлённая информация о школе (200).
        """
        return self._save_school_info(request, partial=False)
