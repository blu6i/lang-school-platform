"""Удаляет неиспользуемое поле username из модели User."""

from django.db import migrations


class Migration(migrations.Migration):
    """Удаляет колонку username из таблицы persons (вход только по email/телефону)."""

    dependencies = [
        ("users", "0014_seed_default_legal_documents"),
    ]

    operations = [
        migrations.RemoveField(
            model_name="user",
            name="username",
        ),
    ]
