"""Маршруты учебного процесса."""
from django.urls import path

from src.education.views import StudyGroupListView

urlpatterns = [
    path("groups/", StudyGroupListView.as_view(), name="study-group-list"),
]
