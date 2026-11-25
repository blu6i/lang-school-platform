"""Общие валидаторы для сериализаторов и моделей платформы."""
import re

from rest_framework import serializers

PHONE_MASK_RE = re.compile(r"^(?:\+7|8)\d{10}$")


def validate_russian_phone(value: str | None) -> str | None:
    """
    Проверяет строгое соответствие номера телефона маске `+7DDDDDDDDDD` или `8DDDDDDDDDD`.

    Пустые значения (`None` или `""`) пропускаются, чтобы опциональные поля
    могли оставаться незаполненными.

    Args:
        value (str | None): Входное значение номера телефона.

    Returns:
        str | None: Исходное валидное значение.

    Raises:
        serializers.ValidationError: Если номер содержит недопустимые символы или длину.
    """
    if value is None or value == "":
        return value
    if not PHONE_MASK_RE.fullmatch(value):
        raise serializers.ValidationError(
            "Номер телефона должен соответствовать маске +7XXXXXXXXXX или 8XXXXXXXXXX."
        )
    return value
