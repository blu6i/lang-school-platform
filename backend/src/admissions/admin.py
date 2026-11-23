"""Конфигурация админ-панели для модуля заявок."""
from django.contrib import admin

from src.admissions.models import (
    ApplicationConsentAudit,
    ApplicationView,
    GroupApplication,
    GroupApplicationAudit,
    GuestApplicant,
    GuestChild,
)

admin.site.register(GuestApplicant)
admin.site.register(GuestChild)
admin.site.register(ApplicationConsentAudit)
admin.site.register(GroupApplication)
admin.site.register(GroupApplicationAudit)
admin.site.register(ApplicationView)
