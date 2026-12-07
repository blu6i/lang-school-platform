"""Представления API для учебных групп: список, создание, коллизии, паспорт и архивация."""

from django.db import IntegrityError
from django.db.models import Count, Q, QuerySet
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.pagination import StandardResultsSetPagination
from src.core.permissions import IsAdmin
from src.core.query_params import parse_int_list
from src.education.group_serializers import (
    StudyGroupCollisionCheckSerializer,
    StudyGroupCreateSerializer,
    StudyGroupDetailSerializer,
    StudyGroupOccupiedSlotsSerializer,
)
from src.education.group_services import (
    GroupConflictError,
    ScheduleSlotInput,
    archive_study_group,
    check_group_schedule_collisions,
    create_study_group,
    generate_next_group_code,
    get_occupied_schedule_slots,
    set_group_enrollment_open,
)
from src.education.models import (
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
)
from src.education.serializers import StudyGroupListSerializer
from src.education.views import _parse_str_list
from src.users.models import EmployeeRole


class IsManagerOrTeacherRead(permissions.BasePermission):
    """Разрешает полный доступ менеджерам/админам, а преподавателям — чтение своих групп."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет авторизацию и допустимую роль CRM-сотрудника для метода запроса.

        Args:
            request (Request): Входящий HTTP-запрос.
            view (APIView): Целевое DRF-представление.

        Returns:
            bool: True, если доступ разрешён, иначе False.
        """
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        emp = getattr(user, "employee_profile", None)
        if emp is None or not emp.is_active:
            return False
        if emp.role in (EmployeeRole.ADMIN, EmployeeRole.MANAGER):
            return True
        if emp.role in (EmployeeRole.METHODIST, EmployeeRole.TEACHER):
            return request.method in permissions.SAFE_METHODS
        return False


def _base_groups_queryset() -> QuerySet[StudyGroup]:
    """Возвращает базовый queryset учебных групп со связями и аннотациями счётчиков."""
    return (
        StudyGroup.objects.select_related(
            "language",
            "level",
            "age_category_ref",
            "default_teacher__user",
            "default_classroom",
            "study_plan",
        )
        .annotate(
            enrolled_count=Count("members", filter=Q(members__is_active=True), distinct=True),
            lessons_count=Count("group_lessons", distinct=True),
            completed_lessons_count=Count(
                "schedules",
                filter=Q(schedules__status=ScheduleStatus.COMPLETED),
                distinct=True,
            ),
        )
    )


def _detail_group_queryset() -> QuerySet[StudyGroup]:
    """Возвращает расширенный queryset учебной группы с предзагрузкой расписания."""
    return _base_groups_queryset().prefetch_related(
        "schedule_slots__bell_slot",
        "schedules__group_lesson",
        "schedules__actual_teacher__user",
        "schedules__actual_classroom",
        "schedules__change_audits__previous_teacher__user",
        "schedules__change_audits__previous_classroom",
    )


class StudyGroupListCreateView(APIView):
    """Список учебных групп с фильтрами/счётчиками и создание новой группы."""

    def get_permissions(self) -> list[permissions.BasePermission]:
        """Список доступен CRM-персоналу и преподавателям; создание группы — только руководителю."""
        if self.request.method == "GET":
            return [IsManagerOrTeacherRead()]
        return [IsAdmin()]

    def get(self, request: Request) -> Response:
        """
        Возвращает пагинированный список учебных групп со счётчиками статусов.

        Args:
            request (Request): Входящий HTTP-запрос с фильтрами списка групп.

        Returns:
            Response: Пагинированный JSON-ответ со списком групп и полем `counts`.
        """
        qs = _base_groups_queryset()
        user = request.user
        emp = getattr(user, "employee_profile", None)
        if not user.is_superuser and emp is not None and emp.role == EmployeeRole.TEACHER:
            qs = qs.filter(default_teacher=emp)

        params = request.query_params
        if language_ids := parse_int_list(params, "language"):
            qs = qs.filter(language_id__in=language_ids)
        if level_ids := parse_int_list(params, "level"):
            qs = qs.filter(level_id__in=level_ids)
        if age_category_ids := parse_int_list(params, "age_category"):
            qs = qs.filter(
                Q(age_category_ref_id__in=age_category_ids)
                | Q(study_plan__age_category_id__in=age_category_ids)
            )
        elif (age_category := params.get("age_category")) and age_category.strip().lower() != "all":
            qs = qs.filter(age_category__iexact=age_category.strip())
        if (teacher_id := params.get("teacher")) and teacher_id.isdigit():
            qs = qs.filter(default_teacher_id=int(teacher_id))
        if (classroom_id := params.get("classroom")) and classroom_id.isdigit():
            qs = qs.filter(default_classroom_id=int(classroom_id))
        if (study_plan_id := params.get("study_plan")) and study_plan_id.isdigit():
            qs = qs.filter(study_plan_id=int(study_plan_id))
        if search := params.get("search"):
            s = search.strip()
            if s:
                qs = qs.filter(
                    Q(code__icontains=s)
                    | Q(name__icontains=s)
                    | Q(schedule_summary__icontains=s)
                )

        counts = {
            "all": qs.count(),
            "active": qs.filter(lifecycle_status=StudyGroupLifecycleStatus.ACTIVE).count(),
            "open_set": qs.filter(lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET).count(),
            "completed": qs.filter(lifecycle_status=StudyGroupLifecycleStatus.COMPLETED).count(),
            "archived": qs.filter(lifecycle_status=StudyGroupLifecycleStatus.ARCHIVED).count(),
        }

        enrollment_param = params.get("is_enrollment_open")
        if enrollment_param is not None and enrollment_param.strip() != "":
            normalized = enrollment_param.strip().lower()
            if normalized in ("true", "1", "open"):
                qs = qs.filter(is_enrollment_open=True)
            elif normalized in ("false", "0", "closed"):
                qs = qs.filter(is_enrollment_open=False)

        statuses = _parse_str_list(params, "status") or _parse_str_list(
            params,
            "lifecycle_status",
        )
        if statuses:
            qs = qs.filter(lifecycle_status__in=statuses)

        qs = qs.order_by("-created_at", "name", "id")
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = StudyGroupListSerializer(page, many=True)
        response = paginator.get_paginated_response(serializer.data)
        response.data["counts"] = counts
        return response

    def post(self, request: Request) -> Response:
        """
        Создаёт учебную группу, копирует УМК и генерирует расписание занятий.

        Args:
            request (Request): Входящий HTTP-запрос с параметрами новой группы.

        Returns:
            Response: JSON-ответ с паспортом созданной группы или ошибкой конфликта.
        """
        serializer = StudyGroupCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        slots = [
            ScheduleSlotInput(weekday=item["weekday"], bell_slot=item["bell_slot"])
            for item in data["slots"]
        ]
        try:
            group = create_study_group(
                code=data["code"],
                study_plan=data["study_plan"],
                teacher=data["teacher"],
                classroom=data["classroom"],
                start_date=data["start_date"],
                slots=slots,
                lifecycle_status=data["lifecycle_status"],
                is_enrollment_open=data.get("is_enrollment_open", True),
            )
        except GroupConflictError as exc:
            body: dict[str, object] = {"detail": str(exc)}
            if exc.collisions:
                body["collisions"] = exc.collisions
            return Response(body, status=status.HTTP_409_CONFLICT)
        except IntegrityError:
            return Response(
                {"detail": "Группа с таким кодом уже существует."},
                status=status.HTTP_409_CONFLICT,
            )

        refreshed = _detail_group_queryset().get(pk=group.pk)
        return Response(
            StudyGroupDetailSerializer(refreshed).data,
            status=status.HTTP_201_CREATED,
        )


class StudyGroupNextCodeView(APIView):
    """Генерирует следующий порядковый код группы для выбранного учебного плана."""

    permission_classes = (IsAdmin,)

    def get(self, request: Request) -> Response:
        """
        Возвращает автосгенерированный код группы вида `КОД_ЯЗЫКА-КОД_УРОВНЯ-N`.

        Args:
            request (Request): Входящий HTTP-запрос с query-параметром `study_plan`.

        Returns:
            Response: JSON-ответ с кодом, префиксом и следующим номером группы.
        """
        raw_plan = request.query_params.get("study_plan")
        if not raw_plan or not raw_plan.isdigit():
            return Response(
                {"detail": "Укажите корректный параметр study_plan."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        study_plan = get_object_or_404(
            StudyPlan.objects.select_related("language", "level"),
            pk=int(raw_plan),
        )
        return Response(generate_next_group_code(study_plan), status=status.HTTP_200_OK)


class StudyGroupCollisionCheckView(APIView):
    """Проверяет коллизии расписания до подтверждения создания группы."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request) -> Response:
        """
        Возвращает список коллизий расписания и рассчитанную дату окончания занятий.

        Args:
            request (Request): Входящий HTTP-запрос с параметрами планируемой группы.

        Returns:
            Response: JSON-ответ с результатом проверки коллизий и датой окончания.
        """
        serializer = StudyGroupCollisionCheckSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        slots = [
            ScheduleSlotInput(weekday=item["weekday"], bell_slot=item["bell_slot"])
            for item in data["slots"]
        ]
        result = check_group_schedule_collisions(
            study_plan=data["study_plan"],
            teacher=data["teacher"],
            classroom=data["classroom"],
            start_date=data["start_date"],
            slots=slots,
        )
        return Response(result, status=status.HTTP_200_OK)


class StudyGroupOccupiedSlotsView(APIView):
    """Возвращает заранее занятые слоты по выбранной дате, преподавателю и аудитории."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request) -> Response:
        """
        Возвращает список занятых слотов для предварительной подсветки сетки.

        Args:
            request (Request): Входящий HTTP-запрос с датами, преподавателем
                и аудиторией.

        Returns:
            Response: JSON-ответ со списком занятых слотов `occupied_slots`.
        """
        serializer = StudyGroupOccupiedSlotsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        occupied = get_occupied_schedule_slots(
            start_date=data["start_date"],
            end_date=data.get("end_date"),
            teacher=data.get("teacher"),
            classroom=data.get("classroom"),
        )
        return Response({"occupied_slots": occupied}, status=status.HTTP_200_OK)


class StudyGroupDetailView(APIView):
    """Паспорт учебной группы (только чтение — базовые параметры после создания неизменяемы)."""

    permission_classes = (IsManagerOrTeacherRead,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает детальную информацию паспорта группы, слотов и переносов.

        Args:
            request (Request): Входящий HTTP-запрос.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ с детальными данными учебной группы.
        """
        qs = _detail_group_queryset()
        user = request.user
        emp = getattr(user, "employee_profile", None)
        if not user.is_superuser and emp is not None and emp.role == EmployeeRole.TEACHER:
            qs = qs.filter(default_teacher=emp)
        group = get_object_or_404(qs, pk=pk)
        return Response(StudyGroupDetailSerializer(group).data, status=status.HTTP_200_OK)


class StudyGroupArchiveView(APIView):
    """Архивация учебной группы."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Переводит учебную группу в архив и возвращает обновлённый паспорт.

        Args:
            request (Request): Входящий HTTP-запрос.
            pk (int): Идентификатор архивируемой учебной группы.

        Returns:
            Response: JSON-ответ с обновлённой группой или ошибкой 409 при конфликте.
        """
        group = get_object_or_404(StudyGroup, pk=pk)
        try:
            archive_study_group(group)
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        refreshed = _detail_group_queryset().get(pk=pk)
        return Response(StudyGroupDetailSerializer(refreshed).data, status=status.HTTP_200_OK)


class StudyGroupEnrollmentView(APIView):
    """Открытие и закрытие набора учеников в учебную группу (только администратор)."""

    permission_classes = (IsAdmin,)
    is_open: bool = True

    def post(self, request: Request, pk: int) -> Response:
        """
        Изменяет состояние набора группы (`is_enrollment_open`) и возвращает паспорт.

        Args:
            request (Request): Входящий HTTP-запрос.
            pk (int): Идентификатор целевой учебной группы.

        Returns:
            Response: JSON-ответ с обновлённым паспортом группы или 409 при конфликте.
        """
        group = get_object_or_404(StudyGroup, pk=pk)
        try:
            set_group_enrollment_open(group=group, is_open=self.is_open)
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        refreshed = _detail_group_queryset().get(pk=pk)
        return Response(StudyGroupDetailSerializer(refreshed).data, status=status.HTTP_200_OK)
