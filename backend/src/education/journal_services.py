"""Сервисный слой электронного журнала: оценки (2–5, Н/У), комментарии и аудит."""

from django.db import transaction
from rest_framework.exceptions import ValidationError

from src.education.certificate_services import (
    is_journal_deadline_passed,
    sync_client_certificate_for_group,
)
from src.education.group_services import GroupConflictError
from src.education.models import (
    AttendanceStatus,
    CheckpointGrade,
    CheckpointGradeChangeAudit,
    ElectronicJournal,
    GradeAuditAction,
    GradeSpecialSymbol,
    GroupLessonCheckpoint,
    GroupLessonHomework,
    GroupMember,
    HomeworkGrade,
    HomeworkGradeChangeAudit,
    LessonGrade,
    LessonGradeChangeAudit,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole

VALID_NUMERIC_GRADES = {"2", "3", "4", "5"}
VALID_LESSON_SYMBOLS = {GradeSpecialSymbol.N, GradeSpecialSymbol.U}


def _display_grade(grade_num: int | None, symbol: str | None) -> str:
    """
    Форматирует числовую оценку или спецсимвол для отображения и аудита.

    Args:
        grade_num (int | None): Числовая оценка от 2 до 5 или None.
        symbol (str | None): Специальный символ (`Н` или `У`) или None.

    Returns:
        str: Строковое представление оценки либо пустая строка.
    """
    if grade_num is not None:
        return str(grade_num)
    return symbol or ""


def _parse_grade_input(
    *,
    target_type: str,
    raw_value: str | None,
) -> tuple[int | None, str | None, bool]:
    """
    Проверяет и преобразует входное значение оценки в нормализованный кортеж.

    Args:
        target_type (str): Тип оцениваемой ячейки (`lesson`, `homework`, `checkpoint`).
        raw_value (str | None): Исходное значение оценки или None для очистки.

    Raises:
        ValidationError: Если значение не допускается для выбранного типа ячейки.

    Returns:
        tuple[int | None, str | None, bool]: Кортеж `(grade_num, symbol, is_clear)`.
    """
    if raw_value is None or str(raw_value).strip() == "":
        return None, None, True

    token = str(raw_value).strip().upper()
    if token in VALID_NUMERIC_GRADES:
        return int(token), None, False

    if target_type == "lesson" and token in VALID_LESSON_SYMBOLS:
        return None, token, False

    if target_type == "lesson":
        raise ValidationError(
            {"value": "Недопустимое значение. Выберите 2–5, Н, У или очистите оценку."}
        )
    raise ValidationError(
        {"value": "Для ДЗ и КТ допустимы только оценки 2–5 или очистка."}
    )


def _assert_group_and_entities(
    *,
    group: StudyGroup,
    schedule: Schedule,
    client: ClientProfile,
    actor_employee: EmployeeProfile | None = None,
) -> None:
    """
    Проверяет допустимость изменения журнала для группы, занятия и ученика.

    Args:
        group (StudyGroup): Учебная группа.
        schedule (Schedule): Занятие в расписании группы.
        client (ClientProfile): Профиль ученика.
        actor_employee (EmployeeProfile | None): Сотрудник, вносящий изменение.

    Raises:
        GroupConflictError: Если учебная группа в архиве или истёк дедлайн 00:00.
        ValidationError: Если занятие неактивно/чужое или ученик не состоит в группе.
    """
    if group.lifecycle_status == StudyGroupLifecycleStatus.ARCHIVED:
        raise GroupConflictError("Нельзя изменять журнал архивной группы.")
    if schedule.group_id != group.id or schedule.status == ScheduleStatus.CANCELED:
        raise ValidationError({"schedule_id": "Занятие не относится к активному расписанию группы."})
    member = GroupMember.objects.filter(group=group, client=client, is_active=True).first()
    if member is None:
        raise ValidationError({"client_id": "Ученик не состоит в данной учебной группе."})
    if member.is_access_blocked:
        raise GroupConflictError(
            "Доступ ученика к группе заблокирован: не подписаны 63-ФЗ и 152-ФЗ."
        )
    if actor_employee is not None and actor_employee.role != EmployeeRole.ADMIN:
        user = getattr(actor_employee, "user", None)
        if not (user and user.is_superuser) and is_journal_deadline_passed(schedule):
            raise GroupConflictError(
                "Срок заполнения ведомости истёк (до 00:00 следующего дня). "
                "Изменения возможны только через руководителя."
            )


@transaction.atomic
def set_journal_grade(
    *,
    group: StudyGroup,
    schedule: Schedule,
    client: ClientProfile,
    target_type: str,
    target_id: int | None,
    raw_value: str | None,
    description: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> dict[str, object]:
    """Выставляет, изменяет или удаляет оценку в электронном журнале с записью аудита.

    Args:
        group (StudyGroup): Учебная группа.
        schedule (Schedule): Занятие в расписании.
        client (ClientProfile): Ученик группы.
        target_type (str): Тип ячейки (`lesson`, `homework`, `checkpoint`).
        target_id (int | None): ID ДЗ или КТ (для `lesson` не используется).
        raw_value (str | None): Новое значение (`2`..`5`, `Н`, `У` или `None`/пусто для очистки).
        description (str): Комментарий к изменению для аудита.
        actor_employee (EmployeeProfile | None): Сотрудник, изменивший оценку.

    Returns:
        dict[str, object]: Итоговое состояние оценки и выполненное действие.
    """
    locked_group = StudyGroup.objects.select_for_update().get(pk=group.pk)
    _assert_group_and_entities(
        group=locked_group,
        schedule=schedule,
        client=client,
        actor_employee=actor_employee,
    )

    result = _apply_journal_grade(
        group=locked_group,
        schedule=schedule,
        client=client,
        target_type=target_type,
        target_id=target_id,
        raw_value=raw_value,
        description=description,
        actor_employee=actor_employee,
    )
    if locked_group.lifecycle_status == StudyGroupLifecycleStatus.COMPLETED:
        last_schedule = (
            Schedule.objects.filter(group=locked_group)
            .exclude(status=ScheduleStatus.CANCELED)
            .order_by("-scheduled_start_at", "-id")
            .first()
        )
        if last_schedule is None or is_journal_deadline_passed(last_schedule):
            sync_client_certificate_for_group(
                group=locked_group,
                client=client,
                actor_employee=actor_employee,
                revoke_reason="Пересчёт по журналу",
            )
    return result


def _apply_journal_grade(
    *,
    group: StudyGroup,
    schedule: Schedule,
    client: ClientProfile,
    target_type: str,
    target_id: int | None,
    raw_value: str | None,
    description: str,
    actor_employee: EmployeeProfile | None,
) -> dict[str, object]:
    """Применяет изменение оценки и записывает аудит в транзакции.

    Args:
        group (StudyGroup): Заблокированная учебная группа.
        schedule (Schedule): Занятие в расписании.
        client (ClientProfile): Профиль ученика.
        target_type (str): Тип ячейки (`lesson`, `homework`, `checkpoint`).
        target_id (int | None): ID ДЗ или КТ.
        raw_value (str | None): Новое значение.
        description (str): Причина изменения.
        actor_employee (EmployeeProfile | None): Сотрудник.

    Returns:
        dict[str, object]: Итоговое состояние оценки и выполненное действие.
    """
    grade_num, symbol, is_clear = _parse_grade_input(
        target_type=target_type,
        raw_value=raw_value,
    )

    journal, _ = ElectronicJournal.objects.select_for_update().get_or_create(
        schedule=schedule,
        client=client,
        defaults={"attendance_status": AttendanceStatus.PRESENT},
    )

    if target_type == "lesson":
        if symbol == GradeSpecialSymbol.N:
            journal.attendance_status = AttendanceStatus.ABSENT_UNEXCUSED
        elif symbol == GradeSpecialSymbol.U:
            journal.attendance_status = AttendanceStatus.ABSENT_EXCUSED
        else:
            journal.attendance_status = AttendanceStatus.PRESENT
        journal.is_auto_absence = False
        journal.save(update_fields=["attendance_status", "is_auto_absence"])

        existing = LessonGrade.objects.select_for_update().filter(
            electronic_journal=journal,
        ).first()
        prev_val = (
            _display_grade(existing.grade_value, existing.special_symbol) if existing else ""
        )

        if is_clear:
            if existing is not None:
                LessonGradeChangeAudit.objects.create(
                    electronic_journal=journal,
                    lesson_grade=None,
                    action_type=GradeAuditAction.DELETED,
                    previous_value=prev_val,
                    new_value="",
                    description=description.strip(),
                    changed_employee=actor_employee,
                )
                existing.delete()
            return {"target_type": "lesson", "value": None, "action": "deleted"}

        new_val = _display_grade(grade_num, symbol)
        if existing is None:
            created = LessonGrade.objects.create(
                electronic_journal=journal,
                grade_value=grade_num,
                special_symbol=symbol,
                description=description.strip(),
            )
            LessonGradeChangeAudit.objects.create(
                electronic_journal=journal,
                lesson_grade=created,
                action_type=GradeAuditAction.CREATED,
                previous_value="",
                new_value=new_val,
                description=description.strip(),
                changed_employee=actor_employee,
            )
            return {"target_type": "lesson", "value": new_val, "action": "created"}

        existing.grade_value = grade_num
        existing.special_symbol = symbol
        existing.save(update_fields=["grade_value", "special_symbol"])
        LessonGradeChangeAudit.objects.create(
            electronic_journal=journal,
            lesson_grade=existing,
            action_type=GradeAuditAction.UPDATED,
            previous_value=prev_val,
            new_value=new_val,
            description=description.strip(),
            changed_employee=actor_employee,
        )
        return {"target_type": "lesson", "value": new_val, "action": "updated"}

    if target_type == "homework":
        if target_id is None:
            raise ValidationError({"target_id": "Укажите идентификатор домашнего задания."})
        homework = GroupLessonHomework.objects.filter(
            pk=target_id,
            group_lesson=schedule.group_lesson,
        ).first()
        if homework is None:
            raise ValidationError({"target_id": "Домашнее задание не относится к этому уроку."})

        existing_hw = HomeworkGrade.objects.select_for_update().filter(
            electronic_journal=journal,
            group_homework=homework,
        ).first()
        prev_val = (
            _display_grade(existing_hw.grade_value, existing_hw.special_symbol)
            if existing_hw
            else ""
        )

        if is_clear:
            if existing_hw is not None:
                HomeworkGradeChangeAudit.objects.create(
                    electronic_journal=journal,
                    homework_grade=None,
                    action_type=GradeAuditAction.DELETED,
                    previous_value=prev_val,
                    new_value="",
                    description=description.strip(),
                    changed_employee=actor_employee,
                )
                existing_hw.delete()
            return {"target_type": "homework", "target_id": homework.id, "value": None, "action": "deleted"}

        new_val = str(grade_num)
        if existing_hw is None:
            created_hw = HomeworkGrade.objects.create(
                electronic_journal=journal,
                group_homework=homework,
                grade_value=grade_num,
                description=description.strip(),
            )
            HomeworkGradeChangeAudit.objects.create(
                electronic_journal=journal,
                homework_grade=created_hw,
                action_type=GradeAuditAction.CREATED,
                previous_value="",
                new_value=new_val,
                description=description.strip(),
                changed_employee=actor_employee,
            )
            return {"target_type": "homework", "target_id": homework.id, "value": new_val, "action": "created"}

        existing_hw.grade_value = grade_num
        existing_hw.special_symbol = None
        existing_hw.save(update_fields=["grade_value", "special_symbol"])
        HomeworkGradeChangeAudit.objects.create(
            electronic_journal=journal,
            homework_grade=existing_hw,
            action_type=GradeAuditAction.UPDATED,
            previous_value=prev_val,
            new_value=new_val,
            description=description.strip(),
            changed_employee=actor_employee,
        )
        return {"target_type": "homework", "target_id": homework.id, "value": new_val, "action": "updated"}

    # target_type == "checkpoint"
    if target_id is None:
        raise ValidationError({"target_id": "Укажите идентификатор контрольной точки."})
    checkpoint = GroupLessonCheckpoint.objects.filter(
        pk=target_id,
        group_lesson=schedule.group_lesson,
    ).first()
    if checkpoint is None:
        raise ValidationError({"target_id": "Контрольная точка не относится к этому уроку."})

    existing_cp = CheckpointGrade.objects.select_for_update().filter(
        electronic_journal=journal,
        group_checkpoint=checkpoint,
    ).first()
    prev_val = (
        _display_grade(existing_cp.score, existing_cp.special_symbol) if existing_cp else ""
    )

    if is_clear:
        if existing_cp is not None:
            CheckpointGradeChangeAudit.objects.create(
                electronic_journal=journal,
                checkpoint_grade=None,
                action_type=GradeAuditAction.DELETED,
                previous_value=prev_val,
                new_value="",
                description=description.strip(),
                changed_employee=actor_employee,
            )
            existing_cp.delete()
        return {"target_type": "checkpoint", "target_id": checkpoint.id, "value": None, "action": "deleted"}

    new_val = str(grade_num)
    if existing_cp is None:
        created_cp = CheckpointGrade.objects.create(
            electronic_journal=journal,
            group_checkpoint=checkpoint,
            score=grade_num,
        )
        CheckpointGradeChangeAudit.objects.create(
            electronic_journal=journal,
            checkpoint_grade=created_cp,
            action_type=GradeAuditAction.CREATED,
            previous_value="",
            new_value=new_val,
            description=description.strip(),
            changed_employee=actor_employee,
        )
        return {"target_type": "checkpoint", "target_id": checkpoint.id, "value": new_val, "action": "created"}

    existing_cp.score = grade_num
    existing_cp.special_symbol = None
    existing_cp.save(update_fields=["score", "special_symbol"])
    CheckpointGradeChangeAudit.objects.create(
        electronic_journal=journal,
        checkpoint_grade=existing_cp,
        action_type=GradeAuditAction.UPDATED,
        previous_value=prev_val,
        new_value=new_val,
        description=description.strip(),
        changed_employee=actor_employee,
    )
    return {"target_type": "checkpoint", "target_id": checkpoint.id, "value": new_val, "action": "updated"}


@transaction.atomic
def set_journal_comment(
    *,
    group: StudyGroup,
    schedule: Schedule,
    client: ClientProfile,
    comment: str,
    actor_employee: EmployeeProfile | None = None,
) -> ElectronicJournal:
    """
    Сохраняет комментарий преподавателя к уроку для конкретного ученика.

    Args:
        group (StudyGroup): Учебная группа.
        schedule (Schedule): Занятие в расписании группы.
        client (ClientProfile): Профиль ученика группы.
        comment (str): Текст комментария преподавателя.
        actor_employee (EmployeeProfile | None): Сотрудник, сохранивший комментарий.

    Returns:
        ElectronicJournal: Обновлённая или созданная запись электронного журнала.
    """
    locked_group = StudyGroup.objects.select_for_update().get(pk=group.pk)
    _assert_group_and_entities(
        group=locked_group,
        schedule=schedule,
        client=client,
        actor_employee=actor_employee,
    )

    journal, _ = ElectronicJournal.objects.select_for_update().get_or_create(
        schedule=schedule,
        client=client,
        defaults={"attendance_status": AttendanceStatus.PRESENT},
    )
    journal.comment = comment.strip()
    journal.save(update_fields=["comment"])
    return journal
