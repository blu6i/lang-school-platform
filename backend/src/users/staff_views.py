"""DRF-представления для регистрации, управления сотрудниками CRM и активации приглашений."""
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.authn import services as auth_services
from src.authn.cookies import set_auth_cookies
from src.authn.models import PortalScope
from src.authn.throttles import AuthIPRateThrottle
from src.core.pagination import StandardResultsSetPagination
from src.core.permissions import IsAdmin
from src.users.models import EmployeeProfile
from src.users.staff_serializers import (
    StaffCreateSerializer,
    StaffInviteAcceptSerializer,
    StaffMemberSerializer,
    StaffUpdateSerializer,
)
from src.users.staff_services import (
    INVITE_TTL_HOURS,
    DuplicateStaffError,
    InviteTokenError,
    accept_invite_token,
    create_employee,
    deactivate_employee,
    issue_employee_invite,
    reset_employee_sessions,
    resolve_employee_account_status,
    restore_employee,
    update_employee,
    validate_invite_token,
)


def _format_full_name(employee: EmployeeProfile) -> str:
    """Форматирует ФИО сотрудника для публичной карточки приглашения.

    Args:
        employee (EmployeeProfile): Профиль сотрудника.

    Returns:
        str: Строка «Фамилия Имя Отчество».
    """
    parts = [
        employee.user.last_name,
        employee.user.first_name,
        employee.user.middle_name,
    ]
    return " ".join(p for p in parts if p).strip()


class StaffListCreateView(APIView):
    """Список сотрудников CRM с фильтрацией и регистрация нового сотрудника."""

    permission_classes = (IsAdmin,)

    def get(self, request: Request) -> Response:
        """Возвращает пагинированный список сотрудников CRM и счётчики по статусам.

        Args:
            request (Request): Входящий HTTP-запрос с фильтрами `search`, `role`, `status`.

        Returns:
            Response: Пагинированный список сотрудников и агрегат `counts`.
        """
        base_qs = EmployeeProfile.objects.select_related("user").order_by("-created_at", "-id")

        params = request.query_params
        if role := params.get("role"):
            roles = [item.strip() for item in role.split(",") if item.strip()]
            if roles:
                base_qs = base_qs.filter(role__in=roles)

        if search := params.get("search"):
            s = search.strip()
            if s:
                base_qs = base_qs.filter(
                    Q(user__first_name__icontains=s)
                    | Q(user__last_name__icontains=s)
                    | Q(user__middle_name__icontains=s)
                    | Q(user__email__icontains=s)
                    | Q(user__primary_phone__icontains=s)
                )

        all_matching = list(base_qs)
        counts = {"all": len(all_matching), "active": 0, "pending": 0, "deactivated": 0}
        status_filter = params.get("status", "all")

        filtered: list[EmployeeProfile] = []
        for item in all_matching:
            acc_status = resolve_employee_account_status(item)
            counts[acc_status] += 1
            if status_filter == "all" or status_filter == acc_status:
                filtered.append(item)

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(filtered, request, view=self)
        serializer = StaffMemberSerializer(page, many=True)
        response = paginator.get_paginated_response(serializer.data)
        response.data["counts"] = counts
        return response

    def post(self, request: Request) -> Response:
        """Создаёт нового сотрудника CRM без пароля и возвращает одноразовую ссылку.

        Args:
            request (Request): HTTP-запрос руководителя с данными сотрудника.

        Returns:
            Response: Данные сотрудника и токен приглашения (201) или ошибка (400).
        """
        serializer = StaffCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            employee, raw_token = create_employee(
                first_name=data["first_name"],
                last_name=data["last_name"],
                middle_name=data.get("middle_name", ""),
                birth_date=data.get("birth_date"),
                phone=data.get("phone"),
                email=data["email"],
                role=data["role"],
                hire_date=data.get("hire_date"),
                qualifications=serializer.to_qualification_inputs(),
                created_by=request.user,
            )
        except DuplicateStaffError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "employee": StaffMemberSerializer(employee).data,
                "invite_token": raw_token,
                "invite_path": f"/crm/activate?token={raw_token}",
                "expires_in_hours": INVITE_TTL_HOURS,
            },
            status=status.HTTP_201_CREATED,
        )


class StaffDetailUpdateView(APIView):
    """Просмотр и редактирование данных/роли сотрудника CRM."""

    permission_classes = (IsAdmin,)

    def get(self, request: Request, pk: int) -> Response:
        """Возвращает карточку сотрудника по идентификатору.

        Args:
            request (Request): Входящий HTTP-запрос.
            pk (int): Идентификатор `EmployeeProfile`.

        Returns:
            Response: Сериализованные данные сотрудника.
        """
        employee = get_object_or_404(EmployeeProfile.objects.select_related("user"), pk=pk)
        return Response(StaffMemberSerializer(employee).data)

    def patch(self, request: Request, pk: int) -> Response:
        """Обновляет профиль, контакты и роль сотрудника CRM.

        Args:
            request (Request): HTTP-запрос руководителя с обновлёнными полями.
            pk (int): Идентификатор `EmployeeProfile`.

        Returns:
            Response: Обновлённые данные сотрудника (200) или ошибка (400).
        """
        employee = get_object_or_404(EmployeeProfile.objects.select_related("user"), pk=pk)
        if not employee.is_active:
            return Response(
                {"detail": "Нельзя изменять данные сотрудника в архиве."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = StaffUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            updated = update_employee(
                employee,
                actor=request.user,
                first_name=data["first_name"],
                last_name=data["last_name"],
                middle_name=data.get("middle_name", ""),
                birth_date=data.get("birth_date"),
                phone=data.get("phone"),
                email=data["email"],
                role=data["role"],
                hire_date=data.get("hire_date"),
            )
        except DuplicateStaffError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(StaffMemberSerializer(updated).data)


class StaffResendInviteView(APIView):
    """Перевыпускает одноразовую ссылку-приглашение для неактивированного сотрудника."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """Генерирует новый токен приглашения, отзывая предыдущие неиспользованные.

        Args:
            request (Request): Входящий HTTP-запрос руководителя.
            pk (int): Идентификатор `EmployeeProfile`.

        Returns:
            Response: Новый токен и путь активации (200).
        """
        employee = get_object_or_404(EmployeeProfile.objects.select_related("user"), pk=pk)
        _, raw_token = issue_employee_invite(employee, created_by=request.user)
        return Response(
            {
                "invite_token": raw_token,
                "invite_path": f"/crm/activate?token={raw_token}",
                "expires_in_hours": INVITE_TTL_HOURS,
            }
        )


class StaffDeactivateView(APIView):
    """Деактивирует доступ сотрудника в CRM и отзывает его активные сессии."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """Блокирует учётную запись сотрудника.

        Args:
            request (Request): Входящий HTTP-запрос руководителя.
            pk (int): Идентификатор `EmployeeProfile`.

        Returns:
            Response: Обновлённые данные сотрудника (200).
        """
        employee = get_object_or_404(EmployeeProfile.objects.select_related("user"), pk=pk)
        updated = deactivate_employee(employee, actor=request.user)
        return Response(StaffMemberSerializer(updated).data)


class StaffRestoreView(APIView):
    """Восстанавливает доступ ранее деактивированного сотрудника."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """Разблокирует учётную запись сотрудника.

        Args:
            request (Request): Входящий HTTP-запрос руководителя.
            pk (int): Идентификатор `EmployeeProfile`.

        Returns:
            Response: Обновлённые данные сотрудника (200).
        """
        employee = get_object_or_404(EmployeeProfile.objects.select_related("user"), pk=pk)
        updated = restore_employee(employee)
        return Response(StaffMemberSerializer(updated).data)


class StaffResetSessionsView(APIView):
    """Принудительно завершает все активные JWT-сессии сотрудника."""

    permission_classes = (IsAdmin,)

    def post(self, request: Request, pk: int) -> Response:
        """Отзывает все активные сессии сотрудника.

        Args:
            request (Request): Входящий HTTP-запрос руководителя.
            pk (int): Идентификатор `EmployeeProfile`.

        Returns:
            Response: Сообщение об успешном завершении сессий (200).
        """
        employee = get_object_or_404(EmployeeProfile.objects.select_related("user"), pk=pk)
        reset_employee_sessions(employee)
        return Response({"detail": "Активные сессии сотрудника завершены."})


class StaffInviteValidateView(APIView):
    """Публичная проверка токена приглашения для экрана активации аккаунта CRM."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = (AuthIPRateThrottle,)

    def get(self, request: Request) -> Response:
        """Проверяет токен приглашения и возвращает данные сотрудника.

        Args:
            request (Request): HTTP-запрос с query-параметром `token`.

        Returns:
            Response: Информация о приглашённом сотруднике (200) или ошибка 400.
        """
        raw_token = request.query_params.get("token", "")
        try:
            invite = validate_invite_token(raw_token)
        except InviteTokenError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        employee = invite.employee
        return Response(
            {
                "full_name": _format_full_name(employee),
                "email": employee.user.email,
                "role": employee.role,
                "expires_at": invite.expires_at,
            }
        )


class StaffInviteAcceptView(APIView):
    """Публичная активация учётной записи сотрудника с установкой пароля и входом в CRM."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = (AuthIPRateThrottle,)

    def post(self, request: Request) -> Response:
        """Устанавливает пароль по токену приглашения и выдаёт пару JWT-токенов CRM.

        Args:
            request (Request): HTTP-запрос с полями `token`, `password`, `password_confirm`.

        Returns:
            Response: Пара токенов для входа в CRM (200) или ошибка валидации (400).
        """
        serializer = StaffInviteAcceptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            employee = accept_invite_token(
                raw_token=serializer.validated_data["token"],
                password=serializer.validated_data["password"],
            )
        except InviteTokenError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        pair = auth_services.issue_tokens(
            employee.user,
            request=request,
            portal=PortalScope.CRM,
        )
        response = Response(
            {
                "access": pair.access,
                "refresh": pair.refresh,
                "expires_in": pair.expires_in,
                "sid": str(pair.sid),
                "portal": PortalScope.CRM,
            },
            status=status.HTTP_200_OK,
        )
        set_auth_cookies(
            response,
            portal=PortalScope.CRM,
            access=pair.access,
            refresh=pair.refresh,
            request=request,
        )
        return response
