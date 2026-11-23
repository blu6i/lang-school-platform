"""Маршруты модуля приёма и обработки заявок."""
from django.urls import path

from src.admissions.views import (
    ApplicationListCreateView,
    ApplicationStatusTransitionView,
    PublicApplicationCreateView,
)

urlpatterns = [
    path(
        "applications/public/",
        PublicApplicationCreateView.as_view(),
        name="public-application-create",
    ),
    path(
        "applications/",
        ApplicationListCreateView.as_view(),
        name="application-list-create",
    ),
    path(
        "applications/<int:pk>/status/",
        ApplicationStatusTransitionView.as_view(),
        name="application-status-transition",
    ),
]
