"""Утилиты разбора HTTP query-параметров."""

from typing import Any


def parse_int_list(params: Any, key: str) -> list[int]:
    """Разбирает одиночный, повторяющийся или разделённый запятыми список целых ID.

    Args:
        params (Any): Словарь query-параметров DRF (QueryDict или Mapping).
        key (str): Имя параметра запроса.

    Returns:
        list[int]: Список распарсенных неотрицательных целых идентификаторов.
    """
    raw_values = params.getlist(key) if hasattr(params, "getlist") else []
    if not raw_values and (single := params.get(key)):
        raw_values = [single]
    result: list[int] = []
    for raw in raw_values:
        for part in str(raw).split(","):
            token = part.strip()
            if token.isdigit():
                result.append(int(token))
    return result
