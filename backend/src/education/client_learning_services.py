"""Бизнес-логика планируемых пропусков клиента и синхронизации с электронным журналом."""

from datetime import date, datetime, time

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.education.group_services import GroupConflictError
from src.education.models import (
    AttendanceStatus,
    ClientPlannedAbsence,
    ElectronicJournal,
    GradeSpecialSymbol,
    GroupMember,
    LessonGrade,
    PlannedAbsenceStatus,
    Schedule,
    ScheduleStatus,
    StudyGroup,
)
from src.users.models import ClientProfile, EmployeeProfile


def _apply_auto_excused_absence(
    *,
    client: ClientProfile,
    groups: list[StudyGroup],
    absent_from: date,
    absent_to: date,
    description: str,
) -> None:
    """Проставляет автоматический уважительный пропуск `У` на плановые уроки периода.

    Args:
        client (ClientProfile): Профиль ученика.
        groups (list[StudyGroup]): Выбранные учебные группы.
        absent_from (date): Дата начала пропуска.
        absent_to (date): Дата окончания пропуска.
        description (str): Причина/комментарий пропуска.
    """
    tz = timezone.get_current_timezone()
    range_start = timezone.make_aware(datetime.combine(absent_from, time.min), tz)
    range_end = timezone.make_aware(datetime.combine(absent_to, time.max), tz)

    planned_schedules = Schedule.objects.filter(
        group__in=groups,
        status=ScheduleStatus.PLANNED,
        scheduled_start_at__gte=range_start,
        scheduled_start_at__lte=range_end,
    )
    for sched in planned_schedules:
        journal, created = ElectronicJournal.objects.select_for_update().get_or_create(
            schedule=sched,
            client=client,
            defaults={
                "attendance_status": AttendanceStatus.ABSENT_EXCUSED,
                "is_auto_absence": True,
                "comment": description,
            },
        )
        if created:
            LessonGrade.objects.create(
                electronic_journal=journal,
                special_symbol=GradeSpecialSymbol.U,
            )
            continue

        existing_grade = LessonGrade.objects.filter(electronic_journal=journal).first()
        if existing_grade is None:
            journal.attendance_status = AttendanceStatus.ABSENT_EXCUSED
            journal.is_auto_absence = True
            if description and not journal.comment:
                journal.comment = description
            journal.save(update_fields=["attendance_status", "is_auto_absence", "comment"])
            LessonGrade.objects.create(
                electronic_journal=journal,
                special_symbol=GradeSpecialSymbol.U,
            )


def _clear_auto_excused_absence(
    *,
    client: ClientProfile,
    groups: list[StudyGroup],
    from_dt: datetime,
    to_dt: datetime,
) -> None:
    """Снимает автоматически проставленный статус `У` с уроков в заданном диапазоне.

    Args:
        client (ClientProfile): Профиль ученика.
        groups (list[StudyGroup]): Группы, по которым снимается пропуск.
        from_dt (datetime): Начало интервала снятия.
        to_dt (datetime): Конец интервала снятия.
    """
    journals = ElectronicJournal.objects.select_for_update().filter(
        client=client,
        is_auto_absence=True,
        schedule__group__in=groups,
        schedule__status=ScheduleStatus.PLANNED,
        schedule__scheduled_start_at__gte=from_dt,
        schedule__scheduled_start_at__lte=to_dt,
    )
    for journal in journals:
        grade = LessonGrade.objects.filter(electronic_journal=journal).first()
        if grade is not None and grade.grade_value is None and grade.special_symbol == GradeSpecialSymbol.U:
            grade.delete()
        has_other_grades = (
            journal.homework_grades.exists()
            or journal.checkpoint_grades.exists()
            or LessonGrade.objects.filter(electronic_journal=journal).exists()
        )
        if not has_other_grades:
            journal.delete()
        else:
            journal.attendance_status = AttendanceStatus.PRESENT
            journal.is_auto_absence = False
            journal.save(update_fields=["attendance_status", "is_auto_absence"])


@transaction.atomic
def create_client_planned_absence(
    *,
    client: ClientProfile,
    group_ids: list[int],
    absent_from: date,
    absent_to: date,
    description: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> ClientPlannedAbsence:
    """Создаёт планируемый пропуск клиента и синхронизирует плановые уроки выбранных групп.

    Args:
        client (ClientProfile): Профиль ученика.
        group_ids (list[int]): Список ID учебных групп, которые ученик пропустит.
        absent_from (date): Дата начала пропуска.
        absent_to (date): Дата окончания пропуска.
        description (str): Причина/комментарий пропуска.
        actor_employee (EmployeeProfile | None): Сотрудник, оформивший пропуск.

    Returns:
        ClientPlannedAbsence: Созданная запись планируемого пропуска.

    Raises:
        ValidationError: Если даты некорректны или клиент не состоит активно в указанных группах.
    """
    if absent_to < absent_from:
        raise ValidationError({"absent_to": "Дата окончания не может быть раньше даты начала."})
    unique_ids = list(dict.fromkeys(group_ids))
    if not unique_ids:
        raise ValidationError({"group_ids": "Выберите хотя бы одну учебную группу."})

    active_group_ids = set(
        GroupMember.objects.filter(
            client=client,
            group_id__in=unique_ids,
            is_active=True,
        ).values_list("group_id", flat=True)
    )
    missing = [gid for gid in unique_ids if gid not in active_group_ids]
    if missing:
        raise ValidationError(
            {"group_ids": "Ученик не состоит активно в одной или нескольких выбранных группах."}
        )

    groups = list(StudyGroup.objects.filter(id__in=unique_ids))
    absence = ClientPlannedAbsence.objects.create(
        client=client,
        absent_from=absent_from,
        absent_to=absent_to,
        description=description.strip(),
        status=PlannedAbsenceStatus.ACTIVE,
        registered_employee=actor_employee,
    )
    absence.groups.set(groups)

    _apply_auto_excused_absence(
        client=client,
        groups=groups,
        absent_from=absent_from,
        absent_to=absent_to,
        description=description.strip(),
    )
    return absence


@transaction.atomic
def revoke_client_planned_absence(
    *,
    absence: ClientPlannedAbsence,
    reason_type: str,
    comment: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> ClientPlannedAbsence:
    """Отзывает активный планируемый пропуск по причине ошибки или досрочного выхода.

    Args:
        absence (ClientPlannedAbsence): Отзываемый планируемый пропуск.
        reason_type (str): Причина отзыва (`mistake` или `early_return`).
        comment (str): Комментарий при отзыве.
        actor_employee (EmployeeProfile | None): Сотрудник, выполнивший отзыв.

    Returns:
        ClientPlannedAbsence: Обновлённая запись пропуска.

    Raises:
        GroupConflictError: Если пропуск уже отозван ранее.
        ValidationError: Если передана неизвестная причина отзыва.
    """
    locked = ClientPlannedAbsence.objects.select_for_update().get(pk=absence.pk)
    if locked.status != PlannedAbsenceStatus.ACTIVE:
        raise GroupConflictError("Этот планируемый пропуск уже был отозван.")

    groups = list(locked.groups.all())
    tz = timezone.get_current_timezone()
    now = timezone.now()
    today = timezone.localdate()

    if reason_type == "mistake":
        locked.status = PlannedAbsenceStatus.CANCELED
        range_start = timezone.make_aware(datetime.combine(locked.absent_from, time.min), tz)
        range_end = timezone.make_aware(datetime.combine(locked.absent_to, time.max), tz)
        _clear_auto_excused_absence(
            client=locked.client,
            groups=groups,
            from_dt=range_start,
            to_dt=range_end,
        )
    elif reason_type == "early_return":
        original_end = locked.absent_to
        locked.status = PlannedAbsenceStatus.ENDED_EARLY
        locked.absent_to = min(original_end, today)
        # Снимаем автоматический пропуск с ещё не начавшихся уроков (после текущего момента)
        range_end = timezone.make_aware(datetime.combine(original_end, time.max), tz)
        if now < range_end:
            _clear_auto_excused_absence(
                client=locked.client,
                groups=groups,
                from_dt=now,
                to_dt=range_end,
            )
    else:
        raise ValidationError({"reason_type": "Укажите причину отзыва: mistake или early_return."})

    locked.revoked_at = now
    locked.revoked_employee = actor_employee
    locked.revoke_reason = comment.strip()
    locked.save(
        update_fields=[
            "status",
            "absent_to",
            "revoked_at",
            "revoked_employee",
            "revoke_reason",
            "updated_at",
        ]
    )
    return locked
