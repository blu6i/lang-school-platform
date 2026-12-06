"""Представления API общего календаря, дневного расписания и занятости аудиторий/преподавателей."""

import calendar
from collections import defaultdict
from datetime import date, datetime, time

from django.db.models import Count, Q, QuerySet
from django.utils import timezone
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.dictionaries.models import BellSchedule, Classroom
from src.education.group_services import get_order_violated_schedule_ids
from src.education.group_views import IsManagerOrTeacherRead
from src.education.models import (
    AttendanceStatus,
    ElectronicJournal,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
)
from src.users.models import EmployeeProfile, EmployeeRole


def _teacher_scope(request: Request) -> EmployeeProfile | None:
    """Возвращает профиль преподавателя, если запрос ограничивается только его уроками.

    Args:
        request (Request): Входящий HTTP-запрос DRF.

    Returns:
        EmployeeProfile | None: Профиль преподавателя или `None` для менеджера/админа.
    """
    user = request.user
    emp = getattr(user, "employee_profile", None)
    if not user.is_superuser and emp is not None and emp.role == EmployeeRole.TEACHER:
        return emp
    return None


def _format_fio(emp: EmployeeProfile | None) -> str | None:
    """Форматирует ФИО сотрудника для отображения в расписании.

    Args:
        emp (EmployeeProfile | None): Профиль сотрудника или `None`.

    Returns:
        str | None: Отформатированное ФИО (или email) либо `None`.
    """
    if emp is None:
        return None
    u = emp.user
    return f"{u.last_name} {u.first_name} {u.middle_name}".strip() or u.email


def _resolve_effective_status(sched: Schedule, now: datetime) -> str:
    """Вычисляет отображаемый статус занятия с учётом `in_progress`.

    Args:
        sched (Schedule): Запись занятия в расписании.
        now (datetime): Текущее время с учётом часового пояса.

    Returns:
        str: Код статуса (`canceled`, `completed`, `in_progress` или `planned`).
    """
    if sched.status == ScheduleStatus.CANCELED:
        return "canceled"
    if sched.status == ScheduleStatus.COMPLETED:
        return "completed"
    if sched.scheduled_start_at <= now < sched.scheduled_end_at:
        return "in_progress"
    return "planned"


def _parse_iso_date(raw: str | None, default_date: date) -> date | None:
    """Парсит дату YYYY-MM-DD или возвращает `None` при неверном формате.

    Args:
        raw (str | None): Сырая строка даты из query-параметра.
        default_date (date): Дата по умолчанию, если строка пустая.

    Returns:
        date | None: Распознанная дата или `None` при ошибке формата.
    """
    if not raw:
        return default_date
    try:
        return date.fromisoformat(raw.strip())
    except ValueError:
        return None


def _base_day_queryset(target_date: date, teacher_emp: EmployeeProfile | None) -> QuerySet[Schedule]:
    """Возвращает базовый QuerySet занятий на указанную календарную дату.

    Args:
        target_date (date): Целевая календарная дата.
        teacher_emp (EmployeeProfile | None): Преподаватель для ограничения выборки.

    Returns:
        QuerySet[Schedule]: Отсортированный QuerySet занятий за день.
    """
    tz = timezone.get_current_timezone()
    day_start = timezone.make_aware(datetime.combine(target_date, time.min), tz)
    day_end = timezone.make_aware(datetime.combine(target_date, time.max), tz)
    qs = (
        Schedule.objects.select_related(
            "group",
            "group__study_plan",
            "group__study_plan__language",
            "group__study_plan__level",
            "group_lesson",
            "actual_teacher",
            "actual_teacher__user",
            "actual_classroom",
            "bell_slot",
        )
        .filter(scheduled_start_at__gte=day_start, scheduled_start_at__lte=day_end)
        .order_by("scheduled_start_at", "id")
    )
    if teacher_emp is not None:
        qs = qs.filter(actual_teacher=teacher_emp)
    return qs


def _serialize_overview_lesson(
    sched: Schedule,
    now: datetime,
    enrolled_map: dict[int, int],
    violated_ids: set[int],
    attendance_map: dict[int, tuple[int, int]] | None = None,
) -> dict[str, object]:
    """Сериализует занятие для дневного списка, сетки занятости и модалки урока.

    Args:
        sched (Schedule): Запись занятия в расписании.
        now (datetime): Текущее время для расчёта `in_progress`.
        enrolled_map (dict[int, int]): Карта количества активных учеников по ID группы.
        violated_ids (set[int]): Множество ID занятий с нарушенным порядком уроков.
        attendance_map (dict[int, tuple[int, int]] | None): Карта явки `(present, marked)` по ID занятия.

    Returns:
        dict[str, object]: Словарь сериализованных полей занятия.
    """
    group = sched.group
    plan = group.study_plan
    enrolled_count = enrolled_map.get(group.id, 0)
    eff_status = _resolve_effective_status(sched, now)
    item: dict[str, object] = {
        "id": sched.id,
        "group_id": group.id,
        "group_code": group.code,
        "group_name": group.name,
        "group_archived": group.lifecycle_status == StudyGroupLifecycleStatus.ARCHIVED,
        "language_name": plan.language.name if plan and plan.language else "",
        "level_code": plan.level.code if plan and plan.level else "",
        "level_name": plan.level.name if plan and plan.level else "",
        "lesson_number": sched.group_lesson.lesson_number if sched.group_lesson else None,
        "topic": sched.group_lesson.topic if sched.group_lesson else "",
        "teacher_id": sched.actual_teacher_id,
        "teacher_name": _format_fio(sched.actual_teacher),
        "classroom_id": sched.actual_classroom_id,
        "classroom_name": sched.actual_classroom.name if sched.actual_classroom else None,
        "classroom_capacity": sched.actual_classroom.capacity if sched.actual_classroom else None,
        "bell_slot_id": sched.bell_slot_id,
        "scheduled_start_at": sched.scheduled_start_at,
        "scheduled_end_at": sched.scheduled_end_at,
        "status": sched.status,
        "effective_status": eff_status,
        "is_rescheduled": sched.is_rescheduled,
        "is_order_violated": sched.id in violated_ids,
        "enrolled_count": enrolled_count,
    }
    if attendance_map is not None:
        present_cnt, marked_cnt = attendance_map.get(sched.id, (0, 0))
        item["attendance_present"] = present_cnt
        item["attendance_marked"] = marked_cnt
        item["attendance_total"] = enrolled_count
        item["attendance_percent"] = (
            round((present_cnt / enrolled_count) * 100) if enrolled_count > 0 and marked_cnt > 0 else None
        )
    return item


class ScheduleCalendarHeatmapView(APIView):
    """Возвращает тепловую карту количества занятий по дням выбранного месяца."""

    permission_classes = (IsManagerOrTeacherRead,)

    def get(self, request: Request) -> Response:
        """Возвращает количество активных (неотменённых) занятий по каждому дню месяца.

        Args:
            request (Request): Входящий HTTP-запрос DRF.

        Returns:
            Response: JSON с месяцем, максимумом и списком дней.
        """
        raw_month = (request.query_params.get("month") or "").strip()
        if not raw_month:
            today = timezone.localdate()
            year, month = today.year, today.month
        else:
            parts = raw_month.split("-")
            if len(parts) != 2 or not (parts[0].isdigit() and parts[1].isdigit()):
                return Response(
                    {"detail": "Неверный формат месяца. Используйте YYYY-MM."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            year, month = int(parts[0]), int(parts[1])
            if year < 2000 or year > 2100 or month < 1 or month > 12:
                return Response(
                    {"detail": "Неверный месяц или год."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        _, days_in_month = calendar.monthrange(year, month)
        first_day = date(year, month, 1)
        last_day = date(year, month, days_in_month)
        tz = timezone.get_current_timezone()
        range_start = timezone.make_aware(datetime.combine(first_day, time.min), tz)
        range_end = timezone.make_aware(datetime.combine(last_day, time.max), tz)

        qs = Schedule.objects.filter(
            scheduled_start_at__gte=range_start,
            scheduled_start_at__lte=range_end,
        ).exclude(status=ScheduleStatus.CANCELED)

        teacher_emp = _teacher_scope(request)
        if teacher_emp is not None:
            qs = qs.filter(actual_teacher=teacher_emp)

        counts_by_day: dict[str, int] = defaultdict(int)
        for start_at in qs.values_list("scheduled_start_at", flat=True):
            local_day = timezone.localtime(start_at, tz).date().isoformat()
            counts_by_day[local_day] += 1

        days_payload = []
        max_count = 0
        for day_num in range(1, days_in_month + 1):
            d_iso = date(year, month, day_num).isoformat()
            cnt = counts_by_day.get(d_iso, 0)
            max_count = max(max_count, cnt)
            days_payload.append({"date": d_iso, "lessons_count": cnt})

        return Response(
            {
                "month": f"{year:04d}-{month:02d}",
                "max_lessons_count": max_count,
                "days": days_payload,
            },
            status=status.HTTP_200_OK,
        )


class ScheduleDayLessonsView(APIView):
    """Возвращает список уроков за выбранный день с фильтрацией и показателем явки."""

    permission_classes = (IsManagerOrTeacherRead,)

    def get(self, request: Request) -> Response:
        """Возвращает дневное расписание, счётчики статусов и данные явки.

        Args:
            request (Request): Входящий HTTP-запрос DRF.

        Returns:
            Response: JSON со счётчиками и списком занятий за день.
        """
        target_date = _parse_iso_date(request.query_params.get("date"), timezone.localdate())
        if target_date is None:
            return Response(
                {"detail": "Неверный формат даты. Используйте YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        teacher_emp = _teacher_scope(request)
        qs = _base_day_queryset(target_date, teacher_emp)

        params = request.query_params
        if (teacher_id := params.get("teacher")) and teacher_id.isdigit() and teacher_emp is None:
            qs = qs.filter(actual_teacher_id=int(teacher_id))
        if (classroom_id := params.get("classroom")) and classroom_id.isdigit():
            qs = qs.filter(actual_classroom_id=int(classroom_id))
        if (language_id := params.get("language")) and language_id.isdigit():
            qs = qs.filter(group__study_plan__language_id=int(language_id))
        if search := (params.get("search") or "").strip():
            qs = qs.filter(
                Q(group__code__icontains=search)
                | Q(group__name__icontains=search)
                | Q(group_lesson__topic__icontains=search)
            )

        all_items = list(qs)
        now = timezone.now()
        counts = {"all": len(all_items), "planned": 0, "in_progress": 0, "completed": 0, "canceled": 0}
        status_by_id: dict[int, str] = {}
        for sched in all_items:
            eff = _resolve_effective_status(sched, now)
            status_by_id[sched.id] = eff
            counts[eff] += 1

        status_filter = (params.get("status") or "all").strip().lower()
        if status_filter in ("planned", "in_progress", "completed", "canceled"):
            filtered = [s for s in all_items if status_by_id[s.id] == status_filter]
        else:
            filtered = all_items

        group_ids = {s.group_id for s in filtered}
        enrolled_map: dict[int, int] = {}
        if group_ids:
            for row in (
                Schedule.objects.filter(group_id__in=group_ids)
                .values("group_id")
                .annotate(
                    cnt=Count(
                        "group__members",
                        filter=Q(group__members__is_active=True),
                        distinct=True,
                    )
                )
            ):
                enrolled_map[row["group_id"]] = row["cnt"]

        violated_ids: set[int] = set()
        for gid in group_ids:
            violated_ids.update(get_order_violated_schedule_ids(StudyGroup(id=gid)))

        sched_ids = [s.id for s in filtered]
        attendance_map: dict[int, tuple[int, int]] = {}
        if sched_ids:
            records = ElectronicJournal.objects.filter(schedule_id__in=sched_ids).values(
                "schedule_id", "attendance_status"
            )
            tmp_att: dict[int, list[int]] = defaultdict(lambda: [0, 0])
            for rec in records:
                sid = rec["schedule_id"]
                if rec["attendance_status"]:
                    tmp_att[sid][1] += 1
                    if rec["attendance_status"] == AttendanceStatus.PRESENT:
                        tmp_att[sid][0] += 1
            for sid, pair in tmp_att.items():
                attendance_map[sid] = (pair[0], pair[1])

        results = [
            _serialize_overview_lesson(
                sched=s,
                now=now,
                enrolled_map=enrolled_map,
                violated_ids=violated_ids,
                attendance_map=attendance_map,
            )
            for s in filtered
        ]

        return Response(
            {
                "date": target_date.isoformat(),
                "count": len(results),
                "counts": counts,
                "results": results,
            },
            status=status.HTTP_200_OK,
        )


class ScheduleOccupancyGridView(APIView):
    """Возвращает данные для сеток занятости аудиторий и преподавателей на дату."""

    permission_classes = (IsManagerOrTeacherRead,)

    def get(self, request: Request) -> Response:
        """Возвращает звонки, список аудиторий/преподавателей и занятия на выбранную дату.

        Args:
            request (Request): Входящий HTTP-запрос DRF.

        Returns:
            Response: JSON с данными для матриц занятости.
        """
        target_date = _parse_iso_date(request.query_params.get("date"), timezone.localdate())
        if target_date is None:
            return Response(
                {"detail": "Неверный формат даты. Используйте YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        teacher_emp = _teacher_scope(request)
        bell_slots = list(
            BellSchedule.objects.filter(is_active=True)
            .order_by("lesson_number")
            .values("id", "lesson_number", "start_time", "end_time")
        )
        bell_payload = [
            {
                "id": b["id"],
                "lesson_number": b["lesson_number"],
                "start_time": b["start_time"].strftime("%H:%M"),
                "end_time": b["end_time"].strftime("%H:%M"),
            }
            for b in bell_slots
        ]

        lessons = list(_base_day_queryset(target_date, teacher_emp))
        now = timezone.now()

        group_ids = {s.group_id for s in lessons}
        enrolled_map: dict[int, int] = {}
        violated_ids: set[int] = set()
        if group_ids:
            for row in (
                Schedule.objects.filter(group_id__in=group_ids)
                .values("group_id")
                .annotate(
                    cnt=Count(
                        "group__members",
                        filter=Q(group__members__is_active=True),
                        distinct=True,
                    )
                )
            ):
                enrolled_map[row["group_id"]] = row["cnt"]
            for gid in group_ids:
                violated_ids.update(get_order_violated_schedule_ids(StudyGroup(id=gid)))

        if teacher_emp is not None:
            classrooms_payload = []
            teachers_payload = [{"id": teacher_emp.id, "full_name": _format_fio(teacher_emp) or ""}]
        else:
            classrooms_payload = list(
                Classroom.objects.filter(is_active=True)
                .order_by("name", "id")
                .values("id", "name", "capacity")
            )
            teachers_qs = (
                EmployeeProfile.objects.select_related("user")
                .filter(role=EmployeeRole.TEACHER, is_active=True)
                .order_by("user__last_name", "user__first_name", "id")
            )
            teachers_payload = [
                {"id": emp.id, "full_name": _format_fio(emp) or ""}
                for emp in teachers_qs
            ]

        lessons_payload = [
            _serialize_overview_lesson(
                sched=s,
                now=now,
                enrolled_map=enrolled_map,
                violated_ids=violated_ids,
            )
            for s in lessons
        ]

        return Response(
            {
                "date": target_date.isoformat(),
                "bell_slots": bell_payload,
                "classrooms": classrooms_payload,
                "teachers": teachers_payload,
                "lessons": lessons_payload,
            },
            status=status.HTTP_200_OK,
        )
