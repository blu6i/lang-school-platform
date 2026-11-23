"""Маршруты модуля приёма и обработки заявок."""
from django.urls import path

from src.admissions.views import (
    ApplicationCreateClientView,
    ApplicationDetailView,
    ApplicationDuplicateView,
    ApplicationEnrollView,
    ApplicationListCreateView,
    ApplicationNoteCreateView,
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
    path(
        "applications/<int:pk>/notes/",
        ApplicationNoteCreateView.as_view(),
        name="application-note-create",
    ),
    path(
        "applications/<int:pk>/create-client/",
        ApplicationCreateClientView.as_view(),
        name="application-create-client",
    ),
    path(
        "applications/<int:pk>/enroll/",
        ApplicationEnrollView.as_view(),
        name="application-enroll",
    ),
    path(
        "applications/<int:pk>/duplicate/",
        ApplicationDuplicateView.as_view(),
        name="application-duplicate",
    ),
]
