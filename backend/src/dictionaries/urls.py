"""Маршруты справочников."""
from django.urls import path
from rest_framework.routers import DefaultRouter

from src.dictionaries.views import (
    AgeCategoryViewSet,
    BellScheduleViewSet,
    CheckpointTypeViewSet,
    ClassroomEquipmentViewSet,
    ClassroomViewSet,
    ContactTypeViewSet,
    JournalSpecialSymbolViewSet,
    LanguageViewSet,
    LevelViewSet,
    RelationTypeViewSet,
    SchoolInfoView,
    StaffPositionViewSet,
    StudyFormatViewSet,
    TeacherEmploymentTypeViewSet,
)

router = DefaultRouter()
router.register("languages", LanguageViewSet, basename="dictionary-language")
router.register("levels", LevelViewSet, basename="dictionary-level")
router.register("classrooms", ClassroomViewSet, basename="dictionary-classroom")
router.register("study-formats", StudyFormatViewSet, basename="dictionary-study-format")
router.register("contact-types", ContactTypeViewSet, basename="dictionary-contact-type")
router.register("relation-types", RelationTypeViewSet, basename="dictionary-relation-type")
router.register("age-categories", AgeCategoryViewSet, basename="dictionary-age-category")
router.register(
    "classroom-equipment",
    ClassroomEquipmentViewSet,
    basename="dictionary-classroom-equipment",
)
router.register("checkpoint-types", CheckpointTypeViewSet, basename="dictionary-checkpoint-type")
router.register("staff-positions", StaffPositionViewSet, basename="dictionary-staff-position")
router.register(
    "employment-types",
    TeacherEmploymentTypeViewSet,
    basename="dictionary-employment-type",
)
router.register("bell-schedules", BellScheduleViewSet, basename="dictionary-bell-schedule")
router.register(
    "journal-special-symbols",
    JournalSpecialSymbolViewSet,
    basename="dictionary-journal-special-symbol",
)

urlpatterns = [
    path("school-info/", SchoolInfoView.as_view(), name="dictionary-school-info"),
    *router.urls,
]
