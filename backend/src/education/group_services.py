"""Бизнес-логика учебных групп: генерация кода, проверка коллизий, создание и архивация."""

import logging
import re
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from django.db import connection, transaction
from django.db.models import Max, Min, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.dictionaries.models import (
    BellSchedule,
    Classroom,
    ClassroomUnavailabilityAudit,
)
from src.education.models import (
    GroupCheckpointLink,
    GroupHomeworkLink,
    GroupLesson,
    GroupLessonCheckpoint,
    GroupLessonHomework,
    GroupLessonLink,
    GroupMember,
    GroupMembershipAction,
    GroupMembershipAudit,
    GroupScheduleSlot,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
)
from src.users.models import (
    EmployeeProfile,
    EmployeeRole,
    TeacherUnavailabilityAudit,
)
from src.users.services import get_missing_required_consents

logger = logging.getLogger(__name__)

WEEKDAY_SHORT_RU = ("Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс")


class GroupConflictError(Exception):
    """Исключение при конфликте уникальности или коллизии расписания группы."""

    def __init__(self, message: str, collisions: list[dict] | None = None) -> None:
        """
        Инициализирует исключение конфликта группы со списком коллизий.

        Args:
            message (str): Текст сообщения об ошибке конфликта.
            collisions (list[dict] | None): Список обнаруженных коллизий расписания.
        """
        super().__init__(message)
        self.collisions = collisions or []


@dataclass(frozen=True)
class ScheduleSlotInput:
    """Входной слот расписания группы (день недели + слот звонка)."""

    weekday: int
    bell_slot: BellSchedule


def generate_next_group_code(study_plan: StudyPlan) -> dict[str, object]:
    """Генерирует следующий свободный код группы вида КОД_ЯЗЫКА-КОД_УРОВНЯ-N.

    Args:
        study_plan (StudyPlan): Выбранный учебный план.

    Returns:
        dict[str, object]: Словарь с полями `code`, `prefix`, `next_number`.
    """
    lang_code = re.sub(r"[^A-Za-zА-Яа-я0-9]+", "", study_plan.language.code).upper()
    level_code = re.sub(r"[^A-Za-zА-Яа-я0-9]+", "", study_plan.level.code).upper()
    prefix = f"{lang_code}-{level_code}-"

    existing_values = list(
        StudyGroup.objects.filter(code__istartswith=prefix).values_list("code", flat=True)
    ) + list(
        StudyGroup.objects.filter(name__istartswith=prefix).values_list("name", flat=True)
    )

    max_num = 0
    pattern = re.compile(rf"^{re.escape(prefix)}(\d+)$", re.IGNORECASE)
    for val in existing_values:
        if not val:
            continue
        match = pattern.match(val.strip())
        if match:
            num = int(match.group(1))
            max_num = max(max_num, num)

    next_number = max_num + 1
    return {
        "code": f"{prefix}{next_number}",
        "prefix": prefix,
        "next_number": next_number,
    }


def _build_planned_occurrences(
    *,
    start_date: date,
    lessons_count: int,
    slots: list[ScheduleSlotInput],
) -> list[tuple[date, BellSchedule]]:
    """Рассчитывает даты и слоты всех уроков учебного плана начиная с `start_date`.

    Args:
        start_date (date): Дата первого дня занятий.
        lessons_count (int): Количество уроков в учебном плане.
        slots (list[ScheduleSlotInput]): Выбранные слоты расписания.

    Returns:
        list[tuple[date, BellSchedule]]: Список пар `(дата, слот_звонка)` для каждого урока.
    """
    if lessons_count <= 0 or not slots:
        return []

    by_weekday: dict[int, list[BellSchedule]] = {}
    for item in slots:
        by_weekday.setdefault(item.weekday, []).append(item.bell_slot)
    for weekday_slots in by_weekday.values():
        weekday_slots.sort(key=lambda b: (b.lesson_number, b.start_time))

    occurrences: list[tuple[date, BellSchedule]] = []
    current_day = start_date
    # Защитный предел на случай некорректных данных (до 5 лет).
    max_days = 365 * 5
    for _ in range(max_days):
        day_slots = by_weekday.get(current_day.weekday(), [])
        for bell_slot in day_slots:
            occurrences.append((current_day, bell_slot))
            if len(occurrences) >= lessons_count:
                return occurrences
        current_day += timedelta(days=1)

    return occurrences


def _format_schedule_summary(slots: list[ScheduleSlotInput]) -> str:
    """
    Формирует краткое строковое описание регулярного расписания группы.

    Args:
        slots (list[ScheduleSlotInput]): Список выбранных слотов расписания.

    Returns:
        str: Упорядоченная строка расписания длиной до 255 символов.
    """
    ordered = sorted(slots, key=lambda s: (s.weekday, s.bell_slot.lesson_number))
    parts = [
        f"{WEEKDAY_SHORT_RU[s.weekday]} {s.bell_slot.start_time:%H:%M}–{s.bell_slot.end_time:%H:%M}"
        for s in ordered
    ]
    return ", ".join(parts)[:255]


def check_group_schedule_collisions(
    *,
    study_plan: StudyPlan,
    teacher: EmployeeProfile,
    classroom: Classroom,
    start_date: date,
    slots: list[ScheduleSlotInput],
    exclude_group_id: int | None = None,
) -> dict[str, object]:
    """Проверяет коллизии расписания по преподавателю, аудитории и периодам отсутствия.

    Args:
        study_plan (StudyPlan): Учебный план (источник количества уроков).
        teacher (EmployeeProfile): Назначаемый преподаватель.
        classroom (Classroom): Назначаемая аудитория.
        start_date (date): Дата старта занятий.
        slots (list[ScheduleSlotInput]): Выбранные слоты расписания.
        exclude_group_id (int | None): ID группы, исключаемой из проверки (если применимо).

    Returns:
        dict[str, object]: Результат проверки (`has_collisions`, `end_date`, `lessons_count`, `collisions`).
    """
    lessons_count = study_plan.lessons.count()
    occurrences = _build_planned_occurrences(
        start_date=start_date,
        lessons_count=lessons_count,
        slots=slots,
    )
    end_date = occurrences[-1][0] if occurrences else start_date

    if not occurrences:
        return {
            "has_collisions": False,
            "end_date": end_date.isoformat(),
            "lessons_count": lessons_count,
            "collisions": [],
        }

    tz = timezone.get_current_timezone()
    range_start = timezone.make_aware(
        datetime.combine(occurrences[0][0], occurrences[0][1].start_time),
        tz,
    )
    range_end = timezone.make_aware(
        datetime.combine(occurrences[-1][0], occurrences[-1][1].end_time),
        tz,
    )

    active_statuses = (ScheduleStatus.PLANNED, ScheduleStatus.COMPLETED)
    teacher_schedules = list(
        Schedule.objects.select_related("group")
        .filter(
            actual_teacher=teacher,
            status__in=active_statuses,
            scheduled_start_at__lt=range_end,
            scheduled_end_at__gt=range_start,
        )
        .exclude(group_id=exclude_group_id)
    )
    classroom_schedules = list(
        Schedule.objects.select_related("group")
        .filter(
            actual_classroom=classroom,
            status__in=active_statuses,
            scheduled_start_at__lt=range_end,
            scheduled_end_at__gt=range_start,
        )
        .exclude(group_id=exclude_group_id)
    )
    teacher_unavailabilities = list(
        TeacherUnavailabilityAudit.objects.filter(
            teacher_employee=teacher,
            unavailable_from__lt=range_end,
            unavailable_to__gt=range_start,
        )
    )
    classroom_unavailabilities = list(
        ClassroomUnavailabilityAudit.objects.filter(
            classroom=classroom,
            unavailable_from__lt=range_end,
            unavailable_to__gt=range_start,
        )
    )

    collisions: list[dict[str, object]] = []
    for occ_date, bell_slot in occurrences:
        slot_start = timezone.make_aware(datetime.combine(occ_date, bell_slot.start_time), tz)
        slot_end = timezone.make_aware(datetime.combine(occ_date, bell_slot.end_time), tz)

        base_item: dict[str, object] = {
            "date": occ_date.isoformat(),
            "weekday": occ_date.weekday(),
            "weekday_label": WEEKDAY_SHORT_RU[occ_date.weekday()],
            "bell_slot_id": bell_slot.id,
            "lesson_number": bell_slot.lesson_number,
            "start_time": bell_slot.start_time.strftime("%H:%M"),
            "end_time": bell_slot.end_time.strftime("%H:%M"),
        }

        for sched in teacher_schedules:
            if sched.scheduled_start_at < slot_end and sched.scheduled_end_at > slot_start:
                collisions.append(
                    {
                        **base_item,
                        "type": "teacher_busy",
                        "detail": f"Преподаватель занят в группе {sched.group.code or sched.group.name}.",
                    }
                )
        for unav in teacher_unavailabilities:
            if unav.unavailable_from < slot_end and unav.unavailable_to > slot_start:
                collisions.append(
                    {
                        **base_item,
                        "type": "teacher_unavailable",
                        "detail": f"Преподаватель отсутствует ({unav.get_unavailability_type_display()}).",
                    }
                )
        for sched in classroom_schedules:
            if sched.scheduled_start_at < slot_end and sched.scheduled_end_at > slot_start:
                collisions.append(
                    {
                        **base_item,
                        "type": "classroom_busy",
                        "detail": f"Аудитория занята группой {sched.group.code or sched.group.name}.",
                    }
                )
        for unav in classroom_unavailabilities:
            if unav.unavailable_from < slot_end and unav.unavailable_to > slot_start:
                collisions.append(
                    {
                        **base_item,
                        "type": "classroom_unavailable",
                        "detail": "Аудитория недоступна (ремонт / ТО).",
                    }
                )

    return {
        "has_collisions": len(collisions) > 0,
        "end_date": end_date.isoformat(),
        "lessons_count": lessons_count,
        "collisions": collisions,
    }


def _copy_study_plan_to_group(study_plan: StudyPlan, group: StudyGroup) -> list[GroupLesson]:
    """
    Копирует уроки, материалы, ДЗ и контрольные точки УМК в план группы.

    Args:
        study_plan (StudyPlan): Исходный учебный план.
        group (StudyGroup): Целевая учебная группа.

    Returns:
        list[GroupLesson]: Список созданных локальных уроков группы.
    """
    plan_lessons = (
        study_plan.lessons.prefetch_related(
            "links",
            "homeworks__links",
            "checkpoints__links",
        )
        .order_by("lesson_number", "id")
    )
    created_lessons: list[GroupLesson] = []
    for src_lesson in plan_lessons:
        gl = GroupLesson.objects.create(
            group=group,
            lesson_number=src_lesson.lesson_number,
            topic=src_lesson.topic,
            description=src_lesson.description,
        )
        created_lessons.append(gl)

        for link in src_lesson.links.all():
            GroupLessonLink.objects.create(
                group_lesson=gl,
                title=link.title,
                url=link.url,
                order=link.order,
            )

        for hw in src_lesson.homeworks.all():
            ghw = GroupLessonHomework.objects.create(
                group_lesson=gl,
                title=hw.title,
                description=hw.description,
                order=hw.order,
            )
            for hw_link in hw.links.all():
                GroupHomeworkLink.objects.create(
                    homework=ghw,
                    title=hw_link.title,
                    url=hw_link.url,
                    order=hw_link.order,
                )

        for cp in src_lesson.checkpoints.all():
            gcp = GroupLessonCheckpoint.objects.create(
                group_lesson=gl,
                title=cp.title,
                description=cp.description,
                order=cp.order,
            )
            for cp_link in cp.links.all():
                GroupCheckpointLink.objects.create(
                    checkpoint=gcp,
                    title=cp_link.title,
                    url=cp_link.url,
                    order=cp_link.order,
                )

    return created_lessons


@transaction.atomic
def create_study_group(
    *,
    code: str,
    study_plan: StudyPlan,
    teacher: EmployeeProfile,
    classroom: Classroom,
    start_date: date,
    slots: list[ScheduleSlotInput],
    lifecycle_status: str = StudyGroupLifecycleStatus.OPEN_SET,
    is_enrollment_open: bool = True,
) -> StudyGroup:
    """Создаёт учебную группу, копирует УМК и генерирует расписание занятий.

    Args:
        code (str): Уникальный код / название группы.
        study_plan (StudyPlan): Активный учебный план (УМК).
        teacher (EmployeeProfile): Основной преподаватель.
        classroom (Classroom): Аудитория по умолчанию.
        start_date (date): Дата старта занятий.
        slots (list[ScheduleSlotInput]): Непустой список регулярных слотов расписания.
        lifecycle_status (str): Начальный статус (`open_set` или `active`).
        is_enrollment_open (bool): Признак открытости набора в группу.

    Returns:
        StudyGroup: Созданная учебная группа.

    Raises:
        ValidationError: При неактивном плане/преподавателе/аудитории или пустых слотах.
        GroupConflictError: При дубликате кода группы или обнаружении коллизий.
    """
    clean_code = code.strip()
    if not clean_code:
        raise ValidationError({"code": "Код группы не может быть пустым."})
    if not study_plan.is_active:
        raise ValidationError({"study_plan_id": "Нельзя выбрать архивный учебный план."})
    if teacher.role != EmployeeRole.TEACHER or not teacher.is_active:
        raise ValidationError(
            {"default_teacher_id": "Выбранный сотрудник не является активным преподавателем."}
        )
    if not classroom.is_active:
        raise ValidationError({"default_classroom_id": "Выбранная аудитория находится в архиве."})
    if not slots:
        raise ValidationError({"slots": "Выберите хотя бы один временной слот расписания."})

    if StudyGroup.objects.filter(code__iexact=clean_code).exists():
        raise GroupConflictError("Группа с таким кодом уже существует.")

    collision_result = check_group_schedule_collisions(
        study_plan=study_plan,
        teacher=teacher,
        classroom=classroom,
        start_date=start_date,
        slots=slots,
    )
    if collision_result["has_collisions"]:
        raise GroupConflictError(
            "Обнаружены коллизии в расписании. Выберите другие слоты, преподавателя или аудиторию.",
            collisions=collision_result["collisions"],  # type: ignore[arg-type]
        )

    end_date = date.fromisoformat(str(collision_result["end_date"]))
    capacity = study_plan.max_students or 12
    age_label = (
        f"{study_plan.age_category.age_from}–{study_plan.age_category.age_to} лет"
        if study_plan.age_category
        else ""
    )

    group = StudyGroup.objects.create(
        code=clean_code,
        name=clean_code,
        language=study_plan.language,
        level=study_plan.level,
        age_category=age_label,
        age_category_ref=study_plan.age_category,
        default_teacher=teacher,
        default_classroom=classroom,
        study_plan=study_plan,
        schedule_summary=_format_schedule_summary(slots),
        start_date=start_date,
        end_date=end_date,
        capacity=capacity,
        lifecycle_status=lifecycle_status,
        is_enrollment_open=is_enrollment_open,
    )

    for slot_item in slots:
        GroupScheduleSlot.objects.create(
            group=group,
            weekday=slot_item.weekday,
            bell_slot=slot_item.bell_slot,
        )

    group_lessons = _copy_study_plan_to_group(study_plan, group)
    occurrences = _build_planned_occurrences(
        start_date=start_date,
        lessons_count=len(group_lessons),
        slots=slots,
    )
    tz = timezone.get_current_timezone()
    for lesson_obj, (occ_date, bell_slot) in zip(group_lessons, occurrences, strict=False):
        Schedule.objects.create(
            group=group,
            group_lesson=lesson_obj,
            actual_teacher=teacher,
            actual_classroom=classroom,
            bell_slot=bell_slot,
            scheduled_start_at=timezone.make_aware(
                datetime.combine(occ_date, bell_slot.start_time),
                tz,
            ),
            scheduled_end_at=timezone.make_aware(
                datetime.combine(occ_date, bell_slot.end_time),
                tz,
            ),
            status=ScheduleStatus.PLANNED,
        )

    if lifecycle_status == StudyGroupLifecycleStatus.ACTIVE:
        notify_study_group_schedule_changed()

    return group


@transaction.atomic
def archive_study_group(group: StudyGroup) -> StudyGroup:
    """Переводит учебную группу в архив.

    Args:
        group (StudyGroup): Целевая учебная группа.

    Returns:
        StudyGroup: Обновлённая учебная группа в статусе `archived`.

    Raises:
        GroupConflictError: Если группа уже находится в архиве.
    """
    locked = StudyGroup.objects.select_for_update().get(pk=group.pk)
    if locked.lifecycle_status == StudyGroupLifecycleStatus.ARCHIVED:
        raise GroupConflictError("Учебная группа уже находится в архиве.")
    locked.lifecycle_status = StudyGroupLifecycleStatus.ARCHIVED
    locked.is_enrollment_open = False
    locked.archived_at = timezone.now()
    locked.save(
        update_fields=["lifecycle_status", "is_enrollment_open", "archived_at", "updated_at"]
    )
    return locked


@transaction.atomic
def set_group_enrollment_open(*, group: StudyGroup, is_open: bool) -> StudyGroup:
    """Открывает или закрывает набор учеников в учебную группу.

    Args:
        group (StudyGroup): Целевая учебная группа.
        is_open (bool): Целевое состояние набора (`True` — открыть, `False` — закрыть).

    Returns:
        StudyGroup: Обновлённая учебная группа.

    Raises:
        GroupConflictError: Если группа в архиве, завершена или уже заполнена при открытии.
    """
    locked = StudyGroup.objects.select_for_update().get(pk=group.pk)
    if locked.lifecycle_status == StudyGroupLifecycleStatus.ARCHIVED:
        raise GroupConflictError("Нельзя изменять набор в архивной группе.")
    if locked.lifecycle_status == StudyGroupLifecycleStatus.COMPLETED:
        raise GroupConflictError("Нельзя изменять набор в завершённой группе.")
    if is_open:
        active_count = GroupMember.objects.filter(group=locked, is_active=True).count()
        if active_count >= locked.capacity:
            raise GroupConflictError("Группа заполнена (достигнут лимит вместимости).")
    locked.is_enrollment_open = is_open
    locked.save(update_fields=["is_enrollment_open", "updated_at"])
    return locked


def get_occupied_schedule_slots(
    start_date: date,
    end_date: date | None = None,
    teacher: EmployeeProfile | None = None,
    classroom: Classroom | None = None,
) -> list[dict[str, int]]:
    """Возвращает заранее занятые слоты (weekday, bell_slot_id) для преподавателя и аудитории.

    Args:
        start_date (date): Дата старта занятий.
        end_date (date | None): Дата окончания периода проверки (если известна).
        teacher (EmployeeProfile | None): Преподаватель (если выбран).
        classroom (Classroom | None): Аудитория (если выбрана).

    Returns:
        list[dict[str, int]]: Список занятых комбинаций `weekday` и `bell_slot_id`.
    """
    if teacher is None and classroom is None:
        return []

    effective_end = (
        end_date
        if end_date is not None and end_date >= start_date
        else start_date + timedelta(days=90)
    )
    tz = timezone.get_current_timezone()
    range_start = timezone.make_aware(datetime.combine(start_date, time.min), tz)
    range_end = timezone.make_aware(datetime.combine(effective_end, time.max), tz)

    bell_slots = list(BellSchedule.objects.filter(is_active=True).order_by("lesson_number"))
    if not bell_slots:
        return []

    resource_filter = Q()
    if teacher is not None:
        resource_filter |= Q(actual_teacher=teacher)
    if classroom is not None:
        resource_filter |= Q(actual_classroom=classroom)

    occupied_keys: set[tuple[int, int]] = set()
    active_statuses = (ScheduleStatus.PLANNED, ScheduleStatus.COMPLETED)
    schedules = Schedule.objects.filter(
        resource_filter,
        status__in=active_statuses,
        scheduled_start_at__lt=range_end,
        scheduled_end_at__gt=range_start,
    ).only("bell_slot_id", "scheduled_start_at", "scheduled_end_at")

    for sched in schedules:
        local_start = timezone.localtime(sched.scheduled_start_at, tz)
        local_end = timezone.localtime(sched.scheduled_end_at, tz)
        weekday = local_start.weekday()
        if sched.bell_slot_id is not None:
            occupied_keys.add((weekday, sched.bell_slot_id))
        sched_start_time = local_start.time()
        sched_end_time = local_end.time()
        for bs in bell_slots:
            if bs.start_time < sched_end_time and bs.end_time > sched_start_time:
                occupied_keys.add((weekday, bs.id))

    unavailability_intervals: list[tuple[datetime, datetime]] = []
    if teacher is not None:
        for item in TeacherUnavailabilityAudit.objects.filter(
            teacher_employee=teacher,
            unavailable_from__lt=range_end,
            unavailable_to__gt=range_start,
        ):
            unavailability_intervals.append((item.unavailable_from, item.unavailable_to))
    if classroom is not None:
        for item in ClassroomUnavailabilityAudit.objects.filter(
            classroom=classroom,
            unavailable_from__lt=range_end,
            unavailable_to__gt=range_start,
        ):
            unavailability_intervals.append((item.unavailable_from, item.unavailable_to))

    for u_from, u_to in unavailability_intervals:
        local_from = timezone.localtime(u_from, tz)
        local_to = timezone.localtime(u_to, tz)
        cur_day = max(start_date, local_from.date())
        last_day = min(effective_end, local_to.date())
        while cur_day <= last_day:
            weekday = cur_day.weekday()
            for bs in bell_slots:
                slot_start = timezone.make_aware(datetime.combine(cur_day, bs.start_time), tz)
                slot_end = timezone.make_aware(datetime.combine(cur_day, bs.end_time), tz)
                if u_from < slot_end and u_to > slot_start:
                    occupied_keys.add((weekday, bs.id))
            cur_day += timedelta(days=1)

    return [
        {"weekday": w, "bell_slot_id": b}
        for w, b in sorted(occupied_keys)
    ]


def get_order_violated_schedule_ids(
    group: StudyGroup,
    preloaded_schedules: list[Schedule] | None = None,
) -> set[int]:
    """Определяет ID занятий группы, у которых нарушен порядок номеров уроков.

    Args:
        group (StudyGroup): Целевая учебная группа.
        preloaded_schedules (list[Schedule] | None): Предзагруженные занятия группы.

    Returns:
        set[int]: Множество ID записей `Schedule` с нарушенным порядком.
    """
    if preloaded_schedules is not None:
        ordered = sorted(
            (s for s in preloaded_schedules if s.status != ScheduleStatus.CANCELED),
            key=lambda s: (s.scheduled_start_at, s.id),
        )
    else:
        ordered = list(
            Schedule.objects.filter(group=group)
            .exclude(status=ScheduleStatus.CANCELED)
            .select_related("group_lesson")
            .order_by("scheduled_start_at", "id")
        )

    violated: set[int] = set()
    max_seen = -1
    for sched in ordered:
        num = sched.group_lesson.lesson_number if sched.group_lesson else None
        if num is None:
            continue
        if num < max_seen:
            violated.add(sched.id)
        else:
            max_seen = num

    min_seen = 10**9
    for sched in reversed(ordered):
        num = sched.group_lesson.lesson_number if sched.group_lesson else None
        if num is None:
            continue
        if sched.is_rescheduled and num > min_seen:
            violated.add(sched.id)
        min_seen = min(min_seen, num)
    return violated


def notify_upcoming_group_missing_consents(
    *,
    group: StudyGroup,
    member: GroupMember,
    missing_consents: list[str],
) -> None:
    """Заглушка уведомления за 1 день до старта группы о неподписанных согласиях (63-ФЗ / 152-ФЗ).

    Args:
        group (StudyGroup): Учебная группа, стартующая завтра.
        member (GroupMember): Участник группы без полного комплекта согласий.
        missing_consents (list[str]): Список отсутствующих документов.
    """
    logger.warning(
        "[STUB NOTIFICATION] Группа %s (#%s) стартует %s: у клиента #%s не подписаны %s",
        group.code or group.name,
        group.pk,
        group.start_date,
        member.client_id,
        ", ".join(missing_consents),
    )


def block_unconsented_group_members(group: StudyGroup) -> int:
    """Блокирует доступ к активной группе ученикам без подписанных 63-ФЗ и 152-ФЗ.

    Args:
        group (StudyGroup): Учебная группа в статусе `active`.

    Returns:
        int: Количество заблокированных участников группы.
    """
    blocked_count = 0
    members = list(
        GroupMember.objects.filter(
            group=group,
            is_active=True,
            is_access_blocked=False,
        ).select_related("client")
    )
    for member in members:
        missing = get_missing_required_consents(member.client)
        if not missing:
            continue
        reason = f"Не подписаны: {', '.join(missing)}"
        member.is_access_blocked = True
        member.access_blocked_reason = reason[:255]
        member.save(update_fields=["is_access_blocked", "access_blocked_reason"])
        GroupMembershipAudit.objects.create(
            group_member=member,
            action_type=GroupMembershipAction.BLOCKED,
            to_group=group,
            reason=reason,
        )
        blocked_count += 1
    return blocked_count


@transaction.atomic
def sync_study_group_lifecycles(
    now: datetime | None = None,
    *,
    transition_start: bool = True,
    transition_complete: bool = True,
) -> dict[str, int]:
    """Синхронизирует статусы жизненного цикла учебных групп по расписанию.

    Args:
        now (datetime | None): Опорное время проверки (по умолчанию `timezone.now()`).
        transition_start (bool): Переводить ли `open_set` -> `active` при `start_date <= today`.
        transition_complete (bool): Переводить ли `active` -> `completed` после последнего урока.

    Returns:
        dict[str, int]: Счётчики переходов и проверок согласий (`started`, `completed`, `consent_warnings`, `blocked_members`).
    """
    current_now = now or timezone.now()
    today = timezone.localdate(current_now)
    started_count = 0
    completed_count = 0
    consent_warnings = 0
    blocked_members = 0

    if transition_start:
        # 1. За 1 день до старта группы формируем уведомления-заглушки по отсутствующим согласиям.
        tomorrow = today + timedelta(days=1)
        upcoming_groups = StudyGroup.objects.filter(
            lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
            start_date=tomorrow,
        )
        for upcoming_group in upcoming_groups:
            upcoming_members = (
                GroupMember.objects.filter(group=upcoming_group, is_active=True)
                .select_related("client")
            )
            for member in upcoming_members:
                missing = get_missing_required_consents(member.client)
                if missing:
                    notify_upcoming_group_missing_consents(
                        group=upcoming_group,
                        member=member,
                        missing_consents=missing,
                    )
                    consent_warnings += 1

        # 2. В день открытия группы переводим её в active и блокируем доступ ученикам без 63-ФЗ/152-ФЗ.
        candidates_to_start = StudyGroup.objects.select_for_update(skip_locked=True).filter(
            lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
            start_date__isnull=False,
            start_date__lte=today,
        )
        for group in candidates_to_start:
            group.lifecycle_status = StudyGroupLifecycleStatus.ACTIVE
            group.save(update_fields=["lifecycle_status", "updated_at"])
            started_count += 1
            blocked_members += block_unconsented_group_members(group)

        # 3. Для уже активных групп также доблокируем участников без 63-ФЗ/152-ФЗ (если появились).
        for active_group in StudyGroup.objects.select_for_update(skip_locked=True).filter(
            lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
        ):
            blocked_members += block_unconsented_group_members(active_group)

    if transition_complete:
        candidates_to_complete = StudyGroup.objects.select_for_update(skip_locked=True).filter(
            lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
        )
        for group in candidates_to_complete:
            last_end = (
                Schedule.objects.filter(group=group)
                .exclude(status=ScheduleStatus.CANCELED)
                .aggregate(last_end=Max("scheduled_end_at"))["last_end"]
            )
            should_complete = (last_end is not None and last_end <= current_now) or (
                last_end is None and group.end_date is not None and group.end_date < today
            )
            if should_complete:
                group.lifecycle_status = StudyGroupLifecycleStatus.COMPLETED
                group.is_enrollment_open = False
                group.save(
                    update_fields=["lifecycle_status", "is_enrollment_open", "updated_at"]
                )
                completed_count += 1

    if started_count > 0:
        notify_study_group_schedule_changed()

    return {
        "started": started_count,
        "completed": completed_count,
        "consent_warnings": consent_warnings,
        "blocked_members": blocked_members,
    }


SCHEDULE_NOTIFY_CHANNEL = "study_group_schedule_changed"


def notify_study_group_schedule_changed() -> None:
    """Уведомляет планировщик через PostgreSQL NOTIFY об изменении расписания активных групп."""
    if connection.vendor != "postgresql":
        return

    def _send() -> None:
        """Отправляет уведомление NOTIFY в PostgreSQL после фиксации транзакции."""
        with connection.cursor() as cursor:
            cursor.execute(f"NOTIFY {SCHEDULE_NOTIFY_CHANNEL}")

    transaction.on_commit(_send)


def get_next_group_completion_at() -> datetime | None:
    """Возвращает ближайшее время окончания последнего неотменённого урока активных групп."""
    row = (
        StudyGroup.objects.filter(lifecycle_status=StudyGroupLifecycleStatus.ACTIVE)
        .annotate(
            last_end=Max(
                "schedules__scheduled_end_at",
                filter=~Q(schedules__status=ScheduleStatus.CANCELED),
            )
        )
        .filter(last_end__isnull=False)
        .aggregate(next_end=Min("last_end"))
    )
    return row["next_end"]
