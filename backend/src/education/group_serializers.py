"""Сериализаторы для создания, паспорта, проверки коллизий и расписания учебных групп."""

from rest_framework import serializers

from src.dictionaries.models import BellSchedule, Classroom
from src.education.group_services import (
    WEEKDAY_SHORT_RU,
    ScheduleSlotInput,
    get_order_violated_schedule_ids,
)
from src.education.models import (
    GroupScheduleSlot,
    ScheduleChangeType,
    ScheduleStatus,
    StudyGroup,
    StudyGroupLifecycleStatus,
    StudyPlan,
)
from src.education.serializers import StudyGroupListSerializer
from src.users.models import EmployeeProfile, EmployeeRole


class GroupScheduleSlotSerializer(serializers.ModelSerializer):
    """Сериализатор шаблонного слота расписания учебной группы."""

    weekday_label = serializers.SerializerMethodField()
    bell_slot_id = serializers.IntegerField(source="bell_slot.id", read_only=True)
    lesson_number = serializers.IntegerField(source="bell_slot.lesson_number", read_only=True)
    start_time = serializers.SerializerMethodField()
    end_time = serializers.SerializerMethodField()

    class Meta:
        model = GroupScheduleSlot
        fields = (
            "id",
            "weekday",
            "weekday_label",
            "bell_slot_id",
            "lesson_number",
            "start_time",
            "end_time",
        )

    def get_weekday_label(self, obj: GroupScheduleSlot) -> str:
        """
        Возвращает краткое русское название дня недели.

        Args:
            obj (GroupScheduleSlot): Шаблонный слот расписания группы.

        Returns:
            str: Сокращение дня недели или строковое значение индекса.
        """
        return WEEKDAY_SHORT_RU[obj.weekday] if 0 <= obj.weekday <= 6 else str(obj.weekday)

    def get_start_time(self, obj: GroupScheduleSlot) -> str:
        """
        Возвращает время начала слота в формате ЧЧ:ММ.

        Args:
            obj (GroupScheduleSlot): Шаблонный слот расписания группы.

        Returns:
            str: Время начала слота звонков.
        """
        return obj.bell_slot.start_time.strftime("%H:%M")

    def get_end_time(self, obj: GroupScheduleSlot) -> str:
        """
        Возвращает время окончания слота в формате ЧЧ:ММ.

        Args:
            obj (GroupScheduleSlot): Шаблонный слот расписания группы.

        Returns:
            str: Время окончания слота звонков.
        """
        return obj.bell_slot.end_time.strftime("%H:%M")


class StudyGroupDetailSerializer(StudyGroupListSerializer):
    """Детальный сериализатор паспорта учебной группы."""

    lessons_count = serializers.IntegerField(read_only=True, default=0)
    completed_lessons_count = serializers.IntegerField(read_only=True, default=0)
    schedule_slots = GroupScheduleSlotSerializer(many=True, read_only=True)
    rescheduled_lessons = serializers.SerializerMethodField()

    class Meta(StudyGroupListSerializer.Meta):
        fields = (
            *StudyGroupListSerializer.Meta.fields,
            "lessons_count",
            "completed_lessons_count",
            "schedule_slots",
            "rescheduled_lessons",
        )

    def get_rescheduled_lessons(self, obj: StudyGroup) -> list[dict]:
        """
        Возвращает список перенесённых занятий группы с историей изменений.

        Args:
            obj (StudyGroup): Экземпляр учебной группы.

        Returns:
            list[dict]: Список словарей с деталями перенесённых занятий.
        """
        all_schedules = list(obj.schedules.all())
        violated_ids = get_order_violated_schedule_ids(obj, preloaded_schedules=all_schedules)
        rescheduled = [
            s
            for s in all_schedules
            if s.is_rescheduled and s.status != ScheduleStatus.CANCELED
        ]
        items: list[dict] = []
        for sched in rescheduled:
            audits = list(sched.change_audits.all())
            latest = next(
                (a for a in audits if a.change_type == ScheduleChangeType.RESCHEDULED),
                audits[0] if audits else None,
            )
            teacher_name = None
            if sched.actual_teacher is not None:
                u = sched.actual_teacher.user
                teacher_name = f"{u.last_name} {u.first_name} {u.middle_name}".strip() or u.email
            prev_teacher_name = None
            if latest and latest.previous_teacher is not None:
                pu = latest.previous_teacher.user
                prev_teacher_name = (
                    f"{pu.last_name} {pu.first_name} {pu.middle_name}".strip() or pu.email
                )
            items.append(
                {
                    "schedule_id": sched.id,
                    "lesson_number": sched.group_lesson.lesson_number if sched.group_lesson else None,
                    "topic": sched.group_lesson.topic if sched.group_lesson else "",
                    "scheduled_start_at": sched.scheduled_start_at,
                    "scheduled_end_at": sched.scheduled_end_at,
                    "classroom_name": sched.actual_classroom.name if sched.actual_classroom else None,
                    "teacher_name": teacher_name,
                    "previous_scheduled_start": latest.previous_scheduled_start if latest else None,
                    "previous_scheduled_end": latest.previous_scheduled_end if latest else None,
                    "previous_classroom_name": (
                        latest.previous_classroom.name
                        if latest and latest.previous_classroom
                        else None
                    ),
                    "previous_teacher_name": prev_teacher_name,
                    "description": latest.description if latest else "",
                    "changed_at": latest.changed_at if latest else None,
                    "is_order_violated": sched.id in violated_ids,
                }
            )
        return items


class GroupSlotInputSerializer(serializers.Serializer):
    """Входной сериализатор выбранного слота расписания (день недели + слот звонков)."""

    weekday = serializers.IntegerField(min_value=0, max_value=6)
    bell_slot_id = serializers.PrimaryKeyRelatedField(
        queryset=BellSchedule.objects.filter(is_active=True),
        source="bell_slot",
    )

    def to_domain(self) -> ScheduleSlotInput:
        """Преобразует входные данные слота в доменный объект."""
        return ScheduleSlotInput(
            weekday=self.validated_data["weekday"],
            bell_slot=self.validated_data["bell_slot"],
        )


class StudyGroupCollisionCheckSerializer(serializers.Serializer):
    """Входной сериализатор проверки коллизий расписания группы."""

    study_plan_id = serializers.PrimaryKeyRelatedField(
        queryset=StudyPlan.objects.filter(is_active=True),
        source="study_plan",
    )
    default_teacher_id = serializers.PrimaryKeyRelatedField(
        queryset=EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER, is_active=True),
        source="teacher",
    )
    default_classroom_id = serializers.PrimaryKeyRelatedField(
        queryset=Classroom.objects.filter(is_active=True),
        source="classroom",
    )
    start_date = serializers.DateField()
    slots = GroupSlotInputSerializer(many=True, allow_empty=False)

    def validate_slots(self, value: list[dict]) -> list[dict]:
        """
        Проверяет отсутствие дублирующихся комбинаций дня недели и слота звонков.

        Args:
            value (list[dict]): Список валидированных слотов расписания.

        Raises:
            serializers.ValidationError: Если обнаружены повторяющиеся слоты.

        Returns:
            list[dict]: Проверенный список слотов расписания.
        """
        seen: set[tuple[int, int]] = set()
        for item in value:
            key = (item["weekday"], item["bell_slot"].id)
            if key in seen:
                raise serializers.ValidationError("В расписании указаны дублирующиеся слоты.")
            seen.add(key)
        return value


class StudyGroupOccupiedSlotsSerializer(serializers.Serializer):
    """Входной сериализатор запроса заранее занятых слотов."""

    start_date = serializers.DateField()
    end_date = serializers.DateField(required=False, allow_null=True)
    default_teacher_id = serializers.PrimaryKeyRelatedField(
        queryset=EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER, is_active=True),
        source="teacher",
        required=False,
        allow_null=True,
    )
    default_classroom_id = serializers.PrimaryKeyRelatedField(
        queryset=Classroom.objects.filter(is_active=True),
        source="classroom",
        required=False,
        allow_null=True,
    )


class StudyGroupCreateSerializer(StudyGroupCollisionCheckSerializer):
    """Входной сериализатор создания новой учебной группы."""

    code = serializers.CharField(
        max_length=64,
        allow_blank=False,
        trim_whitespace=True,
    )
    lifecycle_status = serializers.ChoiceField(
        choices=(
            StudyGroupLifecycleStatus.OPEN_SET,
            StudyGroupLifecycleStatus.ACTIVE,
        ),
        required=False,
        default=StudyGroupLifecycleStatus.OPEN_SET,
    )
    is_enrollment_open = serializers.BooleanField(required=False, default=True)
