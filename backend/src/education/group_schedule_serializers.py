"""Сериализаторы состава учебной группы, расписания занятий и переноса урока."""

from rest_framework import serializers

from src.dictionaries.models import BellSchedule, Classroom
from src.education.models import (
    GroupCheckpointLink,
    GroupHomeworkLink,
    GroupLessonCheckpoint,
    GroupLessonHomework,
    GroupLessonLink,
    GroupMember,
    Schedule,
)
from src.users.models import ClientProfile, EmployeeProfile, EmployeeRole
from src.users.services import calculate_age


def _format_user_fio(user: object) -> str:
    """
    Формирует полное ФИО пользователя с откатом на email.

    Args:
        user (object): Объект пользователя с полями ФИО и email.

    Returns:
        str: Строка ФИО, email или пустая строка.
    """
    last_name = getattr(user, "last_name", "")
    first_name = getattr(user, "first_name", "")
    middle_name = getattr(user, "middle_name", "")
    email = getattr(user, "email", None)
    return " ".join(p for p in (last_name, first_name, middle_name) if p).strip() or (email or "")


class GroupMemberItemSerializer(serializers.ModelSerializer):
    """Сериализатор участника учебной группы для вкладки «Ученики»."""

    client_id = serializers.IntegerField(source="client.id", read_only=True)
    full_name = serializers.SerializerMethodField()
    age = serializers.SerializerMethodField()
    representative_phone = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = GroupMember
        fields = (
            "id",
            "client_id",
            "full_name",
            "age",
            "representative_phone",
            "enrolled_at",
            "is_active",
            "is_access_blocked",
            "access_blocked_reason",
            "status",
        )

    def get_full_name(self, obj: GroupMember) -> str:
        """
        Возвращает полное ФИО ученика группы.

        Args:
            obj (GroupMember): Экземпляр участника учебной группы.

        Returns:
            str: ФИО или email ученика.
        """
        return _format_user_fio(obj.client.user)

    def get_age(self, obj: GroupMember) -> int | None:
        """
        Возвращает возраст ученика в полных годах.

        Args:
            obj (GroupMember): Экземпляр участника учебной группы.

        Returns:
            int | None: Количество полных лет или None, если дата рождения не задана.
        """
        return calculate_age(obj.client.user.birth_date)

    def get_representative_phone(self, obj: GroupMember) -> str:
        """
        Возвращает телефон представителя или собственный телефон ученика.

        Args:
            obj (GroupMember): Экземпляр участника учебной группы.

        Returns:
            str: Номер телефона родителя/представителя, ученика или пустая строка.
        """
        rels = list(obj.client.parent_relationships.all())
        if rels:
            parent_phone = rels[0].parent_client.user.primary_phone
            if parent_phone:
                return parent_phone
        return obj.client.user.primary_phone or ""

    def get_status(self, obj: GroupMember) -> str:
        """
        Возвращает статус участия ученика в группе.

        Args:
            obj (GroupMember): Экземпляр участника учебной группы.

        Returns:
            str: Значение `"active"` или `"archived"`.
        """
        return "active" if obj.is_active else "archived"


class EligibleClientSerializer(serializers.ModelSerializer):
    """Сериализатор подходящего по возрасту активного ученика для добавления в группу."""

    full_name = serializers.SerializerMethodField()
    phone = serializers.CharField(source="user.primary_phone", read_only=True)
    age = serializers.SerializerMethodField()

    class Meta:
        model = ClientProfile
        fields = ("id", "full_name", "phone", "age", "lifecycle_status")

    def get_full_name(self, obj: ClientProfile) -> str:
        """
        Возвращает полное ФИО кандидата на зачисление.

        Args:
            obj (ClientProfile): Профиль клиента-ученика.

        Returns:
            str: ФИО или email ученика.
        """
        return _format_user_fio(obj.user)

    def get_age(self, obj: ClientProfile) -> int | None:
        """
        Возвращает возраст ученика в полных годах.

        Args:
            obj (ClientProfile): Профиль клиента-ученика.

        Returns:
            int | None: Количество полных лет или None, если дата рождения не задана.
        """
        return calculate_age(obj.user.birth_date)


class AddGroupMemberSerializer(serializers.Serializer):
    """Входной сериализатор зачисления ученика в группу."""

    client_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.select_related("user"),
        source="client",
    )


class GroupLessonLinkOutSerializer(serializers.ModelSerializer):
    """Сериализатор ссылки материала урока группы."""

    class Meta:
        model = GroupLessonLink
        fields = ("id", "title", "url", "order")


class GroupHomeworkLinkOutSerializer(serializers.ModelSerializer):
    """Сериализатор ссылки материала ДЗ урока группы."""

    class Meta:
        model = GroupHomeworkLink
        fields = ("id", "title", "url", "order")


class GroupLessonHomeworkOutSerializer(serializers.ModelSerializer):
    """Сериализатор домашнего задания урока группы."""

    links = GroupHomeworkLinkOutSerializer(many=True, read_only=True)

    class Meta:
        model = GroupLessonHomework
        fields = ("id", "title", "description", "order", "links")


class GroupCheckpointLinkOutSerializer(serializers.ModelSerializer):
    """Сериализатор ссылки контрольной точки урока группы."""

    class Meta:
        model = GroupCheckpointLink
        fields = ("id", "title", "url", "order")


class GroupLessonCheckpointOutSerializer(serializers.ModelSerializer):
    """Сериализатор контрольной точки урока группы."""

    links = GroupCheckpointLinkOutSerializer(many=True, read_only=True)

    class Meta:
        model = GroupLessonCheckpoint
        fields = (
            "id",
            "checkpoint_type",
            "title",
            "threshold_type",
            "pass_threshold",
            "description",
            "order",
            "links",
        )


class GroupScheduleItemSerializer(serializers.ModelSerializer):
    """Детальный сериализатор занятия группы для вкладки «Расписание занятий»."""

    lesson_number = serializers.IntegerField(
        source="group_lesson.lesson_number",
        read_only=True,
        default=None,
    )
    topic = serializers.CharField(source="group_lesson.topic", read_only=True, default="")
    description = serializers.CharField(
        source="group_lesson.description",
        read_only=True,
        default="",
    )
    links = GroupLessonLinkOutSerializer(source="group_lesson.links", many=True, read_only=True)
    homeworks = GroupLessonHomeworkOutSerializer(
        source="group_lesson.homeworks",
        many=True,
        read_only=True,
    )
    checkpoints = GroupLessonCheckpointOutSerializer(
        source="group_lesson.checkpoints",
        many=True,
        read_only=True,
    )
    teacher_id = serializers.IntegerField(source="actual_teacher_id", read_only=True)
    teacher_name = serializers.SerializerMethodField()
    classroom_id = serializers.IntegerField(source="actual_classroom_id", read_only=True)
    classroom_name = serializers.CharField(
        source="actual_classroom.name",
        read_only=True,
        default=None,
    )
    bell_slot_id = serializers.IntegerField(read_only=True)
    is_order_violated = serializers.SerializerMethodField()

    class Meta:
        model = Schedule
        fields = (
            "id",
            "lesson_number",
            "topic",
            "description",
            "links",
            "homeworks",
            "checkpoints",
            "teacher_id",
            "teacher_name",
            "classroom_id",
            "classroom_name",
            "bell_slot_id",
            "scheduled_start_at",
            "scheduled_end_at",
            "status",
            "is_rescheduled",
            "is_order_violated",
        )

    def get_teacher_name(self, obj: Schedule) -> str | None:
        """
        Возвращает ФИО преподавателя, назначенного на занятие.

        Args:
            obj (Schedule): Запись занятия в расписании.

        Returns:
            str | None: ФИО преподавателя или None, если преподаватель не назначен.
        """
        if obj.actual_teacher is None:
            return None
        return _format_user_fio(obj.actual_teacher.user)

    def get_is_order_violated(self, obj: Schedule) -> bool:
        """
        Определяет признак нарушения хронологического порядка урока.

        Args:
            obj (Schedule): Запись занятия в расписании.

        Returns:
            bool: True, если порядок урока нарушен, иначе False.
        """
        violated_ids: set[int] = self.context.get("order_violated_ids") or set()
        return obj.id in violated_ids


class ScheduleRescheduleCheckSerializer(serializers.Serializer):
    """Входной сериализатор проверки коллизий при переносе занятия."""

    date = serializers.DateField()
    bell_slot_id = serializers.PrimaryKeyRelatedField(
        queryset=BellSchedule.objects.filter(is_active=True),
        source="bell_slot",
    )
    classroom_id = serializers.PrimaryKeyRelatedField(
        queryset=Classroom.objects.filter(is_active=True),
        source="classroom",
        required=False,
        allow_null=True,
    )
    teacher_id = serializers.PrimaryKeyRelatedField(
        queryset=EmployeeProfile.objects.filter(role=EmployeeRole.TEACHER, is_active=True),
        source="teacher",
        required=False,
        allow_null=True,
    )


class ScheduleRescheduleSerializer(ScheduleRescheduleCheckSerializer):
    """Входной сериализатор переноса занятия."""

    description = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        default="",
    )


class ScheduleCancelRestoreSerializer(serializers.Serializer):
    """Входной сериализатор отмены или восстановления занятия."""

    description = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        default="",
    )
