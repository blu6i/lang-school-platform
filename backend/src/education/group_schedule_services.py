"""Сервисный слой состава учебной группы, расписания и переноса занятий."""

from datetime import date, datetime, timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.dictionaries.models import (
    BellSchedule,
    Classroom,
    ClassroomUnavailabilityAudit,
)
from src.education.certificate_services import sync_group_end_date_from_schedules
from src.education.group_services import (
    WEEKDAY_SHORT_RU,
    GroupConflictError,
    notify_study_group_schedule_changed,
)
from src.education.models import (
    GroupMember,
    GroupMembershipAction,
    GroupMembershipAudit,
    Schedule,
    ScheduleChangeAudit,
    ScheduleChangeType,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
)
from src.users.models import (
    ClientLifecycleStatus,
    ClientProfile,
    EmployeeProfile,
    EmployeeRole,
    TeacherUnavailabilityAudit,
)
from src.users.services import calculate_age


def get_group_age_bounds(group: StudyGroup) -> tuple[int, int] | None:
    """
    Возвращает допустимые возрастные границы учебной группы.

    Args:
        group (StudyGroup): Учебная группа для определения возрастной категории.

    Returns:
        tuple[int, int] | None: Кортеж `(age_from, age_to)` или None, если категория
            не задана.
    """
    cat = group.age_category_ref or (group.study_plan.age_category if group.study_plan else None)
    if cat is None:
        return None
    return cat.age_from, cat.age_to


@transaction.atomic
def add_group_member(
    *,
    group: StudyGroup,
    client: ClientProfile,
    actor_employee: EmployeeProfile | None = None,
) -> GroupMember:
    """Зачисляет активного ученика в учебную группу с проверкой лимита и возраста.

    Args:
        group (StudyGroup): Целевая учебная группа.
        client (ClientProfile): Профиль зачисляемого ученика.
        actor_employee (EmployeeProfile | None): Сотрудник, выполняющий зачисление.

    Returns:
        GroupMember: Созданная или реактивированная запись участника группы.

    Raises:
        GroupConflictError: Если группа в архиве, заполнена или ученик уже в группе.
        ValidationError: Если ученик неактивен или не подходит по возрастной категории.
    """
    locked_group = StudyGroup.objects.select_for_update().get(pk=group.pk)
    if locked_group.lifecycle_status == StudyGroupLifecycleStatus.ARCHIVED:
        raise GroupConflictError("Нельзя зачислять учеников в архивную группу.")
    if locked_group.lifecycle_status == StudyGroupLifecycleStatus.COMPLETED:
        raise GroupConflictError("Нельзя зачислять учеников в завершённую группу.")
    if not locked_group.is_enrollment_open:
        raise GroupConflictError("Набор в эту группу закрыт.")

    if client.lifecycle_status != ClientLifecycleStatus.ACTIVE:
        raise ValidationError({"client_id": "Зачислить можно только активного ученика."})

    bounds = get_group_age_bounds(locked_group)
    if bounds is not None:
        age = calculate_age(client.user.birth_date)
        age_from, age_to = bounds
        if age is None or age < age_from or age > age_to:
            raise ValidationError(
                {
                    "client_id": (
                        f"Возраст ученика не соответствует возрастной категории группы "
                        f"({age_from}–{age_to} лет)."
                    )
                }
            )

    existing = GroupMember.objects.select_for_update().filter(
        group=locked_group,
        client=client,
    ).first()
    if existing is not None and existing.is_active:
        raise GroupConflictError("Ученик уже состоит в этой группе.")

    active_count = GroupMember.objects.filter(group=locked_group, is_active=True).count()
    if active_count >= locked_group.capacity:
        raise GroupConflictError("В группе нет свободных мест (достигнут лимит вместимости).")

    if existing is not None:
        existing.is_active = True
        existing.enrolled_at = timezone.now()
        existing.save(update_fields=["is_active", "enrolled_at"])
        member = existing
    else:
        member = GroupMember.objects.create(
            group=locked_group,
            client=client,
            is_active=True,
        )

    GroupMembershipAudit.objects.create(
        group_member=member,
        action_type=GroupMembershipAction.ENROLLED,
        to_group=locked_group,
        changed_employee=actor_employee,
    )
    # Автоматически закрываем набор при достижении лимита вместимости группы
    if active_count + 1 >= locked_group.capacity and locked_group.is_enrollment_open:
        locked_group.is_enrollment_open = False
        locked_group.save(update_fields=["is_enrollment_open", "updated_at"])
    return member


@transaction.atomic
def remove_group_member(
    *,
    group: StudyGroup,
    member: GroupMember,
    reason: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> GroupMember:
    """Отчисляет ученика из учебной группы и пишет запись аудита.

    Args:
        group (StudyGroup): Учебная группа.
        member (GroupMember): Участник группы.
        reason (str): Причина исключения.
        actor_employee (EmployeeProfile | None): Сотрудник, выполняющий исключение.

    Returns:
        GroupMember: Обновлённый участник группы (`is_active=False`).

    Raises:
        GroupConflictError: Если группа в архиве или ученик уже исключён.
    """
    locked_group = StudyGroup.objects.select_for_update().get(pk=group.pk)
    if locked_group.lifecycle_status in (
        StudyGroupLifecycleStatus.ARCHIVED,
        StudyGroupLifecycleStatus.COMPLETED,
    ):
        raise GroupConflictError("Нельзя исключать учеников из архивной или завершённой группы.")

    locked_member = GroupMember.objects.select_for_update().get(pk=member.pk)
    if not locked_member.is_active:
        raise GroupConflictError("Ученик уже исключён из группы.")

    locked_member.is_active = False
    locked_member.save(update_fields=["is_active"])

    GroupMembershipAudit.objects.create(
        group_member=locked_member,
        action_type=GroupMembershipAction.EXPELLED,
        from_group=locked_group,
        reason=reason.strip(),
        changed_employee=actor_employee,
    )
    return locked_member


def _check_interval_collisions(
    *,
    schedule: Schedule,
    slot_start: datetime,
    slot_end: datetime,
    classroom: Classroom,
    teacher: EmployeeProfile,
    bell_slot: BellSchedule | None = None,
) -> dict[str, object]:
    """Проверяет коллизии преподавателя, аудитории, группы и вместимости для интервала.

    Args:
        schedule (Schedule): Проверяемое занятие (исключается из наложения).
        slot_start (datetime): Начало проверяемого интервала.
        slot_end (datetime): Окончание проверяемого интервала.
        classroom (Classroom): Целевая аудитория.
        teacher (EmployeeProfile): Целевой преподаватель.
        bell_slot (BellSchedule | None): Слот звонка (если известен).

    Returns:
        dict[str, object]: Словарь `has_collisions` и список `collisions`.
    """
    tz = timezone.get_current_timezone()
    local_start = timezone.localtime(slot_start, tz)
    local_end = timezone.localtime(slot_end, tz)
    active_statuses = (ScheduleStatus.PLANNED, ScheduleStatus.COMPLETED)

    base_item: dict[str, object] = {
        "date": local_start.date().isoformat(),
        "weekday": local_start.weekday(),
        "weekday_label": WEEKDAY_SHORT_RU[local_start.weekday()],
        "bell_slot_id": bell_slot.id if bell_slot else None,
        "lesson_number": bell_slot.lesson_number if bell_slot else None,
        "start_time": local_start.strftime("%H:%M"),
        "end_time": local_end.strftime("%H:%M"),
    }

    collisions: list[dict[str, object]] = []
    teacher_busy = (
        Schedule.objects.select_related("group")
        .filter(
            actual_teacher=teacher,
            status__in=active_statuses,
            scheduled_start_at__lt=slot_end,
            scheduled_end_at__gt=slot_start,
        )
        .exclude(pk=schedule.pk)
    )
    for item in teacher_busy:
        collisions.append(
            {
                **base_item,
                "type": "teacher_busy",
                "detail": f"Преподаватель занят в группе {item.group.code or item.group.name}.",
            }
        )

    for unav in TeacherUnavailabilityAudit.objects.filter(
        teacher_employee=teacher,
        unavailable_from__lt=slot_end,
        unavailable_to__gt=slot_start,
    ):
        collisions.append(
            {
                **base_item,
                "type": "teacher_unavailable",
                "detail": f"Преподаватель отсутствует ({unav.get_unavailability_type_display()}).",
            }
        )

    classroom_busy = (
        Schedule.objects.select_related("group")
        .filter(
            actual_classroom=classroom,
            status__in=active_statuses,
            scheduled_start_at__lt=slot_end,
            scheduled_end_at__gt=slot_start,
        )
        .exclude(pk=schedule.pk)
    )
    for item in classroom_busy:
        collisions.append(
            {
                **base_item,
                "type": "classroom_busy",
                "detail": f"Аудитория занята группой {item.group.code or item.group.name}.",
            }
        )

    for unav in ClassroomUnavailabilityAudit.objects.filter(
        classroom=classroom,
        unavailable_from__lt=slot_end,
        unavailable_to__gt=slot_start,
    ):
        collisions.append(
            {
                **base_item,
                "type": "classroom_unavailable",
                "detail": "Аудитория недоступна (ремонт / ТО).",
            }
        )

    group_busy = (
        Schedule.objects.filter(
            group_id=schedule.group_id,
            status__in=active_statuses,
            scheduled_start_at__lt=slot_end,
            scheduled_end_at__gt=slot_start,
        )
        .exclude(pk=schedule.pk)
        .exists()
    )
    if group_busy:
        group_label = schedule.group.code or schedule.group.name
        collisions.append(
            {
                **base_item,
                "type": "group_busy",
                "detail": f"Учебная группа {group_label} уже занята в это время.",
            }
        )

    active_members_count = GroupMember.objects.filter(
        group_id=schedule.group_id,
        is_active=True,
    ).count()
    if active_members_count > classroom.capacity:
        collisions.append(
            {
                **base_item,
                "type": "classroom_capacity_exceeded",
                "detail": (
                    f"Вместимость аудитории {classroom.name} ({classroom.capacity} мест) "
                    f"меньше размера группы ({active_members_count} уч.)."
                ),
            }
        )

    return {
        "has_collisions": len(collisions) > 0,
        "collisions": collisions,
    }


def check_single_schedule_collisions(
    *,
    schedule: Schedule,
    target_date: date,
    bell_slot: BellSchedule,
    classroom: Classroom,
    teacher: EmployeeProfile,
) -> dict[str, object]:
    """Проверяет коллизии для переноса одного занятия на выбранную дату и слот.

    Args:
        schedule (Schedule): Переносимое занятие (исключается из проверки наложения).
        target_date (date): Новая дата занятия.
        bell_slot (BellSchedule): Новый слот звонка.
        classroom (Classroom): Целевая аудитория.
        teacher (EmployeeProfile): Целевой преподаватель.

    Returns:
        dict[str, object]: Словарь `has_collisions` и `collisions`.
    """
    tz = timezone.get_current_timezone()
    slot_start = timezone.make_aware(datetime.combine(target_date, bell_slot.start_time), tz)
    slot_end = timezone.make_aware(datetime.combine(target_date, bell_slot.end_time), tz)
    return _check_interval_collisions(
        schedule=schedule,
        slot_start=slot_start,
        slot_end=slot_end,
        classroom=classroom,
        teacher=teacher,
        bell_slot=bell_slot,
    )


@transaction.atomic
def reschedule_lesson(
    *,
    schedule: Schedule,
    target_date: date,
    bell_slot: BellSchedule,
    classroom: Classroom,
    teacher: EmployeeProfile,
    description: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> Schedule:
    """Переносит занятие на новую дату/время/аудиторию/преподавателя с аудитом.

    Args:
        schedule (Schedule): Переносимое занятие.
        target_date (date): Новая дата.
        bell_slot (BellSchedule): Новый слот расписания звонков.
        classroom (Classroom): Новая аудитория.
        teacher (EmployeeProfile): Новый преподаватель.
        description (str): Комментарий/причина переноса.
        actor_employee (EmployeeProfile | None): Сотрудник, оформивший перенос.

    Returns:
        Schedule: Обновлённое занятие.

    Raises:
        ValidationError: Если преподаватель/аудитория неактивны или дата в прошлом при восстановлении.
        GroupConflictError: Если группа архивная, занятие завершено или есть коллизии.
    """
    locked = Schedule.objects.select_for_update().select_related("group").get(pk=schedule.pk)
    if locked.group.lifecycle_status in (
        StudyGroupLifecycleStatus.ARCHIVED,
        StudyGroupLifecycleStatus.COMPLETED,
    ):
        raise GroupConflictError("Нельзя переносить занятия архивной или завершённой группы.")
    if locked.status not in (ScheduleStatus.PLANNED, ScheduleStatus.CANCELED):
        raise GroupConflictError(
            "Переносить можно только запланированное или отменённое занятие."
        )
    if teacher.role != EmployeeRole.TEACHER or not teacher.is_active:
        raise ValidationError({"teacher_id": "Выбранный сотрудник не является активным преподавателем."})
    if not classroom.is_active:
        raise ValidationError({"classroom_id": "Выбранная аудитория находится в архиве."})

    tz = timezone.get_current_timezone()
    new_start = timezone.make_aware(datetime.combine(target_date, bell_slot.start_time), tz)
    new_end = timezone.make_aware(datetime.combine(target_date, bell_slot.end_time), tz)
    now = timezone.now()
    was_canceled = locked.status == ScheduleStatus.CANCELED
    if new_start <= now:
        raise ValidationError(
            {"date": "Нельзя перенести занятие на прошедшую дату и время."}
        )
    if new_start - now < timedelta(hours=24):
        raise ValidationError(
            {"date": "Запрещено переносить занятие менее чем за 24 часа до нового времени."}
        )
    if not was_canceled and locked.scheduled_start_at - now < timedelta(hours=24):
        raise ValidationError(
            {"date": "Запрещено переносить занятие менее чем за 24 часа до его начала."}
        )

    collision_result = check_single_schedule_collisions(
        schedule=locked,
        target_date=target_date,
        bell_slot=bell_slot,
        classroom=classroom,
        teacher=teacher,
    )
    if collision_result["has_collisions"]:
        raise GroupConflictError(
            "Обнаружены коллизии при переносе занятия.",
            collisions=collision_result["collisions"],  # type: ignore[arg-type]
        )

    prev_start = locked.scheduled_start_at
    prev_end = locked.scheduled_end_at
    prev_classroom = locked.actual_classroom
    prev_teacher = locked.actual_teacher

    locked.scheduled_start_at = new_start
    locked.scheduled_end_at = new_end
    locked.bell_slot = bell_slot
    locked.actual_classroom = classroom
    locked.actual_teacher = teacher
    locked.status = ScheduleStatus.PLANNED
    locked.is_rescheduled = True
    locked.save(
        update_fields=[
            "scheduled_start_at",
            "scheduled_end_at",
            "bell_slot",
            "actual_classroom",
            "actual_teacher",
            "status",
            "is_rescheduled",
            "updated_at",
        ]
    )

    ScheduleChangeAudit.objects.create(
        schedule=locked,
        change_type=ScheduleChangeType.RESCHEDULED,
        previous_scheduled_start=prev_start,
        new_scheduled_start=new_start,
        previous_scheduled_end=prev_end,
        new_scheduled_end=new_end,
        previous_classroom=prev_classroom,
        new_classroom=classroom,
        previous_teacher=prev_teacher,
        new_teacher=teacher,
        description=description.strip(),
        changed_employee=actor_employee,
    )
    sync_group_end_date_from_schedules(locked.group)
    if locked.group.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE:
        notify_study_group_schedule_changed()
    return locked


@transaction.atomic
def cancel_lesson(
    *,
    schedule: Schedule,
    description: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> Schedule:
    """Отменяет запланированное занятие с фиксацией в аудите.

    Args:
        schedule (Schedule): Целевое занятие.
        description (str): Причина отмены.
        actor_employee (EmployeeProfile | None): Сотрудник, выполнивший отмену.

    Returns:
        Schedule: Обновлённое занятие в статусе `canceled`.

    Raises:
        GroupConflictError: Если группа архивная или занятие не в статусе `planned`.
    """
    locked = Schedule.objects.select_for_update().select_related("group").get(pk=schedule.pk)
    if locked.group.lifecycle_status in (
        StudyGroupLifecycleStatus.ARCHIVED,
        StudyGroupLifecycleStatus.COMPLETED,
    ):
        raise GroupConflictError("Нельзя отменять занятия архивной или завершённой группы.")
    if locked.status != ScheduleStatus.PLANNED:
        raise GroupConflictError("Отменить можно только запланированное занятие.")

    locked.status = ScheduleStatus.CANCELED
    locked.save(update_fields=["status", "updated_at"])

    ScheduleChangeAudit.objects.create(
        schedule=locked,
        change_type=ScheduleChangeType.CANCELED,
        previous_scheduled_start=locked.scheduled_start_at,
        previous_scheduled_end=locked.scheduled_end_at,
        previous_classroom=locked.actual_classroom,
        previous_teacher=locked.actual_teacher,
        description=description.strip(),
        changed_employee=actor_employee,
    )
    if locked.group.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE:
        notify_study_group_schedule_changed()
    return locked


@transaction.atomic
def restore_lesson(
    *,
    schedule: Schedule,
    description: str = "",
    actor_employee: EmployeeProfile | None = None,
) -> Schedule:
    """Восстанавливает отменённое занятие в его прежний слот с проверкой коллизий.

    Args:
        schedule (Schedule): Отменённое занятие.
        description (str): Комментарий при восстановлении.
        actor_employee (EmployeeProfile | None): Сотрудник, восстановивший занятие.

    Returns:
        Schedule: Восстановленное занятие в статусе `planned`.

    Raises:
        GroupConflictError: Если группа архивная, занятие не отменено, время в прошлом или есть коллизии.
    """
    locked = (
        Schedule.objects.select_for_update(of=("self",))
        .select_related("group", "bell_slot", "actual_classroom", "actual_teacher")
        .get(pk=schedule.pk)
    )
    if locked.group.lifecycle_status in (
        StudyGroupLifecycleStatus.ARCHIVED,
        StudyGroupLifecycleStatus.COMPLETED,
    ):
        raise GroupConflictError("Нельзя восстанавливать занятия архивной или завершённой группы.")
    if locked.status != ScheduleStatus.CANCELED:
        raise GroupConflictError("Восстановить можно только отменённое занятие.")
    if locked.scheduled_start_at <= timezone.now():
        raise GroupConflictError(
            "Нельзя восстановить занятие на прошедшую дату и время. Перенесите его на актуальную дату."
        )
    if locked.actual_teacher is None or not locked.actual_teacher.is_active:
        raise GroupConflictError("Преподаватель занятия неактивен или не указан. Восстановите через перенос.")
    if locked.actual_classroom is None or not locked.actual_classroom.is_active:
        raise GroupConflictError("Аудитория занятия неактивна или не указана. Восстановите через перенос.")

    collision_result = _check_interval_collisions(
        schedule=locked,
        slot_start=locked.scheduled_start_at,
        slot_end=locked.scheduled_end_at,
        classroom=locked.actual_classroom,
        teacher=locked.actual_teacher,
        bell_slot=locked.bell_slot,
    )
    if collision_result["has_collisions"]:
        raise GroupConflictError(
            "Невозможно восстановить занятие в прежний слот: обнаружены коллизии.",
            collisions=collision_result["collisions"],  # type: ignore[arg-type]
        )

    locked.status = ScheduleStatus.PLANNED
    locked.save(update_fields=["status", "updated_at"])

    ScheduleChangeAudit.objects.create(
        schedule=locked,
        change_type=ScheduleChangeType.RESTORED,
        previous_scheduled_start=locked.scheduled_start_at,
        new_scheduled_start=locked.scheduled_start_at,
        previous_scheduled_end=locked.scheduled_end_at,
        new_scheduled_end=locked.scheduled_end_at,
        previous_classroom=locked.actual_classroom,
        new_classroom=locked.actual_classroom,
        previous_teacher=locked.actual_teacher,
        new_teacher=locked.actual_teacher,
        description=description.strip(),
        changed_employee=actor_employee,
    )
    if locked.group.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE:
        notify_study_group_schedule_changed()
    return locked
