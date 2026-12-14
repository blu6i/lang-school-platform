"""Management-команда для батчевой очистки истёкших отозванных токенов."""
from django.core.management.base import BaseCommand

from src.authn.services import cleanup_expired
from src.users.pdn_revocation_services import purge_expired_anonymized_clients


class Command(BaseCommand):
    """Удаляет истёкшие записи RevokedToken и OutstandingToken батчами."""

    help = "Удаляет истёкшие записи из auth_revoked_tokens и OutstandingToken батчами."

    def add_arguments(self, parser) -> None:
        """
        Регистрирует аргументы командной строки для команды очистки.

        Args:
            parser (CommandParser): Парсер аргументов Django management-команды.
        """
        parser.add_argument(
            "--batch-size",
            type=int,
            default=1000,
            help="Количество записей для удаления за один батч (по умолчанию: 1000).",
        )

    def handle(self, *args: object, **options: object) -> None:
        """
        Запускает батчевое удаление истёкших токенов и выводит статистику.

        Args:
            *args (object): Позиционные аргументы команды.
            **options (object): Именованные параметры команды, включая `batch_size`.
        """
        batch_size = int(options["batch_size"])
        revoked_count, outstanding_count = cleanup_expired(batch_size=batch_size)
        purged_profiles = purge_expired_anonymized_clients()
        self.stdout.write(
            self.style.SUCCESS(
                f"Deleted {revoked_count} expired RevokedToken rows, "
                f"{outstanding_count} expired OutstandingToken rows, and "
                f"purged {purged_profiles} expired anonymized client profiles."
            )
        )
