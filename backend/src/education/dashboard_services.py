"""Сервисы формирования данных рабочего стола сотрудников CRM по ролям."""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Any

from django.db.models import Count, Q
from django.utils import timezone

from src.admissions.models import ApplicationStatus, GroupApplication
from src.dictionaries.models import ClassroomUnavailabilityAudit, Language
from src.education.models import (
    AttendanceStatus,
    Certificate,
    CertificateStatus,
    CheckpointGrade,
    ElectronicJournal,
    GroupMember,
    GroupMembershipAction,
    GroupMembershipAudit,
    LessonGrade,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
)
from src.users.models import EmployeeProfile, EmployeeRole
from src.users.services import get_missing_required_consents

ABSENCE_STREAK_THRESHOLD = 3
UPCOMING_GRADUATION_DAYS = 14


def _format_missing_consents_text(missing: list[str]) -> str:
    """Форматирует список неподписанных документов в человекочитаемое сообщение.

    Args:
        missing: Список отсутствующих обязательных согласий.

    Returns:
        Строка с понятным описанием неподписанного договора или согласия.
    """
    has_pdn = any("152-ФЗ" in item for item in missing)
    has_edu = any("63-ФЗ" in item for item in missing)
    if has_pdn and has_edu:
        return "Не подписаны договор на обучение (63-ФЗ) и согласие на обработку ПДн (152-ФЗ)"
    if has_edu:
        return "Не подписан договор на обучение (63-ФЗ)"
    if has_pdn:
        return "Не подписано согласие на обработку ПДн (152-ФЗ)"
    return f"Не подписаны: {', '.join(missing)}"


def _format_short_name(user: Any) -> str:
    """Форматирует ФИО пользователя в формат `Фамилия И. О.`.

    Args:
        user: Объект пользователя с полями `last_name`, `first_name`, `middle_name`.

    Returns:
        Сокращённое ФИО или имя пользователя.
    """
    if not user:
        return "Не назначен"
    last_name = (getattr(user, "last_name", "") or "").strip()
    first_name = (getattr(user, "first_name", "") or "").strip()
    middle_name = (getattr(user, "middle_name", "") or "").strip()
    parts = [last_name] if last_name else []
    if first_name:
        parts.append(f"{first_name[0]}.")
    if middle_name:
        parts.append(f"{middle_name[0]}.")
    return " ".join(parts) if parts else (getattr(user, "email", None) or "Сотрудник")


def _detect_schedule_conflicts(today: date) -> list[dict[str, Any]]:
    """Находит конфликты расписания и пересечения с закрытыми на ТО кабинетами.

    Args:
        today: Текущая дата для определения срочности конфликта.

    Returns:
        Список словарей с описанием конфликтов и датой занятия.
    """
    horizon_end = timezone.now() + timedelta(days=7)
    horizon_start = timezone.make_aware(datetime.combine(today, datetime.min.time()))
    lessons = list(
        Schedule.objects.select_related(
            "group",
            "actual_classroom",
            "actual_teacher__user",
            "group__default_classroom",
            "group__default_teacher__user",
        )
        .filter(
            status=ScheduleStatus.PLANNED,
            group__lifecycle_status__in=[
                StudyGroupLifecycleStatus.OPEN_SET,
                StudyGroupLifecycleStatus.ACTIVE,
            ],
            scheduled_start_at__gte=horizon_start,
            scheduled_start_at__lte=horizon_end,
        )
        .order_by("scheduled_start_at", "id")
    )
    if not lessons:
        return []

    classroom_ids = {
        lesson.actual_classroom_id or lesson.group.default_classroom_id
        for lesson in lessons
    }
    classroom_ids.discard(None)
    audits_by_classroom: dict[int, list[ClassroomUnavailabilityAudit]] = defaultdict(list)
    if classroom_ids:
        for audit in ClassroomUnavailabilityAudit.objects.filter(
            classroom_id__in=classroom_ids,
            unavailable_to__gte=horizon_start,
            unavailable_from__lte=horizon_end,
        ):
            audits_by_classroom[audit.classroom_id].append(audit)

    conflicts: list[dict[str, Any]] = []
    seen_keys: set[str] = set()

    for idx, lesson in enumerate(lessons):
        classroom = lesson.actual_classroom or lesson.group.default_classroom
        classroom_id = classroom.id if classroom else None
        teacher = lesson.actual_teacher or lesson.group.default_teacher
        teacher_id = teacher.id if teacher else None

        # Проверка попадания занятия на период ТО/ремонта кабинета.
        if classroom_id:
            for audit in audits_by_classroom.get(classroom_id, []):
                if (
                    audit.unavailable_from < lesson.scheduled_end_at
                    and audit.unavailable_to > lesson.scheduled_start_at
                ):
                    key = f"to-{lesson.group_id}-{classroom_id}-{lesson.scheduled_start_at.date()}"
                    if key not in seen_keys:
                        seen_keys.add(key)
                        conflicts.append(
                            {
                                "key": key,
                                "group_id": lesson.group_id,
                                "group_code": lesson.group.code or lesson.group.name,
                                "title": f"Каб. {classroom.name} на ТО · {lesson.group.code or lesson.group.name}",
                                "subtitle": (
                                    f"Занятие {lesson.scheduled_start_at:%d.%m %H:%M} требует переноса"
                                ),
                                "event_at": lesson.scheduled_start_at,
                            }
                        )

        # Проверка пересечений с другими занятиями по кабинету или преподавателю.
        for other in lessons[idx + 1 :]:
            if other.scheduled_start_at >= lesson.scheduled_end_at:
                break
            other_cls_id = other.actual_classroom_id or other.group.default_classroom_id
            other_tch_id = other.actual_teacher_id or other.group.default_teacher_id
            if classroom_id and other_cls_id == classroom_id:
                key = f"cls-{lesson.id}-{other.id}"
                if key not in seen_keys:
                    seen_keys.add(key)
                    conflicts.append(
                        {
                            "key": key,
                            "group_id": lesson.group_id,
                            "group_code": lesson.group.code or lesson.group.name,
                            "title": f"Накладка кабинета {classroom.name}",
                            "subtitle": (
                                f"{lesson.group.code or lesson.group.name} и "
                                f"{other.group.code or other.group.name} · "
                                f"{lesson.scheduled_start_at:%d.%m %H:%M}"
                            ),
                            "event_at": lesson.scheduled_start_at,
                        }
                    )
            if teacher_id and other_tch_id == teacher_id:
                key = f"tch-{lesson.id}-{other.id}"
                if key not in seen_keys:
                    seen_keys.add(key)
                    conflicts.append(
                        {
                            "key": key,
                            "group_id": lesson.group_id,
                            "group_code": lesson.group.code or lesson.group.name,
                            "title": f"Накладка преподавателя {_format_short_name(teacher.user)}",
                            "subtitle": (
                                f"{lesson.group.code or lesson.group.name} и "
                                f"{other.group.code or other.group.name} · "
                                f"{lesson.scheduled_start_at:%d.%m %H:%M}"
                            ),
                            "event_at": lesson.scheduled_start_at,
                        }
                    )

    return conflicts


def _find_truant_members() -> list[dict[str, Any]]:
    """Находит учеников с систематическими неуважительными пропусками подряд.

    Returns:
        Список записей по ученикам, пропустившим подряд не менее `ABSENCE_STREAK_THRESHOLD` уроков.
    """
    active_members = list(
        GroupMember.objects.select_related("client__user", "group")
        .filter(
            is_active=True,
            is_access_blocked=False,
            group__lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
        )
    )
    if not active_members:
        return []

    group_ids = {m.group_id for m in active_members}
    client_ids = {m.client_id for m in active_members}

    entries = (
        ElectronicJournal.objects.select_related("schedule")
        .filter(
            schedule__group_id__in=group_ids,
            client_id__in=client_ids,
            schedule__status__in=[ScheduleStatus.PLANNED, ScheduleStatus.COMPLETED],
        )
        .order_by("-schedule__scheduled_start_at", "-id")
    )

    streaks: dict[tuple[int, int], int] = defaultdict(int)
    stopped: set[tuple[int, int]] = set()
    for entry in entries:
        pair = (entry.schedule.group_id, entry.client_id)
        if pair in stopped:
            continue
        if entry.attendance_status == AttendanceStatus.ABSENT_UNEXCUSED:
            streaks[pair] += 1
        else:
            stopped.add(pair)

    results: list[dict[str, Any]] = []
    for member in active_members:
        pair = (member.group_id, member.client_id)
        streak = streaks.get(pair, 0)
        if streak >= ABSENCE_STREAK_THRESHOLD:
            results.append(
                {
                    "client_id": member.client_id,
                    "client_name": _format_short_name(member.client.user),
                    "group_id": member.group_id,
                    "group_code": member.group.code or member.group.name,
                    "streak": streak,
                }
            )
    return results


def _find_upcoming_graduation_debts(today: date) -> list[dict[str, Any]]:
    """Находит активные группы перед выпуском, где есть ученики с долгами или неудами.

    Args:
        today: Текущая дата.

    Returns:
        Список групп, завершающихся в ближайшие `UPCOMING_GRADUATION_DAYS` дней, с числом должников.
    """
    horizon = today + timedelta(days=UPCOMING_GRADUATION_DAYS)
    groups = list(
        StudyGroup.objects.filter(
            lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
            end_date__isnull=False,
            end_date__gte=today,
            end_date__lte=horizon,
        ).order_by("end_date", "id")
    )
    if not groups:
        return []

    group_ids = [g.id for g in groups]
    bad_lesson_clients: dict[int, set[int]] = defaultdict(set)
    for grade in LessonGrade.objects.select_related("electronic_journal__schedule").filter(
        electronic_journal__schedule__group_id__in=group_ids,
    ):
        is_bad = (
            grade.grade_value is not None and grade.grade_value <= 2
        ) or grade.special_symbol == "Н"
        if is_bad:
            bad_lesson_clients[grade.electronic_journal.schedule.group_id].add(
                grade.electronic_journal.client_id
            )

    for cp_grade in CheckpointGrade.objects.select_related(
        "group_checkpoint__group_lesson"
    ).filter(
        group_checkpoint__group_lesson__group_id__in=group_ids,
    ):
        is_bad = (
            cp_grade.grade_value is not None and cp_grade.grade_value <= 2
        ) or cp_grade.special_symbol == "Н"
        if is_bad:
            bad_lesson_clients[cp_grade.group_checkpoint.group_lesson.group_id].add(
                cp_grade.client_id
            )

    results: list[dict[str, Any]] = []
    for grp in groups:
        debtors = bad_lesson_clients.get(grp.id, set())
        if debtors:
            days_left = (grp.end_date - today).days
            results.append(
                {
                    "group_id": grp.id,
                    "group_code": grp.code or grp.name,
                    "end_date": grp.end_date,
                    "days_left": days_left,
                    "debtors_count": len(debtors),
                }
            )
    return results


def _build_manager_dashboard() -> dict[str, Any]:
    """Собирает данные рабочего стола администратора (`EmployeeRole.MANAGER`).

    Returns:
        Словарь с KPI, очередью уведомлений и открытыми наборами в группы.
    """
    now = timezone.now()
    today = timezone.localdate(now)
    tomorrow = today + timedelta(days=1)

    # 1. Заявки
    open_apps = list(
        GroupApplication.objects.select_related(
            "client_applicant__user",
            "target_client_child__user",
            "guest_applicant",
            "target_group",
        )
        .filter(current_status__in=[ApplicationStatus.NEW, ApplicationStatus.IN_REVIEW])
        .order_by("submitted_at", "id")
    )
    new_apps_count = sum(1 for app in open_apps if app.current_status == ApplicationStatus.NEW)
    in_review_apps_count = sum(
        1 for app in open_apps if app.current_status == ApplicationStatus.IN_REVIEW
    )

    # 2. Допуск (63-ФЗ / 152-ФЗ)
    consent_members = list(
        GroupMember.objects.select_related("client__user", "group")
        .filter(
            is_active=True,
            group__lifecycle_status__in=[
                StudyGroupLifecycleStatus.OPEN_SET,
                StudyGroupLifecycleStatus.ACTIVE,
            ],
        )
    )
    blocked_members = [m for m in consent_members if m.is_access_blocked]
    upcoming_missing_consents: list[tuple[GroupMember, list[str]]] = []
    for member in consent_members:
        if member.is_access_blocked:
            continue
        start_dt = member.group.start_date
        if start_dt and start_dt <= tomorrow:
            missing = get_missing_required_consents(member.client)
            if missing:
                upcoming_missing_consents.append((member, missing))

    # 3. Конфликты расписания и ТО
    conflicts = _detect_schedule_conflicts(today)

    # 4. Прогулы и выпуск
    truants = _find_truant_members()
    grad_debts = _find_upcoming_graduation_debts(today)

    notifications: list[dict[str, Any]] = []

    for app in open_apps:
        hours_wait = (now - app.submitted_at).total_seconds() / 3600
        is_critical = app.current_status == ApplicationStatus.NEW and hours_wait >= 2
        priority_rank = 1 if is_critical else 2
        client_obj = app.target_client_child or app.client_applicant
        applicant_name = (
            _format_short_name(client_obj.user)
            if client_obj
            else (
                f"{app.guest_applicant.last_name} {app.guest_applicant.first_name}".strip()
                if app.guest_applicant_id
                else f"Заявка #{app.id}"
            )
        )
        notifications.append(
            {
                "id": f"app-{app.id}",
                "category": "application",
                "priority_rank": priority_rank,
                "sort_at": app.submitted_at.isoformat(),
                "priority": "critical" if is_critical else "urgent",
                "priority_label": "Критично" if is_critical else "Срочно",
                "title": f"Заявка #{app.id} · {applicant_name}",
                "subtitle": (
                    f"Группа {app.target_group.code or app.target_group.name}"
                    if app.target_group_id
                    else "Ожидает первичной обработки"
                ),
                "status": app.current_status,
                "status_label": (
                    "Новая" if app.current_status == ApplicationStatus.NEW else "В работе"
                ),
                "action_label": "К заявке",
                "action_url": f"/applications/{app.id}",
            }
        )

    for member in blocked_members:
        notifications.append(
            {
                "id": f"blocked-{member.id}",
                "category": "consent",
                "priority_rank": 1,
                "sort_at": now.isoformat(),
                "priority": "critical",
                "priority_label": "Критично",
                "title": f"{_format_short_name(member.client.user)} · Доступ заблокирован",
                "subtitle": member.access_blocked_reason or "Нет подписанных 63-ФЗ/152-ФЗ",
                "status_label": "",
                "action_label": "Открыть клиента",
                "action_url": f"/clients/{member.client_id}",
            }
        )

    for member, missing in upcoming_missing_consents:
        notifications.append(
            {
                "id": f"consent-{member.id}",
                "category": "consent",
                "priority_rank": 2,
                "sort_at": datetime.combine(
                    member.group.start_date or tomorrow, datetime.min.time()
                ).isoformat(),
                "priority": "urgent",
                "priority_label": "Срочно",
                "title": (
                    f"{_format_short_name(member.client.user)} · "
                    f"{_format_missing_consents_text(missing)}"
                ),
                "subtitle": f"Группа {member.group.code or member.group.name} (старт скоро)",
                "status_label": "",
                "action_label": "Открыть клиента",
                "action_url": f"/clients/{member.client_id}",
            }
        )

    for conflict in conflicts:
        event_date = timezone.localdate(conflict["event_at"])
        if event_date <= today:
            p_rank, p_key, p_lbl = 1, "critical", "Критично"
        elif event_date <= today + timedelta(days=2):
            p_rank, p_key, p_lbl = 2, "urgent", "Срочно"
        else:
            p_rank, p_key, p_lbl = 3, "planned", "Планово"
        notifications.append(
            {
                "id": conflict["key"],
                "category": "schedule",
                "priority_rank": p_rank,
                "sort_at": conflict["event_at"].isoformat(),
                "priority": p_key,
                "priority_label": p_lbl,
                "title": conflict["title"],
                "subtitle": conflict["subtitle"],
                "status_label": "",
                "action_label": "Перенести урок",
                "action_url": f"/groups/{conflict['group_id']}?tab=schedule",
            }
        )

    for truant in truants:
        notifications.append(
            {
                "id": f"truant-{truant['group_id']}-{truant['client_id']}",
                "category": "truancy",
                "priority_rank": 2,
                "sort_at": now.isoformat(),
                "priority": "urgent",
                "priority_label": "Срочно",
                "title": f"{truant['client_name']} · Пропуски {truant['streak']} подряд",
                "subtitle": f"Группа {truant['group_code']} · Требуется звонок клиенту",
                "status_label": "",
                "action_label": "Открыть клиента",
                "action_url": f"/clients/{truant['client_id']}",
            }
        )

    for debt in grad_debts:
        is_crit = debt["days_left"] <= 3
        notifications.append(
            {
                "id": f"grad-{debt['group_id']}",
                "category": "graduation",
                "priority_rank": 1 if is_crit else 2,
                "sort_at": datetime.combine(debt["end_date"], datetime.min.time()).isoformat(),
                "priority": "critical" if is_crit else "urgent",
                "priority_label": "Критично" if is_crit else "Срочно",
                "title": f"Группа {debt['group_code']} · Выпуск через {debt['days_left']} дн.",
                "subtitle": f"Отстающих / с долгами: {debt['debtors_count']} чел.",
                "status_label": "",
                "action_label": "Открыть группу",
                "action_url": f"/groups/{debt['group_id']}?tab=journal",
            }
        )

    notifications.sort(key=lambda item: (item["priority_rank"], item["sort_at"]))

    # Открытые наборы
    open_groups_qs = (
        StudyGroup.objects.select_related("language", "default_teacher__user")
        .filter(
            Q(lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET) | Q(is_enrollment_open=True),
            archived_at__isnull=True,
        )
        .exclude(lifecycle_status=StudyGroupLifecycleStatus.COMPLETED)
        .order_by("start_date", "id")
    )
    open_groups: list[dict[str, Any]] = []
    for grp in open_groups_qs:
        grp_members = [m for m in consent_members if m.group_id == grp.id]
        missing_count = sum(
            1 for m in grp_members if m.is_access_blocked or get_missing_required_consents(m.client)
        )
        days_until = (grp.start_date - today).days if grp.start_date else None
        open_groups.append(
            {
                "group_id": grp.id,
                "code": grp.code or grp.name,
                "name": grp.name,
                "language_name": grp.language.name if grp.language else "—",
                "schedule_summary": grp.schedule_summary or "Расписание не задано",
                "start_date": grp.start_date.isoformat() if grp.start_date else None,
                "days_until_start": days_until,
                "members_count": len(grp_members),
                "capacity": grp.capacity,
                "free_seats": max(grp.capacity - len(grp_members), 0),
                "missing_consents_count": missing_count,
                "action_url": f"/groups/{grp.id}",
            }
        )

    return {
        "role": EmployeeRole.MANAGER,
        "kpis": [
            {
                "key": "new_applications",
                "title": "Активные заявки",
                "value": len(open_apps),
                "subtitle": f"Новых: {new_apps_count} · В работе: {in_review_apps_count}",
                "tone": "info",
            },
            {
                "key": "consent_risks",
                "title": "Допуск (63-ФЗ / 152-ФЗ)",
                "value": len(blocked_members) + len(upcoming_missing_consents),
                "subtitle": (
                    f"Без согласий: {len(upcoming_missing_consents)} · Заблок.: {len(blocked_members)}"
                ),
                "tone": "warning" if (blocked_members or upcoming_missing_consents) else "neutral",
            },
            {
                "key": "schedule_conflicts",
                "title": "Конфликты",
                "value": len(conflicts),
                "subtitle": "Требуют переноса" if conflicts else "Накладок нет",
                "tone": "danger" if conflicts else "neutral",
            },
            {
                "key": "truants",
                "title": "Прогулы",
                "value": len(truants),
                "subtitle": "Пропуски ≥ 3 подряд",
                "tone": "warning" if truants else "neutral",
            },
            {
                "key": "upcoming_graduation",
                "title": "Скоро выпуск",
                "value": len(grad_debts),
                "subtitle": "Группы с долгами до выпуска",
                "tone": "warning" if grad_debts else "neutral",
            },
        ],
        "notifications": notifications,
        "open_groups": open_groups,
    }


def _build_teacher_dashboard(employee: EmployeeProfile) -> dict[str, Any]:
    """Собирает данные рабочего стола преподавателя (`EmployeeRole.TEACHER`).

    Args:
        employee: Профиль текущего преподавателя.

    Returns:
        Словарь с KPI, уроками на сегодня и незаполненными журналами.
    """
    now = timezone.now()
    today = timezone.localdate(now)
    lookback_start = timezone.make_aware(
        datetime.combine(today - timedelta(days=14), datetime.min.time())
    )
    today_end = timezone.make_aware(datetime.combine(today, datetime.max.time()))

    lessons = list(
        Schedule.objects.select_related(
            "group",
            "group_lesson",
            "actual_classroom",
            "group__default_classroom",
        )
        .filter(
            Q(actual_teacher=employee)
            | Q(actual_teacher__isnull=True, group__default_teacher=employee),
            scheduled_start_at__gte=lookback_start,
            scheduled_start_at__lte=today_end,
            status__in=[ScheduleStatus.PLANNED, ScheduleStatus.COMPLETED],
        )
        .order_by("scheduled_start_at", "id")
    )

    group_ids = {lesson.group_id for lesson in lessons}
    active_members_by_group: dict[int, list[GroupMember]] = defaultdict(list)
    if group_ids:
        for member in GroupMember.objects.filter(group_id__in=group_ids, is_active=True):
            active_members_by_group[member.group_id].append(member)

    schedule_ids = [lesson.id for lesson in lessons]
    graded_pairs: set[tuple[int, int]] = set()
    if schedule_ids:
        for grade in LessonGrade.objects.select_related("electronic_journal").filter(
            electronic_journal__schedule_id__in=schedule_ids
        ):
            if grade.grade_value is not None or grade.special_symbol:
                graded_pairs.add(
                    (grade.electronic_journal.schedule_id, grade.electronic_journal.client_id)
                )

    today_lessons: list[dict[str, Any]] = []
    unfilled_journals: list[dict[str, Any]] = []
    next_lesson_time: str | None = None

    for lesson in lessons:
        lesson_date = timezone.localdate(lesson.scheduled_start_at)
        members = active_members_by_group.get(lesson.group_id, [])
        eligible_members = [m for m in members if not m.is_access_blocked]
        blocked_count = len(members) - len(eligible_members)

        filled_count = sum(
            1 for m in eligible_members if (lesson.id, m.client_id) in graded_pairs
        )
        is_unfilled = bool(eligible_members) and filled_count < len(eligible_members)
        has_started = lesson.scheduled_start_at <= now

        classroom = lesson.actual_classroom or lesson.group.default_classroom
        lesson_num = lesson.group_lesson.lesson_number if lesson.group_lesson else None
        lesson_topic = lesson.group_lesson.topic if lesson.group_lesson else "Занятие по расписанию"
        time_str = f"{timezone.localtime(lesson.scheduled_start_at):%H:%M}–{timezone.localtime(lesson.scheduled_end_at):%H:%M}"

        if lesson_date == today:
            if lesson.scheduled_end_at >= now and next_lesson_time is None:
                next_lesson_time = f"{timezone.localtime(lesson.scheduled_start_at):%H:%M}"
            if lesson.scheduled_start_at <= now <= lesson.scheduled_end_at:
                status_label, status_tone = "Идёт сейчас", "success"
            elif has_started and is_unfilled:
                status_label, status_tone = "Журнал не заполнен", "warning"
            elif has_started:
                status_label, status_tone = "Проведён", "neutral"
            else:
                status_label, status_tone = "Ожидается", "info"

            today_lessons.append(
                {
                    "schedule_id": lesson.id,
                    "group_id": lesson.group_id,
                    "group_code": lesson.group.code or lesson.group.name,
                    "time_range": time_str,
                    "classroom_name": classroom.name if classroom else "Онлайн / не указан",
                    "lesson_number": lesson_num,
                    "topic": lesson_topic,
                    "blocked_students_count": blocked_count,
                    "status_label": status_label,
                    "status_tone": status_tone,
                    "action_url": f"/groups/{lesson.group_id}?tab=journal&scheduleId={lesson.id}",
                }
            )

        if has_started and is_unfilled:
            unfilled_journals.append(
                {
                    "schedule_id": lesson.id,
                    "group_id": lesson.group_id,
                    "group_code": lesson.group.code or lesson.group.name,
                    "date_label": f"{timezone.localtime(lesson.scheduled_start_at):%d.%m.%Y}",
                    "time_range": time_str,
                    "filled_count": filled_count,
                    "total_count": len(eligible_members),
                    "is_today": lesson_date == today,
                    "action_url": f"/groups/{lesson.group_id}?tab=journal&scheduleId={lesson.id}",
                }
            )

    return {
        "role": EmployeeRole.TEACHER,
        "kpis": [
            {
                "key": "lessons_today",
                "title": "Уроков сегодня",
                "value": len(today_lessons),
                "subtitle": (
                    f"Ближайший в {next_lesson_time}"
                    if next_lesson_time
                    else "Занятий больше нет"
                ),
                "tone": "info",
            },
            {
                "key": "unfilled_journals",
                "title": "Журналы к заполнению",
                "value": len(unfilled_journals),
                "subtitle": "Дедлайн заполнения — до 00:00",
                "tone": "warning" if unfilled_journals else "success",
            },
        ],
        "today_lessons": today_lessons,
        "unfilled_journals": unfilled_journals,
    }


def _build_director_dashboard() -> dict[str, Any]:
    """Собирает данные рабочего стола руководителя (`EmployeeRole.ADMIN`).

    Returns:
        Словарь с общими KPI по школе, сводкой по направлениям, открытыми наборами и решениями.
    """
    now = timezone.now()
    today = timezone.localdate(now)
    month_ago = now - timedelta(days=30)

    groups = list(
        StudyGroup.objects.select_related("language", "default_teacher__user")
        .filter(archived_at__isnull=True)
        .exclude(lifecycle_status=StudyGroupLifecycleStatus.ARCHIVED)
    )
    active_groups = [g for g in groups if g.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE]
    open_groups_list = [
        g
        for g in groups
        if g.lifecycle_status == StudyGroupLifecycleStatus.OPEN_SET or g.is_enrollment_open
    ]
    completed_groups = [g for g in groups if g.lifecycle_status == StudyGroupLifecycleStatus.COMPLETED]

    active_group_ids = {g.id for g in active_groups}
    members_by_group: dict[int, int] = defaultdict(int)
    active_student_ids: set[int] = set()
    recent_student_ids: set[int] = set()
    active_students_map: dict[int, dict[str, Any]] = {}
    for member in GroupMember.objects.select_related("client__user", "group").filter(
        is_active=True, group_id__in=[g.id for g in groups]
    ):
        members_by_group[member.group_id] += 1
        if member.group_id in active_group_ids:
            active_student_ids.add(member.client_id)
            if member.enrolled_at >= month_ago:
                recent_student_ids.add(member.client_id)
            st_entry = active_students_map.setdefault(
                member.client_id,
                {
                    "client_id": member.client_id,
                    "full_name": _format_short_name(member.client.user),
                    "groups": [],
                    "action_url": f"/clients/{member.client_id}",
                },
            )
            st_entry["groups"].append(member.group.code or member.group.name)

    expelled_last_30 = (
        GroupMembershipAudit.objects.filter(
            action_type=GroupMembershipAction.EXPELLED,
            created_at__gte=month_ago,
        )
        .values("group_member__client_id")
        .distinct()
        .count()
    )
    students_delta = len(recent_student_ids) - expelled_last_30
    delta_prefix = "+" if students_delta > 0 else ""
    delta_tone = "success" if students_delta > 0 else ("danger" if students_delta < 0 else "neutral")

    active_students_list = sorted(
        active_students_map.values(),
        key=lambda item: item["full_name"],
    )

    total_capacity = sum(g.capacity for g in active_groups)
    total_enrolled = sum(members_by_group.get(g.id, 0) for g in active_groups)
    fill_percent = round((total_enrolled / total_capacity) * 100) if total_capacity else 0

    active_groups_fill = [
        {
            "group_id": grp.id,
            "code": grp.code or grp.name,
            "name": grp.name,
            "language_name": grp.language.name if grp.language else "—",
            "members_count": members_by_group.get(grp.id, 0),
            "capacity": grp.capacity,
            "fill_percent": (
                round((members_by_group.get(grp.id, 0) / grp.capacity) * 100)
                if grp.capacity
                else 0
            ),
            "action_url": f"/groups/{grp.id}",
        }
        for grp in sorted(active_groups, key=lambda x: x.name)
    ]

    apps_last_30 = list(
        GroupApplication.objects.select_related(
            "client_applicant__user",
            "target_client_child__user",
            "guest_applicant",
            "target_group",
        )
        .filter(submitted_at__gte=month_ago)
        .order_by("-submitted_at", "-id")
    )
    total_apps_30 = len(apps_last_30)
    approved_apps_30 = sum(
        1 for app in apps_last_30 if app.current_status == ApplicationStatus.APPROVED
    )
    conversion_percent = round((approved_apps_30 / total_apps_30) * 100) if total_apps_30 else 0

    app_status_meta: dict[str, tuple[str, str]] = {
        ApplicationStatus.NEW: ("Новая", "info"),
        ApplicationStatus.IN_REVIEW: ("В работе", "warning"),
        ApplicationStatus.ON_HOLD: ("На удержании", "warning"),
        ApplicationStatus.APPROVED: ("Одобрена", "success"),
        ApplicationStatus.REJECTED: ("Отклонена", "danger"),
        ApplicationStatus.CANCELED: ("Отменена", "neutral"),
    }
    conversion_applications = []
    for app in apps_last_30[:50]:
        client_obj = app.target_client_child or app.client_applicant
        applicant_name = (
            _format_short_name(client_obj.user)
            if client_obj
            else (
                f"{app.guest_applicant.last_name} {app.guest_applicant.first_name}".strip()
                if app.guest_applicant_id
                else f"Заявка #{app.id}"
            )
        )
        status_label, status_tone = app_status_meta.get(
            app.current_status, (app.current_status, "neutral")
        )
        conversion_applications.append(
            {
                "application_id": app.id,
                "applicant_name": applicant_name,
                "group_code": (
                    app.target_group.code or app.target_group.name
                    if app.target_group_id
                    else "Группа не выбрана"
                ),
                "status": app.current_status,
                "status_label": status_label,
                "tone": status_tone,
                "action_url": f"/applications/{app.id}",
            }
        )

    # Направления
    conflict_group_ids = {c["group_id"] for c in _detect_schedule_conflicts(today)}
    directions_map: dict[str, dict[str, Any]] = {}
    for grp in groups:
        if grp.lifecycle_status not in (
            StudyGroupLifecycleStatus.ACTIVE,
            StudyGroupLifecycleStatus.OPEN_SET,
        ):
            continue
        lang_name = grp.language.name if grp.language else "Без языка"
        lang_key = str(grp.language_id or "none")
        entry = directions_map.setdefault(
            lang_key,
            {
                "language_id": grp.language_id,
                "language_name": lang_name,
                "active_groups": 0,
                "open_groups": 0,
                "students_count": 0,
                "capacity_sum": 0,
                "has_conflict": False,
                "has_empty_soon": False,
                "has_no_teacher": False,
                "action_url": f"/groups?language={grp.language_id}" if grp.language_id else "/groups",
            },
        )
        cnt = members_by_group.get(grp.id, 0)
        if grp.id in conflict_group_ids:
            entry["has_conflict"] = True
        if grp.default_teacher_id is None:
            entry["has_no_teacher"] = True
        if grp.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE:
            entry["active_groups"] += 1
            entry["students_count"] += cnt
            entry["capacity_sum"] += grp.capacity
        else:
            entry["open_groups"] += 1
            days_until = (grp.start_date - today).days if grp.start_date else None
            if days_until is not None and days_until <= 7 and cnt == 0:
                entry["has_empty_soon"] = True

    directions: list[dict[str, Any]] = []
    for item in sorted(directions_map.values(), key=lambda x: x["students_count"], reverse=True):
        cap = item["capacity_sum"]
        pct = round((item["students_count"] / cap) * 100) if cap else 0
        if item["has_empty_soon"]:
            d_label, d_tone = "Нет учеников к старту", "danger"
        elif item["has_conflict"]:
            d_label, d_tone = "Конфликт / ТО", "warning"
        elif item["has_no_teacher"]:
            d_label, d_tone = "Нет преподавателя", "warning"
        else:
            d_label, d_tone = "Стабильно", "success"

        directions.append(
            {
                "language_id": item["language_id"],
                "language_name": item["language_name"],
                "active_groups": item["active_groups"],
                "open_groups": item["open_groups"],
                "students_count": item["students_count"],
                "capacity_sum": item["capacity_sum"],
                "fill_percent": pct,
                "status_label": d_label,
                "status_tone": d_tone,
                "action_url": item["action_url"],
            }
        )

    # Открытые наборы + исключения на решение
    open_groups: list[dict[str, Any]] = []
    decisions: list[dict[str, Any]] = []
    for grp in sorted(open_groups_list, key=lambda x: (x.start_date or date.max, x.id)):
        cnt = members_by_group.get(grp.id, 0)
        pct = round((cnt / grp.capacity) * 100) if grp.capacity else 0
        days_until = (grp.start_date - today).days if grp.start_date else None
        is_full = grp.capacity > 0 and cnt >= grp.capacity
        is_soon_empty = days_until is not None and days_until <= 7 and cnt == 0

        if is_full:
            risk_label, risk_tone = f"Укомплектована ({cnt}/{grp.capacity})", "success"
        elif is_soon_empty:
            risk_label, risk_tone = f"Нет учеников (0/{grp.capacity})", "danger"
            decisions.append(
                {
                    "id": f"empty-start-{grp.id}",
                    "type_label": "Пустая группа",
                    "tone": "danger",
                    "title": f"Нет учеников перед стартом · {grp.code or grp.name} (0/{grp.capacity})",
                    "subtitle": (
                        f"Старт через {days_until} дн. · Требуется перенос старта или отмена набора"
                    ),
                    "action_label": "Открыть группу",
                    "action_url": f"/groups/{grp.id}",
                }
            )
        else:
            free_seats = max(grp.capacity - cnt, 0)
            risk_label = f"Свободно {free_seats} из {grp.capacity}"
            risk_tone = "info"

        open_groups.append(
            {
                "group_id": grp.id,
                "code": grp.code or grp.name,
                "name": grp.name,
                "language_name": grp.language.name if grp.language else "—",
                "teacher_name": (
                    _format_short_name(grp.default_teacher.user)
                    if grp.default_teacher
                    else "Не назначен"
                ),
                "start_date": grp.start_date.isoformat() if grp.start_date else None,
                "days_until_start": days_until,
                "members_count": cnt,
                "capacity": grp.capacity,
                "fill_percent": pct,
                "risk_label": risk_label,
                "risk_tone": risk_tone,
                "action_url": f"/groups/{grp.id}",
            }
        )

    # Завершённые группы без сертификатов
    if completed_groups:
        issued_by_group = dict(
            Certificate.objects.filter(
                group_id__in=[g.id for g in completed_groups],
                status=CertificateStatus.ISSUED,
            )
            .values("group_id")
            .annotate(cnt=Count("id"))
            .values_list("group_id", "cnt")
        )
        for grp in completed_groups[:5]:
            if members_by_group.get(grp.id, 0) > 0 and issued_by_group.get(grp.id, 0) == 0:
                decisions.append(
                    {
                        "id": f"certs-{grp.id}",
                        "type_label": "Сертификаты",
                        "tone": "warning",
                        "title": f"Выпуск без сертификатов · {grp.code or grp.name}",
                        "subtitle": "Группа завершена, но сертификаты ещё не сформированы",
                        "action_label": "Перейти к группе",
                        "action_url": f"/groups/{grp.id}?tab=certificates",
                    }
                )

    return {
        "role": EmployeeRole.ADMIN,
        "kpis": [
            {
                "key": "active_students",
                "title": "Активные ученики",
                "value": len(active_student_ids),
                "subtitle": f"{delta_prefix}{students_delta} за 30 дней",
                "subtitle_tone": delta_tone,
                "tone": "info",
            },
            {
                "key": "classroom_load",
                "title": "Заполняемость групп",
                "value": f"{fill_percent}%",
                "subtitle": f"Активных групп: {len(active_groups)}",
                "tone": "success" if fill_percent >= 70 else "warning",
            },
            {
                "key": "application_conversion",
                "title": "Конверсия заявок",
                "value": f"{conversion_percent}%",
                "subtitle": f"За последние 30 дней ({approved_apps_30}/{total_apps_30})",
                "tone": "info",
            },
        ],
        "directions": directions,
        "open_groups": open_groups,
        "decisions": decisions,
        "active_students": active_students_list,
        "active_groups_fill": active_groups_fill,
        "conversion_applications": conversion_applications,
    }


def _build_methodist_dashboard() -> dict[str, Any]:
    """Собирает данные рабочего стола методиста (`EmployeeRole.METHODIST`).

    Returns:
        Словарь с KPI методиста, списком проблемных групп и учебными планами в работе.
    """
    study_plans = list(
        StudyPlan.objects.select_related("language", "level")
        .filter(archived_at__isnull=True)
        .annotate(
            lessons_count=Count("lessons", distinct=True),
            groups_count=Count(
                "study_groups",
                filter=Q(
                    study_groups__lifecycle_status__in=[
                        StudyGroupLifecycleStatus.OPEN_SET,
                        StudyGroupLifecycleStatus.ACTIVE,
                    ]
                ),
                distinct=True,
            ),
        )
        .order_by("lessons_count", "-created_at")
    )

    plans_in_work: list[dict[str, Any]] = []
    for plan in study_plans:
        needs_attention = (not plan.is_active) or plan.lessons_count < 4
        if needs_attention:
            status_lbl = "Неактивен" if not plan.is_active else "Мало уроков в плане"
            tone = "warning"
        else:
            status_lbl = "Готов к работе"
            tone = "success"
        plans_in_work.append(
            {
                "study_plan_id": plan.id,
                "code": plan.code,
                "name": plan.name,
                "language_name": plan.language.name if plan.language else "—",
                "lessons_count": plan.lessons_count,
                "groups_count": plan.groups_count,
                "is_active": plan.is_active,
                "needs_attention": needs_attention,
                "status_label": status_lbl,
                "tone": tone,
                "action_url": f"/study-plans/{plan.id}",
            }
        )

    plans_attention_count = sum(1 for p in plans_in_work if p["needs_attention"])

    # Оценка риска по активным группам
    active_groups = list(
        StudyGroup.objects.select_related("language", "default_teacher__user", "study_plan")
        .filter(lifecycle_status=StudyGroupLifecycleStatus.ACTIVE, archived_at__isnull=True)
    )
    risk_groups: list[dict[str, Any]] = []
    if active_groups:
        g_ids = [g.id for g in active_groups]
        grades_by_group: dict[int, list[int]] = defaultdict(list)
        absences_by_group: dict[int, list[str]] = defaultdict(list)

        for entry in ElectronicJournal.objects.select_related("schedule").filter(
            schedule__group_id__in=g_ids
        ):
            absences_by_group[entry.schedule.group_id].append(entry.attendance_status)

        for grade in LessonGrade.objects.select_related("electronic_journal__schedule").filter(
            electronic_journal__schedule__group_id__in=g_ids,
            grade_value__isnull=False,
        ):
            grades_by_group[grade.electronic_journal.schedule.group_id].append(
                int(grade.grade_value)
            )

        for grp in active_groups:
            grp_grades = grades_by_group.get(grp.id, [])
            avg_grade = round(sum(grp_grades) / len(grp_grades), 1) if grp_grades else None
            statuses = absences_by_group.get(grp.id, [])
            absent_count = sum(
                1 for s in statuses if s == AttendanceStatus.ABSENT_UNEXCUSED
            )
            absence_pct = round((absent_count / len(statuses)) * 100) if statuses else 0

            reasons: list[str] = []
            if avg_grade is not None and avg_grade < 3.5:
                reasons.append(f"Ср. балл {avg_grade}")
            if absence_pct >= 25:
                reasons.append(f"Пропуски {absence_pct}%")

            if reasons:
                risk_groups.append(
                    {
                        "group_id": grp.id,
                        "code": grp.code or grp.name,
                        "name": grp.name,
                        "language_id": grp.language_id,
                        "language_name": grp.language.name if grp.language else "—",
                        "teacher_name": (
                            _format_short_name(grp.default_teacher.user)
                            if grp.default_teacher
                            else "Не назначен"
                        ),
                        "study_plan_name": grp.study_plan.name if grp.study_plan else "Без УМК",
                        "avg_grade": avg_grade,
                        "absence_percent": absence_pct,
                        "reason_label": " · ".join(reasons),
                        "tone": "danger" if (avg_grade is not None and avg_grade < 3.0) else "warning",
                        "action_url": f"/groups/{grp.id}?tab=journal",
                    }
                )

    languages = [
        {"id": lang.id, "name": lang.name}
        for lang in Language.objects.filter(is_active=True).order_by("name")
    ]

    return {
        "role": EmployeeRole.METHODIST,
        "kpis": [
            {
                "key": "study_plans_attention",
                "title": "УМК в работе / на проверке",
                "value": plans_attention_count,
                "subtitle": f"Всего активных программ: {sum(1 for p in plans_in_work if p['is_active'])}",
                "tone": "warning" if plans_attention_count else "success",
            },
            {
                "key": "risk_groups",
                "title": "Группы в зоне риска",
                "value": len(risk_groups),
                "subtitle": "Низкий ср. балл (< 3.5) или пропуски ≥ 25%",
                "tone": "danger" if risk_groups else "success",
            },
        ],
        "risk_groups": risk_groups,
        "study_plans": plans_in_work,
        "languages": languages,
    }


def get_staff_dashboard_data(employee: EmployeeProfile) -> dict[str, Any]:
    """Формирует данные рабочего стола в зависимости от роли сотрудника.

    Args:
        employee: Профиль сотрудника CRM.

    Returns:
        Словарь с набором KPI и вкладок для роли сотрудника.
    """
    if employee.role == EmployeeRole.MANAGER:
        return _build_manager_dashboard()
    if employee.role == EmployeeRole.TEACHER:
        return _build_teacher_dashboard(employee)
    if employee.role == EmployeeRole.ADMIN:
        return _build_director_dashboard()
    if employee.role == EmployeeRole.METHODIST:
        return _build_methodist_dashboard()
    return {"role": employee.role, "kpis": []}
