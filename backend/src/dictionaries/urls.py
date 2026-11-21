"""Маршруты справочников."""
from rest_framework.routers import DefaultRouter

from src.dictionaries.views import (
    ClassroomViewSet,
    LanguageViewSet,
    LevelViewSet,
    StudyFormatViewSet,
)

router = DefaultRouter()
router.register("languages", LanguageViewSet, basename="dictionary-language")
router.register("levels", LevelViewSet, basename="dictionary-level")
router.register("classrooms", ClassroomViewSet, basename="dictionary-classroom")
router.register("study-formats", StudyFormatViewSet, basename="dictionary-study-format")

urlpatterns = router.urls
