from django.conf import settings
from django.http import HttpRequest, JsonResponse


def health_check(request: HttpRequest) -> JsonResponse:
    """
    Проверяет работоспособность приложения для оркестратора и прокси.

    Args:
        request (HttpRequest): Входящий HTTP-запрос проверки состояния.

    Returns:
        JsonResponse: Ответ с статусом приложения и активным окружением.
    """
    return JsonResponse({"status": "ok", "env": settings.APP_ENV})
