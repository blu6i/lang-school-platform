"""Представления API для состава группы, расписания занятий и переноса урока."""

from datetime import date, datetime, time

from django.db.models import Q, QuerySet
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.permissions import IsManager
from src.education.group_schedule_serializers import (
    AddGroupMemberSerializer,
    EligibleClientSerializer,
    GroupMemberItemSerializer,
    GroupScheduleItemSerializer,
    ScheduleCancelRestoreSerializer,
    ScheduleRescheduleCheckSerializer,
    ScheduleRescheduleSerializer,
)
from src.education.group_schedule_services import (
    add_group_member,
    cancel_lesson,
    check_single_schedule_collisions,
    get_group_age_bounds,
    remove_group_member,
    reschedule_lesson,
    restore_lesson,
)
from src.education.group_services import GroupConflictError, get_order_violated_schedule_ids
from src.education.group_views import IsManagerOrTeacherRead
from src.education.models import GroupMember, Schedule, ScheduleStatus, StudyGroup
from src.users.models import ClientLifecycleStatus, ClientProfile, EmployeeRole
from src.users.services import calculate_age


def _get_scoped_group(request: Request, pk: int) -> StudyGroup:
    """
    Возвращает учебную группу с учётом ограничения области видимости преподавателя.

    Args:
        request (Request): Входящий HTTP-запрос с текущим пользователем.
        pk (int): Идентификатор учебной группы.

    Returns:
        StudyGroup: Найденная учебная группа.
    """
    qs: QuerySet[StudyGroup] = StudyGroup.objects.select_related(
        "age_category_ref",
        "study_plan__age_category",
    )
    user = request.user
    emp = getattr(user, "employee_profile", None)
    if not user.is_superuser and emp is not None and emp.role == EmployeeRole.TEACHER:
        qs = qs.filter(default_teacher=emp)
    return get_object_or_404(qs, pk=pk)


def _members_queryset(group: StudyGroup) -> QuerySet[GroupMember]:
    """
    Формирует queryset активных участников группы с предзагрузкой связей.

    Args:
        group (StudyGroup): Учебная группа.

    Returns:
        QuerySet[GroupMember]: Отсортированный queryset активных участников.
    """
    return (
        GroupMember.objects.filter(group=group, is_active=True)
        .select_related("client__user")
        .prefetch_related("client__parent_relationships__parent_client__user")
        .order_by("client__user__last_name", "client__user__first_name", "id")
    )


def _schedules_queryset(group: StudyGroup) -> QuerySet[Schedule]:
    """
    Формирует queryset занятий группы с предзагрузкой уроков, ДЗ и КТ.

    Args:
        group (StudyGroup): Учебная группа.

    Returns:
        QuerySet[Schedule]: Отсортированный queryset расписания группы.
    """
    return (
        Schedule.objects.filter(group=group)
        .select_related(
            "group_lesson",
            "actual_teacher__user",
            "actual_classroom",
            "bell_slot",
        )
        .prefetch_related(
            "group_lesson__links",
            "group_lesson__homeworks__links",
            "group_lesson__checkpoints__links",
        )
        .order_by("scheduled_start_at", "id")
    )


class GroupMembersListCreateView(APIView):
    """Список участников учебной группы и зачисление нового ученика."""

    permission_classes = (IsManagerOrTeacherRead,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает активный состав группы с опциональным поиском по ФИО.

        Args:
            request (Request): Входящий HTTP-запрос с параметром `search`.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ со счётчиком, вместимостью и списком учеников.
        """
        group = _get_scoped_group(request, pk)
        qs = _members_queryset(group)
        if search := request.query_params.get("search"):
            for token in search.strip().split():
                qs = qs.filter(
                    Q(client__user__last_name__icontains=token)
                    | Q(client__user__first_name__icontains=token)
                    | Q(client__user__middle_name__icontains=token)
                )
        items = list(qs)
        return Response(
            {
                "count": len(items),
                "capacity": group.capacity,
                "results": GroupMemberItemSerializer(items, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request: Request, pk: int) -> Response:
        """
        Зачисляет активного ученика в учебную группу.

        Args:
            request (Request): Входящий HTTP-запрос с `client_id`.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ с созданной записью участника или ошибкой конфликта.
        """
        group = _get_scoped_group(request, pk)
        serializer = AddGroupMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        actor = getattr(request.user, "employee_profile", None)
        try:
            member = add_group_member(
                group=group,
                client=serializer.validated_data["client"],
                actor_employee=actor,
            )
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        refreshed = _members_queryset(group).get(pk=member.pk)
        return Response(
            GroupMemberItemSerializer(refreshed).data,
            status=status.HTTP_201_CREATED,
        )


class GroupMemberDeleteView(APIView):
    """Исключение ученика из учебной группы."""

    permission_classes = (IsManager,)

    def delete(self, request: Request, pk: int, member_id: int) -> Response:
        """
        Мягко отчисляет участника из группы и фиксирует действие в аудите.

        Args:
            request (Request): Входящий HTTP-запрос с опциональной причиной `reason`.
            pk (int): Идентификатор учебной группы.
            member_id (int): Идентификатор записи участника группы.

        Returns:
            Response: Пустой ответ 204 при успехе или 409 при конфликте.
        """
        group = get_object_or_404(StudyGroup, pk=pk)
        member = get_object_or_404(GroupMember, pk=member_id, group=group)
        actor = getattr(request.user, "employee_profile", None)
        reason = str(request.data.get("reason", "")) if isinstance(request.data, dict) else ""
        try:
            remove_group_member(
                group=group,
                member=member,
                reason=reason,
                actor_employee=actor,
            )
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(status=status.HTTP_204_NO_CONTENT)


class GroupEligibleClientsView(APIView):
    """Список активных учеников, подходящих по возрасту и ещё не состоящих в группе."""

    permission_classes = (IsManager,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает отфильтрованных кандидатов на зачисление в группу.

        Args:
            request (Request): Входящий HTTP-запрос с опциональным параметром `search`.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ со счётчиком, возрастными границами и списком учеников.
        """
        group = get_object_or_404(
            StudyGroup.objects.select_related("age_category_ref", "study_plan__age_category"),
            pk=pk,
        )
        existing_client_ids = GroupMember.objects.filter(
            group=group,
            is_active=True,
        ).values_list("client_id", flat=True)

        qs = (
            ClientProfile.objects.filter(lifecycle_status=ClientLifecycleStatus.ACTIVE)
            .exclude(id__in=existing_client_ids)
            .select_related("user")
            .order_by("user__last_name", "user__first_name", "id")
        )
        if search := request.query_params.get("search"):
            for token in search.strip().split():
                qs = qs.filter(
                    Q(user__last_name__icontains=token)
                    | Q(user__first_name__icontains=token)
                    | Q(user__middle_name__icontains=token)
                    | Q(user__primary_phone__icontains=token)
                )

        bounds = get_group_age_bounds(group)
        candidates = list(qs)
        if bounds is not None:
            age_from, age_to = bounds
            candidates = [
                c
                for c in candidates
                if (age := calculate_age(c.user.birth_date)) is not None
                and age_from <= age <= age_to
            ]

        return Response(
            {
                "count": len(candidates),
                "age_from": bounds[0] if bounds else None,
                "age_to": bounds[1] if bounds else None,
                "results": EligibleClientSerializer(candidates[:50], many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class GroupSchedulesListView(APIView):
    """Список занятий учебной группы с фильтрацией по статусу и диапазону дат."""

    permission_classes = (IsManagerOrTeacherRead,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает занятия группы, счётчики статусов и детали уроков.

        Args:
            request (Request): Входящий HTTP-запрос с фильтрами `date_from`,
                `date_to` и `status`.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ со списком занятий и сводными счётчиками.
        """
        group = _get_scoped_group(request, pk)
        qs = _schedules_queryset(group)
        params = request.query_params

        raw_from = params.get("date_from")
        raw_to = params.get("date_to")
        try:
            date_from = date.fromisoformat(raw_from) if raw_from else None
            date_to = date.fromisoformat(raw_to) if raw_to else None
        except ValueError:
            return Response(
                {"detail": "Неверный формат даты. Используйте YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if date_from and date_to and date_from > date_to:
            return Response(
                {"detail": "Дата начала не может быть позже даты окончания."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        tz = timezone.get_current_timezone()
        if date_from:
            qs = qs.filter(
                scheduled_start_at__gte=timezone.make_aware(
                    datetime.combine(date_from, time.min),
                    tz,
                )
            )
        if date_to:
            qs = qs.filter(
                scheduled_start_at__lte=timezone.make_aware(
                    datetime.combine(date_to, time.max),
                    tz,
                )
            )

        counts = {
            "all": qs.count(),
            "upcoming": qs.filter(status=ScheduleStatus.PLANNED).count(),
            "completed": qs.filter(status=ScheduleStatus.COMPLETED).count(),
            "canceled": qs.filter(status=ScheduleStatus.CANCELED).count(),
        }

        status_filter = (params.get("status") or "all").strip().lower()
        if status_filter in ("upcoming", ScheduleStatus.PLANNED):
            qs = qs.filter(status=ScheduleStatus.PLANNED)
        elif status_filter in ("completed", ScheduleStatus.COMPLETED):
            qs = qs.filter(status=ScheduleStatus.COMPLETED)
        elif status_filter == ScheduleStatus.CANCELED:
            qs = qs.filter(status=ScheduleStatus.CANCELED)

        items = list(qs)
        violated_ids = get_order_violated_schedule_ids(group)
        return Response(
            {
                "count": len(items),
                "counts": counts,
                "results": GroupScheduleItemSerializer(
                    items,
                    many=True,
                    context={"order_violated_ids": violated_ids},
                ).data,
            },
            status=status.HTTP_200_OK,
        )


class ScheduleCollisionCheckView(APIView):
    """Предпроверка коллизий при переносе конкретного занятия."""

    permission_classes = (IsManager,)

    def post(self, request: Request, schedule_id: int) -> Response:
        """
        Проверяет коллизии переноса занятия на выбранные дату, слот и ресурсы.

        Args:
            request (Request): Входящий HTTP-запрос с параметрами переноса.
            schedule_id (int): Идентификатор переносимого занятия.

        Returns:
            Response: JSON-ответ с флагом `has_collisions` и списком конфликтов.
        """
        schedule = get_object_or_404(
            Schedule.objects.select_related("actual_classroom", "actual_teacher"),
            pk=schedule_id,
        )
        serializer = ScheduleRescheduleCheckSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        classroom = data.get("classroom") or schedule.actual_classroom
        teacher = data.get("teacher") or schedule.actual_teacher
        if classroom is None or teacher is None:
            return Response(
                {"detail": "Укажите аудиторию и преподавателя для проверки коллизий."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if schedule.status == ScheduleStatus.CANCELED:
            tz = timezone.get_current_timezone()
            slot_start = timezone.make_aware(
                datetime.combine(data["date"], data["bell_slot"].start_time),
                tz,
            )
            if slot_start <= timezone.now():
                return Response(
                    {
                        "date": [
                            "Нельзя восстановить отменённое занятие на прошедшую дату и время."
                        ]
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        result = check_single_schedule_collisions(
            schedule=schedule,
            target_date=data["date"],
            bell_slot=data["bell_slot"],
            classroom=classroom,
            teacher=teacher,
        )
        return Response(result, status=status.HTTP_200_OK)


class ScheduleRescheduleView(APIView):
    """Перенос конкретного занятия учебной группы с проверкой коллизий и аудитом."""

    permission_classes = (IsManager,)

    def post(self, request: Request, schedule_id: int) -> Response:
        """
        Применяет перенос занятия и возвращает обновлённую карточку занятия.

        Args:
            request (Request): Входящий HTTP-запрос с новыми параметрами занятия.
            schedule_id (int): Идентификатор переносимого занятия.

        Returns:
            Response: JSON-ответ с обновлённым занятием или описанием коллизий.
        """
        schedule = get_object_or_404(
            Schedule.objects.select_related("group", "actual_classroom", "actual_teacher"),
            pk=schedule_id,
        )
        serializer = ScheduleRescheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        classroom = data.get("classroom") or schedule.actual_classroom
        teacher = data.get("teacher") or schedule.actual_teacher
        if classroom is None or teacher is None:
            return Response(
                {"detail": "Укажите аудиторию и преподавателя для переноса."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        actor = getattr(request.user, "employee_profile", None)
        try:
            updated = reschedule_lesson(
                schedule=schedule,
                target_date=data["date"],
                bell_slot=data["bell_slot"],
                classroom=classroom,
                teacher=teacher,
                description=data.get("description", ""),
                actor_employee=actor,
            )
        except GroupConflictError as exc:
            body: dict[str, object] = {"detail": str(exc)}
            if exc.collisions:
                body["collisions"] = exc.collisions
            return Response(body, status=status.HTTP_409_CONFLICT)

        refreshed = _schedules_queryset(updated.group).get(pk=updated.pk)
        violated_ids = get_order_violated_schedule_ids(updated.group)
        return Response(
            GroupScheduleItemSerializer(
                refreshed,
                context={"order_violated_ids": violated_ids},
            ).data,
            status=status.HTTP_200_OK,
        )


class ScheduleCancelView(APIView):
    """Отмена запланированного занятия с фиксацией причины в аудите."""

    permission_classes = (IsManager,)

    def post(self, request: Request, schedule_id: int) -> Response:
        """
        Переводит запланированное занятие в статус отмены с записью аудита.

        Args:
            request (Request): Входящий HTTP-запрос с причиной отмены.
            schedule_id (int): Идентификатор отменяемого занятия.

        Returns:
            Response: JSON-ответ с обновлённым занятием или ошибкой конфликта.
        """
        schedule = get_object_or_404(
            Schedule.objects.select_related("group", "actual_classroom", "actual_teacher"),
            pk=schedule_id,
        )
        serializer = ScheduleCancelRestoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        actor = getattr(request.user, "employee_profile", None)
        try:
            updated = cancel_lesson(
                schedule=schedule,
                description=serializer.validated_data.get("description", ""),
                actor_employee=actor,
            )
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        refreshed = _schedules_queryset(updated.group).get(pk=updated.pk)
        violated_ids = get_order_violated_schedule_ids(updated.group)
        return Response(
            GroupScheduleItemSerializer(
                refreshed,
                context={"order_violated_ids": violated_ids},
            ).data,
            status=status.HTTP_200_OK,
        )


class ScheduleRestoreView(APIView):
    """Восстановление отменённого занятия в прежний слот с проверкой коллизий."""

    permission_classes = (IsManager,)

    def post(self, request: Request, schedule_id: int) -> Response:
        """
        Возвращает отменённое занятие в статус запланированного при отсутствии коллизий.

        Args:
            request (Request): Входящий HTTP-запрос с комментарием восстановления.
            schedule_id (int): Идентификатор восстанавливаемого занятия.

        Returns:
            Response: JSON-ответ с восстановленным занятием или ошибкой конфликта.
        """
        schedule = get_object_or_404(
            Schedule.objects.select_related("group", "actual_classroom", "actual_teacher"),
            pk=schedule_id,
        )
        serializer = ScheduleCancelRestoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        actor = getattr(request.user, "employee_profile", None)
        try:
            updated = restore_lesson(
                schedule=schedule,
                description=serializer.validated_data.get("description", ""),
                actor_employee=actor,
            )
        except GroupConflictError as exc:
            body: dict[str, object] = {"detail": str(exc)}
            if exc.collisions:
                body["collisions"] = exc.collisions
            return Response(body, status=status.HTTP_409_CONFLICT)

        refreshed = _schedules_queryset(updated.group).get(pk=updated.pk)
        violated_ids = get_order_violated_schedule_ids(updated.group)
        return Response(
            GroupScheduleItemSerializer(
                refreshed,
                context={"order_violated_ids": violated_ids},
            ).data,
            status=status.HTTP_200_OK,
        )
