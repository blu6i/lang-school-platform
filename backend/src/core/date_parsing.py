"""Утилиты безопасного разбора календарных дат в формате ISO."""

from datetime import date


def parse_iso_date(raw: str | None) -> date | None:
    """Безопасно парсит календарную дату в формате ISO `YYYY-MM-DD`.

    Args:
        raw (str | None): Сырая строка даты.

    Returns:
        date | None: Распознанная дата или `None`, если строка пустая или невалидная.
    """
    if not raw or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip())
    except ValueError:
        return None
