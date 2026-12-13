"""Management-команда синхронизации статусов жизненного цикла учебных групп."""

from django.core.management.base import BaseCommand
from django.db import connection

from src.education.certificate_services import finalize_expired_journals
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
            choices=("all", "start", "complete", "finalize"),
            default="all",
            help="Режим: start (06:00), complete (после урока), finalize (ведомости 00:00) или all.",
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
        run_finalize = mode in ("all", "finalize")

        def _execute() -> tuple[dict[str, int], dict[str, int]]:
            """Выполняет синхронизацию статусов групп и финализацию ведомостей.

            Returns:
                Кортеж словарей со счётчиками переходов и финализации.
            """
            lifecycle_res = sync_study_group_lifecycles(
                transition_start=transition_start,
                transition_complete=transition_complete,
            )
            finalize_res = (
                finalize_expired_journals()
                if run_finalize
                else {"auto_filled_entries": 0, "issued_certificates": 0}
            )
            return lifecycle_res, finalize_res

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
                result, finalize_result = _execute()
            finally:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_unlock(%s)", [_ADVISORY_LOCK_ID])
        else:
            result, finalize_result = _execute()

        self.stdout.write(
            self.style.SUCCESS(
                f"Синхронизация завершена (mode={mode}): "
                f"переведено в обучение={result['started']}, завершено={result['completed']}, "
                f"уведомлений_согласий={result['consent_warnings']}, "
                f"заблокировано_учеников={result['blocked_members']}, "
                f"автозаполнено={finalize_result['auto_filled_entries']}, "
                f"выдано сертификатов={finalize_result['issued_certificates']}."
            )
        )
