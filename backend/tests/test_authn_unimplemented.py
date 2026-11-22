"""Заготовки тестов для ещё не реализованных сценариев регистрации, 2FA, OAuth и сброса."""
import pytest
from rest_framework.test import APIClient


@pytest.mark.skip(reason="Эндпоинт регистрации (/api/auth/register) пока не реализован.")
def test_registration_valid_and_optional_fields(api_client: APIClient) -> None:
    """Регистрация с обязательными и необязательными полями."""


@pytest.mark.skip(reason="Подтверждение регистрации по email/SMS пока не реализовано.")
def test_registration_email_or_sms_confirmation(api_client: APIClient) -> None:
    """Подтверждение аккаунта по ссылке/коду и последующий вход."""


@pytest.mark.skip(reason="Регистрация через внешний OAuth-провайдер вне скоупа MVP.")
def test_registration_oauth_provider(api_client: APIClient) -> None:
    """Регистрация через внешний OAuth-провайдер."""


@pytest.mark.skip(reason="Эндпоинт регистрации (/api/auth/register) пока не реализован.")
def test_registration_validation_and_duplicates(api_client: APIClient) -> None:
    """Проверка пустых полей, некорректного email/телефона, пароля и дубликатов."""


@pytest.mark.skip(reason="Двухфакторная аутентификация (2FA) вне скоупа текущей задачи.")
def test_login_2fa_flow(api_client: APIClient) -> None:
    """Прохождение двухфакторной аутентификации (2FA)."""


@pytest.mark.skip(reason="Чекбокс 'Запомнить меня' и навигация 'Назад' относятся к UI-уровню.")
def test_login_remember_me_and_browser_back_button(api_client: APIClient) -> None:
    """Проверка 'Запомнить меня' и поведения кнопки 'Назад' после Logout."""


@pytest.mark.skip(reason="Эндпоинт инициации сброса (/api/auth/password/reset) пока не реализован.")
def test_password_reset_request_existing_and_missing_email(api_client: APIClient) -> None:
    """Запрос сброса пароля без раскрытия факта наличия аккаунта."""
