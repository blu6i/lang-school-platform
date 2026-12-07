"""Сериализаторы сущностей учебного процесса (учебные группы и учебные планы)."""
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
    """Сериализатор списка учебных групп с заполняемостью и данными справочников."""

    code = serializers.SerializerMethodField()
    language_name = serializers.CharField(source="language.name", read_only=True, default=None)
    level_code = serializers.CharField(source="level.code", read_only=True, default=None)
    level_name = serializers.CharField(source="level.name", read_only=True, default=None)
    age_category_id = serializers.IntegerField(
        source="age_category_ref_id",
        read_only=True,
        default=None,
    )
    age_category_name = serializers.SerializerMethodField()
    classroom_name = serializers.CharField(
        source="default_classroom.name",
        read_only=True,
        default=None,
    )
    classroom_floor = serializers.IntegerField(
        source="default_classroom.floor",
        read_only=True,
        default=None,
    )
    study_plan_name = serializers.CharField(
        source="study_plan.name",
        read_only=True,
        default=None,
    )
    study_plan_code = serializers.CharField(
        source="study_plan.code",
        read_only=True,
        default=None,
    )
    teacher_name = serializers.SerializerMethodField()
    enrolled_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = StudyGroup
        fields = (
            "id",
            "code",
            "name",
            "language",
            "language_name",
            "level",
            "level_code",
            "level_name",
            "age_category",
            "age_category_id",
            "age_category_name",
            "default_teacher",
            "teacher_name",
            "default_classroom",
            "classroom_name",
            "classroom_floor",
            "study_plan",
            "study_plan_name",
            "study_plan_code",
            "schedule_summary",
            "start_date",
            "end_date",
            "capacity",
            "enrolled_count",
            "lifecycle_status",
            "is_enrollment_open",
            "archived_at",
            "created_at",
        )

    def get_code(self, obj: StudyGroup) -> str:
        """
        Возвращает код группы или её название для обратной совместимости.

        Args:
            obj (StudyGroup): Экземпляр учебной группы.

        Returns:
            str: Код группы либо её название.
        """
        return obj.code or obj.name

    def get_age_category_name(self, obj: StudyGroup) -> str:
        """
        Возвращает отображаемое название возрастной категории группы.

        Args:
            obj (StudyGroup): Экземпляр учебной группы.

        Returns:
            str: Название возрастной категории с диапазоном лет или прочерк.
        """
        if obj.age_category_ref is not None:
            return f"{obj.age_category_ref.name} ({obj.age_category_ref.age_from}–{obj.age_category_ref.age_to} лет)"
        return obj.age_category or "—"

    def get_teacher_name(self, obj: StudyGroup) -> str | None:
        """Возвращает полное отображаемое имя основного преподавателя группы.

        Args:
            obj (StudyGroup): Экземпляр учебной группы.

        Returns:
            str | None: ФИО или email преподавателя, либо None если не назначен.
        """
        teacher = obj.default_teacher
        if teacher is None:
            return None
        user = teacher.user
        full = f"{user.last_name} {user.first_name} {user.middle_name}".strip()
        return full or user.email


# ---------------------------------------------------------------------------
# Входные сериализаторы учебного плана
# ---------------------------------------------------------------------------


class StudyPlanLinkInputSerializer(serializers.Serializer):
    """Входной сериализатор ссылки с названием."""

    title = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    url = serializers.URLField(max_length=2048, allow_blank=False)


class StudyPlanHomeworkInputSerializer(serializers.Serializer):
    """Входной сериализатор домашнего задания урока."""

    title = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
    links = StudyPlanLinkInputSerializer(many=True, required=False, default=list)

    def validate_description(self, value: str | None) -> str:
        """Преобразует пустое или null-описание в очищенную строку.

        Args:
            value (str | None): Исходное значение описания.

        Returns:
            str: Очищенная строка описания.
        """
        return (value or "").strip()


class StudyPlanCheckpointInputSerializer(serializers.Serializer):
    """Входной сериализатор контрольной точки урока."""

    title = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )
    links = StudyPlanLinkInputSerializer(many=True, required=False, default=list)

    def validate_description(self, value: str | None) -> str:
        """Преобразует пустое или null-описание в очищенную строку.

        Args:
            value (str | None): Исходное значение описания.

        Returns:
            str: Очищенная строка описания.
        """
        return (value or "").strip()


class StudyPlanLessonInputSerializer(serializers.Serializer):
    """Входной сериализатор отдельного урока в составе учебного плана."""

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
        """Преобразует пустое или null-описание в очищенную строку.

        Args:
            value (str | None): Исходное значение описания.

        Returns:
            str: Очищенная строка описания.
        """
        return (value or "").strip()


class StudyPlanCreateSerializer(serializers.Serializer):
    """Входной сериализатор создания неизменяемого учебного плана."""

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
        """Проверяет уникальность кодового названия учебного плана.

        Args:
            value (str): Очищенный код учебного плана.

        Returns:
            str: Проверенный код.

        Raises:
            serializers.ValidationError: Если учебный план с таким кодом уже существует.
        """
        if StudyPlan.objects.filter(code=value).exists():
            raise serializers.ValidationError(
                "Учебный план с таким кодовым названием уже существует."
            )
        return value

    def validate_description(self, value: str | None) -> str:
        """Преобразует пустое или null-описание в очищенную строку.

        Args:
            value (str | None): Исходное значение описания.

        Returns:
            str: Очищенная строка описания.
        """
        return (value or "").strip()

    def validate_equipment_ids(
        self,
        value: list[ClassroomEquipment] | None,
    ) -> list[ClassroomEquipment]:
        """Преобразует null-список оборудования в пустой список.

        Args:
            value (list[ClassroomEquipment] | None): Объекты оборудования или None.

        Returns:
            list[ClassroomEquipment]: Нормализованный список оборудования.
        """
        return value or []


class StudyPlanCopySerializer(serializers.Serializer):
    """Входной сериализатор клонирования существующего учебного плана."""

    name = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    code = serializers.CharField(max_length=64, allow_blank=False, trim_whitespace=True)

    def validate_code(self, value: str) -> str:
        """Проверяет уникальность кодового названия копии учебного плана.

        Args:
            value (str): Очищенный код учебного плана.

        Returns:
            str: Проверенный код.

        Raises:
            serializers.ValidationError: Если учебный план с таким кодом уже существует.
        """
        if StudyPlan.objects.filter(code=value).exists():
            raise serializers.ValidationError(
                "Учебный план с таким кодовым названием уже существует."
            )
        return value


# ---------------------------------------------------------------------------
# Выходные сериализаторы учебного плана
# ---------------------------------------------------------------------------


class StudyPlanEquipmentOutputSerializer(serializers.ModelSerializer):
    """Выходной сериализатор требуемого оснащения учебного плана."""

    code = serializers.CharField(source="equipment_type.code", read_only=True)
    name = serializers.CharField(source="equipment_type.name", read_only=True)

    class Meta:
        model = StudyPlanEquipment
        fields = ("id", "equipment_type", "code", "name", "order")


class StudyPlanLessonLinkOutputSerializer(serializers.ModelSerializer):
    """Выходной сериализатор ссылки на материал урока."""

    class Meta:
        model = StudyPlanLessonLink
        fields = ("id", "title", "url", "order")


class StudyPlanHomeworkLinkOutputSerializer(serializers.ModelSerializer):
    """Выходной сериализатор ссылки на материалы домашнего задания."""

    class Meta:
        model = StudyPlanHomeworkLink
        fields = ("id", "title", "url", "order")


class StudyPlanCheckpointLinkOutputSerializer(serializers.ModelSerializer):
    """Выходной сериализатор ссылки на материалы контрольной точки."""

    class Meta:
        model = StudyPlanCheckpointLink
        fields = ("id", "title", "url", "order")


class StudyPlanHomeworkOutputSerializer(serializers.ModelSerializer):
    """Выходной сериализатор домашнего задания урока со ссылками."""

    links = StudyPlanHomeworkLinkOutputSerializer(many=True, read_only=True)

    class Meta:
        model = StudyPlanHomework
        fields = ("id", "title", "description", "order", "links")


class StudyPlanCheckpointOutputSerializer(serializers.ModelSerializer):
    """Выходной сериализатор контрольной точки урока со ссылками."""

    links = StudyPlanCheckpointLinkOutputSerializer(many=True, read_only=True)

    class Meta:
        model = StudyPlanCheckpoint
        fields = ("id", "title", "description", "order", "links")


class StudyPlanLessonOutputSerializer(serializers.ModelSerializer):
    """Выходной сериализатор урока учебного плана со ссылками, ДЗ и контрольными точками."""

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
    """Выходной сериализатор строки таблицы списка учебных планов."""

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
    """Детальный выходной сериализатор паспорта и программы уроков учебного плана."""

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
