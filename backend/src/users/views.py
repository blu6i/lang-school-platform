"""Представления модуля пользователей."""
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.permissions import IsManager
from src.users.serializers import (
    ClientProfileSerializer,
    CreateClientSerializer,
    UserSerializer,
)
from src.users.services import (
    ClientServiceError,
    DuplicateClientError,
    PersonInput,
    create_client_without_password,
)


class CurrentUserView(APIView):
    """Возвращает профиль текущего аутентифицированного пользователя."""

    permission_classes = (IsAuthenticated,)

    def get(self, request: Request) -> Response:
        """
        Возвращает сериализованные данные текущего пользователя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.

        Returns:
            Response: JSON-ответ с профилем пользователя.
        """
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


class ClientCreateView(APIView):
    """Создаёт клиента в CRM без пароля (кнопка «Добавить клиента»)."""

    permission_classes = (IsManager,)

    def post(self, request: Request) -> Response:
        """
        Создаёт взрослого клиента или ребёнка с привязкой к родителю.

        Args:
            request (Request): Авторизованный HTTP-запрос сотрудника CRM.

        Returns:
            Response: Данные созданного клиента (и родителя при наличии) со статусом 201.
        """
        serializer = CreateClientSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        client_input = PersonInput(
            first_name=data["first_name"],
            last_name=data["last_name"],
            middle_name=data.get("middle_name", ""),
            birth_date=data.get("birth_date"),
            phone=data.get("phone"),
            email=data.get("email"),
        )
        parent_input = None
        if data.get("is_child") and data.get("parent"):
            p = data["parent"]
            parent_input = PersonInput(
                first_name=p["first_name"],
                last_name=p["last_name"],
                middle_name=p.get("middle_name", ""),
                birth_date=p.get("birth_date"),
                phone=p["phone"],
                email=p.get("email"),
            )

        try:
            client_profile, parent_profile = create_client_without_password(
                client_data=client_input,
                parent_data=parent_input,
                relation_type=data.get("relation_type_id"),
            )
        except DuplicateClientError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        except ClientServiceError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        payload: dict = {"client": ClientProfileSerializer(client_profile).data}
        if parent_profile is not None:
            payload["parent"] = ClientProfileSerializer(parent_profile).data
        return Response(payload, status=status.HTTP_201_CREATED)
