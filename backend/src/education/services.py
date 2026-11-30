"""Доменные сервисы жизненного цикла учебных планов."""
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from src.education.models import (
    StudyPlan,
    StudyPlanCheckpoint,
    StudyPlanCheckpointLink,
    StudyPlanEquipment,
    StudyPlanHomework,
    StudyPlanHomeworkLink,
    StudyPlanLesson,
    StudyPlanLessonLink,
)


@transaction.atomic
def create_study_plan(validated_data: dict[str, Any]) -> StudyPlan:
    """Создаёт учебный план с оснащением, уроками, ДЗ и контрольными точками.

    Args:
        validated_data (dict[str, Any]): Проверенные данные из StudyPlanCreateSerializer.

    Returns:
        StudyPlan: Созданный экземпляр StudyPlan.

    Raises:
        ValidationError: Если нарушено ограничение уникальности (например, дубликат кода).
    """
    equipment_list = validated_data.pop("equipment_ids", [])
    lessons_data = validated_data.pop("lessons", [])

    try:
        plan = StudyPlan.objects.create(**validated_data)
    except IntegrityError as exc:
        raise ValidationError(
            {"code": ["Учебный план с таким кодовым названием уже существует."]}
        ) from exc

    # Удаляем дубликаты оснащения, сохраняя выбранный пользователем порядок.
    seen_equipment_ids: set[int] = set()
    equipment_links: list[StudyPlanEquipment] = []
    for eq in equipment_list:
        if eq.id in seen_equipment_ids:
            continue
        seen_equipment_ids.add(eq.id)
        equipment_links.append(
            StudyPlanEquipment(
                study_plan=plan,
                equipment_type=eq,
                order=len(equipment_links) + 1,
            )
        )
    if equipment_links:
        StudyPlanEquipment.objects.bulk_create(equipment_links)

    lesson_links_to_create: list[StudyPlanLessonLink] = []
    homework_links_to_create: list[StudyPlanHomeworkLink] = []
    checkpoint_links_to_create: list[StudyPlanCheckpointLink] = []

    for lesson_idx, lesson_item in enumerate(lessons_data, start=1):
        lesson = StudyPlanLesson.objects.create(
            study_plan=plan,
            lesson_number=lesson_idx,
            topic=lesson_item["topic"],
            description=lesson_item.get("description") or "",
        )

        for link_idx, link_item in enumerate(lesson_item.get("links", []), start=1):
            lesson_links_to_create.append(
                StudyPlanLessonLink(
                    lesson=lesson,
                    title=link_item["title"],
                    url=link_item["url"],
                    order=link_idx,
                )
            )

        for hw_idx, hw_item in enumerate(lesson_item.get("homeworks", []), start=1):
            homework = StudyPlanHomework.objects.create(
                lesson=lesson,
                title=hw_item["title"],
                description=hw_item.get("description") or "",
                order=hw_idx,
            )
            for link_idx, link_item in enumerate(hw_item.get("links", []), start=1):
                homework_links_to_create.append(
                    StudyPlanHomeworkLink(
                        homework=homework,
                        title=link_item["title"],
                        url=link_item["url"],
                        order=link_idx,
                    )
                )

        for cp_idx, cp_item in enumerate(lesson_item.get("checkpoints", []), start=1):
            checkpoint = StudyPlanCheckpoint.objects.create(
                lesson=lesson,
                title=cp_item["title"],
                description=cp_item.get("description") or "",
                order=cp_idx,
            )
            for link_idx, link_item in enumerate(cp_item.get("links", []), start=1):
                checkpoint_links_to_create.append(
                    StudyPlanCheckpointLink(
                        checkpoint=checkpoint,
                        title=link_item["title"],
                        url=link_item["url"],
                        order=link_idx,
                    )
                )

    if lesson_links_to_create:
        StudyPlanLessonLink.objects.bulk_create(lesson_links_to_create)
    if homework_links_to_create:
        StudyPlanHomeworkLink.objects.bulk_create(homework_links_to_create)
    if checkpoint_links_to_create:
        StudyPlanCheckpointLink.objects.bulk_create(checkpoint_links_to_create)

    return plan


@transaction.atomic
def archive_study_plan(plan: StudyPlan) -> StudyPlan:
    """Архивирует активный учебный план, делая его недоступным для новых групп.

    Args:
        plan (StudyPlan): Целевой экземпляр StudyPlan.

    Returns:
        StudyPlan: Обновлённый архивированный экземпляр StudyPlan.

    Raises:
        ValidationError: Если учебный план уже находится в архиве.
    """
    locked_plan = StudyPlan.objects.select_for_update().get(pk=plan.pk)
    if not locked_plan.is_active:
        raise ValidationError({"detail": "Учебный план уже находится в архиве."})

    locked_plan.is_active = False
    locked_plan.archived_at = timezone.now()
    locked_plan.save(update_fields=["is_active", "archived_at", "updated_at"])
    return locked_plan


@transaction.atomic
def copy_study_plan(source: StudyPlan, *, name: str, code: str) -> StudyPlan:
    """Создаёт глубокую копию существующего учебного плана с новым названием и кодом.

    Args:
        source (StudyPlan): Исходный экземпляр StudyPlan для копирования.
        name (str): Отображаемое название нового учебного плана.
        code (str): Уникальный код нового учебного плана.

    Returns:
        StudyPlan: Созданный активный клон StudyPlan.

    Raises:
        ValidationError: Если указанный код уже существует.
    """
    source_full = (
        StudyPlan.objects.select_related("language", "level", "age_category")
        .prefetch_related(
            "equipment_links__equipment_type",
            "lessons__links",
            "lessons__homeworks__links",
            "lessons__checkpoints__links",
        )
        .get(pk=source.pk)
    )

    try:
        clone = StudyPlan.objects.create(
            name=name,
            code=code,
            language=source_full.language,
            level=source_full.level,
            age_category=source_full.age_category,
            max_students=source_full.max_students,
            description=source_full.description,
            is_active=True,
            archived_at=None,
        )
    except IntegrityError as exc:
        raise ValidationError(
            {"code": ["Учебный план с таким кодовым названием уже существует."]}
        ) from exc

    equipment_clones = [
        StudyPlanEquipment(
            study_plan=clone,
            equipment_type=link.equipment_type,
            order=link.order,
        )
        for link in source_full.equipment_links.all()
    ]
    if equipment_clones:
        StudyPlanEquipment.objects.bulk_create(equipment_clones)

    lesson_links_clones: list[StudyPlanLessonLink] = []
    homework_links_clones: list[StudyPlanHomeworkLink] = []
    checkpoint_links_clones: list[StudyPlanCheckpointLink] = []

    for src_lesson in source_full.lessons.all():
        new_lesson = StudyPlanLesson.objects.create(
            study_plan=clone,
            lesson_number=src_lesson.lesson_number,
            topic=src_lesson.topic,
            description=src_lesson.description,
        )
        for src_link in src_lesson.links.all():
            lesson_links_clones.append(
                StudyPlanLessonLink(
                    lesson=new_lesson,
                    title=src_link.title,
                    url=src_link.url,
                    order=src_link.order,
                )
            )
        for src_hw in src_lesson.homeworks.all():
            new_hw = StudyPlanHomework.objects.create(
                lesson=new_lesson,
                title=src_hw.title,
                description=src_hw.description,
                order=src_hw.order,
            )
            for src_hw_link in src_hw.links.all():
                homework_links_clones.append(
                    StudyPlanHomeworkLink(
                        homework=new_hw,
                        title=src_hw_link.title,
                        url=src_hw_link.url,
                        order=src_hw_link.order,
                    )
                )
        for src_cp in src_lesson.checkpoints.all():
            new_cp = StudyPlanCheckpoint.objects.create(
                lesson=new_lesson,
                title=src_cp.title,
                description=src_cp.description,
                order=src_cp.order,
            )
            for src_cp_link in src_cp.links.all():
                checkpoint_links_clones.append(
                    StudyPlanCheckpointLink(
                        checkpoint=new_cp,
                        title=src_cp_link.title,
                        url=src_cp_link.url,
                        order=src_cp_link.order,
                    )
                )

    if lesson_links_clones:
        StudyPlanLessonLink.objects.bulk_create(lesson_links_clones)
    if homework_links_clones:
        StudyPlanHomeworkLink.objects.bulk_create(homework_links_clones)
    if checkpoint_links_clones:
        StudyPlanCheckpointLink.objects.bulk_create(checkpoint_links_clones)

    return clone
