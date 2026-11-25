from django.contrib import admin

from src.dictionaries.models import (
    AgeCategory,
    BellSchedule,
    CheckpointType,
    Classroom,
    ClassroomEquipment,
    JournalSpecialSymbol,
    Language,
    Level,
    SchoolContact,
    SchoolInfo,
    StaffPosition,
    StudyFormat,
    TeacherEmploymentType,
)

admin.site.register(Language)
admin.site.register(Level)
admin.site.register(Classroom)
admin.site.register(StudyFormat)
admin.site.register(AgeCategory)
admin.site.register(ClassroomEquipment)
admin.site.register(CheckpointType)
admin.site.register(StaffPosition)
admin.site.register(TeacherEmploymentType)
admin.site.register(BellSchedule)
admin.site.register(SchoolInfo)
admin.site.register(SchoolContact)
admin.site.register(JournalSpecialSymbol)
