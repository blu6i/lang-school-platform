"""API views for academic process entities (study groups and study plans)."""
from typing import Any

from django.db.models import Count, Q, QuerySet
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.pagination import StandardResultsSetPagination
from src.core.permissions import IsManager
from src.education.models import StudyGroup, StudyGroupLifecycleStatus, StudyPlan
from src.education.serializers import (
    StudyGroupListSerializer,
    StudyPlanCopySerializer,
    StudyPlanCreateSerializer,
    StudyPlanDetailSerializer,
    StudyPlanListSerializer,
)
from src.education.services import archive_study_plan, copy_study_plan, create_study_plan


def _parse_int_list(params: Any, key: str) -> list[int]:
    """Parse single, repeated, or comma-separated integer query params.

    Args:
        params (Any): DRF query_params QueryDict.
        key (str): Query parameter name.

    Returns:
        list[int]: Parsed positive integer IDs.
    """
    raw_values = params.getlist(key) if hasattr(params, "getlist") else []
    if not raw_values and (single := params.get(key)):
        raw_values = [single]
    result: list[int] = []
    for raw in raw_values:
        for part in str(raw).split(","):
            token = part.strip()
            if token.isdigit():
                result.append(int(token))
    return result


def _parse_str_list(params: Any, key: str) -> list[str]:
    """Parse single, repeated, or comma-separated string query params.

    Args:
        params (Any): DRF query_params QueryDict.
        key (str): Query parameter name.

    Returns:
        list[str]: Parsed non-empty tokens excluding 'all'.
    """
    raw_values = params.getlist(key) if hasattr(params, "getlist") else []
    if not raw_values and (single := params.get(key)):
        raw_values = [single]
    result: list[str] = []
    for raw in raw_values:
        for part in str(raw).split(","):
            token = part.strip()
            if token and token.lower() != "all":
                result.append(token)
    return result


def _annotated_study_plans_queryset() -> QuerySet[StudyPlan]:
    """Return base StudyPlan queryset with select_related and count annotations.

    Returns:
        QuerySet[StudyPlan]: Annotated StudyPlan queryset.
    """
    return StudyPlan.objects.select_related(
        "language",
        "level",
        "age_category",
    ).annotate(
        lessons_count=Count("lessons", distinct=True),
        groups_count=Count("study_groups", distinct=True),
        active_groups_count=Count(
            "study_groups",
            filter=Q(study_groups__lifecycle_status=StudyGroupLifecycleStatus.ACTIVE),
            distinct=True,
        ),
    )


def _detail_study_plan_queryset() -> QuerySet[StudyPlan]:
    """Return StudyPlan queryset prefetched for detailed serialization.

    Returns:
        QuerySet[StudyPlan]: Prefetched and annotated StudyPlan queryset.
    """
    return _annotated_study_plans_queryset().prefetch_related(
        "equipment_links__equipment_type",
        "lessons__links",
        "lessons__homeworks__links",
        "lessons__checkpoints__links",
    )


class StudyGroupListView(APIView):
    """Return paginated list of study groups with filtering and occupancy."""

    permission_classes = (IsManager,)

    def get(self, request: Request) -> Response:
        """Return paginated study groups filtered by query parameters.

        Args:
            request (Request): Authorized HTTP request with optional filter params.

        Returns:
            Response: Paginated study group list response.
        """
        qs = StudyGroup.objects.select_related(
            "language",
            "level",
            "default_teacher__user",
            "default_classroom",
            "study_plan",
        ).annotate(
            enrolled_count=Count("members", filter=Q(members__is_active=True)),
        )

        params = request.query_params
        if language_id := params.get("language"):
            qs = qs.filter(language_id=language_id)
        if level_id := params.get("level"):
            qs = qs.filter(level_id=level_id)
        if age_category := params.get("age_category"):
            qs = qs.filter(age_category__iexact=age_category.strip())
        if teacher_id := params.get("teacher"):
            qs = qs.filter(default_teacher_id=teacher_id)
        if classroom_id := params.get("classroom"):
            qs = qs.filter(default_classroom_id=classroom_id)
        if study_plan_id := params.get("study_plan"):
            qs = qs.filter(study_plan_id=study_plan_id)
        if lifecycle_status := params.get("status") or params.get("lifecycle_status"):
            qs = qs.filter(lifecycle_status=lifecycle_status)
        if search := params.get("search"):
            s = search.strip()
            qs = qs.filter(Q(name__icontains=s) | Q(schedule_summary__icontains=s))

        qs = qs.order_by("name", "id")
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = StudyGroupListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class StudyPlanListCreateView(APIView):
    """List study plans with filters/tab counts or create a new immutable study plan."""

    permission_classes = (IsManager,)

    def get(self, request: Request) -> Response:
        """Return paginated study plans with status counts and filtering.

        Args:
            request (Request): Authorized HTTP request with optional query filters.

        Returns:
            Response: Paginated study plans response including tab counters.
        """
        base_qs = _annotated_study_plans_queryset()
        params = request.query_params

        if language_ids := _parse_int_list(params, "language"):
            base_qs = base_qs.filter(language_id__in=language_ids)
        if level_ids := _parse_int_list(params, "level"):
            base_qs = base_qs.filter(level_id__in=level_ids)
        if age_category_ids := _parse_int_list(params, "age_category"):
            base_qs = base_qs.filter(age_category_id__in=age_category_ids)
        if search := params.get("search"):
            s = search.strip()
            if s:
                base_qs = base_qs.filter(Q(name__icontains=s) | Q(code__icontains=s))

        tab_counts = base_qs.aggregate(
            all=Count("id", distinct=True),
            active=Count("id", filter=Q(is_active=True), distinct=True),
            archived=Count("id", filter=Q(is_active=False), distinct=True),
        )

        status_filter = (params.get("status") or "all").strip().lower()
        qs = base_qs
        if status_filter == "active":
            qs = qs.filter(is_active=True)
        elif status_filter == "archived":
            qs = qs.filter(is_active=False)

        qs = qs.order_by("-created_at", "-id")
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = StudyPlanListSerializer(page, many=True)
        response = paginator.get_paginated_response(serializer.data)
        response.data["counts"] = tab_counts
        return response

    def post(self, request: Request) -> Response:
        """Create a new study plan with equipment, lessons, homeworks, and checkpoints.

        Args:
            request (Request): Authorized HTTP request containing the study plan payload.

        Returns:
            Response: Created study plan detail payload with HTTP 201 status.
        """
        serializer = StudyPlanCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        plan = create_study_plan(serializer.validated_data)
        full_plan = _detail_study_plan_queryset().get(pk=plan.pk)
        return Response(
            StudyPlanDetailSerializer(full_plan).data,
            status=status.HTTP_201_CREATED,
        )


class StudyPlanDetailView(APIView):
    """Read-only view for a single study plan (editing after creation is forbidden)."""

    permission_classes = (IsManager,)

    def get(self, request: Request, pk: int) -> Response:
        """Return full details of a study plan including passport and lessons.

        Args:
            request (Request): Authorized HTTP request.
            pk (int): Primary key of the study plan.

        Returns:
            Response: Detailed study plan representation.
        """
        plan = get_object_or_404(_detail_study_plan_queryset(), pk=pk)
        return Response(StudyPlanDetailSerializer(plan).data)


class StudyPlanArchiveView(APIView):
    """Archive an active study plan."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """Mark the target study plan as archived.

        Args:
            request (Request): Authorized HTTP request.
            pk (int): Primary key of the study plan.

        Returns:
            Response: Updated study plan detail representation.
        """
        plan = get_object_or_404(StudyPlan, pk=pk)
        archive_study_plan(plan)
        full_plan = _detail_study_plan_queryset().get(pk=pk)
        return Response(StudyPlanDetailSerializer(full_plan).data)


class StudyPlanCopyView(APIView):
    """Clone an existing study plan under a new name and code."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """Create a deep copy of the target study plan.

        Args:
            request (Request): Authorized HTTP request with `name` and `code`.
            pk (int): Primary key of the source study plan.

        Returns:
            Response: Newly created study plan clone with HTTP 201 status.
        """
        source = get_object_or_404(StudyPlan, pk=pk)
        serializer = StudyPlanCopySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        clone = copy_study_plan(
            source,
            name=serializer.validated_data["name"],
            code=serializer.validated_data["code"],
        )
        full_clone = _detail_study_plan_queryset().get(pk=clone.pk)
        return Response(
            StudyPlanDetailSerializer(full_clone).data,
            status=status.HTTP_201_CREATED,
        )


class StudyPlanGroupsListView(APIView):
    """Return study groups attached to a specific study plan."""

    permission_classes = (IsManager,)

    def get(self, request: Request, pk: int) -> Response:
        """Return paginated study groups attached to the given study plan.

        Args:
            request (Request): Authorized HTTP request with optional `search` and `status`.
            pk (int): Primary key of the study plan.

        Returns:
            Response: Paginated list of attached study groups.
        """
        get_object_or_404(StudyPlan, pk=pk)
        qs = (
            StudyGroup.objects.filter(study_plan_id=pk)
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
        statuses = _parse_str_list(params, "status") or _parse_str_list(
            params, "lifecycle_status"
        )
        if statuses:
            qs = qs.filter(lifecycle_status__in=statuses)
        if search := params.get("search"):
            s = search.strip()
            if s:
                qs = qs.filter(
                    Q(name__icontains=s)
                    | Q(schedule_summary__icontains=s)
                    | Q(default_classroom__name__icontains=s)
                )

        qs = qs.order_by("name", "id")
        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = StudyGroupListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)
