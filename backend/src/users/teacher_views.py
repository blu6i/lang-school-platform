"""Представления API для управления преподавательским составом."""
from datetime import date, datetime, time, timedelta

from django.db import IntegrityError
from django.db.models import Count, Q, QuerySet
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.pagination import StandardResultsSetPagination
from src.core.permissions import IsAdmin, IsCrmStaffRead
from src.core.query_params import parse_int_list
from src.dictionaries.models import BellSchedule
from src.education.models import StudyGroup, StudyGroupLifecycleStatus
from src.education.serializers import StudyGroupListSerializer
from src.users.models import (
    EmployeeProfile,
    EmployeeRole,
    TeacherQualification,
    TeacherUnavailabilityType,
)
from src.users.services import DuplicateClientError
from src.users.staff_services import INVITE_TTL_HOURS, issue_employee_invite
from src.users.teacher_serializers import (
    TeacherCreateSerializer,
    TeacherDetailSerializer,
    TeacherListSerializer,
    TeacherQualificationInputSerializer,
    TeacherQualificationSerializer,
    TeacherStatusChangeSerializer,
    TeacherUpdateSerializer,
)
from src.users.teacher_services import (
    DuplicateTeacherError,
    QualificationInput,
    change_teacher_status,
    create_teacher,
    resolve_teacher_status,
    update_teacher_personal_info,
)


class IsManagerOrSelfTeacher(permissions.BasePermission):
    """Разрешает доступ менеджерам/админам либо самому преподавателю к своему профилю."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет доступ CRM-персонала или самого преподавателя к его профилю.

        Args:
            request (Request): Входящий HTTP-запрос с аутентифицированным пользователем.
            view (APIView): Целевое представление DRF с `kwargs`.

        Returns:
            bool: `True`, если доступ разрешён для текущего пользователя и метода.
        """
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        emp = getattr(user, "employee_profile", None)
        if emp is None or not emp.is_active:
            return False
        if emp.role == EmployeeRole.ADMIN:
            return True
        if (
            emp.role in (EmployeeRole.MANAGER, EmployeeRole.METHODIST)
            and request.method in permissions.SAFE_METHODS
        ):
            return True
        if emp.role == EmployeeRole.TEACHER and request.method in permissions.SAFE_METHODS:
            pk = view.kwargs.get("pk")
            return pk is not None and str(emp.pk) == str(pk)
        return False


def _base_teachers_queryset() -> QuerySet[EmployeeProfile]:
    """Возвращает базовый QuerySet преподавателей с предзагрузкой связей и групп."""
    return (
        EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER)
        .select_related("user")
        .prefetch_related(
            "qualifications__language",
            "qualifications__level",
            "unavailability_audits",
        )
        .annotate(groups_count=Count("teaching_groups", distinct=True))
    )


class TeacherListCreateView(APIView):
    """Список преподавателей с фильтрами и создание карточки преподавателя."""

    def get_permissions(self) -> list[permissions.BasePermission]:
        """Чтение списка доступно руководителю, администратору и методисту; создание — руководителю."""
        if self.request.method == "GET":
            return [IsCrmStaffRead()]
        return [IsAdmin()]

    def get(self, request: Request) -> Response:
        """
        Возвращает пагинированный список преподавателей со счётчиками статусов.

        Args:
            request (Request): HTTP GET-запрос с фильтрами `language`, `level`,
                `search` и `status`.

        Returns:
            Response: Пагинированный список преподавателей и словарь `counts` (200).
        """
        qs = _base_teachers_queryset()
        params = request.query_params

        if language_ids := parse_int_list(params, "language"):
            qs = qs.filter(qualifications__language_id__in=language_ids)
        if level_ids := parse_int_list(params, "level"):
            qs = qs.filter(qualifications__level_id__in=level_ids)
        if search := params.get("search"):
            s = search.strip()
            if s:
                qs = qs.filter(
                    Q(user__last_name__icontains=s)
                    | Q(user__first_name__icontains=s)
                    | Q(user__middle_name__icontains=s)
                    | Q(user__primary_phone__icontains=s)
                    | Q(user__email__icontains=s)
                )

        qs = qs.distinct().order_by("user__last_name", "user__first_name", "id")

        now = timezone.now()
        all_teachers = list(qs)
        counts = {
            "all": len(all_teachers),
            "active": 0,
            "vacation": 0,
            "sick_leave": 0,
            "archived": 0,
        }
        status_filter = (params.get("status") or "all").strip().lower()
        filtered_teachers: list[EmployeeProfile] = []
        for t in all_teachers:
            st, audit = resolve_teacher_status(t, now=now)
            t._resolved_status_cache = (st, audit)
            if st in counts:
                counts[st] += 1
            if status_filter in ("", "all") or st == status_filter:
                filtered_teachers.append(t)

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(filtered_teachers, request, view=self)
        serializer = TeacherListSerializer(page, many=True)
        response = paginator.get_paginated_response(serializer.data)
        response.data["counts"] = counts
        return response

    def post(self, request: Request) -> Response:
        """
        Создаёт нового преподавателя с персональными данными и компетенциями.

        Args:
            request (Request): HTTP POST-запрос с данными карточки преподавателя.

        Returns:
            Response: Созданный профиль преподавателя (201) или конфликт (409).
        """
        serializer = TeacherCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        qualifications = [
            QualificationInput(language=item["language"], level=item["level"])
            for item in data.get("qualifications", [])
        ]
        try:
            teacher = create_teacher(
                first_name=data["first_name"],
                last_name=data["last_name"],
                middle_name=data.get("middle_name") or "",
                birth_date=data["birth_date"],
                phone=data["phone"],
                email=data.get("email"),
                qualifications=qualifications,
            )
        except (DuplicateTeacherError, DuplicateClientError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        _, raw_token = issue_employee_invite(teacher, created_by=request.user)
        full_teacher = _base_teachers_queryset().get(pk=teacher.pk)
        payload = TeacherDetailSerializer(full_teacher).data
        payload["invite_token"] = raw_token
        payload["invite_path"] = f"/crm/activate?token={raw_token}"
        payload["expires_in_hours"] = INVITE_TTL_HOURS
        return Response(
            payload,
            status=status.HTTP_201_CREATED,
        )


class TeacherDetailView(APIView):
    """Просмотр паспорта преподавателя и обновление персональных/контактных данных."""

    permission_classes = (IsManagerOrSelfTeacher,)

    def _get_teacher(self, pk: int) -> EmployeeProfile:
        """
        Возвращает профиль преподавателя по идентификатору или выбрасывает 404.

        Args:
            pk (int): Идентификатор профиля сотрудника-преподавателя.

        Raises:
            Http404: Если преподаватель с указанным `pk` не найден.

        Returns:
            EmployeeProfile: Профиль преподавателя с предзагруженными связями.
        """
        return get_object_or_404(_base_teachers_queryset(), pk=pk)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает детальную информацию о преподавателе.

        Args:
            request (Request): Входящий HTTP GET-запрос.
            pk (int): Идентификатор профиля преподавателя.

        Returns:
            Response: Детальные данные карточки преподавателя (200).
        """
        teacher = self._get_teacher(pk)
        return Response(TeacherDetailSerializer(teacher).data)

    def patch(self, request: Request, pk: int) -> Response:
        """
        Частично обновляет персональные и контактные данные преподавателя.

        Args:
            request (Request): HTTP PATCH-запрос с обновляемыми полями.
            pk (int): Идентификатор профиля преподавателя.

        Returns:
            Response: Обновлённый профиль преподавателя (200) или конфликт (409).
        """
        teacher = self._get_teacher(pk)
        serializer = TeacherUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            update_teacher_personal_info(teacher, validated_data=serializer.validated_data)
        except DuplicateTeacherError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        refreshed = self._get_teacher(pk)
        return Response(TeacherDetailSerializer(refreshed).data)

    def put(self, request: Request, pk: int) -> Response:
        """
        Полностью обновляет персональные и контактные данные преподавателя.

        Args:
            request (Request): HTTP PUT-запрос с полным набором полей.
            pk (int): Идентификатор профиля преподавателя.

        Returns:
            Response: Обновлённый профиль преподавателя (200) или конфликт (409).
        """
        teacher = self._get_teacher(pk)
        serializer = TeacherUpdateSerializer(data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)
        try:
            update_teacher_personal_info(teacher, validated_data=serializer.validated_data)
        except DuplicateTeacherError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        refreshed = self._get_teacher(pk)
        return Response(TeacherDetailSerializer(refreshed).data)


class TeacherStatusView(APIView):
    """Изменение рабочего статуса преподавателя (активен, отпуск, больничный, архив)."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Применяет новый рабочий статус и при необходимости создаёт период отсутствия.

        Args:
            request (Request): HTTP POST-запрос с новым статусом и датами отсутствия.
            pk (int): Идентификатор профиля преподавателя.

        Returns:
            Response: Обновлённый детальный профиль преподавателя (200).
        """
        teacher = get_object_or_404(
            EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER),
            pk=pk,
        )
        serializer = TeacherStatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        actor = getattr(request.user, "employee_profile", None)

        change_teacher_status(
            teacher,
            target_status=data["status"],
            unavailable_from=data.get("unavailable_from"),
            unavailable_to=data.get("unavailable_to"),
            description=data.get("description") or "",
            actor_employee=actor,
        )

        refreshed = _base_teachers_queryset().get(pk=pk)
        return Response(TeacherDetailSerializer(refreshed).data)


class TeacherQualificationListCreateView(APIView):
    """Добавление языковой компетенции преподавателя."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Добавляет языковой уровень преподавателю (не более одного уровня на язык).

        Args:
            request (Request): HTTP POST-запрос с идентификаторами `language` и `level`.
            pk (int): Идентификатор профиля преподавателя.

        Returns:
            Response: Созданная компетенция (201) или ошибка дубликата языка (409).
        """
        teacher = get_object_or_404(
            EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER),
            pk=pk,
        )
        serializer = TeacherQualificationInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        language = serializer.validated_data["language"]
        level = serializer.validated_data["level"]

        if TeacherQualification.objects.filter(employee=teacher, language=language).exists():
            return Response(
                {"detail": "Компетенция по этому языку уже добавлена."},
                status=status.HTTP_409_CONFLICT,
            )

        try:
            link = TeacherQualification.objects.create(
                employee=teacher,
                language=language,
                level=level,
            )
        except IntegrityError:
            return Response(
                {"detail": "Компетенция по этому языку уже добавлена."},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(
            TeacherQualificationSerializer(link).data,
            status=status.HTTP_201_CREATED,
        )


class TeacherQualificationDetailView(APIView):
    """Обновление или удаление языковой компетенции преподавателя."""

    permission_classes = (IsAdmin,)

    def _get_qualification(self, pk: int, qid: int) -> TeacherQualification:
        """
        Возвращает языковую компетенцию преподавателя или выбрасывает 404.

        Args:
            pk (int): Идентификатор профиля преподавателя.
            qid (int): Идентификатор записи компетенции преподавателя.

        Raises:
            Http404: Если компетенция для данного преподавателя не найдена.

        Returns:
            TeacherQualification: Найденная запись языковой компетенции.
        """
        return get_object_or_404(
            TeacherQualification.objects.select_related("language", "level"),
            pk=qid,
            employee_id=pk,
            employee__role=EmployeeRole.TEACHER,
        )

    def patch(self, request: Request, pk: int, qid: int) -> Response:
        """
        Обновляет язык или уровень компетенции преподавателя.

        Args:
            request (Request): HTTP PATCH-запрос с изменяемыми полями компетенции.
            pk (int): Идентификатор профиля преподавателя.
            qid (int): Идентификатор обновляемой записи компетенции.

        Returns:
            Response: Обновлённая компетенция (200) или конфликт языка (409).
        """
        link = self._get_qualification(pk, qid)
        serializer = TeacherQualificationInputSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        new_language = serializer.validated_data.get("language", link.language)
        new_level = serializer.validated_data.get("level", link.level)

        if (
            TeacherQualification.objects.filter(employee_id=pk, language=new_language)
            .exclude(pk=link.pk)
            .exists()
        ):
            return Response(
                {"detail": "Компетенция по этому языку уже добавлена."},
                status=status.HTTP_409_CONFLICT,
            )

        link.language = new_language
        link.level = new_level
        link.save(update_fields=["language", "level", "updated_at"])
        return Response(TeacherQualificationSerializer(link).data)

    def delete(self, request: Request, pk: int, qid: int) -> Response:
        """
        Удаляет языковую компетенцию преподавателя.

        Args:
            request (Request): Входящий HTTP DELETE-запрос.
            pk (int): Идентификатор профиля преподавателя.
            qid (int): Идентификатор удаляемой записи компетенции.

        Returns:
            Response: Пустой ответ со статусом 204.
        """
        link = self._get_qualification(pk, qid)
        link.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TeacherAvailabilityView(APIView):
    """Матрица доступности преподавателя по расписанию звонков и периодам отсутствия."""

    permission_classes = (IsManagerOrSelfTeacher,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает сетку доступности преподавателя за выбранный период (до 31 дня).

        Args:
            request (Request): HTTP GET-запрос с опциональными `date_from` и `date_to`.
            pk (int): Идентификатор профиля преподавателя.

        Returns:
            Response: Матрица доступности по слотам расписания (200) или ошибка (400).
        """
        teacher = get_object_or_404(
            EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER),
            pk=pk,
        )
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
            teacher.unavailability_audits.filter(
                unavailable_from__lte=range_end,
                unavailable_to__gte=range_start,
            )
        )

        rows = []
        for slot in slots:
            cells = []
            for d in dates:
                slot_start = timezone.make_aware(datetime.combine(d, slot.start_time), tz)
                slot_end = timezone.make_aware(datetime.combine(d, slot.end_time), tz)
                matching_audit = next(
                    (
                        a
                        for a in audits
                        if a.unavailable_from < slot_end and a.unavailable_to > slot_start
                    ),
                    None,
                )
                if matching_audit is not None:
                    cell_status = (
                        "sick_leave"
                        if matching_audit.unavailability_type
                        == TeacherUnavailabilityType.SICK_LEAVE
                        else "vacation"
                    )
                else:
                    cell_status = "available"
                cells.append(
                    {
                        "date": d.isoformat(),
                        "status": cell_status,
                        "description": matching_audit.description if matching_audit else "",
                    }
                )
            rows.append(
                {
                    "slot_id": slot.id,
                    "lesson_number": slot.lesson_number,
                    "start_time": slot.start_time.strftime("%H:%M"),
                    "end_time": slot.end_time.strftime("%H:%M"),
                    "cells": cells,
                }
            )

        return Response(
            {
                "date_from": date_from.isoformat(),
                "date_to": date_to.isoformat(),
                "dates": [d.isoformat() for d in dates],
                "rows": rows,
            },
            status=status.HTTP_200_OK,
        )


class TeacherGroupsListView(APIView):
    """Список учебных групп, закреплённых за преподавателем."""

    permission_classes = (IsManagerOrSelfTeacher,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает пагинированный список групп преподавателя с поиском и фильтром.

        Args:
            request (Request): HTTP GET-запрос с опциональными `status` и `search`.
            pk (int): Идентификатор профиля преподавателя.

        Returns:
            Response: Пагинированный список учебных групп преподавателя (200).
        """
        get_object_or_404(
            EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER),
            pk=pk,
        )
        qs = (
            StudyGroup.objects.filter(default_teacher_id=pk)
            .select_related(
                "language",
                "level",
                "default_teacher__user",
                "default_classroom",
                "study_plan",
            )
            .annotate(
                enrolled_count=Count("members", filter=Q(members__is_active=True)),
            )
        )

        params = request.query_params
        if (status_param := params.get("status")) and status_param in StudyGroupLifecycleStatus.values:
            qs = qs.filter(lifecycle_status=status_param)
        if search := params.get("search"):
            s = search.strip()
            if s:
                qs = qs.filter(Q(name__icontains=s) | Q(schedule_summary__icontains=s))

        qs = qs.order_by("name", "id")
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = StudyGroupListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)
