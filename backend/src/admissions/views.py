"""Представления модуля приёма и обработки заявок."""
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.admissions import services
from src.admissions.models import GroupApplication, SubmissionChannel
from src.admissions.serializers import (
    ApplicationStatusTransitionSerializer,
    GroupApplicationSerializer,
    InternalApplicationCreateSerializer,
    PublicApplicationCreateSerializer,
)
from src.core.permissions import IsManager
from src.users.services import PersonInput


class PublicApplicationCreateView(APIView):
    """Принимает публичную гостевую заявку с сайта без аутентификации."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request: Request) -> Response:
        """
        Создаёт гостевую заявку, запись ребёнка (опционально) и аудит согласия.

        Args:
            request (Request): Входящий HTTP-запрос с данными заявки.

        Returns:
            Response: Созданная заявка со статусом 201.
        """
        serializer = PublicApplicationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        child_input = None
        if data.get("child"):
            c = data["child"]
            child_input = services.GuestChildInput(
                first_name=c["first_name"],
                last_name=c["last_name"],
                middle_name=c.get("middle_name", ""),
                birth_date=c["birth_date"],
                relation_type=c["relation_type_id"],
            )

        application = services.submit_guest_application(
            applicant=PersonInput(
                first_name=data["first_name"],
                last_name=data["last_name"],
                middle_name=data.get("middle_name", ""),
                birth_date=data.get("birth_date"),
                phone=data["phone"],
                email=data.get("email"),
            ),
            target_language=data["target_language_id"],
            target_level=data.get("target_level_id"),
            target_group=data.get("target_group_id"),
            client_description=data.get("client_description", ""),
            child=child_input,
            sign_method=data["sign_method"],
            document_version=data["document_version"],
            request=request,
        )
        return Response(
            GroupApplicationSerializer(application).data,
            status=status.HTTP_201_CREATED,
        )


class ApplicationListCreateView(APIView):
    """Список заявок и подача внутренней заявки из ЛК или CRM."""

    permission_classes = (IsAuthenticated,)

    def get(self, request: Request) -> Response:
        """
        Возвращает заявки (менеджерам — все, клиентам — только свои).

        Args:
            request (Request): Авторизованный HTTP-запрос.

        Returns:
            Response: Список заявок со статусом 200.
        """
        employee = getattr(request.user, "employee_profile", None)
        qs = GroupApplication.objects.select_related(
            "guest_applicant",
            "target_guest_child",
        ).prefetch_related("audits")

        if request.user.is_superuser or (
            employee is not None and employee.is_active and employee.role in ("admin", "manager")
        ):
            items = qs.all()
        else:
            client_profile = getattr(request.user, "client_profile", None)
            if client_profile is None:
                return Response([], status=status.HTTP_200_OK)
            items = qs.filter(client_applicant=client_profile)

        return Response(GroupApplicationSerializer(items, many=True).data, status=status.HTTP_200_OK)

    def post(self, request: Request) -> Response:
        """
        Создаёт заявку из личного кабинета (`cabinet`) или CRM (`crm`).

        Args:
            request (Request): Авторизованный HTTP-запрос.

        Returns:
            Response: Созданная заявка со статусом 201 или ошибка 400.
        """
        serializer = InternalApplicationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        employee = getattr(request.user, "employee_profile", None)
        is_crm_staff = bool(
            request.user.is_superuser
            or (employee is not None and employee.is_active and employee.role in ("admin", "manager"))
        )

        if is_crm_staff and data.get("client_applicant_id") is not None:
            client_applicant = data["client_applicant_id"]
            channel = SubmissionChannel.CRM
            created_employee = employee
        else:
            client_applicant = getattr(request.user, "client_profile", None)
            if client_applicant is None:
                return Response(
                    {"detail": "У пользователя отсутствует профиль клиента."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            channel = SubmissionChannel.CABINET
            created_employee = None

        application = services.submit_internal_application(
            client_applicant=client_applicant,
            target_language=data["target_language_id"],
            submission_channel=channel,
            target_client_child=data.get("target_client_child_id"),
            created_employee=created_employee,
            target_level=data.get("target_level_id"),
            target_group=data.get("target_group_id"),
            client_description=data.get("client_description", ""),
        )
        return Response(
            GroupApplicationSerializer(application).data,
            status=status.HTTP_201_CREATED,
        )


class ApplicationStatusTransitionView(APIView):
    """Переводит заявку в новый статус в CRM (при `approved` конвертирует в клиента)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Изменяет статус заявки и фиксирует аудит перехода.

        Args:
            request (Request): Авторизованный HTTP-запрос менеджера CRM.
            pk (int): Идентификатор заявки.

        Returns:
            Response: Обновлённая заявка (200) или ошибка перехода (400).
        """
        serializer = ApplicationStatusTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        employee = getattr(request.user, "employee_profile", None)
        try:
            application = services.transition_application_status(
                application_id=pk,
                new_status=data["new_status"],
                changed_employee=employee,
                rejection_reason=data.get("rejection_reason", ""),
                description=data.get("description", ""),
            )
        except services.InvalidStatusTransitionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(GroupApplicationSerializer(application).data, status=status.HTTP_200_OK)
