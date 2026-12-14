"""Представление API рабочего стола сотрудника CRM."""
from __future__ import annotations

from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.education.dashboard_services import get_staff_dashboard_data
from src.education.group_views import IsManagerOrTeacherRead


class StaffDashboardView(APIView):
    """Возвращает KPI и рабочие списки для рабочего стола текущего сотрудника CRM."""

    permission_classes = (IsManagerOrTeacherRead,)

    @extend_schema(
        summary="Данные рабочего стола сотрудника CRM",
        description=(
            "Возвращает адаптированный набор KPI, уведомлений, расписания и списков "
            "под роль текущего сотрудника (`admin`, `manager`, `methodist`, `teacher`)."
        ),
        responses={200: OpenApiTypes.OBJECT},
        tags=["education"],
    )
    def get(self, request: Request) -> Response:
        """Возвращает данные рабочего стола для текущего сотрудника.

        Args:
            request: Входящий HTTP-запрос DRF с авторизованным сотрудником.

        Returns:
            JSON-ответ с набором KPI и вкладок для роли сотрудника.
        """
        employee = getattr(request.user, "employee_profile", None)
        if not employee:
            return Response(
                {"detail": "Профиль сотрудника CRM не найден."},
                status=status.HTTP_403_FORBIDDEN,
            )
        payload = get_staff_dashboard_data(employee)
        return Response(payload, status=status.HTTP_200_OK)
