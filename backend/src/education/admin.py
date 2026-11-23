"""Конфигурация админ-панели для модуля учебного процесса."""
from django.contrib import admin

from src.education.models import GroupMember, StudyGroup

admin.site.register(StudyGroup)
admin.site.register(GroupMember)
