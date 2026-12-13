"""Представления API для вкладки «Обучение» клиента, планируемых пропусков и KPI-модалок."""

from datetime import date

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.core.date_parsing import parse_iso_date
from src.core.pagination import StandardResultsSetPagination
from src.core.permissions import IsManager
from src.education.client_learning_services import (
    create_client_planned_absence,
    revoke_client_planned_absence,
)
from src.education.group_services import WEEKDAY_SHORT_RU, GroupConflictError
from src.education.models import (
    AttendanceStatus,
    ClientPlannedAbsence,
    ElectronicJournal,
    GroupMember,
    PlannedAbsenceStatus,
    Schedule,
    ScheduleStatus,
    StudyGroupLifecycleStatus,
)
from src.users.models import ClientProfile


class PlannedAbsenceCreateSerializer(serializers.Serializer):
    """Входной сериализатор оформления планируемого пропуска клиента."""

    absent_from = serializers.DateField()
    absent_to = serializers.DateField()
    group_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
    )
    description = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        default="",
    )


class PlannedAbsenceRevokeSerializer(serializers.Serializer):
    """Входной сериализатор отзыва планируемого пропуска клиента."""

    reason_type = serializers.ChoiceField(choices=("mistake", "early_return"))
    comment = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        default="",
    )


def _format_grade(grade_value: int | None, special_symbol: str | None) -> str | None:
    """Форматирует оценку или спецсимвол (`Н`/`У`) для вывода в интерфейсе.

    Args:
        grade_value (int | None): Числовая оценка (`2..5`).
        special_symbol (str | None): Символьная отметка (`Н` или `У`).

    Returns:
        str | None: Строковое представление оценки или `None`.
    """
    if grade_value is not None:
        return str(grade_value)
    if special_symbol:
        return special_symbol
    return None


def _parse_optional_iso_date(raw: str | None) -> tuple[date | None, bool]:
    """Парсит опциональную ISO-дату `YYYY-MM-DD`.

    Args:
        raw (str | None): Сырая строка query-параметра.

    Returns:
        tuple[date | None, bool]: Распознанная дата (или `None`) и флаг валидности.
    """
    if not raw or not raw.strip():
        return None, True
    parsed = parse_iso_date(raw)
    return parsed, parsed is not None


def _resolve_lesson_attendance(
    sched: Schedule,
    journal: ElectronicJournal | None,
    active_absence_by_group: dict[int, list[ClientPlannedAbsence]],
    tz: object,
) -> tuple[str, str]:
    """Определяет статус посещаемости урока и комментарий/причину для клиента.

    Args:
        sched (Schedule): Занятие учебной группы.
        journal (ElectronicJournal | None): Запись журнала для ученика (если есть).
        active_absence_by_group (dict[int, list[ClientPlannedAbsence]]): Активные пропуски по группам.
        tz (object): Текущий часовой пояс проекта.

    Returns:
        tuple[str, str]: Статус (`present`, `absent_excused`, `absent_unexcused`, `planned`) и комментарий.
    """
    local_date = timezone.localtime(sched.scheduled_start_at, tz).date()  # type: ignore[arg-type]
    if journal is not None:
        return journal.attendance_status, journal.comment
    for abs_item in active_absence_by_group.get(sched.group_id, []):
        if abs_item.absent_from <= local_date <= abs_item.absent_to:
            return AttendanceStatus.ABSENT_EXCUSED, abs_item.description
    return "planned", ""


def _collect_client_lesson_rows(
    *,
    client: ClientProfile,
    group_filter_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> tuple[
    list[dict[str, object]],
    dict[str, int],
    dict[int, dict[str, int]],
    dict[int, list[ClientPlannedAbsence]],
]:
    """Собирает все уроки клиента по его группам, статистику KPI и данные журнала.

    Args:
        client (ClientProfile): Целевой профиль клиента.
        group_filter_id (int | None): Фильтр по конкретной группе (если задан).
        date_from (date | None): Нижняя граница периода дат.
        date_to (date | None): Верхняя граница периода дат.

    Returns:
        tuple: Список уроков, общий KPI, статистика по группам и карта активных пропусков.
    """
    memberships = list(
        GroupMember.objects.select_related("group", "group__language")
        .filter(client=client)
        .order_by("-is_active", "-enrolled_at", "-id")
    )
    member_group_ids = [m.group_id for m in memberships if not m.is_access_blocked]
    if not member_group_ids:
        empty_kpi = {
            "total_lessons": 0,
            "attended_lessons": 0,
            "excused_absences": 0,
            "unexcused_absences": 0,
            "attendance_percent": 0,
        }
        return [], empty_kpi, {}, {}

    active_absences = list(
        ClientPlannedAbsence.objects.prefetch_related("groups")
        .filter(client=client, status=PlannedAbsenceStatus.ACTIVE)
        .order_by("-absent_from", "-id")
    )
    active_absence_by_group: dict[int, list[ClientPlannedAbsence]] = {}
    for abs_item in active_absences:
        for grp in abs_item.groups.all():
            active_absence_by_group.setdefault(grp.id, []).append(abs_item)

    tz = timezone.get_current_timezone()
    now = timezone.now()

    sched_qs = (
        Schedule.objects.select_related("group", "group_lesson")
        .filter(group_id__in=member_group_ids)
        .exclude(status=ScheduleStatus.CANCELED)
        .order_by("-scheduled_start_at", "-id")
    )
    all_schedules = list(sched_qs)
    sched_ids = [s.id for s in all_schedules]

    journals_by_sched: dict[int, ElectronicJournal] = {}
    if sched_ids:
        journals = (
            ElectronicJournal.objects.filter(schedule_id__in=sched_ids, client=client)
            .select_related("lesson_grade")
            .prefetch_related("homework_grades", "checkpoint_grades")
        )
        for j in journals:
            journals_by_sched[j.schedule_id] = j

    kpi = {
        "total_lessons": 0,
        "attended_lessons": 0,
        "excused_absences": 0,
        "unexcused_absences": 0,
        "attendance_percent": 0,
    }
    group_stats: dict[int, dict[str, int]] = {
        gid: {"attended": 0, "total": 0} for gid in member_group_ids
    }
    rows: list[dict[str, object]] = []

    for sched in all_schedules:
        journal = journals_by_sched.get(sched.id)
        att_status, comment = _resolve_lesson_attendance(
            sched, journal, active_absence_by_group, tz
        )
        is_accounted = (
            journal is not None
            or sched.status == ScheduleStatus.COMPLETED
            or sched.scheduled_start_at <= now
            or att_status == AttendanceStatus.ABSENT_EXCUSED
        )
        if is_accounted:
            kpi["total_lessons"] += 1
            group_stats[sched.group_id]["total"] += 1
            if att_status == AttendanceStatus.PRESENT:
                kpi["attended_lessons"] += 1
                group_stats[sched.group_id]["attended"] += 1
            elif att_status == AttendanceStatus.ABSENT_EXCUSED:
                kpi["excused_absences"] += 1
            elif att_status == AttendanceStatus.ABSENT_UNEXCUSED:
                kpi["unexcused_absences"] += 1

        local_dt = timezone.localtime(sched.scheduled_start_at, tz)
        local_date = local_dt.date()

        if group_filter_id is not None and sched.group_id != group_filter_id:
            continue
        if date_from is not None and local_date < date_from:
            continue
        if date_to is not None and local_date > date_to:
            continue

        lesson_grades: list[str] = []
        homework_grades: list[str] = []
        checkpoint_grades: list[str] = []
        if journal is not None:
            lg = getattr(journal, "lesson_grade", None)
            if lg is not None:
                fmt = _format_grade(lg.grade_value, lg.special_symbol)
                if fmt and fmt not in ("Н", "У"):
                    lesson_grades.append(fmt)
            for hwg in journal.homework_grades.all():
                fmt = _format_grade(hwg.grade_value, hwg.special_symbol)
                if fmt:
                    homework_grades.append(fmt)
            for cpg in journal.checkpoint_grades.all():
                fmt = _format_grade(cpg.score, cpg.special_symbol)
                if fmt:
                    checkpoint_grades.append(fmt)

        rows.append(
            {
                "schedule_id": sched.id,
                "group_id": sched.group_id,
                "group_code": sched.group.code or sched.group.name,
                "group_name": sched.group.name,
                "lesson_number": sched.group_lesson.lesson_number if sched.group_lesson else None,
                "topic": sched.group_lesson.topic if sched.group_lesson else "",
                "date": local_date.isoformat(),
                "weekday_label": WEEKDAY_SHORT_RU[local_date.weekday()],
                "schedule_status": sched.status,
                "attendance_status": att_status,
                "is_accounted": is_accounted,
                "comment": comment,
                "lesson_grades": lesson_grades,
                "homework_grades": homework_grades,
                "checkpoint_grades": checkpoint_grades,
            }
        )

    if kpi["total_lessons"] > 0:
        kpi["attendance_percent"] = round(
            (kpi["attended_lessons"] / kpi["total_lessons"]) * 100, 1
        )
    return rows, kpi, group_stats, active_absence_by_group


class ClientLearningOverviewView(APIView):
    """Возвращает сводку обучения клиента: KPI, планируемые пропуски и группы с журналом."""

    permission_classes = (IsManager,)

    def get(self, request: Request, client_id: int) -> Response:
        """Возвращает данные для вкладки «Обучение» в карточке клиента.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            client_id (int): ID профиля клиента.

        Returns:
            Response: JSON со статистикой, пропусками и группами клиента.
        """
        client = get_object_or_404(ClientProfile, pk=client_id)
        date_from, ok_from = _parse_optional_iso_date(request.query_params.get("date_from"))
        date_to, ok_to = _parse_optional_iso_date(request.query_params.get("date_to"))
        if not ok_from or not ok_to:
            return Response(
                {"detail": "Неверный формат даты. Используйте YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if date_from and date_to and date_from > date_to:
            return Response(
                {"detail": "Дата начала не может быть позже даты окончания."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        rows, kpi, group_stats, active_absence_by_group = _collect_client_lesson_rows(
            client=client,
            date_from=date_from,
            date_to=date_to,
        )
        rows_by_group: dict[int, list[dict[str, object]]] = {}
        for row in rows:
            if row["is_accounted"]:
                rows_by_group.setdefault(int(row["group_id"]), []).append(row)  # type: ignore[arg-type]

        today = timezone.localdate()
        memberships = list(
            GroupMember.objects.select_related("group", "group__language")
            .filter(client=client)
            .order_by("-is_active", "-enrolled_at", "-id")
        )
        active_groups_payload: list[dict[str, object]] = []
        completed_groups_payload: list[dict[str, object]] = []

        for m in memberships:
            grp = m.group
            st = group_stats.get(grp.id, {"attended": 0, "total": 0})
            pct = round((st["attended"] / st["total"]) * 100) if st["total"] > 0 else 0
            has_absence_today = any(
                a.absent_from <= today <= a.absent_to
                for a in active_absence_by_group.get(grp.id, [])
            )
            payload = {
                "id": grp.id,
                "code": grp.code or grp.name,
                "name": grp.name,
                "language_name": grp.language.name if grp.language else "",
                "schedule_summary": grp.schedule_summary,
                "is_member_active": m.is_active,
                "is_access_blocked": m.is_access_blocked,
                "access_blocked_reason": m.access_blocked_reason,
                "lifecycle_status": grp.lifecycle_status,
                "has_active_absence": has_absence_today,
                "attended_count": st["attended"],
                "total_count": st["total"],
                "attendance_percent": pct,
                "lessons": [] if m.is_access_blocked else rows_by_group.get(grp.id, []),
            }
            if m.is_active and grp.lifecycle_status not in (
                StudyGroupLifecycleStatus.ARCHIVED,
                StudyGroupLifecycleStatus.COMPLETED,
            ):
                active_groups_payload.append(payload)
            else:
                completed_groups_payload.append(payload)

        planned_absences = (
            ClientPlannedAbsence.objects.prefetch_related("groups")
            .filter(client=client, status=PlannedAbsenceStatus.ACTIVE)
            .order_by("absent_from", "id")
        )
        absences_payload = [
            {
                "id": a.id,
                "absent_from": a.absent_from.isoformat(),
                "absent_to": a.absent_to.isoformat(),
                "description": a.description,
                "status": a.status,
                "groups": [
                    {"id": g.id, "code": g.code or g.name, "name": g.name}
                    for g in a.groups.all()
                ],
            }
            for a in planned_absences
        ]

        return Response(
            {
                "kpi": kpi,
                "planned_absences": absences_payload,
                "active_groups": active_groups_payload,
                "completed_groups": completed_groups_payload,
            },
            status=status.HTTP_200_OK,
        )


class ClientLearningLessonsListView(APIView):
    """Пагинированный список занятий клиента для 4 KPI-модалок с фильтрами."""

    permission_classes = (IsManager,)

    def get(self, request: Request, client_id: int) -> Response:
        """Возвращает отфильтрованный и пагинированный список уроков ученика.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            client_id (int): ID профиля клиента.

        Returns:
            Response: Пагинированный список уроков и счётчики.
        """
        client = get_object_or_404(ClientProfile, pk=client_id)
        date_from, ok_from = _parse_optional_iso_date(request.query_params.get("date_from"))
        date_to, ok_to = _parse_optional_iso_date(request.query_params.get("date_to"))
        if not ok_from or not ok_to:
            return Response(
                {"detail": "Неверный формат даты. Используйте YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if date_from and date_to and date_from > date_to:
            return Response(
                {"detail": "Дата начала не может быть позже даты окончания."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_group = (request.query_params.get("group") or "").strip()
        group_filter_id = int(raw_group) if raw_group.isdigit() else None

        rows, kpi, _, _ = _collect_client_lesson_rows(
            client=client,
            group_filter_id=group_filter_id,
            date_from=date_from,
            date_to=date_to,
        )
        accounted = [r for r in rows if r["is_accounted"]]
        category = (request.query_params.get("category") or "all").strip().lower()
        if category == "present":
            filtered = [r for r in accounted if r["attendance_status"] == AttendanceStatus.PRESENT]
        elif category == "absent_excused":
            filtered = [
                r for r in accounted if r["attendance_status"] == AttendanceStatus.ABSENT_EXCUSED
            ]
        elif category == "absent_unexcused":
            filtered = [
                r for r in accounted if r["attendance_status"] == AttendanceStatus.ABSENT_UNEXCUSED
            ]
        else:
            filtered = accounted

        paginator = StandardResultsSetPagination()
        page = paginator.paginate_queryset(filtered, request, view=self)
        response = paginator.get_paginated_response(page)
        response.data["attendance_percent"] = kpi["attendance_percent"]
        return response


class ClientPlannedAbsenceCreateView(APIView):
    """Оформление нового планируемого пропуска ученика."""

    permission_classes = (IsManager,)

    def post(self, request: Request, client_id: int) -> Response:
        """Создаёт планируемый пропуск по выбранным группам клиента.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            client_id (int): ID профиля клиента.

        Returns:
            Response: Данные созданного планируемого пропуска.
        """
        client = get_object_or_404(ClientProfile, pk=client_id)
        serializer = PlannedAbsenceCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        actor = getattr(request.user, "employee_profile", None)
        absence = create_client_planned_absence(
            client=client,
            group_ids=data["group_ids"],
            absent_from=data["absent_from"],
            absent_to=data["absent_to"],
            description=data.get("description", ""),
            actor_employee=actor,
        )
        return Response(
            {
                "id": absence.id,
                "absent_from": absence.absent_from.isoformat(),
                "absent_to": absence.absent_to.isoformat(),
                "description": absence.description,
                "status": absence.status,
                "groups": [
                    {"id": g.id, "code": g.code or g.name, "name": g.name}
                    for g in absence.groups.all()
                ],
            },
            status=status.HTTP_201_CREATED,
        )


class ClientPlannedAbsenceRevokeView(APIView):
    """Отзыв планируемого пропуска (ошибка или преждевременный выход)."""

    permission_classes = (IsManager,)

    def post(self, request: Request, absence_id: int) -> Response:
        """Отзывает активный планируемый пропуск клиента.

        Args:
            request (Request): Входящий HTTP-запрос DRF.
            absence_id (int): ID планируемого пропуска.

        Returns:
            Response: Обновлённые данные пропуска после отзыва.
        """
        absence = get_object_or_404(ClientPlannedAbsence, pk=absence_id)
        serializer = PlannedAbsenceRevokeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        actor = getattr(request.user, "employee_profile", None)
        try:
            updated = revoke_client_planned_absence(
                absence=absence,
                reason_type=serializer.validated_data["reason_type"],
                comment=serializer.validated_data.get("comment", ""),
                actor_employee=actor,
            )
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(
            {
                "id": updated.id,
                "absent_from": updated.absent_from.isoformat(),
                "absent_to": updated.absent_to.isoformat(),
                "status": updated.status,
                "revoked_at": updated.revoked_at,
                "revoke_reason": updated.revoke_reason,
            },
            status=status.HTTP_200_OK,
        )
