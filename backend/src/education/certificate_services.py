"""Сервисы расчёта успеваемости, закрытия ведомостей в 00:00 и выпуска сертификатов."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from src.dictionaries.models import SchoolInfo
from src.education.certificate_generator import ensure_certificate_files
from src.education.models import (
    AttendanceStatus,
    Certificate,
    CertificateStatus,
    CheckpointGrade,
    ElectronicJournal,
    GradeAuditAction,
    GradeSpecialSymbol,
    GroupLessonCheckpoint,
    GroupLessonHomework,
    GroupMember,
    HomeworkGrade,
    LessonGrade,
    LessonGradeChangeAudit,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole

MIN_ATTENDANCE_PERCENT = Decimal("70.00")
MIN_FINAL_GRADE = Decimal("3.00")


@dataclass(frozen=True)
class CertificateEligibilityResult:
    """Результат проверки права ученика на получение сертификата по группе."""

    is_eligible: bool
    final_grade: Decimal | None
    attendance_percent: Decimal | None
    reason: str


def get_schedule_journal_deadline(schedule: Schedule) -> datetime:
    """Возвращает дедлайн заполнения журнала по занятию (00:00 следующего дня).

    Args:
        schedule: Занятие в расписании.

    Returns:
        Локализованная дата и время `00:00` следующего дня после занятия.
    """
    tz = timezone.get_current_timezone()
    local_date = timezone.localtime(schedule.scheduled_start_at, tz).date()
    return timezone.make_aware(datetime.combine(local_date + timedelta(days=1), time.min), tz)


def is_journal_deadline_passed(schedule: Schedule, now: datetime | None = None) -> bool:
    """Проверяет, наступил ли дедлайн `00:00` следующего дня для занятия.

    Args:
        schedule: Занятие в расписании.
        now: Опорное время проверки (по умолчанию `timezone.now()`).

    Returns:
        True, если время заполнения для преподавателя уже истекло.
    """
    current_now = now or timezone.now()
    return current_now >= get_schedule_journal_deadline(schedule)


def _format_person_full_name(
    last_name: str,
    first_name: str,
    middle_name: str,
) -> str:
    """Собирает ФИО из непустых частей.

    Args:
        last_name: Фамилия.
        first_name: Имя.
        middle_name: Отчество.

    Returns:
        Строка ФИО.
    """
    return " ".join(part.strip() for part in (last_name, first_name, middle_name) if part.strip())


def _generate_certificate_number(issued_at: datetime) -> str:
    """Генерирует уникальный регистрационный номер сертификата вида `CERT-YYYY-NNNN`.

    Args:
        issued_at: Дата и время выдачи сертификата.

    Returns:
        Уникальный номер сертификата.
    """
    year = timezone.localtime(issued_at).year
    prefix = f"CERT-{year}-"
    last_num = (
        Certificate.objects.filter(certificate_number__startswith=prefix)
        .order_by("-certificate_number")
        .values_list("certificate_number", flat=True)
        .first()
    )
    seq = 1
    if last_num:
        tail = last_num.removeprefix(prefix)
        if tail.isdigit():
            seq = int(tail) + 1
    return f"{prefix}{seq:04d}"


def evaluate_client_certificate_eligibility(
    group: StudyGroup,
    client: ClientProfile,
) -> CertificateEligibilityResult:
    """Оценивает успеваемость и посещаемость ученика для выпуска сертификата.

    Args:
        group: Завершённая учебная группа.
        client: Профиль ученика.

    Returns:
        Итоговый результат проверки допуска и расчётные показатели.
    """
    schedules = list(
        Schedule.objects.filter(group=group)
        .exclude(status=ScheduleStatus.CANCELED)
        .select_related("group_lesson")
    )
    total_lessons = len(schedules)
    if total_lessons == 0:
        return CertificateEligibilityResult(
            is_eligible=False,
            final_grade=None,
            attendance_percent=None,
            reason="В группе нет проведённых занятий.",
        )

    schedule_ids = [s.id for s in schedules]
    journals = list(
        ElectronicJournal.objects.filter(schedule_id__in=schedule_ids, client=client)
        .select_related("lesson_grade")
        .prefetch_related("checkpoint_grades__group_checkpoint")
    )
    present_count = sum(1 for j in journals if j.attendance_status == AttendanceStatus.PRESENT)
    attendance_percent = (Decimal(present_count) * Decimal(100) / Decimal(total_lessons)).quantize(
        Decimal("0.01")
    )

    lesson_scores: list[int] = []
    checkpoint_grades_by_id: dict[int, CheckpointGrade] = {}
    for journal in journals:
        lesson_grade = getattr(journal, "lesson_grade", None)
        if lesson_grade is not None and lesson_grade.grade_value is not None:
            lesson_scores.append(lesson_grade.grade_value)
        for cp_grade in journal.checkpoint_grades.all():
            checkpoint_grades_by_id[cp_grade.group_checkpoint_id] = cp_grade

    checkpoints = list(
        GroupLessonCheckpoint.objects.filter(group_lesson__group=group)
    )
    for cp in checkpoints:
        cp_grade = checkpoint_grades_by_id.get(cp.id)
        if cp_grade is None or cp_grade.score is None:
            return CertificateEligibilityResult(
                is_eligible=False,
                final_grade=None,
                attendance_percent=attendance_percent,
                reason="Не сданы все обязательные контрольные точки.",
            )
        if cp.threshold_type == "percent":
            pct = Decimal(cp_grade.score) * Decimal(20)
            passed = pct >= Decimal(cp.pass_threshold)
        else:
            passed = cp_grade.score >= cp.pass_threshold
        if not passed:
            return CertificateEligibilityResult(
                is_eligible=False,
                final_grade=None,
                attendance_percent=attendance_percent,
                reason="Контрольная точка ниже проходного порога.",
            )

    all_scores = list(lesson_scores) + [
        g.score for g in checkpoint_grades_by_id.values() if g.score is not None
    ]
    final_grade: Decimal | None = None
    if all_scores:
        final_grade = (Decimal(sum(all_scores)) / Decimal(len(all_scores))).quantize(Decimal("0.01"))

    if attendance_percent < MIN_ATTENDANCE_PERCENT:
        return CertificateEligibilityResult(
            is_eligible=False,
            final_grade=final_grade,
            attendance_percent=attendance_percent,
            reason="Посещаемость ниже требуемого порога.",
        )

    if final_grade is not None and final_grade < MIN_FINAL_GRADE:
        return CertificateEligibilityResult(
            is_eligible=False,
            final_grade=final_grade,
            attendance_percent=attendance_percent,
            reason="Средний балл ниже проходного порога.",
        )

    return CertificateEligibilityResult(
        is_eligible=True,
        final_grade=final_grade,
        attendance_percent=attendance_percent,
        reason="Все требования выполнены.",
    )


@transaction.atomic
def sync_client_certificate_for_group(
    *,
    group: StudyGroup,
    client: ClientProfile,
    actor_employee: EmployeeProfile | None = None,
    revoke_reason: str = "Пересчёт по журналу",
    generate_files: bool = True,
) -> Certificate | None:
    """Синхронизирует сертификат ученика по актуальным данным журнала группы.

    Если ученик прошёл порог — выпускает сертификат (или перевыпускает при изменении
    итоговых данных, аннулируя предыдущий). Если перестал проходить — аннулирует активный.

    Args:
        group: Учебная группа.
        client: Профиль ученика.
        actor_employee: Сотрудник, инициировавший пересчёт (если применимо).
        revoke_reason: Причина отзыва при перевыпуске/аннулировании.
        generate_files: Генерировать ли сразу PNG и PDF на диске.

    Returns:
        Активный `Certificate` или `None`, если сертификат не положен.
    """
    existing = (
        Certificate.objects.select_for_update()
        .filter(client=client, group=group, status=CertificateStatus.ISSUED)
        .first()
    )
    eligibility = evaluate_client_certificate_eligibility(group, client)
    now = timezone.now()

    if not eligibility.is_eligible:
        if existing is not None:
            existing.status = CertificateStatus.REVOKED
            existing.revoked_at = now
            existing.revoked_by = actor_employee
            existing.revoke_reason = revoke_reason
            existing.save(
                update_fields=["status", "revoked_at", "revoked_by", "revoke_reason", "updated_at"]
            )
        return None

    if existing is not None:
        same_grade = existing.final_grade == eligibility.final_grade
        same_att = existing.attendance_percent == eligibility.attendance_percent
        if same_grade and same_att:
            if generate_files:
                ensure_certificate_files(existing)
            return existing

    school_info = SchoolInfo.objects.order_by("id").first()
    director = (
        EmployeeProfile.objects.select_related("user")
        .filter(role=EmployeeRole.ADMIN, is_active=True)
        .order_by("id")
        .first()
    )

    student_name = _format_person_full_name(
        client.user.last_name,
        client.user.first_name,
        client.user.middle_name,
    )
    director_name = (
        _format_person_full_name(
            director.user.last_name,
            director.user.first_name,
            director.user.middle_name,
        )
        if director is not None
        else ""
    )

    if existing is not None:
        existing.status = CertificateStatus.REVOKED
        existing.revoked_at = now
        existing.revoked_by = actor_employee
        existing.revoke_reason = revoke_reason
        existing.save(
            update_fields=[
                "status",
                "revoked_at",
                "revoked_by",
                "revoke_reason",
                "updated_at",
            ]
        )

    new_cert = Certificate.objects.create(
        certificate_number=_generate_certificate_number(now),
        client=client,
        group=group,
        study_plan=group.study_plan,
        language=group.language,
        level=group.level,
        issued_by=director,
        student_full_name=student_name or client.case_number,
        school_full_name=school_info.full_name if school_info else "",
        school_short_name=school_info.short_name if school_info else "",
        study_plan_name=group.study_plan.name if group.study_plan else group.name,
        language_name=group.language.name if group.language else "",
        level_code=group.level.code if group.level else "",
        level_name=group.level.name if group.level else "",
        group_code=group.code or "",
        group_name=group.name,
        director_full_name=director_name,
        final_grade=eligibility.final_grade,
        attendance_percent=eligibility.attendance_percent,
        status=CertificateStatus.ISSUED,
        issued_at=now,
    )

    if existing is not None:
        existing.superseded_by = new_cert
        existing.save(update_fields=["superseded_by", "updated_at"])

    if generate_files:
        ensure_certificate_files(new_cert)
    return new_cert


@transaction.atomic
def reissue_certificate(
    *,
    certificate: Certificate,
    reason: str,
    actor_employee: EmployeeProfile | None = None,
    generate_files: bool = True,
) -> Certificate:
    """Перевыпускает действительный сертификат с актуальными данными клиента и школы.

    Старый сертификат переводится в статус `revoked` со ссылкой `superseded_by`,
    а новый создаётся с обновлёнными ФИО, программой, реквизитами школы и токеном QR.

    Args:
        certificate: Перевыпускаемый сертификат в статусе `issued`.
        reason: Причина перевыпуска (например, исправление опечатки или смена ФИО).
        actor_employee: Руководитель, оформивший перевыпуск.
        generate_files: Генерировать ли сразу PNG и PDF нового сертификата.

    Returns:
        Новый действительный экземпляр `Certificate`.

    Raises:
        ValueError: Если переданный сертификат уже аннулирован.
    """
    locked_old = Certificate.objects.select_for_update(of=("self",)).select_related(
        "client__user",
        "group",
        "study_plan",
        "language",
        "level",
    ).get(pk=certificate.pk)

    if locked_old.status == CertificateStatus.REVOKED:
        raise ValueError("Нельзя перевыпустить уже аннулированный сертификат.")

    now = timezone.now()
    locked_old.status = CertificateStatus.REVOKED
    locked_old.revoked_at = now
    locked_old.revoked_by = actor_employee
    locked_old.revoke_reason = reason.strip()
    locked_old.png_path = ""
    locked_old.pdf_path = ""
    locked_old.save(
        update_fields=[
            "status",
            "revoked_at",
            "revoked_by",
            "revoke_reason",
            "png_path",
            "pdf_path",
            "updated_at",
        ]
    )

    school_info = SchoolInfo.objects.order_by("id").first()
    director = (
        EmployeeProfile.objects.select_related("user")
        .filter(role=EmployeeRole.ADMIN, is_active=True)
        .order_by("id")
        .first()
    )
    client = locked_old.client
    student_name = _format_person_full_name(
        client.user.last_name,
        client.user.first_name,
        client.user.middle_name,
    )
    director_name = (
        _format_person_full_name(
            director.user.last_name,
            director.user.first_name,
            director.user.middle_name,
        )
        if director is not None
        else locked_old.director_full_name
    )

    group = locked_old.group
    study_plan = locked_old.study_plan or (group.study_plan if group else None)
    language = locked_old.language or (group.language if group else None)
    level = locked_old.level or (group.level if group else None)

    new_cert = Certificate.objects.create(
        certificate_number=_generate_certificate_number(now),
        client=client,
        group=group,
        study_plan=study_plan,
        language=language,
        level=level,
        issued_by=director or locked_old.issued_by,
        student_full_name=student_name or locked_old.student_full_name,
        school_full_name=school_info.full_name if school_info else locked_old.school_full_name,
        school_short_name=school_info.short_name if school_info else locked_old.school_short_name,
        study_plan_name=study_plan.name if study_plan else locked_old.study_plan_name,
        language_name=language.name if language else locked_old.language_name,
        level_code=level.code if level else locked_old.level_code,
        level_name=level.name if level else locked_old.level_name,
        group_code=(group.code or "") if group else locked_old.group_code,
        group_name=group.name if group else locked_old.group_name,
        director_full_name=director_name,
        final_grade=locked_old.final_grade,
        attendance_percent=locked_old.attendance_percent,
        status=CertificateStatus.ISSUED,
        issued_at=now,
    )

    locked_old.superseded_by = new_cert
    locked_old.save(update_fields=["superseded_by", "updated_at"])

    if generate_files:
        ensure_certificate_files(new_cert)
    return new_cert


@transaction.atomic
def finalize_expired_journals(
    now: datetime | None = None,
    *,
    generate_files: bool = True,
) -> dict[str, int]:
    """Закрывает ведомости после 00:00 следующего дня и выпускает сертификаты.

    Для каждого занятия с истёкшим дедлайном `00:00` незаполненные ячейки посещаемости,
    оценок за урок, ДЗ и контрольных точек автоматически закрываются как неявка/неуд.
    После прохождения дедлайна крайнего занятия завершённой группы запускается
    автовыпуск сертификатов.

    Args:
        now: Опорное время проверки (по умолчанию `timezone.now()`).
        generate_files: Генерировать ли сразу PNG/PDF файлы выпущенных сертификатов.

    Returns:
        Счётчики обработанных записей (`auto_filled_entries`, `issued_certificates`).
    """
    current_now = now or timezone.now()
    auto_filled = 0
    issued_certs = 0

    schedules = (
        Schedule.objects.select_related("group", "group_lesson")
        .filter(
            group__lifecycle_status__in=(
                StudyGroupLifecycleStatus.ACTIVE,
                StudyGroupLifecycleStatus.COMPLETED,
            ),
            scheduled_end_at__lte=current_now,
        )
        .exclude(status=ScheduleStatus.CANCELED)
    )

    for schedule in schedules:
        if not is_journal_deadline_passed(schedule, now=current_now):
            continue

        members = GroupMember.objects.filter(group=schedule.group, is_active=True).select_related(
            "client"
        )
        homeworks = (
            list(GroupLessonHomework.objects.filter(group_lesson=schedule.group_lesson))
            if schedule.group_lesson_id
            else []
        )
        checkpoints = (
            list(GroupLessonCheckpoint.objects.filter(group_lesson=schedule.group_lesson))
            if schedule.group_lesson_id
            else []
        )

        for member in members:
            journal, created = ElectronicJournal.objects.get_or_create(
                schedule=schedule,
                client=member.client,
                defaults={
                    "attendance_status": AttendanceStatus.ABSENT_UNEXCUSED,
                    "is_auto_absence": True,
                },
            )
            has_lesson_grade = LessonGrade.objects.filter(electronic_journal=journal).exists()
            if not has_lesson_grade:
                if created:
                    created_grade = LessonGrade.objects.create(
                        electronic_journal=journal,
                        special_symbol=GradeSpecialSymbol.N,
                        description="Автозаполнение после дедлайна 00:00",
                    )
                    new_val = GradeSpecialSymbol.N
                else:
                    created_grade = LessonGrade.objects.create(
                        electronic_journal=journal,
                        grade_value=2,
                        description="Автозаполнение (неуд) после дедлайна 00:00",
                    )
                    new_val = "2"
                LessonGradeChangeAudit.objects.create(
                    electronic_journal=journal,
                    lesson_grade=created_grade,
                    action_type=GradeAuditAction.CREATED,
                    previous_value="",
                    new_value=new_val,
                    description="Автоматическое закрытие ведомости после 00:00",
                )
                auto_filled += 1

            for hw in homeworks:
                if not HomeworkGrade.objects.filter(
                    electronic_journal=journal, group_homework=hw
                ).exists():
                    HomeworkGrade.objects.create(
                        electronic_journal=journal,
                        group_homework=hw,
                        grade_value=2,
                        description="Автозаполнение после дедлайна 00:00",
                    )
                    auto_filled += 1

            for cp in checkpoints:
                if not CheckpointGrade.objects.filter(
                    electronic_journal=journal, group_checkpoint=cp
                ).exists():
                    CheckpointGrade.objects.create(
                        electronic_journal=journal,
                        group_checkpoint=cp,
                        score=2,
                    )
                    auto_filled += 1

    completed_groups = StudyGroup.objects.filter(
        lifecycle_status=StudyGroupLifecycleStatus.COMPLETED
    ).select_related("study_plan", "language", "level")
    for group in completed_groups:
        last_schedule = (
            Schedule.objects.filter(group=group)
            .exclude(status=ScheduleStatus.CANCELED)
            .order_by("-scheduled_start_at", "-id")
            .first()
        )
        if last_schedule is not None and not is_journal_deadline_passed(
            last_schedule, now=current_now
        ):
            continue

        for member in GroupMember.objects.filter(group=group, is_active=True).select_related(
            "client__user"
        ):
            already_issued = Certificate.objects.filter(
                client=member.client, group=group, status=CertificateStatus.ISSUED
            ).exists()
            if already_issued:
                continue
            cert = sync_client_certificate_for_group(
                group=group,
                client=member.client,
                generate_files=generate_files,
            )
            if cert is not None:
                issued_certs += 1

    return {
        "auto_filled_entries": auto_filled,
        "issued_certificates": issued_certs,
    }


def sync_group_end_date_from_schedules(group: StudyGroup) -> None:
    """Синхронизирует `end_date` группы по дате последнего активного занятия.

    Args:
        group: Учебная группа.
    """
    last_start = (
        Schedule.objects.filter(group=group)
        .exclude(status=ScheduleStatus.CANCELED)
        .aggregate(last_start=Max("scheduled_start_at"))["last_start"]
    )
    if last_start is None:
        return
    tz = timezone.get_current_timezone()
    new_end_date = timezone.localtime(last_start, tz).date()
    if group.end_date != new_end_date:
        group.end_date = new_end_date
        group.save(update_fields=["end_date", "updated_at"])
