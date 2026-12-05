"""Сериализаторы входных данных электронного журнала и комментариев."""

from rest_framework import serializers

from src.education.models import Schedule
from src.users.models import ClientProfile


class JournalGradeInputSerializer(serializers.Serializer):
    """Входной сериализатор выставления или очистки оценки в журнале."""

    schedule_id = serializers.PrimaryKeyRelatedField(
        queryset=Schedule.objects.select_related("group", "group_lesson"),
        source="schedule",
    )
    client_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        source="client",
    )
    target_type = serializers.ChoiceField(choices=("lesson", "homework", "checkpoint"))
    target_id = serializers.IntegerField(required=False, allow_null=True, default=None)
    value = serializers.CharField(
        max_length=8,
        required=False,
        allow_null=True,
        allow_blank=True,
        default=None,
    )
    description = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        default="",
    )


class JournalCommentInputSerializer(serializers.Serializer):
    """Входной сериализатор сохранения комментария по ученику на уроке."""

    schedule_id = serializers.PrimaryKeyRelatedField(
        queryset=Schedule.objects.select_related("group"),
        source="schedule",
    )
    client_id = serializers.PrimaryKeyRelatedField(
        queryset=ClientProfile.objects.all(),
        source="client",
    )
    comment = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        default="",
    )
