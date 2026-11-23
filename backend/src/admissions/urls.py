"""Маршруты модуля приёма и обработки заявок."""
from django.urls import path

from src.admissions.views import (
    ApplicationDetailView,
    ApplicationListCreateView,
    ApplicationRelatedListView,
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
        "applications/<int:pk>/",
        ApplicationDetailView.as_view(),
        name="application-detail",
    ),
    path(
        "applications/<int:pk>/related/",
        ApplicationRelatedListView.as_view(),
        name="application-related",
    ),
    path(
        "applications/<int:pk>/status/",
        ApplicationStatusTransitionView.as_view(),
        name="application-status-transition",
    ),
]
