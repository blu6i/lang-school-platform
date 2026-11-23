"""Сериализаторы учебного процесса."""
from rest_framework import serializers

from src.education.models import StudyGroup


class StudyGroupListSerializer(serializers.ModelSerializer):
    """Сериализатор списка учебных групп с заполняемостью и справочными полями."""

    language_name = serializers.CharField(source="language.name", read_only=True, default=None)
    level_code = serializers.CharField(source="level.code", read_only=True, default=None)
    classroom_name = serializers.CharField(
        source="default_classroom.name",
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
            "schedule_summary",
            "capacity",
            "enrolled_count",
            "lifecycle_status",
        )

    def get_teacher_name(self, obj: StudyGroup) -> str | None:
        """
        Возвращает ФИО преподавателя группы.

        Args:
            obj (StudyGroup): Экземпляр учебной группы.

        Returns:
            str | None: ФИО преподавателя или None.
        """
        teacher = obj.default_teacher
        if teacher is None:
            return None
        user = teacher.user
        full = f"{user.last_name} {user.first_name} {user.middle_name}".strip()
        return full or user.email
