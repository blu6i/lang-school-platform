"""Management-команда для создания нулевого пользователя (суперадминистратора)."""

from __future__ import annotations

import getpass
import os

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError, CommandParser
from django.db import transaction

from src.users.models import EmployeeProfile, EmployeeRole, User


class Command(BaseCommand):
    """Создаёт нулевого пользователя с правами суперадминистратора и руководителя CRM."""

    help = "Создаёт нулевого пользователя (Django superuser + EmployeeProfile с ролью admin)."

    def add_arguments(self, parser: CommandParser) -> None:
        """Регистрирует аргументы командной строки.

        Args:
            parser (CommandParser): Парсер аргументов Django management-команды.
        """
        parser.add_argument(
            "--email",
            type=str,
            default=os.getenv("SUPERADMIN_EMAIL", ""),
            help="Email для входа в CRM и Django Admin.",
        )
        parser.add_argument(
            "--password",
            type=str,
            default=os.getenv("SUPERADMIN_PASSWORD", ""),
            help="Пароль суперадминистратора (если не указан — запрашивается скрыто).",
        )
        parser.add_argument(
            "--first-name",
            type=str,
            default="Администратор",
            help="Имя пользователя.",
        )
        parser.add_argument(
            "--last-name",
            type=str,
            default="Системный",
            help="Фамилия пользователя.",
        )
        parser.add_argument(
            "--middle-name",
            type=str,
            default="",
            help="Отчество пользователя (необязательно).",
        )
        parser.add_argument(
            "--update-password",
            action="store_true",
            help="Обновить пароль и права, если пользователь с таким email уже существует.",
        )

    def handle(self, *args: object, **options: object) -> None:
        """Создаёт или обновляет нулевого пользователя в рамках транзакции.

        Args:
            *args (object): Позиционные аргументы.
            **options (object): Именованные параметры командной строки.
        """
        raw_email = str(options.get("email") or "").strip().lower()
        if not raw_email:
            raw_email = input("Email суперадминистратора: ").strip().lower()
        if not raw_email or "@" not in raw_email:
            raise CommandError("Укажите корректный email.")

        first_name = str(options.get("first_name") or "").strip() or "Администратор"
        last_name = str(options.get("last_name") or "").strip() or "Системный"
        middle_name = str(options.get("middle_name") or "").strip()
        update_password = bool(options.get("update_password"))

        raw_password = str(options.get("password") or "")
        if not raw_password:
            raw_password = getpass.getpass("Пароль: ")
            confirm = getpass.getpass("Повторите пароль: ")
            if raw_password != confirm:
                raise CommandError("Пароли не совпадают.")

        if not raw_password:
            raise CommandError("Пароль не может быть пустым.")

        try:
            validate_password(raw_password)
        except ValidationError as exc:
            raise CommandError("; ".join(exc.messages)) from exc

        with transaction.atomic():
            user = User.objects.select_for_update().filter(email__iexact=raw_email).first()
            if user is not None and not update_password:
                EmployeeProfile.objects.get_or_create(
                    user=user,
                    defaults={"role": EmployeeRole.ADMIN, "is_active": True},
                )
                self.stdout.write(
                    self.style.WARNING(
                        f"Пользователь {raw_email} уже существует. "
                        "Используйте --update-password для сброса пароля."
                    )
                )
                return

            if user is None:
                user = User(
                    email=raw_email,
                    username=raw_email,
                    first_name=first_name,
                    last_name=last_name,
                    middle_name=middle_name,
                )

            user.email = raw_email
            user.username = raw_email
            user.first_name = first_name
            user.last_name = last_name
            user.middle_name = middle_name
            user.is_active = True
            user.is_staff = True
            user.is_superuser = True
            user.set_password(raw_password)
            user.save()

            profile, created_profile = EmployeeProfile.objects.get_or_create(
                user=user,
                defaults={"role": EmployeeRole.ADMIN, "is_active": True},
            )
            if not created_profile and (
                profile.role != EmployeeRole.ADMIN or not profile.is_active
            ):
                profile.role = EmployeeRole.ADMIN
                profile.is_active = True
                profile.save(update_fields=["role", "is_active", "updated_at"])

        self.stdout.write(
            self.style.SUCCESS(
                f"Суперадминистратор {raw_email} (superuser + CRM admin) успешно создан/обновлён."
            )
        )
