"""Представления модуля пользователей."""
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.users.serializers import UserSerializer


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
