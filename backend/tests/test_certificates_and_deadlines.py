"""Тесты дедлайна ведомостей (00:00), переноса занятий (24ч) и автовыпуска сертификатов."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    Classroom,
    Language,
    Level,
    SchoolInfo,
)
from src.education.certificate_services import (
    finalize_expired_journals,
    get_schedule_journal_deadline,
)
from src.education.group_schedule_services import reschedule_lesson
from src.education.group_services import GroupConflictError
from src.education.journal_services import set_journal_grade
from src.education.models import (
    AttendanceStatus,
    Certificate,
    CertificateStatus,
    ElectronicJournal,
    GroupMember,
    LessonGrade,
    Schedule,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole, User


def _build_group_fixture() -> dict[str, object]:
    """Создаёт базовую учебную группу, преподавателя, руководителя, ученика и расписание."""
    SchoolInfo.objects.get_or_create(
        id=1,
        defaults={
            "full_name": "ООО «Языковая школа Прогресс»",
            "short_name": "Школа Прогресс",
            "address": "ул. Ленина, д. 1",
            "postal_code": "101000",
        },
    )
    lang = Language.objects.create(code="en_cert", name="Английский (серт)")
    level = Level.objects.create(code="A2C", name="Elementary (серт)", order=2)
    age_cat = AgeCategory.objects.create(
        code="teens_cert", name="Подростки (серт)", age_from=12, age_to=17
    )
    plan = StudyPlan.objects.create(
        name="General English A2",
        code="GE-A2-CERT",
        language=lang,
        level=level,
        age_category=age_cat,
    )
    classroom = Classroom.objects.create(name="Каб. 301", capacity=12)
    bell = BellSchedule.objects.create(
        lesson_number=10,
        start_time=time(12, 0),
        end_time=time(13, 30),
    )

    director_user = User.objects.create(
        username="director_cert",
        email="dir_cert@example.com",
        first_name="Пётр",
        last_name="Петров",
        middle_name="Петрович",
    )
    director = EmployeeProfile.objects.create(user=director_user, role=EmployeeRole.ADMIN)

    teacher_user = User.objects.create(
        username="teacher_cert",
        email="teacher_cert@example.com",
        first_name="Ольга",
        last_name="Соколова",
    )
    teacher = EmployeeProfile.objects.create(user=teacher_user, role=EmployeeRole.TEACHER)

    student_user = User.objects.create(
        username="student_cert",
        email="student_cert@example.com",
        first_name="Максим",
        last_name="Иванов",
        middle_name="Иванович",
    )
    client = ClientProfile.objects.create(user=student_user, case_number="CASE-C-001")

    group = StudyGroup.objects.create(
        code="ENG-CERT-1",
        name="English Cert 1",
        language=lang,
        level=level,
        age_category_ref=age_cat,
        default_teacher=teacher,
        default_classroom=classroom,
        study_plan=plan,
        start_date=date(2026, 10, 1),
        end_date=date(2026, 10, 25),
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    GroupMember.objects.create(group=group, client=client, is_active=True)

    return {
        "group": group,
        "director": director,
        "teacher": teacher,
        "client": client,
        "classroom": classroom,
        "bell": bell,
    }


@pytest.mark.django_db
def test_reschedule_last_lesson_24h_and_past_rules(monkeypatch: pytest.MonkeyPatch) -> None:
    """Проверяет 4 сценария переноса крайнего занятия (заднее число, сегодня, завтра, дата N)."""
    fx = _build_group_fixture()
    group: StudyGroup = fx["group"]  # type: ignore[assignment]
    teacher: EmployeeProfile = fx["teacher"]  # type: ignore[assignment]
    classroom: Classroom = fx["classroom"]  # type: ignore[assignment]
    bell: BellSchedule = fx["bell"]  # type: ignore[assignment]

    tz = timezone.get_current_timezone()
    fixed_now = timezone.make_aware(datetime(2026, 10, 23, 10, 0), tz)
    monkeypatch.setattr(timezone, "now", lambda: fixed_now)

    last_schedule = Schedule.objects.create(
        group=group,
        actual_teacher=teacher,
        actual_classroom=classroom,
        bell_slot=bell,
        scheduled_start_at=timezone.make_aware(datetime(2026, 10, 25, 12, 0), tz),
        scheduled_end_at=timezone.make_aware(datetime(2026, 10, 25, 13, 30), tz),
        status=ScheduleStatus.PLANNED,
    )

    # 1) Заднее число: 22.10.2026 -> ошибка.
    with pytest.raises(ValidationError):
        reschedule_lesson(
            schedule=last_schedule,
            target_date=date(2026, 10, 22),
            bell_slot=bell,
            classroom=classroom,
            teacher=teacher,
        )

    # 2) Сегодня: 23.10.2026 (< 24 часов) -> ошибка.
    with pytest.raises(ValidationError):
        reschedule_lesson(
            schedule=last_schedule,
            target_date=date(2026, 10, 23),
            bell_slot=bell,
            classroom=classroom,
            teacher=teacher,
        )

    # 3) Завтра: 24.10.2026 (12:00 - 10:00 предыдущего дня = 26ч > 24ч) -> успех + сдвиг ведомости.
    rescheduled_tomorrow = reschedule_lesson(
        schedule=last_schedule,
        target_date=date(2026, 10, 24),
        bell_slot=bell,
        classroom=classroom,
        teacher=teacher,
        description="Перенос на завтра",
    )
    group.refresh_from_db()
    assert group.end_date == date(2026, 10, 24)
    assert get_schedule_journal_deadline(rescheduled_tomorrow) == timezone.make_aware(
        datetime(2026, 10, 25, 0, 0), tz
    )

    # 4) На дату N: 28.10.2026 -> успех + сдвиг даты ведомости.
    rescheduled_future = reschedule_lesson(
        schedule=rescheduled_tomorrow,
        target_date=date(2026, 10, 28),
        bell_slot=bell,
        classroom=classroom,
        teacher=teacher,
        description="Перенос на 28.10",
    )
    group.refresh_from_db()
    assert group.end_date == date(2026, 10, 28)
    assert get_schedule_journal_deadline(rescheduled_future) == timezone.make_aware(
        datetime(2026, 10, 29, 0, 0), tz
    )


@pytest.mark.django_db
def test_midnight_finalization_auto_issue_and_director_recalculation(
    settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Проверяет блокировку журнала в 00:00 для учителя, автовыпуск и пересчёт через руководителя."""
    settings.MEDIA_ROOT = tmp_path
    fx = _build_group_fixture()
    group: StudyGroup = fx["group"]  # type: ignore[assignment]
    director: EmployeeProfile = fx["director"]  # type: ignore[assignment]
    teacher: EmployeeProfile = fx["teacher"]  # type: ignore[assignment]
    client: ClientProfile = fx["client"]  # type: ignore[assignment]
    classroom: Classroom = fx["classroom"]  # type: ignore[assignment]
    bell: BellSchedule = fx["bell"]  # type: ignore[assignment]

    tz = timezone.get_current_timezone()
    lesson_start = timezone.make_aware(datetime(2026, 10, 23, 12, 0), tz)
    lesson_end = timezone.make_aware(datetime(2026, 10, 23, 13, 30), tz)
    schedule = Schedule.objects.create(
        group=group,
        actual_teacher=teacher,
        actual_classroom=classroom,
        bell_slot=bell,
        scheduled_start_at=lesson_start,
        scheduled_end_at=lesson_end,
        status=ScheduleStatus.COMPLETED,
    )
    group.lifecycle_status = StudyGroupLifecycleStatus.COMPLETED
    group.save(update_fields=["lifecycle_status", "updated_at"])

    # До 00:00 (23.10 22:00) преподаватель может выставить оценку.
    before_midnight = timezone.make_aware(datetime(2026, 10, 23, 22, 0), tz)
    monkeypatch.setattr(timezone, "now", lambda: before_midnight)
    set_journal_grade(
        group=group,
        schedule=schedule,
        client=client,
        target_type="lesson",
        target_id=None,
        raw_value="4",
        actor_employee=teacher,
    )

    # После 00:00 (24.10 00:05) преподаватель заблокирован, а финализация выпускает сертификат.
    after_midnight = timezone.make_aware(datetime(2026, 10, 24, 0, 5), tz)
    monkeypatch.setattr(timezone, "now", lambda: after_midnight)
    with pytest.raises(GroupConflictError):
        set_journal_grade(
            group=group,
            schedule=schedule,
            client=client,
            target_type="lesson",
            target_id=None,
            raw_value="5",
            actor_employee=teacher,
        )

    res = finalize_expired_journals(now=after_midnight)
    assert res["issued_certificates"] == 1
    first_cert = Certificate.objects.get(client=client, group=group, status=CertificateStatus.ISSUED)
    assert first_cert.final_grade == Decimal("4.00")

    # Руководитель меняет оценку на 5 -> старый сертификат аннулирован, новый выпущен.
    set_journal_grade(
        group=group,
        schedule=schedule,
        client=client,
        target_type="lesson",
        target_id=None,
        raw_value="5",
        description="Апелляция",
        actor_employee=director,
    )
    first_cert.refresh_from_db()
    assert first_cert.status == CertificateStatus.REVOKED
    assert first_cert.revoke_reason == "Пересчёт по журналу"
    new_cert = Certificate.objects.get(client=client, group=group, status=CertificateStatus.ISSUED)
    assert first_cert.superseded_by_id == new_cert.id
    assert new_cert.final_grade == Decimal("5.00")

    # Руководитель ставит 2 -> активный сертификат отзывается без замены.
    set_journal_grade(
        group=group,
        schedule=schedule,
        client=client,
        target_type="lesson",
        target_id=None,
        raw_value="2",
        description="Неуд",
        actor_employee=director,
    )
    new_cert.refresh_from_db()
    assert new_cert.status == CertificateStatus.REVOKED
    assert not Certificate.objects.filter(
        client=client, group=group, status=CertificateStatus.ISSUED
    ).exists()


@pytest.mark.django_db
def test_midnight_finalization_autofills_unfilled_journal(settings, tmp_path: Path) -> None:
    """Проверяет автозаполнение незаполненного журнала после 00:00 (неявка и неуд)."""
    settings.MEDIA_ROOT = tmp_path
    fx = _build_group_fixture()
    group: StudyGroup = fx["group"]  # type: ignore[assignment]
    teacher: EmployeeProfile = fx["teacher"]  # type: ignore[assignment]
    client: ClientProfile = fx["client"]  # type: ignore[assignment]
    classroom: Classroom = fx["classroom"]  # type: ignore[assignment]
    bell: BellSchedule = fx["bell"]  # type: ignore[assignment]

    tz = timezone.get_current_timezone()
    schedule = Schedule.objects.create(
        group=group,
        actual_teacher=teacher,
        actual_classroom=classroom,
        bell_slot=bell,
        scheduled_start_at=timezone.make_aware(datetime(2026, 10, 23, 12, 0), tz),
        scheduled_end_at=timezone.make_aware(datetime(2026, 10, 23, 13, 30), tz),
        status=ScheduleStatus.COMPLETED,
    )

    after_midnight = timezone.make_aware(datetime(2026, 10, 24, 0, 1), tz) + timedelta(minutes=1)
    res = finalize_expired_journals(now=after_midnight)
    assert res["auto_filled_entries"] >= 1

    journal = ElectronicJournal.objects.get(schedule=schedule, client=client)
    assert journal.is_auto_absence is True
    assert journal.attendance_status == AttendanceStatus.ABSENT_UNEXCUSED
    grade = LessonGrade.objects.get(electronic_journal=journal)
    assert grade.special_symbol == "Н"
