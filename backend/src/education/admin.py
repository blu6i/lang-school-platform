"""Регистрация моделей учебного процесса в админ-панели Django."""
from django.contrib import admin

from src.education.models import (
    GroupMember,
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

admin.site.register(StudyGroup)
admin.site.register(GroupMember)
admin.site.register(StudyPlan)
admin.site.register(StudyPlanEquipment)
admin.site.register(StudyPlanLesson)
admin.site.register(StudyPlanLessonLink)
admin.site.register(StudyPlanHomework)
admin.site.register(StudyPlanHomeworkLink)
admin.site.register(StudyPlanCheckpoint)
admin.site.register(StudyPlanCheckpointLink)
