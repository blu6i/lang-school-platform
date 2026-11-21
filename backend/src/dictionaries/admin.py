from django.contrib import admin

from src.dictionaries.models import Classroom, Language, Level, StudyFormat

admin.site.register(Language)
admin.site.register(Level)
admin.site.register(Classroom)
admin.site.register(StudyFormat)
