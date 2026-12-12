"""Генератор изображений (PNG) и PDF-версий цифровых сертификатов на базе Pillow."""
from __future__ import annotations

import textwrap
from pathlib import Path

import qrcode
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from src.education.models import Certificate, CertificateStatus

_ASSETS_DIR = Path(__file__).resolve().parent / "assets"
_FONTS_DIR = _ASSETS_DIR / "fonts"
_CERT_ASSETS_DIR = _ASSETS_DIR / "certificates"

_CANVAS_WIDTH = 2480
_CANVAS_HEIGHT = 1754


def _load_font(filename: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Загружает TrueType-шрифт из локальных ассетов или возвращает стандартный шрифт.

    Args:
        filename: Имя файла шрифта в директории ассетов.
        size: Размер шрифта в пикселях.

    Returns:
        Загруженный объект шрифта Pillow.
    """
    font_path = _FONTS_DIR / filename
    if font_path.exists():
        return ImageFont.truetype(str(font_path), size=size)
    return ImageFont.load_default()


def _draw_centered_wrapped_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    center_x: int,
    start_y: int,
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    fill: str,
    max_chars_per_line: int,
    line_spacing: int = 16,
) -> int:
    """Рисует многострочный текст по центру и возвращает координату Y после последней строки.

    Args:
        draw: Контекст рисования Pillow.
        text: Исходная строка для вывода.
        center_x: Горизонтальная координата центра.
        start_y: Начальная вертикальная координата.
        font: Шрифт Pillow.
        fill: Цвет текста в hex-формате.
        max_chars_per_line: Максимальная ширина строки в символах для переноса.
        line_spacing: Дополнительный межстрочный интервал в пикселях.

    Returns:
        Координата Y сразу после последней отрисованной строки.
    """
    lines = textwrap.wrap(text.strip(), width=max_chars_per_line) or [text.strip()]
    current_y = start_y
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font)
        line_w = bbox[2] - bbox[0]
        line_h = bbox[3] - bbox[1]
        draw.text((center_x - line_w / 2, current_y), line, font=font, fill=fill)
        current_y += line_h + line_spacing
    return current_y


def _draw_default_template(canvas: Image.Image, draw: ImageDraw.ImageDraw) -> None:
    """Отрисовывает базовый бланк сертификата A4 при отсутствии внешнего template.png.

    Args:
        canvas: Изображение-основа формата RGB/RGBA.
        draw: Контекст рисования Pillow.
    """
    w, h = canvas.size
    # Внешняя и внутренняя декоративные рамки в фирменных цветах школы.
    draw.rectangle((64, 64, w - 64, h - 64), outline="#2d5a4c", width=10)
    draw.rectangle((92, 92, w - 92, h - 92), outline="#c9a227", width=4)
    draw.rectangle((112, 112, w - 112, h - 112), outline="#d9d4c7", width=2)

    # Верхняя акцентная полоса под шапкой (не заходит на область QR-кода в правом верхнем углу).
    draw.rectangle((220, 310, 1980, 315), fill="#c9a227")


def _draw_default_stamp_and_signature(
    canvas: Image.Image,
    school_short_name: str,
) -> None:
    """Накладывает PNG-печать и подпись руководителя или рисует их программно.

    Args:
        canvas: Холст сертификата в режиме RGBA.
        school_short_name: Краткое название школы для печати по умолчанию.
    """
    stamp_file = _CERT_ASSETS_DIR / "stamp.png"
    signature_file = _CERT_ASSETS_DIR / "signature.png"

    if stamp_file.exists():
        stamp = Image.open(stamp_file).convert("RGBA").resize((260, 260))
        canvas.alpha_composite(stamp, dest=(1840, 1280))
    else:
        stamp_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        s_draw = ImageDraw.Draw(stamp_layer)
        cx, cy, r = 1970, 1410, 115
        s_draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(45, 90, 76, 175), width=6)
        s_draw.ellipse(
            (cx - r + 14, cy - r + 14, cx + r - 14, cy + r - 14),
            outline=(45, 90, 76, 140),
            width=2,
        )
        stamp_font = _load_font("arialbd.ttf", 22)
        label = (school_short_name or "ЯЗЫКОВАЯ ШКОЛА").upper()[:18]
        bbox = s_draw.textbbox((0, 0), label, font=stamp_font)
        s_draw.text(
            (cx - (bbox[2] - bbox[0]) / 2, cy - (bbox[3] - bbox[1]) / 2),
            label,
            font=stamp_font,
            fill=(45, 90, 76, 180),
        )
        canvas.alpha_composite(stamp_layer)

    if signature_file.exists():
        sig = Image.open(signature_file).convert("RGBA").resize((280, 110))
        canvas.alpha_composite(sig, dest=(1900, 1340))
    else:
        sig_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        g_draw = ImageDraw.Draw(sig_layer)
        points = [
            (1920, 1425),
            (1965, 1380),
            (1990, 1430),
            (2045, 1375),
            (2095, 1415),
            (2175, 1390),
        ]
        g_draw.line(points, fill=(26, 32, 44, 210), width=5, joint="curve")
        canvas.alpha_composite(sig_layer)


def _draw_revoked_watermark(canvas: Image.Image) -> None:
    """Наносит полупрозрачный водяной знак «АННУЛИРОВАН» для отозванных сертификатов.

    Args:
        canvas: Холст сертификата в режиме RGBA.
    """
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    o_draw = ImageDraw.Draw(overlay)
    watermark_font = _load_font("arialbd.ttf", 150)
    text = "АННУЛИРОВАН"
    bbox = o_draw.textbbox((0, 0), text, font=watermark_font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]

    txt_img = Image.new("RGBA", (tw + 80, th + 80), (0, 0, 0, 0))
    txt_draw = ImageDraw.Draw(txt_img)
    txt_draw.text((40, 40), text, font=watermark_font, fill=(197, 48, 48, 85))
    rotated = txt_img.rotate(24, expand=True)

    px = (canvas.width - rotated.width) // 2
    py = (canvas.height - rotated.height) // 2
    overlay.alpha_composite(rotated, dest=(px, py))
    canvas.alpha_composite(overlay)


def _draw_verification_qr(
    canvas: Image.Image,
    draw: ImageDraw.ImageDraw,
    verification_token: str,
) -> None:
    """Генерирует и размещает QR-код верификации сертификата на бланке.

    Args:
        canvas: Холст сертификата в режиме RGBA.
        draw: Контекст рисования Pillow.
        verification_token: Криптостойкий токен верификации из БД.
    """
    if not verification_token:
        return
    base_url = getattr(settings, "PUBLIC_SITE_URL", "http://localhost").rstrip("/")
    verify_url = f"{base_url}/verify/{verification_token}"

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(verify_url)
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="#1a202c", back_color="white").convert("RGBA")
    qr_size = 240
    qr_img = qr_img.resize((qr_size, qr_size), Image.Resampling.NEAREST)

    qr_x = 2060
    qr_y = 145
    canvas.alpha_composite(qr_img, dest=(qr_x, qr_y))

    caption_font = _load_font("arial.ttf", 22)
    caption = "Проверка подлинности"
    bbox = draw.textbbox((0, 0), caption, font=caption_font)
    caption_w = bbox[2] - bbox[0]
    draw.text(
        (qr_x + (qr_size - caption_w) / 2, qr_y + qr_size + 10),
        caption,
        font=caption_font,
        fill="#4a5568",
    )


def render_certificate_image(
    certificate: Certificate,
    *,
    include_stamp_and_signature: bool = True,
) -> Image.Image:
    """Рендерит изображение сертификата A4 на базе шаблона и данных снимка.

    Args:
        certificate: Экземпляр модели `Certificate`.
        include_stamp_and_signature: Накладывать ли печать и факсимиле подписи.

    Returns:
        Готовое изображение Pillow в режиме RGB.
    """
    template_file = _CERT_ASSETS_DIR / "template.png"
    if template_file.exists():
        canvas = Image.open(template_file).convert("RGBA").resize((_CANVAS_WIDTH, _CANVAS_HEIGHT))
        draw = ImageDraw.Draw(canvas)
    else:
        canvas = Image.new("RGBA", (_CANVAS_WIDTH, _CANVAS_HEIGHT), "#fbfaf6")
        draw = ImageDraw.Draw(canvas)
        _draw_default_template(canvas, draw)

    center_x = _CANVAS_WIDTH // 2

    font_school = _load_font("arialbd.ttf", 40)
    font_title = _load_font("arialbd.ttf", 112)
    font_subtitle = _load_font("arial.ttf", 42)
    font_body = _load_font("arial.ttf", 38)
    font_student = _load_font("arialbd.ttf", 72)
    font_course = _load_font("arialbd.ttf", 48)
    font_meta = _load_font("arial.ttf", 32)
    font_meta_bold = _load_font("arialbd.ttf", 34)

    school_title = (
        certificate.school_full_name
        or certificate.school_short_name
        or "Языковая школа"
    )
    _draw_centered_wrapped_text(
        draw,
        school_title,
        center_x,
        190,
        font_school,
        "#2d5a4c",
        max_chars_per_line=55,
    )

    _draw_centered_wrapped_text(
        draw,
        "СЕРТИФИКАТ",
        center_x,
        395,
        font_title,
        "#1a202c",
        max_chars_per_line=24,
    )
    _draw_centered_wrapped_text(
        draw,
        "об успешном окончании курса",
        center_x,
        535,
        font_subtitle,
        "#4a5568",
        max_chars_per_line=48,
    )

    _draw_centered_wrapped_text(
        draw,
        "Настоящим подтверждается, что",
        center_x,
        665,
        font_body,
        "#4a5568",
        max_chars_per_line=52,
    )

    next_y = _draw_centered_wrapped_text(
        draw,
        certificate.student_full_name,
        center_x,
        745,
        font_student,
        "#1a202c",
        max_chars_per_line=32,
    )

    draw.rectangle((620, next_y + 10, _CANVAS_WIDTH - 620, next_y + 14), fill="#2d5a4c")

    after_course_y = _draw_centered_wrapped_text(
        draw,
        "успешно завершил(а) обучение по программе",
        center_x,
        next_y + 52,
        font_body,
        "#4a5568",
        max_chars_per_line=54,
    )
    after_course_y = _draw_centered_wrapped_text(
        draw,
        certificate.study_plan_name,
        center_x,
        after_course_y + 12,
        font_course,
        "#2d5a4c",
        max_chars_per_line=48,
    )

    detail_parts = [
        f"Язык: {certificate.language_name}" if certificate.language_name else "",
        f"Уровень: {certificate.level_name}" if certificate.level_name else "",
    ]
    detail_line = " · ".join(part for part in detail_parts if part)
    if detail_line:
        after_course_y = _draw_centered_wrapped_text(
            draw,
            detail_line,
            center_x,
            after_course_y + 10,
            font_meta,
            "#4a5568",
            max_chars_per_line=56,
        )

    if certificate.final_grade is not None:
        _draw_centered_wrapped_text(
            draw,
            f"Итоговый результат: {certificate.final_grade}",
            center_x,
            after_course_y + 12,
            font_meta,
            "#4a5568",
            max_chars_per_line=48,
        )

    issued_date_str = timezone.localtime(certificate.issued_at).strftime("%d.%m.%Y")
    draw.text(
        (220, 1380),
        f"Регистрационный номер: {certificate.certificate_number}",
        font=font_meta_bold,
        fill="#1a202c",
    )
    draw.text(
        (220, 1440),
        f"Дата выдачи: {issued_date_str}",
        font=font_meta,
        fill="#4a5568",
    )

    _draw_verification_qr(canvas, draw, certificate.verification_token)

    director_name = certificate.director_full_name or "Руководитель школы"
    draw.text((1280, 1380), "Руководитель школы", font=font_meta, fill="#4a5568")
    draw.text((1280, 1435), director_name, font=font_meta_bold, fill="#1a202c")

    if include_stamp_and_signature:
        _draw_default_stamp_and_signature(canvas, certificate.school_short_name)
    else:
        draw.line((1840, 1475, 2200, 1475), fill="#4a5568", width=3)

    if certificate.status == CertificateStatus.REVOKED:
        _draw_revoked_watermark(canvas)

    return canvas.convert("RGB")


def ensure_certificate_files(
    certificate: Certificate,
    *,
    include_stamp_and_signature: bool = True,
) -> tuple[Path, Path]:
    """Гарантирует наличие PNG и PDF файлов сертификата на диске (генерация один раз).

    Использует блокировку строки в БД, чтобы параллельные запросы не запускали
    повторную генерацию одного и того же документа.

    Args:
        certificate: Экземпляр модели `Certificate`.
        include_stamp_and_signature: Генерировать ли вариант с печатью и подписью.

    Returns:
        Кортеж из абсолютных путей `(png_path, pdf_path)`.
    """
    media_root = Path(settings.MEDIA_ROOT)
    if include_stamp_and_signature and certificate.png_path and certificate.pdf_path:
        png_abs = media_root / certificate.png_path
        pdf_abs = media_root / certificate.pdf_path
        if png_abs.exists() and pdf_abs.exists():
            return png_abs, pdf_abs

    if not include_stamp_and_signature:
        rel_dir = Path("certificates")
        suffix = "revoked_unsigned" if certificate.status == CertificateStatus.REVOKED else "unsigned"
        base_name = f"{certificate.certificate_number}_{suffix}"
        png_abs = media_root / rel_dir / f"{base_name}.png"
        pdf_abs = media_root / rel_dir / f"{base_name}.pdf"
        if png_abs.exists() and pdf_abs.exists():
            return png_abs, pdf_abs

        with transaction.atomic():
            locked_cert = Certificate.objects.select_for_update().get(pk=certificate.pk)
            if png_abs.exists() and pdf_abs.exists():
                return png_abs, pdf_abs
            png_abs.parent.mkdir(parents=True, exist_ok=True)
            image = render_certificate_image(locked_cert, include_stamp_and_signature=False)
            image.save(png_abs, format="PNG", optimize=True)
            image.save(pdf_abs, format="PDF", resolution=210.0)
            return png_abs, pdf_abs

    with transaction.atomic():
        locked_cert = Certificate.objects.select_for_update().get(pk=certificate.pk)
        if locked_cert.png_path and locked_cert.pdf_path:
            png_abs = media_root / locked_cert.png_path
            pdf_abs = media_root / locked_cert.pdf_path
            if png_abs.exists() and pdf_abs.exists():
                return png_abs, pdf_abs

        rel_dir = Path("certificates")
        target_dir = media_root / rel_dir
        target_dir.mkdir(parents=True, exist_ok=True)

        suffix = "revoked" if locked_cert.status == CertificateStatus.REVOKED else "issued"
        base_name = f"{locked_cert.certificate_number}_{suffix}"
        rel_png = (rel_dir / f"{base_name}.png").as_posix()
        rel_pdf = (rel_dir / f"{base_name}.pdf").as_posix()

        png_abs = media_root / rel_png
        pdf_abs = media_root / rel_pdf

        image = render_certificate_image(locked_cert)
        image.save(png_abs, format="PNG", optimize=True)
        image.save(pdf_abs, format="PDF", resolution=210.0)

        locked_cert.png_path = rel_png
        locked_cert.pdf_path = rel_pdf
        locked_cert.save(update_fields=["png_path", "pdf_path", "updated_at"])

        certificate.png_path = rel_png
        certificate.pdf_path = rel_pdf
        return png_abs, pdf_abs
