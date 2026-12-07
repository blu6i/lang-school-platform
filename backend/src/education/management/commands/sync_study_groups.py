"""Management-команда синхронизации статусов жизненного цикла учебных групп."""

from django.core.management.base import BaseCommand
from django.db import connection

from src.education.group_services import sync_study_group_lifecycles

# Уникальный ключ advisory-блокировки PostgreSQL для предотвращения наложения запусков
_ADVISORY_LOCK_ID = 742091


class Command(BaseCommand):
    """Переводит учебные группы по этапам жизненного цикла согласно расписанию."""

    help = "Синхронизирует статусы учебных групп (open_set -> active -> completed)."

    def add_arguments(self, parser) -> None:
        """
        Регистрирует аргументы командной строки для выбора режима синхронизации.

        Args:
            parser: Парсер аргументов `argparse`.
        """
        parser.add_argument(
            "--mode",
            choices=("all", "start", "complete"),
            default="all",
            help="Режим: start (в 06:00), complete (после последнего урока) или all.",
        )

    def handle(self, *args, **options) -> None:
        """
        Выполняет синхронизацию статусов под advisory-блокировкой PostgreSQL.

        Args:
            *args: Позиционные аргументы.
            **options: Параметры команды, включая `mode`.
        """
        mode: str = options["mode"]
        transition_start = mode in ("all", "start")
        transition_complete = mode in ("all", "complete")

        if connection.vendor == "postgresql":
            with connection.cursor() as cursor:
                cursor.execute("SELECT pg_try_advisory_lock(%s)", [_ADVISORY_LOCK_ID])
                acquired = bool(cursor.fetchone()[0])
            if not acquired:
                self.stdout.write(
                    self.style.WARNING("Синхронизация групп уже выполняется другим процессом.")
                )
                return
            try:
                result = sync_study_group_lifecycles(
                    transition_start=transition_start,
                    transition_complete=transition_complete,
                )
            finally:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_unlock(%s)", [_ADVISORY_LOCK_ID])
        else:
            result = sync_study_group_lifecycles(
                transition_start=transition_start,
                transition_complete=transition_complete,
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Синхронизация завершена (mode={mode}): "
                f"переведено в обучение={result['started']}, завершено={result['completed']}."
            )
        )
