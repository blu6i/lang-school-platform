#!/usr/bin/env python
"""Предоставляет утилиту командной строки Django."""
import os
import sys


def main() -> None:
    """Запускает административные задачи."""
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "src.config.settings")
    from django.core.management import execute_from_command_line

    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
