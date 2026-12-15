"""Утилиты установки и очистки HttpOnly-cookie для stateful JWT-токенов по порталам."""
from __future__ import annotations

from rest_framework.request import Request
from rest_framework.response import Response

from src.authn.models import PortalScope

ACCESS_COOKIE_PATH = "/api/"
REFRESH_COOKIE_PATH = "/api/auth/"
ACCESS_COOKIE_MAX_AGE = 15 * 60
REFRESH_COOKIE_MAX_AGE = 14 * 24 * 60 * 60

_PORTAL_COOKIE_NAMES: dict[str, tuple[str, str]] = {
    PortalScope.CRM: ("ls_crm_access", "ls_crm_refresh"),
    PortalScope.CABINET: ("ls_cabinet_access", "ls_cabinet_refresh"),
    PortalScope.API: ("ls_api_access", "ls_api_refresh"),
}


def get_access_cookie_name(portal: str) -> str:
    """Возвращает имя HttpOnly-cookie для access-токена указанного портала.

    Args:
        portal (str): Идентификатор портала (`crm`, `cabinet` или `api`).

    Returns:
        str: Имя cookie для access-токена.
    """
    return _PORTAL_COOKIE_NAMES.get(portal, _PORTAL_COOKIE_NAMES[PortalScope.API])[0]


def get_refresh_cookie_name(portal: str) -> str:
    """Возвращает имя HttpOnly-cookie для refresh-токена указанного портала.

    Args:
        portal (str): Идентификатор портала (`crm`, `cabinet` или `api`).

    Returns:
        str: Имя cookie для refresh-токена.
    """
    return _PORTAL_COOKIE_NAMES.get(portal, _PORTAL_COOKIE_NAMES[PortalScope.API])[1]


def set_auth_cookies(
    response: Response,
    *,
    portal: str,
    access: str,
    refresh: str,
    request: Request | None = None,
) -> None:
    """Записывает access и refresh JWT-токены в HttpOnly-cookie для заданного портала.

    Args:
        response (Response): Исходящий DRF-ответ.
        portal (str): Идентификатор портала (`crm`, `cabinet` или `api`).
        access (str): Строка access-токена.
        refresh (str): Строка refresh-токена.
        request (Request | None): Входящий HTTP-запрос для определения флага `Secure`.
    """
    access_name = get_access_cookie_name(portal)
    refresh_name = get_refresh_cookie_name(portal)
    is_secure = bool(request.is_secure()) if request is not None else False

    response.set_cookie(
        access_name,
        access,
        max_age=ACCESS_COOKIE_MAX_AGE,
        path=ACCESS_COOKIE_PATH,
        httponly=True,
        samesite="Lax",
        secure=is_secure,
    )
    response.set_cookie(
        refresh_name,
        refresh,
        max_age=REFRESH_COOKIE_MAX_AGE,
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        samesite="Lax",
        secure=is_secure,
    )


def clear_auth_cookies(response: Response, *, portal: str) -> None:
    """Удаляет HttpOnly-cookie access и refresh-токенов указанного портала.

    Args:
        response (Response): Исходящий DRF-ответ.
        portal (str): Идентификатор портала (`crm`, `cabinet` или `api`).
    """
    access_name = get_access_cookie_name(portal)
    refresh_name = get_refresh_cookie_name(portal)
    response.delete_cookie(access_name, path=ACCESS_COOKIE_PATH, samesite="Lax")
    response.delete_cookie(refresh_name, path=REFRESH_COOKIE_PATH, samesite="Lax")
