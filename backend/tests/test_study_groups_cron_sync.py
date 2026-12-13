"""Тесты фоновой синхронизации жизненного цикла учебных групп (cron / management-команда)."""

from collections.abc import Callable
from datetime import date, datetime, time, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.utils import timezone

from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    Classroom,
    Language,
    Level,
)
from src.education.group_services import (
    ScheduleSlotInput,
    create_study_group,
    get_next_group_completion_at,
    sync_study_group_lifecycles,
)
from src.education.models import (
    Schedule,
    ScheduleStatus,
    StudyGroupLifecycleStatus,
    StudyPlan,
    StudyPlanLesson,
)
from src.users.models import EmployeeProfile, EmployeeRole

User = get_user_model()


@pytest.fixture
def cron_setup(db, user_factory: Callable[..., User]) -> dict:
    """Подготавливает справочники, план с 2 уроками и преподавателя."""
    lang = Language.objects.create(code="de", name="Немецкий", is_active=True)
    level = Level.objects.create(code="A2", name="Elementary", order=2, is_active=True)
    age_cat = AgeCategory.objects.create(
        code="adults",
        name="Взрослые",
        age_from=18,
        age_to=99,
        is_active=True,
    )
    classroom = Classroom.objects.create(
        name="Каб. 201",
        floor=2,
        capacity=10,
        is_active=True,
    )
    bell = BellSchedule.objects.create(
        lesson_number=1,
        start_time=time(10, 0),
        end_time=time(10, 45),
        is_active=True,
    )
    plan = StudyPlan.objects.create(
        name="Немецкий A2",
        code="UP-DE-A2",
        language=lang,
        level=level,
        age_category=age_cat,
        max_students=10,
        is_active=True,
    )
    StudyPlanLesson.objects.create(study_plan=plan, lesson_number=1, topic="Урок 1")
    StudyPlanLesson.objects.create(study_plan=plan, lesson_number=2, topic="Урок 2")

    teacher_user = user_factory(email="teacher_cron@example.com", password="StrongPassword99!")
    teacher = EmployeeProfile.objects.create(
        user=teacher_user,
        role=EmployeeRole.TEACHER,
        is_active=True,
    )
    return {"plan": plan, "teacher": teacher, "classroom": classroom, "bell": bell}


@pytest.mark.django_db
def test_sync_starts_only_groups_with_reached_start_date(cron_setup: dict) -> None:
    """Группы с start_date <= today переходят в active, будущие остаются в open_set."""
    today = timezone.localdate()
    g_ready = create_study_group(
        code="DE-READY",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today,
        slots=[ScheduleSlotInput(weekday=0, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
    )
    g_future = create_study_group(
        code="DE-FUTURE",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today + timedelta(days=5),
        slots=[ScheduleSlotInput(weekday=2, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
    )

    res = sync_study_group_lifecycles(transition_start=True, transition_complete=False)
    assert res == {"started": 1, "completed": 0, "consent_warnings": 0, "blocked_members": 0}

    g_ready.refresh_from_db()
    g_future.refresh_from_db()
    assert g_ready.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE
    assert g_future.lifecycle_status == StudyGroupLifecycleStatus.OPEN_SET

    # Повторный запуск идемпотентен
    res_again = sync_study_group_lifecycles(transition_start=True, transition_complete=False)
    assert res_again == {"started": 0, "completed": 0, "consent_warnings": 0, "blocked_members": 0}


@pytest.mark.django_db
def test_sync_completes_group_after_last_non_canceled_lesson(cron_setup: dict) -> None:
    """Группа переходит в completed после окончания последнего неотменённого урока и закрывает набор."""
    past_start = date.today() - timedelta(days=20)
    group = create_study_group(
        code="DE-COMP",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=past_start,
        slots=[ScheduleSlotInput(weekday=0, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
        is_enrollment_open=True,
    )

    schedules = list(Schedule.objects.filter(group=group).order_by("scheduled_end_at"))
    assert len(schedules) == 2

    # Пока последний урок ещё не закончился, группа остаётся в active
    before_last_end = schedules[-1].scheduled_end_at - timedelta(minutes=1)
    res_before = sync_study_group_lifecycles(
        now=before_last_end,
        transition_start=False,
        transition_complete=True,
    )
    assert res_before == {"started": 0, "completed": 0, "consent_warnings": 0, "blocked_members": 0}
    group.refresh_from_db()
    assert group.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE
    assert group.is_enrollment_open is True

    # Если последний урок отменён, окончание определяется по предыдущему неотменённому уроку
    schedules[-1].status = ScheduleStatus.CANCELED
    schedules[-1].save(update_fields=["status"])
    after_first_end = schedules[0].scheduled_end_at + timedelta(minutes=1)
    res_after = sync_study_group_lifecycles(
        now=after_first_end,
        transition_start=False,
        transition_complete=True,
    )
    assert res_after == {"started": 0, "completed": 1, "consent_warnings": 0, "blocked_members": 0}

    group.refresh_from_db()
    assert group.lifecycle_status == StudyGroupLifecycleStatus.COMPLETED
    assert group.is_enrollment_open is False


@pytest.mark.django_db
def test_management_command_sync_study_groups_modes(cron_setup: dict) -> None:
    """Команда sync_study_groups корректно работает в режимах start, complete и all."""
    today = timezone.localdate()
    g_start = create_study_group(
        code="DE-CMD-1",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today,
        slots=[ScheduleSlotInput(weekday=4, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
    )
    # Делаем дату окончания последнего урока в прошлом, чтобы проверить разделение режимов
    past_dt = timezone.make_aware(
        datetime.combine(today - timedelta(days=1), time(12, 0)),
        timezone.get_current_timezone(),
    )
    Schedule.objects.filter(group=g_start).update(
        scheduled_start_at=past_dt - timedelta(hours=1),
        scheduled_end_at=past_dt,
    )

    call_command("sync_study_groups", mode="start")
    g_start.refresh_from_db()
    assert g_start.lifecycle_status == StudyGroupLifecycleStatus.ACTIVE

    call_command("sync_study_groups", mode="complete")
    g_start.refresh_from_db()
    assert g_start.lifecycle_status == StudyGroupLifecycleStatus.COMPLETED
    assert g_start.is_enrollment_open is False


@pytest.mark.django_db
def test_get_next_group_completion_at_returns_earliest_active_end(cron_setup: dict) -> None:
    """Возвращает ближайшее время окончания последнего неотменённого урока среди active-групп."""
    today = timezone.localdate()
    g_active_1 = create_study_group(
        code="DE-NEXT-1",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today + timedelta(days=10),
        slots=[ScheduleSlotInput(weekday=0, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    g_active_2 = create_study_group(
        code="DE-NEXT-2",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today + timedelta(days=2),
        slots=[ScheduleSlotInput(weekday=1, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.ACTIVE,
    )
    # open_set не должна учитываться
    create_study_group(
        code="DE-NEXT-OPEN",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today,
        slots=[ScheduleSlotInput(weekday=2, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
    )

    last_1 = Schedule.objects.filter(group=g_active_1).order_by("-scheduled_end_at").first()
    last_2 = Schedule.objects.filter(group=g_active_2).order_by("-scheduled_end_at").first()
    assert last_1 is not None and last_2 is not None

    expected = min(last_1.scheduled_end_at, last_2.scheduled_end_at)
    assert get_next_group_completion_at() == expected


def test_sync_warns_day_before_start_and_blocks_without_consents_on_start(
    cron_setup: dict,
    user_factory: Callable[..., User],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Проверяет уведомление за день до старта и блокировку доступа в день старта без 63-ФЗ/152-ФЗ."""
    from src.education.group_services import GroupConflictError
    from src.education.journal_services import set_journal_grade
    from src.education.models import GroupMember, GroupMembershipAction, GroupMembershipAudit
    from src.users.models import ClientProfile, ConsentSignMethod, ContractType
    from src.users.services import confirm_client_consent

    now = timezone.now()
    today = timezone.localdate(now)

    u_ok = user_factory(email="ok-student@example.com")
    c_ok = ClientProfile.objects.create(user=u_ok, case_number="ЛД-OK-1")
    confirm_client_consent(c_ok, contract_type=ContractType.PDN, sign_method=ConsentSignMethod.SMS_CODE)
    confirm_client_consent(c_ok, contract_type=ContractType.EDUCATION, sign_method=ConsentSignMethod.SMS_CODE)

    u_missing = user_factory(email="missing-edu@example.com")
    c_missing = ClientProfile.objects.create(user=u_missing, case_number="ЛД-MISS-1")
    confirm_client_consent(c_missing, contract_type=ContractType.PDN, sign_method=ConsentSignMethod.SMS_CODE)

    grp_tomorrow = create_study_group(
        code="DE-TOMORROW",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today + timedelta(days=1),
        slots=[ScheduleSlotInput(weekday=0, bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
    )
    m_tomorrow_ok = GroupMember.objects.create(client=c_ok, group=grp_tomorrow, is_active=True)
    m_tomorrow_miss = GroupMember.objects.create(client=c_missing, group=grp_tomorrow, is_active=True)

    warnings: list[tuple[int, int]] = []
    monkeypatch.setattr(
        "src.education.group_services.notify_upcoming_group_missing_consents",
        lambda *, group, member, missing_consents: warnings.append((group.id, member.id)),
    )

    res_day_before = sync_study_group_lifecycles(now=now, transition_start=True, transition_complete=False)
    assert res_day_before["consent_warnings"] == 1
    assert warnings == [(grp_tomorrow.id, m_tomorrow_miss.id)]

    m_tomorrow_ok.refresh_from_db()
    m_tomorrow_miss.refresh_from_db()
    assert m_tomorrow_ok.is_access_blocked is False
    assert m_tomorrow_miss.is_access_blocked is False

    # В день старта группы (start_date == today) ученик без 63-ФЗ/152-ФЗ блокируется
    grp_today = create_study_group(
        code="DE-TODAY",
        study_plan=cron_setup["plan"],
        teacher=cron_setup["teacher"],
        classroom=cron_setup["classroom"],
        start_date=today,
        slots=[ScheduleSlotInput(weekday=today.weekday(), bell_slot=cron_setup["bell"])],
        lifecycle_status=StudyGroupLifecycleStatus.OPEN_SET,
    )
    m_today_ok = GroupMember.objects.create(client=c_ok, group=grp_today, is_active=True)
    m_today_miss = GroupMember.objects.create(client=c_missing, group=grp_today, is_active=True)

    res_start = sync_study_group_lifecycles(now=now, transition_start=True, transition_complete=False)
    assert res_start["started"] == 1
    assert res_start["blocked_members"] == 1

    m_today_ok.refresh_from_db()
    m_today_miss.refresh_from_db()
    assert m_today_ok.is_access_blocked is False
    assert m_today_miss.is_access_blocked is True
    assert "63-ФЗ" in m_today_miss.access_blocked_reason
    assert GroupMembershipAudit.objects.filter(
        group_member=m_today_miss, action_type=GroupMembershipAction.BLOCKED
    ).exists()

    sched = Schedule.objects.filter(group=grp_today).first()
    assert sched is not None

    with pytest.raises(GroupConflictError, match="Доступ ученика к группе заблокирован"):
        set_journal_grade(
            group=grp_today,
            schedule=sched,
            client=c_missing,
            target_type="lesson",
            target_id=None,
            raw_value="5",
        )

    # После подписания 63-ФЗ доступ автоматически разблокируется
    confirm_client_consent(c_missing, contract_type=ContractType.EDUCATION, sign_method=ConsentSignMethod.SMS_CODE)
    m_today_miss.refresh_from_db()
    assert m_today_miss.is_access_blocked is False
    assert GroupMembershipAudit.objects.filter(
        group_member=m_today_miss, action_type=GroupMembershipAction.UNBLOCKED
    ).exists()

    grade_res = set_journal_grade(
        group=grp_today,
        schedule=sched,
        client=c_missing,
        target_type="lesson",
        target_id=None,
        raw_value="5",
    )
    assert grade_res["value"] == "5"
