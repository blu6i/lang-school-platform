"""URL routes for academic process endpoints."""
from django.urls import path

from src.education.views import (
    StudyGroupListView,
    StudyPlanArchiveView,
    StudyPlanCopyView,
    StudyPlanDetailView,
    StudyPlanGroupsListView,
    StudyPlanListCreateView,
)

urlpatterns = [
    path("groups/", StudyGroupListView.as_view(), name="study-group-list"),
    path("study-plans/", StudyPlanListCreateView.as_view(), name="study-plan-list-create"),
    path("study-plans/<int:pk>/", StudyPlanDetailView.as_view(), name="study-plan-detail"),
    path(
        "study-plans/<int:pk>/archive/",
        StudyPlanArchiveView.as_view(),
        name="study-plan-archive",
    ),
    path(
        "study-plans/<int:pk>/copy/",
        StudyPlanCopyView.as_view(),
        name="study-plan-copy",
    ),
    path(
        "study-plans/<int:pk>/groups/",
        StudyPlanGroupsListView.as_view(),
        name="study-plan-groups",
    ),
]
