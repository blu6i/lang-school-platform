"""Тесты генерации PNG и PDF файлов цифровых сертификатов через Pillow."""
from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import pytest
from PIL import Image

from src.education.certificate_generator import ensure_certificate_files
from src.education.models import Certificate, CertificateStatus
from src.users.models import ClientProfile, User


@pytest.mark.django_db
def test_ensure_certificate_files_generates_png_and_pdf_once(
    settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Проверяет однократную генерацию PNG и PDF сертификата и повторное использование кэша."""
    settings.MEDIA_ROOT = tmp_path

    user = User.objects.create(
        username="cert_student_1",
        email="cert1@example.com",
        first_name="Максим",
        last_name="Иванов",
        middle_name="Иванович",
    )
    client = ClientProfile.objects.create(user=user, case_number="CASE-CERT-1")
    cert = Certificate.objects.create(
        certificate_number="CERT-2026-0001",
        client=client,
        student_full_name="Иванов Максим Иванович",
        school_full_name="ООО «Языковая школа Прогресс»",
        school_short_name="Школа Прогресс",
        study_plan_name="General English A2 (Базовый курс)",
        language_name="Английский",
        level_code="A2",
        level_name="Elementary",
        group_code="ENG-MIDDLE-1",
        group_name="English Middle 1",
        director_full_name="Петров Пётр Петрович",
        final_grade=Decimal("4.80"),
        attendance_percent=Decimal("95.00"),
    )

    png_path, pdf_path = ensure_certificate_files(cert)
    assert png_path.exists()
    assert pdf_path.exists()
    assert pdf_path.read_bytes().startswith(b"%PDF")

    with Image.open(png_path) as img:
        assert img.size == (2480, 1754)

    # Повторный вызов не должен запускать рендер повторно.
    def _fail_if_called(_cert: Certificate) -> Image.Image:
        raise AssertionError("render_certificate_image не должен вызываться повторно")

    monkeypatch.setattr(
        "src.education.certificate_generator.render_certificate_image",
        _fail_if_called,
    )
    png_path_2, pdf_path_2 = ensure_certificate_files(cert)
    assert png_path_2 == png_path
    assert pdf_path_2 == pdf_path


@pytest.mark.django_db
def test_ensure_certificate_files_revoked_watermark(settings, tmp_path: Path) -> None:
    """Проверяет генерацию PNG/PDF с водяным знаком для аннулированного сертификата."""
    settings.MEDIA_ROOT = tmp_path

    user = User.objects.create(
        username="cert_student_2",
        email="cert2@example.com",
        first_name="Анна",
        last_name="Смирнова",
    )
    client = ClientProfile.objects.create(user=user, case_number="CASE-CERT-2")
    cert = Certificate.objects.create(
        certificate_number="CERT-2026-0002",
        client=client,
        student_full_name="Смирнова Анна",
        study_plan_name="General English A1",
        status=CertificateStatus.REVOKED,
        revoke_reason="Пересчёт по журналу",
    )

    png_path, pdf_path = ensure_certificate_files(cert)
    assert png_path.exists()
    assert pdf_path.exists()
    assert "_revoked.png" in png_path.name
