"""Тесты для утилит разбора query-параметров `src.core.query_params`."""

from django.http import QueryDict

from src.core.query_params import parse_int_list


def test_parse_int_list_handles_repeated_and_comma_separated_values() -> None:
    """Проверяет разбор повторяющихся и разделённых запятыми параметров."""
    params = QueryDict("language=1, 2&language=3&language=0")
    assert parse_int_list(params, "language") == [1, 2, 3, 0]


def test_parse_int_list_ignores_invalid_tokens_and_negative_values() -> None:
    """Проверяет игнорирование нечисловых токенов и отрицательных значений."""
    params = QueryDict("level=abc,-5, , 12,3.5,7")
    assert parse_int_list(params, "level") == [12, 7]


def test_parse_int_list_supports_plain_mapping_fallback() -> None:
    """Проверяет fallback на `.get()` при передаче обычного словаря."""
    assert parse_int_list({"age_category": "4,5"}, "age_category") == [4, 5]
    assert parse_int_list({}, "age_category") == []
