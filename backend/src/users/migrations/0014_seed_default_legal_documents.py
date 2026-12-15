"""Data-миграция для создания базовых версий юридических документов и согласий."""

import hashlib
from datetime import UTC, datetime

from django.db import migrations

DEFAULT_LEGAL_DOCS = [
    (
        "education",
        "1.0",
        "Договор об оказании образовательных услуг",
        "Условия оказания образовательных услуг языковой школы.",
    ),
    (
        "pdn",
        "1.0",
        "Согласие на обработку персональных данных (152-ФЗ)",
        "Согласие клиента/представителя на обработку персональных данных в соответствии с 152-ФЗ.",
    ),
    (
        "marketing",
        "1.0",
        "Согласие на получение информационных и рекламных рассылок",
        "Согласие на получение информационных уведомлений и рекламных материалов школы.",
    ),
    (
        "certificate_publication",
        "1.0",
        "Согласие на публикацию ФИО в реестре сертификатов",
        "Согласие на отображение ФИО владельца сертификата при публичной проверке по QR-коду.",
    ),
    (
        "guest_pdn",
        "1.0",
        "Политика конфиденциальности и согласие на обработку ПДн (заявка)",
        "Согласие посетителя сайта на обработку персональных данных при подаче заявки на обучение.",
    ),
    (
        "guest_marketing",
        "1.0",
        "Согласие на информационные рассылки (заявка)",
        "Согласие посетителя сайта на получение информационных сообщений об открытии групп и акциях.",
    ),
]


def seed_default_legal_documents(apps, schema_editor) -> None:
    """Создаёт активные версии 1.0 юридических документов, если они ещё не созданы."""
    LegalDocumentVersion = apps.get_model("users", "LegalDocumentVersion")
    effective_from = datetime(2026, 1, 1, 0, 0, tzinfo=UTC)

    for doc_type, version, title, content in DEFAULT_LEGAL_DOCS:
        content_hash = hashlib.sha256(content.encode("utf-8")).hexdigest()
        LegalDocumentVersion.objects.get_or_create(
            doc_type=doc_type,
            version=version,
            defaults={
                "title": title,
                "content": content,
                "content_hash": content_hash,
                "effective_from": effective_from,
                "is_active": True,
            },
        )


def unseed_default_legal_documents(apps, schema_editor) -> None:
    """Обратная операция миграции (оставляет документы нетронутыми во избежание PROTECT)."""
    return None


class Migration(migrations.Migration):
    """Инициализирует базовые версии документов для публичной формы и CRM."""

    dependencies = [
        ("users", "0013_remove_employeeprofile_fire_date_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_default_legal_documents, unseed_default_legal_documents),
    ]
