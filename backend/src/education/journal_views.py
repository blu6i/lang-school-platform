"""Представления API электронного журнала: матрица оценок, выставление оценок и комментарии."""

from datetime import date, datetime, time

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from src.education.group_services import GroupConflictError
from src.education.journal_serializers import (
    JournalCommentInputSerializer,
    JournalGradeInputSerializer,
)
from src.education.journal_services import set_journal_comment, set_journal_grade
from src.education.models import (
    AttendanceStatus,
    ElectronicJournal,
    GroupMember,
    Schedule,
    ScheduleStatus,
    StudyGroup,
)
from src.users.models import EmployeeRole


class IsManagerOrGroupTeacher(permissions.BasePermission):
    """Разрешает доступ менеджерам/админам и преподавателю своей группы."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """
        Проверяет авторизацию и принадлежность пользователя к CRM-персоналу.

        Args:
            request (Request): Входящий HTTP-запрос.
            view (APIView): Целевое DRF-представление.

        Returns:
            bool: True, если доступ к журналу разрешён, иначе False.
        """
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        emp = getattr(user, "employee_profile", None)
        if emp is None or not emp.is_active:
            return False
        if emp.role in (EmployeeRole.ADMIN, EmployeeRole.METHODIST, EmployeeRole.TEACHER):
            return True
        return bool(emp.role == EmployeeRole.MANAGER and request.method in permissions.SAFE_METHODS)


def _get_journal_group(request: Request, pk: int) -> StudyGroup:
    """
    Возвращает учебную группу журнала с учётом ограничений роли преподавателя.

    Args:
        request (Request): Входящий HTTP-запрос с текущим пользователем.
        pk (int): Идентификатор учебной группы.

    Returns:
        StudyGroup: Найденная учебная группа.
    """
    qs = StudyGroup.objects.all()
    user = request.user
    emp = getattr(user, "employee_profile", None)
    if not user.is_superuser and emp is not None and emp.role == EmployeeRole.TEACHER:
        qs = qs.filter(Q(default_teacher=emp) | Q(schedules__actual_teacher=emp)).distinct()
    return get_object_or_404(qs, pk=pk)


class GroupJournalView(APIView):
    """Матрица успеваемости, посещаемости и комментариев к урокам учебной группы."""

    permission_classes = (IsManagerOrGroupTeacher,)

    def get(self, request: Request, pk: int) -> Response:
        """
        Возвращает матрицу уроков, учеников, посещаемости и оценок группы.

        Args:
            request (Request): Входящий HTTP-запрос с фильтрами `date_from`,
                `date_to` и `search`.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ со списками `lessons` и `students` электронного журнала.
        """
        group = _get_journal_group(request, pk)
        params = request.query_params

        raw_from = params.get("date_from")
        raw_to = params.get("date_to")
        try:
            date_from = date.fromisoformat(raw_from) if raw_from else None
            date_to = date.fromisoformat(raw_to) if raw_to else None
        except ValueError:
            return Response(
                {"detail": "Неверный формат даты. Используйте YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if date_from and date_to and date_from > date_to:
            return Response(
                {"detail": "Дата начала не может быть позже даты окончания."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        all_active_schedules = list(
            Schedule.objects.filter(group=group)
            .exclude(status=ScheduleStatus.CANCELED)
            .select_related("group_lesson")
            .prefetch_related("group_lesson__homeworks", "group_lesson__checkpoints")
            .order_by("scheduled_start_at", "id")
        )

        tz = timezone.get_current_timezone()
        filtered_schedules = all_active_schedules
        if date_from:
            dt_from = timezone.make_aware(datetime.combine(date_from, time.min), tz)
            filtered_schedules = [s for s in filtered_schedules if s.scheduled_start_at >= dt_from]
        if date_to:
            dt_to = timezone.make_aware(datetime.combine(date_to, time.max), tz)
            filtered_schedules = [s for s in filtered_schedules if s.scheduled_start_at <= dt_to]

        members_qs = (
            GroupMember.objects.filter(group=group, is_active=True)
            .select_related("client__user")
            .order_by("client__user__last_name", "client__user__first_name", "id")
        )
        if search := params.get("search"):
            tokens = search.strip().split()
            for token in tokens:
                members_qs = members_qs.filter(
                    Q(client__user__last_name__icontains=token)
                    | Q(client__user__first_name__icontains=token)
                    | Q(client__user__middle_name__icontains=token)
                )
        members = list(members_qs)

        now = timezone.now()
        past_schedule_ids = {
            s.id
            for s in all_active_schedules
            if s.status == ScheduleStatus.COMPLETED or s.scheduled_end_at <= now
        }

        journal_entries = list(
            ElectronicJournal.objects.filter(
                schedule__group=group,
                client_id__in=[m.client_id for m in members],
            )
            .select_related("lesson_grade")
            .prefetch_related("homework_grades", "checkpoint_grades")
        )
        entry_by_key: dict[tuple[int, int], ElectronicJournal] = {
            (e.client_id, e.schedule_id): e for e in journal_entries
        }

        lessons_payload = []
        for sched in filtered_schedules:
            gl = sched.group_lesson
            lessons_payload.append(
                {
                    "schedule_id": sched.id,
                    "lesson_number": gl.lesson_number if gl else None,
                    "topic": gl.topic if gl else "",
                    "scheduled_start_at": sched.scheduled_start_at,
                    "status": sched.status,
                    "homeworks": [
                        {"id": hw.id, "title": hw.title, "order": hw.order}
                        for hw in (gl.homeworks.all() if gl else [])
                    ],
                    "checkpoints": [
                        {"id": cp.id, "title": cp.title, "order": cp.order}
                        for cp in (gl.checkpoints.all() if gl else [])
                    ],
                }
            )

        students_payload = []
        total_past = len(past_schedule_ids)
        for member in members:
            u = member.client.user
            full_name = (
                " ".join(p for p in (u.last_name, u.first_name, u.middle_name) if p).strip()
                or u.email
                or ""
            )
            absent_past = 0
            for sid in past_schedule_ids:
                je = entry_by_key.get((member.client_id, sid))
                if je is not None and je.attendance_status in (
                    AttendanceStatus.ABSENT_UNEXCUSED,
                    AttendanceStatus.ABSENT_EXCUSED,
                ):
                    absent_past += 1
            attended_past = max(0, total_past - absent_past)
            attendance_percent = round((attended_past / total_past) * 100) if total_past > 0 else 0

            cells: dict[str, dict] = {}
            for sched in filtered_schedules:
                je = entry_by_key.get((member.client_id, sched.id))
                if je is None:
                    cells[str(sched.id)] = {
                        "comment": "",
                        "lesson_grade": None,
                        "homework_grades": {},
                        "checkpoint_grades": {},
                    }
                    continue

                lg = getattr(je, "lesson_grade", None)
                lg_val = None
                if lg is not None:
                    lg_val = str(lg.grade_value) if lg.grade_value is not None else lg.special_symbol

                hw_map = {
                    str(hg.group_homework_id): str(hg.grade_value)
                    for hg in je.homework_grades.all()
                    if hg.grade_value is not None
                }
                cp_map = {
                    str(cg.group_checkpoint_id): str(cg.score)
                    for cg in je.checkpoint_grades.all()
                    if cg.score is not None
                }
                cells[str(sched.id)] = {
                    "comment": je.comment,
                    "lesson_grade": lg_val,
                    "homework_grades": hw_map,
                    "checkpoint_grades": cp_map,
                }

            students_payload.append(
                {
                    "client_id": member.client_id,
                    "full_name": full_name,
                    "is_access_blocked": member.is_access_blocked,
                    "access_blocked_reason": member.access_blocked_reason,
                    "attended_lessons": attended_past,
                    "total_past_lessons": total_past,
                    "attendance_percent": attendance_percent,
                    "cells": cells,
                }
            )

        return Response(
            {
                "group_id": group.id,
                "is_archived": group.lifecycle_status == "archived",
                "lessons": lessons_payload,
                "students": students_payload,
            },
            status=status.HTTP_200_OK,
        )


class GroupJournalGradeView(APIView):
    """Выставление, изменение или очистка оценки в электронном журнале."""

    permission_classes = (IsManagerOrGroupTeacher,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Сохраняет оценку РЗ/ДЗ/КТ или метку Н/У с фиксацией в аудите изменений.

        Args:
            request (Request): Входящий HTTP-запрос с параметрами оценки.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ с итоговым состоянием оценки или ошибкой конфликта.
        """
        group = _get_journal_group(request, pk)
        serializer = JournalGradeInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        actor = getattr(request.user, "employee_profile", None)
        try:
            result = set_journal_grade(
                group=group,
                schedule=data["schedule"],
                client=data["client"],
                target_type=data["target_type"],
                target_id=data.get("target_id"),
                raw_value=data.get("value"),
                description=data.get("description", ""),
                actor_employee=actor,
            )
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(result, status=status.HTTP_200_OK)


class GroupJournalCommentView(APIView):
    """Сохранение комментария преподавателя к уроку для ученика."""

    permission_classes = (IsManagerOrGroupTeacher,)

    def post(self, request: Request, pk: int) -> Response:
        """
        Обновляет комментарий преподавателя к уроку в электронном журнале.

        Args:
            request (Request): Входящий HTTP-запрос с `schedule_id`, `client_id`
                и `comment`.
            pk (int): Идентификатор учебной группы.

        Returns:
            Response: JSON-ответ с сохранённым комментарием или ошибкой конфликта.
        """
        group = _get_journal_group(request, pk)
        serializer = JournalCommentInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            journal = set_journal_comment(
                group=group,
                schedule=data["schedule"],
                client=data["client"],
                comment=data.get("comment", ""),
                actor_employee=getattr(request.user, "employee_profile", None),
            )
        except GroupConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(
            {
                "schedule_id": journal.schedule_id,
                "client_id": journal.client_id,
                "comment": journal.comment,
            },
            status=status.HTTP_200_OK,
        )
