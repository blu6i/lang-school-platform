"""Общие классы прав доступа для ролевой модели платформы."""
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView


def _get_employee_role(request: Request) -> str | None:
    """
    Возвращает роль сотрудника, если у пользователя есть профиль сотрудника.

    Args:
        request (Request): Входящий HTTP-запрос DRF.

    Returns:
        str | None: Код роли сотрудника или None.
    """
    user = request.user
    if not user or not user.is_authenticated:
        return None
    profile = getattr(user, "employee_profile", None)
    return profile.role if profile is not None else None


class IsStudent(BasePermission):
    """Разрешает доступ аутентифицированным ученикам (ClientProfile)."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет наличие профиля клиента у аутентифицированного пользователя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевой класс представления DRF.

        Returns:
            bool: True, если пользователь является учеником.
        """
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and hasattr(user, "client_profile")
        )


class IsTeacher(BasePermission):
    """Разрешает доступ преподавателям."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет, что текущий пользователь имеет роль преподавателя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевой класс представления DRF.

        Returns:
            bool: True, если пользователь является преподавателем.
        """
        return _get_employee_role(request) == "teacher"


class IsManager(BasePermission):
    """Разрешает доступ менеджерам и администраторам."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет права менеджера, администратора или суперпользователя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевой класс представления DRF.

        Returns:
            bool: True, если доступ разрешён.
        """
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        return _get_employee_role(request) in ("manager", "admin")


class IsAdmin(BasePermission):
    """Разрешает доступ администраторам платформы."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет права администратора или суперпользователя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевой класс представления DRF.

        Returns:
            bool: True, если пользователь является администратором.
        """
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        return _get_employee_role(request) == "admin"


class IsMethodistOrAdmin(BasePermission):
    """Разрешает доступ методистам и руководителям."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет права методиста, руководителя или суперпользователя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевой класс представления DRF.

        Returns:
            bool: True, если доступ разрешён.
        """
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        return _get_employee_role(request) in ("methodist", "admin")


class IsCrmStaffRead(BasePermission):
    """Разрешает доступ руководителям, администраторам и методистам."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет наличие роли руководителя, администратора, методиста или суперпользователя.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            view (APIView): Целевой класс представления DRF.

        Returns:
            bool: True, если доступ разрешён.
        """
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        return _get_employee_role(request) in ("admin", "manager", "methodist")
