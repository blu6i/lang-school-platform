"""Serializers for academic process entities (study groups and study plans)."""
from rest_framework import serializers

from src.dictionaries.models import AgeCategory, ClassroomEquipment, Language, Level
from src.education.models import (
    StudyGroup,
    StudyPlan,
    StudyPlanCheckpoint,
    StudyPlanCheckpointLink,
    StudyPlanEquipment,
    StudyPlanHomework,
    StudyPlanHomeworkLink,
    StudyPlanLesson,
    StudyPlanLessonLink,
)


class StudyGroupListSerializer(serializers.ModelSerializer):
    """Serializer for study group list with occupancy and dictionary metadata."""

    language_name = serializers.CharField(source="language.name", read_only=True, default=None)
    level_code = serializers.CharField(source="level.code", read_only=True, default=None)
    classroom_name = serializers.CharField(
        source="default_classroom.name",
        read_only=True,
        default=None,
    )
    study_plan_name = serializers.CharField(
        source="study_plan.name",
        read_only=True,
        default=None,
    )
    teacher_name = serializers.SerializerMethodField()
    enrolled_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = StudyGroup
        fields = (
            "id",
            "name",
            "language",
            "language_name",
            "level",
            "level_code",
            "age_category",
            "default_teacher",
            "teacher_name",
            "default_classroom",
            "classroom_name",
            "study_plan",
            "study_plan_name",
            "schedule_summary",
            "capacity",
            "enrolled_count",
            "lifecycle_status",
            "created_at",
        )

    def get_teacher_name(self, obj: StudyGroup) -> str | None:
        """Return full display name of the group's default teacher.

        Args:
            obj (StudyGroup): StudyGroup instance.

        Returns:
            str | None: Teacher full name or email, or None if unassigned.
        """
        teacher = obj.default_teacher
        if teacher is None:
            return None
        user = teacher.user
        full = f"{user.last_name} {user.first_name} {user.middle_name}".strip()
        return full or user.email


# ---------------------------------------------------------------------------
# Study plan input serializers
# ---------------------------------------------------------------------------


class StudyPlanLinkInputSerializer(serializers.Serializer):
    """Input serializer for a titled reference link."""

    title = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    url = serializers.URLField(max_length=2048, allow_blank=False)


class StudyPlanHomeworkInputSerializer(serializers.Serializer):
    """Input serializer for a lesson homework task."""

    title = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
    links = StudyPlanLinkInputSerializer(many=True, required=False, default=list)

    def validate_description(self, value: str | None) -> str:
        """Normalize null description to an empty string.

        Args:
            value (str | None): Raw description value.

        Returns:
            str: Trimmed description string.
        """
        return (value or "").strip()


class StudyPlanCheckpointInputSerializer(serializers.Serializer):
    """Input serializer for a lesson checkpoint."""

    title = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
    links = StudyPlanLinkInputSerializer(many=True, required=False, default=list)

    def validate_description(self, value: str | None) -> str:
        """Normalize null description to an empty string.

        Args:
            value (str | None): Raw description value.

        Returns:
            str: Trimmed description string.
        """
        return (value or "").strip()


class StudyPlanLessonInputSerializer(serializers.Serializer):
    """Input serializer for a single lesson inside a study plan."""

    topic = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
    links = StudyPlanLinkInputSerializer(many=True, required=False, default=list)
    homeworks = StudyPlanHomeworkInputSerializer(many=True, required=False, default=list)
    checkpoints = StudyPlanCheckpointInputSerializer(many=True, required=False, default=list)

    def validate_description(self, value: str | None) -> str:
        """Normalize null description to an empty string.

        Args:
            value (str | None): Raw description value.

        Returns:
            str: Trimmed description string.
        """
        return (value or "").strip()


class StudyPlanCreateSerializer(serializers.Serializer):
    """Input serializer for creating an immutable study plan."""

    name = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    code = serializers.CharField(max_length=64, allow_blank=False, trim_whitespace=True)
    language = serializers.PrimaryKeyRelatedField(queryset=Language.objects.all())
    level = serializers.PrimaryKeyRelatedField(queryset=Level.objects.all())
    age_category = serializers.PrimaryKeyRelatedField(queryset=AgeCategory.objects.all())
    max_students = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=32767,
        default=None,
    )
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
    equipment_ids = serializers.ListField(
        child=serializers.PrimaryKeyRelatedField(queryset=ClassroomEquipment.objects.all()),
        required=False,
        allow_null=True,
        default=list,
    )
    lessons = StudyPlanLessonInputSerializer(many=True, required=False, default=list)

    def validate_code(self, value: str) -> str:
        """Ensure study plan code is unique.

        Args:
            value (str): Trimmed study plan code.

        Returns:
            str: Validated code string.

        Raises:
            serializers.ValidationError: If a study plan with this code already exists.
        """
        if StudyPlan.objects.filter(code=value).exists():
            raise serializers.ValidationError(
                "Учебный план с таким кодовым названием уже существует."
            )
        return value

    def validate_description(self, value: str | None) -> str:
        """Normalize null description to an empty string.

        Args:
            value (str | None): Raw description value.

        Returns:
            str: Trimmed description string.
        """
        return (value or "").strip()

    def validate_equipment_ids(
        self,
        value: list[ClassroomEquipment] | None,
    ) -> list[ClassroomEquipment]:
        """Normalize null equipment list to an empty list.

        Args:
            value (list[ClassroomEquipment] | None): Equipment objects or None.

        Returns:
            list[ClassroomEquipment]: Normalized list of equipment objects.
        """
        return value or []


class StudyPlanCopySerializer(serializers.Serializer):
    """Input serializer for cloning an existing study plan."""

    name = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    code = serializers.CharField(max_length=64, allow_blank=False, trim_whitespace=True)

    def validate_code(self, value: str) -> str:
        """Ensure the cloned study plan code is unique.

        Args:
            value (str): Trimmed study plan code.

        Returns:
            str: Validated code string.

        Raises:
            serializers.ValidationError: If a study plan with this code already exists.
        """
        if StudyPlan.objects.filter(code=value).exists():
            raise serializers.ValidationError(
                "Учебный план с таким кодовым названием уже существует."
            )
        return value


# ---------------------------------------------------------------------------
# Study plan output serializers
# ---------------------------------------------------------------------------


class StudyPlanEquipmentOutputSerializer(serializers.ModelSerializer):
    """Output serializer for a study plan's required equipment item."""

    code = serializers.CharField(source="equipment_type.code", read_only=True)
    name = serializers.CharField(source="equipment_type.name", read_only=True)

    class Meta:
        model = StudyPlanEquipment
        fields = ("id", "equipment_type", "code", "name", "order")


class StudyPlanLessonLinkOutputSerializer(serializers.ModelSerializer):
    """Output serializer for a lesson material link."""

    class Meta:
        model = StudyPlanLessonLink
        fields = ("id", "title", "url", "order")


class StudyPlanHomeworkLinkOutputSerializer(serializers.ModelSerializer):
    """Output serializer for a homework reference link."""

    class Meta:
        model = StudyPlanHomeworkLink
        fields = ("id", "title", "url", "order")


class StudyPlanCheckpointLinkOutputSerializer(serializers.ModelSerializer):
    """Output serializer for a checkpoint reference link."""

    class Meta:
        model = StudyPlanCheckpointLink
        fields = ("id", "title", "url", "order")


class StudyPlanHomeworkOutputSerializer(serializers.ModelSerializer):
    """Output serializer for a lesson homework task with links."""

    links = StudyPlanHomeworkLinkOutputSerializer(many=True, read_only=True)

    class Meta:
        model = StudyPlanHomework
        fields = ("id", "title", "description", "order", "links")


class StudyPlanCheckpointOutputSerializer(serializers.ModelSerializer):
    """Output serializer for a lesson checkpoint with links."""

    links = StudyPlanCheckpointLinkOutputSerializer(many=True, read_only=True)

    class Meta:
        model = StudyPlanCheckpoint
        fields = ("id", "title", "description", "order", "links")


class StudyPlanLessonOutputSerializer(serializers.ModelSerializer):
    """Output serializer for a study plan lesson with links, homeworks, and checkpoints."""

    links = StudyPlanLessonLinkOutputSerializer(many=True, read_only=True)
    homeworks = StudyPlanHomeworkOutputSerializer(many=True, read_only=True)
    checkpoints = StudyPlanCheckpointOutputSerializer(many=True, read_only=True)

    class Meta:
        model = StudyPlanLesson
        fields = (
            "id",
            "lesson_number",
            "topic",
            "description",
            "links",
            "homeworks",
            "checkpoints",
        )


class StudyPlanListSerializer(serializers.ModelSerializer):
    """Output serializer for the study plans list table."""

    language_name = serializers.CharField(source="language.name", read_only=True)
    level_code = serializers.CharField(source="level.code", read_only=True)
    level_name = serializers.CharField(source="level.name", read_only=True)
    age_category_name = serializers.CharField(source="age_category.name", read_only=True)
    age_category_from = serializers.IntegerField(source="age_category.age_from", read_only=True)
    age_category_to = serializers.IntegerField(source="age_category.age_to", read_only=True)
    lessons_count = serializers.IntegerField(read_only=True)
    groups_count = serializers.IntegerField(read_only=True)
    active_groups_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = StudyPlan
        fields = (
            "id",
            "name",
            "code",
            "language",
            "language_name",
            "level",
            "level_code",
            "level_name",
            "age_category",
            "age_category_name",
            "age_category_from",
            "age_category_to",
            "max_students",
            "lessons_count",
            "groups_count",
            "active_groups_count",
            "is_active",
            "archived_at",
            "created_at",
        )


class StudyPlanDetailSerializer(StudyPlanListSerializer):
    """Detailed output serializer for a study plan passport and lesson curriculum."""

    equipment = StudyPlanEquipmentOutputSerializer(
        source="equipment_links",
        many=True,
        read_only=True,
    )
    lessons = StudyPlanLessonOutputSerializer(many=True, read_only=True)

    class Meta(StudyPlanListSerializer.Meta):
        fields = (
            *StudyPlanListSerializer.Meta.fields,
            "description",
            "equipment",
            "lessons",
        )
