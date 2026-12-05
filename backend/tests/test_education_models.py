"""Tests for database constraints on study group, schedule, and journal models."""

from collections.abc import Callable
from datetime import date, datetime, time, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from src.dictionaries.models import BellSchedule, Language, Level
from src.education.models import (
    CheckpointGrade,
    ElectronicJournal,
    GroupLesson,
    GroupLessonCheckpoint,
    GroupLessonHomework,
    GroupScheduleSlot,
    HomeworkGrade,
    LessonGrade,
    Schedule,
    StudyGroup,
)
from src.users.models import ClientProfile

User = get_user_model()


@pytest.fixture
def group_and_slot() -> tuple[StudyGroup, BellSchedule]:
    """Create a StudyGroup and BellSchedule slot for constraint tests."""
    lang = Language.objects.create(code="en-mod", name="Английский", is_active=True)
    lvl = Level.objects.create(code="A1-M", name="Beginner", order=1, is_active=True)
    group = StudyGroup.objects.create(
        code="EN-A1-1",
        name="EN-A1-1",
        language=lang,
        level=lvl,
    )
    slot = BellSchedule.objects.create(
        lesson_number=1,
        start_time=time(9, 0),
        end_time=time(10, 30),
        is_active=True,
    )
    return group, slot


@pytest.mark.django_db
def test_study_group_code_unique(group_and_slot: tuple[StudyGroup, BellSchedule]) -> None:
    """Duplicate StudyGroup.code raises IntegrityError."""
    with pytest.raises(IntegrityError), transaction.atomic():
        StudyGroup.objects.create(code="EN-A1-1", name="Other")


@pytest.mark.django_db
def test_group_schedule_slot_weekday_boundaries_and_uniqueness(
    group_and_slot: tuple[StudyGroup, BellSchedule],
) -> None:
    """Weekday must be in 0..6 and (group, weekday, bell_slot) must be unique."""
    group, slot = group_and_slot
    GroupScheduleSlot.objects.create(group=group, weekday=0, bell_slot=slot)
    GroupScheduleSlot.objects.create(group=group, weekday=6, bell_slot=slot)

    with pytest.raises(IntegrityError), transaction.atomic():
        GroupScheduleSlot.objects.create(group=group, weekday=7, bell_slot=slot)

    with pytest.raises(IntegrityError), transaction.atomic():
        GroupScheduleSlot.objects.create(group=group, weekday=0, bell_slot=slot)


@pytest.mark.django_db
def test_group_lesson_unique_number(
    group_and_slot: tuple[StudyGroup, BellSchedule],
) -> None:
    """Duplicate lesson_number within the same StudyGroup raises IntegrityError."""
    group, _ = group_and_slot
    GroupLesson.objects.create(group=group, lesson_number=1, topic="Intro")

    with pytest.raises(IntegrityError), transaction.atomic():
        GroupLesson.objects.create(group=group, lesson_number=1, topic="Duplicate")


@pytest.mark.django_db
def test_journal_and_grade_constraints(
    group_and_slot: tuple[StudyGroup, BellSchedule],
    user_factory: Callable[..., User],
) -> None:
    """Enforce 1:1 LessonGrade, 2..5 bounds, and Н/У symbols across grade tables."""
    group, slot = group_and_slot
    lesson = GroupLesson.objects.create(group=group, lesson_number=1, topic="Lesson 1")
    hw = GroupLessonHomework.objects.create(group_lesson=lesson, title="HW 1")
    cp = GroupLessonCheckpoint.objects.create(group_lesson=lesson, title="CP 1")

    start = timezone.make_aware(datetime.combine(date.today(), time(9, 0)))
    sched = Schedule.objects.create(
        group=group,
        group_lesson=lesson,
        bell_slot=slot,
        scheduled_start_at=start,
        scheduled_end_at=start + timedelta(minutes=90),
    )

    user = user_factory(email="journal-student@example.com", password="StrongPassword99!")
    client = ClientProfile.objects.create(user=user)
    journal = ElectronicJournal.objects.create(schedule=sched, client=client, comment="Хорошо")

    # Duplicate journal entry for same (schedule, client)
    with pytest.raises(IntegrityError), transaction.atomic():
        ElectronicJournal.objects.create(schedule=sched, client=client)

    # Invalid lesson grade values (1, 6) and invalid symbol ('X')
    for bad_val in (1, 6):
        with pytest.raises(IntegrityError), transaction.atomic():
            LessonGrade.objects.create(electronic_journal=journal, grade_value=bad_val)

    with pytest.raises(IntegrityError), transaction.atomic():
        LessonGrade.objects.create(electronic_journal=journal, special_symbol="X")

    # Valid LessonGrade (1:1) and duplicate rejection
    LessonGrade.objects.create(electronic_journal=journal, grade_value=5)
    with pytest.raises(IntegrityError), transaction.atomic():
        LessonGrade.objects.create(electronic_journal=journal, grade_value=4)

    # HomeworkGrade: boundary 2..5 and unique per homework
    with pytest.raises(IntegrityError), transaction.atomic():
        HomeworkGrade.objects.create(
            electronic_journal=journal,
            group_homework=hw,
            grade_value=1,
        )
    HomeworkGrade.objects.create(
        electronic_journal=journal,
        group_homework=hw,
        grade_value=2,
    )
    with pytest.raises(IntegrityError), transaction.atomic():
        HomeworkGrade.objects.create(
            electronic_journal=journal,
            group_homework=hw,
            grade_value=5,
        )

    # CheckpointGrade: boundary 2..5 and Н/У
    with pytest.raises(IntegrityError), transaction.atomic():
        CheckpointGrade.objects.create(
            electronic_journal=journal,
            group_checkpoint=cp,
            score=6,
        )
    CheckpointGrade.objects.create(
        electronic_journal=journal,
        group_checkpoint=cp,
        special_symbol="Н",
    )
    with pytest.raises(IntegrityError), transaction.atomic():
        CheckpointGrade.objects.create(
            electronic_journal=journal,
            group_checkpoint=cp,
            score=4,
        )
