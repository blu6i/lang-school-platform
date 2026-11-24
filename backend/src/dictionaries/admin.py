from django.contrib import admin

from src.dictionaries.models import (
    AgeCategory,
    CheckpointType,
    Classroom,
    ClassroomEquipment,
    Language,
    Level,
    StaffPosition,
    StudyFormat,
)

admin.site.register(Language)
admin.site.register(Level)
admin.site.register(Classroom)
admin.site.register(StudyFormat)
admin.site.register(AgeCategory)
admin.site.register(ClassroomEquipment)
admin.site.register(CheckpointType)
admin.site.register(StaffPosition)
