"""Представления учебного процесса."""
from django.db.models import Count, Q
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.pagination import StandardResultsSetPagination
from src.core.permissions import IsManager
from src.education.models import StudyGroup
from src.education.serializers import StudyGroupListSerializer


class StudyGroupListView(APIView):
    """Возвращает список учебных групп с фильтрами и заполняемостью."""

    permission_classes = (IsManager,)

    def get(self, request: Request) -> Response:
        """
        Возвращает пагинированный список учебных групп с фильтрацией.

        Args:
            request (Request): Авторизованный HTTP-запрос с query-параметрами фильтрации.

        Returns:
            Response: Пагинированный список учебных групп.
        """
        qs = StudyGroup.objects.select_related(
            "language",
            "level",
            "default_teacher__user",
            "default_classroom",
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
        if lifecycle_status := params.get("status") or params.get("lifecycle_status"):
            qs = qs.filter(lifecycle_status=lifecycle_status)
        if search := params.get("search"):
            s = search.strip()
            qs = qs.filter(Q(name__icontains=s) | Q(schedule_summary__icontains=s))

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        serializer = StudyGroupListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)
