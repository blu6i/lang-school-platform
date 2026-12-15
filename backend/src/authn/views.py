"""DRF-представления для stateful JWT-аутентификации и управления сессиями."""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.authn import services
from src.authn.cookies import (
    clear_auth_cookies,
    get_refresh_cookie_name,
    set_auth_cookies,
)
from src.authn.models import PortalScope, RevocationReason, UserSession
from src.authn.serializers import (
    AccountRestoreSerializer,
    LoginSerializer,
    LogoutSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    RefreshSerializer,
    UserSessionSerializer,
)
from src.authn.throttles import AuthIPRateThrottle, AuthLoginIdentityThrottle

_INVALID_CREDENTIALS_DETAIL = "Invalid credentials."
_INVALID_TOKEN_DETAIL = "Invalid or expired token."


class LoginView(APIView):
    """Аутентифицирует пользователя по email/паролю и выдаёт пару stateful JWT."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = (AuthIPRateThrottle, AuthLoginIdentityThrottle)

    def post(self, request: Request) -> Response:
        """
        Выполняет вход пользователя по email и паролю.

        Args:
            request (Request): HTTP-запрос с полями `email` и `password`.

        Returns:
            Response: JSON-ответ с парой токенов (200) или ошибкой 401.
        """
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            user = services.authenticate_by_email(
                email=serializer.validated_data["email"],
                password=serializer.validated_data["password"],
            )
        except services.InvalidCredentialsError:
            return Response(
                {"detail": _INVALID_CREDENTIALS_DETAIL},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        portal = (
            services.resolve_request_portal(
                request,
                explicit_portal=serializer.validated_data.get("portal"),
            )
            or PortalScope.API
        )

        try:
            pair = services.issue_tokens(user, request=request, portal=portal)
        except services.PortalAccessDeniedError as exc:
            if portal == PortalScope.CABINET:
                return Response(
                    {"detail": "Неверные данные"},
                    status=status.HTTP_401_UNAUTHORIZED,
                )
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )

        response = Response(
            {
                "access": pair.access,
                "refresh": pair.refresh,
                "expires_in": pair.expires_in,
                "sid": str(pair.sid),
                "portal": portal,
            },
            status=status.HTTP_200_OK,
        )
        set_auth_cookies(
            response,
            portal=portal,
            access=pair.access,
            refresh=pair.refresh,
            request=request,
        )
        return response


class RefreshView(APIView):
    """Ротирует refresh-токен и выдаёт новую пару с проверкой повторного использования."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = (AuthIPRateThrottle,)

    def post(self, request: Request) -> Response:
        """
        Ротирует переданный refresh-токен и возвращает новую пару токенов.

        Args:
            request (Request): HTTP-запрос с полем `refresh`.

        Returns:
            Response: Новая пара токенов (200) или ошибка 401 при отзыве/reuse.
        """
        serializer = RefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        portal = services.resolve_request_portal(request) or PortalScope.API
        raw_refresh = (
            (serializer.validated_data.get("refresh") or "").strip()
            or request.COOKIES.get(get_refresh_cookie_name(portal), "")
        )
        if not raw_refresh:
            response = Response(
                {"detail": _INVALID_TOKEN_DETAIL},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_auth_cookies(response, portal=portal)
            return response

        try:
            pair = services.rotate_refresh(
                raw_refresh=raw_refresh,
                request=request,
            )
        except (services.InvalidTokenError, services.TokenReuseError):
            response = Response(
                {"detail": _INVALID_TOKEN_DETAIL},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_auth_cookies(response, portal=portal)
            return response

        response = Response(
            {
                "access": pair.access,
                "refresh": pair.refresh,
                "expires_in": pair.expires_in,
                "sid": str(pair.sid),
            },
            status=status.HTTP_200_OK,
        )
        set_auth_cookies(
            response,
            portal=portal,
            access=pair.access,
            refresh=pair.refresh,
            request=request,
        )
        return response


class LogoutView(APIView):
    """Идемпотентно отзывает текущую сессию или переданный refresh-токен."""

    permission_classes = (IsAuthenticated,)

    def post(self, request: Request) -> Response:
        """
        Завершает сессию пользователя по `refresh` или текущему access-токену.

        Args:
            request (Request): Авторизованный HTTP-запрос с опциональным `refresh`.

        Returns:
            Response: Пустой ответ со статусом 204.
        """
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        portal = services.resolve_request_portal(request) or PortalScope.API
        raw_refresh = (
            serializer.validated_data.get("refresh")
            or request.COOKIES.get(get_refresh_cookie_name(portal))
        )
        services.logout_with_optional_refresh(
            raw_refresh=raw_refresh,
            current_access_token=request.auth,
            user=request.user,
        )
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_auth_cookies(response, portal=portal)
        return response


class LogoutAllView(APIView):
    """Отзывает все активные сессии пользователя и инкрементирует token_version."""

    permission_classes = (IsAuthenticated,)

    def post(self, request: Request) -> Response:
        """
        Отзывает все сессии и токены текущего пользователя.

        Args:
            request (Request): Авторизованный HTTP-запрос.

        Returns:
            Response: Пустой ответ со статусом 204.
        """
        services.revoke_all_for_user(
            user=request.user,
            reason=RevocationReason.LOGOUT_ALL,
        )
        portal = services.resolve_request_portal(request) or PortalScope.API
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_auth_cookies(response, portal=portal)
        return response


class SessionListView(APIView):
    """Возвращает список активных сессий текущего пользователя."""

    permission_classes = (IsAuthenticated,)

    def get(self, request: Request) -> Response:
        """
        Возвращает список активных сессий текущего пользователя.

        Args:
            request (Request): Авторизованный HTTP-запрос.

        Returns:
            Response: Список активных сессий со статусом 200.
        """
        sessions = UserSession.objects.filter(
            user=request.user,
            revoked_at__isnull=True,
        ).order_by("-last_used_at")
        current_sid = request.auth.get("sid") if request.auth is not None else None
        serializer = UserSessionSerializer(
            sessions,
            many=True,
            context={"current_sid": current_sid},
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class SessionDetailView(APIView):
    """Отзывает конкретную сессию, принадлежащую текущему пользователю."""

    permission_classes = (IsAuthenticated,)

    def delete(self, request: Request, sid: str) -> Response:
        """
        Отзывает указанную сессию текущего пользователя.

        Args:
            request (Request): Авторизованный HTTP-запрос.
            sid (str): UUID сессии для отзыва.

        Returns:
            Response: Статус 204 при успехе или 404, если сессия не найдена.
        """
        revoked = services.revoke_session(
            sid=sid,
            reason=RevocationReason.LOGOUT,
            user=request.user,
        )
        if not revoked:
            return Response(
                {"detail": "Session not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordChangeView(APIView):
    """Меняет пароль авторизованного пользователя с сохранением текущей сессии."""

    permission_classes = (IsAuthenticated,)

    def post(self, request: Request) -> Response:
        """
        Обновляет пароль пользователя и отзывает остальные активные сессии.

        Args:
            request (Request): Авторизованный HTTP-запрос со старым и новым паролем.

        Returns:
            Response: Статус 204 при успехе или 400 при ошибке валидации.
        """
        serializer = PasswordChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        current_sid = request.auth.get("sid") if request.auth is not None else None
        try:
            services.change_password(
                user=request.user,
                old_password=serializer.validated_data["old_password"],
                new_password=serializer.validated_data["new_password"],
                current_sid=current_sid,
            )
        except services.InvalidCredentialsError:
            return Response(
                {"detail": "Current password is incorrect."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


# TODO: Реализовать эндпоинт инициации сброса пароля и подтверждение через почту / СМС.
class PasswordResetConfirmView(APIView):
    """Подтверждает сброс пароля и отзывает все токены и сессии пользователя."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request: Request) -> Response:
        """
        Устанавливает новый пароль по токену сброса и отзывает все токены.

        Args:
            request (Request): HTTP-запрос с полями `uid`, `token`, `new_password`.

        Returns:
            Response: Статус 204 при успехе или 400 при невалидном токене/пароле.
        """
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            services.confirm_password_reset(
                uidb64=serializer.validated_data["uid"],
                token=serializer.validated_data["token"],
                new_password=serializer.validated_data["new_password"],
            )
        except services.PasswordResetInvalidError:
            return Response(
                {"detail": _INVALID_TOKEN_DETAIL},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except DjangoValidationError as exc:
            return Response(
                {"detail": exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class AccountDeactivateView(APIView):
    """Деактивирует аккаунт текущего пользователя и отзывает все токены."""

    permission_classes = (IsAuthenticated,)

    def post(self, request: Request) -> Response:
        """
        Деактивирует текущий аккаунт и отзывает все выданные токены.

        Args:
            request (Request): Авторизованный HTTP-запрос.

        Returns:
            Response: Пустой ответ со статусом 204.
        """
        services.deactivate_account(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AccountRestoreView(APIView):
    """Восстанавливает деактивированный аккаунт, оставляя старые токены невалидными."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = (AuthIPRateThrottle, AuthLoginIdentityThrottle)

    def post(self, request: Request) -> Response:
        """
        Восстанавливает деактивированный аккаунт после проверки учётных данных.

        Args:
            request (Request): HTTP-запрос с полями `email` и `password`.

        Returns:
            Response: Сообщение о восстановлении (200) или ошибка 401.
        """
        serializer = AccountRestoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            services.restore_account(
                email=serializer.validated_data["email"],
                password=serializer.validated_data["password"],
            )
        except services.InvalidCredentialsError:
            return Response(
                {"detail": _INVALID_CREDENTIALS_DETAIL},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        return Response(
            {"detail": "Account restored."},
            status=status.HTTP_200_OK,
        )
