"""Маршруты API учебного процесса."""
from django.urls import path

from src.education.group_schedule_views import (
    GroupEligibleClientsView,
    GroupMemberDeleteView,
    GroupMembersListCreateView,
    GroupSchedulesListView,
    ScheduleCancelView,
    ScheduleCollisionCheckView,
    ScheduleRescheduleView,
    ScheduleRestoreView,
)
from src.education.group_views import (
    StudyGroupArchiveView,
    StudyGroupCollisionCheckView,
    StudyGroupDetailView,
    StudyGroupListCreateView,
    StudyGroupNextCodeView,
    StudyGroupOccupiedSlotsView,
)
from src.education.journal_views import (
    GroupJournalCommentView,
    GroupJournalGradeView,
    GroupJournalView,
)
from src.education.schedule_overview_views import (
    ScheduleCalendarHeatmapView,
    ScheduleDayLessonsView,
    ScheduleOccupancyGridView,
)
from src.education.views import (
    StudyPlanArchiveView,
    StudyPlanCopyView,
    StudyPlanDetailView,
    StudyPlanGroupsListView,
    StudyPlanListCreateView,
)

urlpatterns = [
    path("groups/", StudyGroupListCreateView.as_view(), name="study-group-list"),
    path("groups/next-code/", StudyGroupNextCodeView.as_view(), name="study-group-next-code"),
    path(
        "groups/check-collisions/",
        StudyGroupCollisionCheckView.as_view(),
        name="study-group-check-collisions",
    ),
    path(
        "groups/occupied-slots/",
        StudyGroupOccupiedSlotsView.as_view(),
        name="study-group-occupied-slots",
    ),
    path("groups/<int:pk>/", StudyGroupDetailView.as_view(), name="study-group-detail"),
    path(
        "groups/<int:pk>/archive/",
        StudyGroupArchiveView.as_view(),
        name="study-group-archive",
    ),
    path(
        "groups/<int:pk>/members/",
        GroupMembersListCreateView.as_view(),
        name="study-group-members",
    ),
    path(
        "groups/<int:pk>/members/<int:member_id>/",
        GroupMemberDeleteView.as_view(),
        name="study-group-member-delete",
    ),
    path(
        "groups/<int:pk>/eligible-clients/",
        GroupEligibleClientsView.as_view(),
        name="study-group-eligible-clients",
    ),
    path(
        "groups/<int:pk>/schedules/",
        GroupSchedulesListView.as_view(),
        name="study-group-schedules",
    ),
    path(
        "schedules/<int:schedule_id>/check-collisions/",
        ScheduleCollisionCheckView.as_view(),
        name="schedule-check-collisions",
    ),
    path(
        "schedules/<int:schedule_id>/reschedule/",
        ScheduleRescheduleView.as_view(),
        name="schedule-reschedule",
    ),
    path(
        "schedules/<int:schedule_id>/cancel/",
        ScheduleCancelView.as_view(),
        name="schedule-cancel",
    ),
    path(
        "schedules/<int:schedule_id>/restore/",
        ScheduleRestoreView.as_view(),
        name="schedule-restore",
    ),
    path(
        "groups/<int:pk>/journal/",
        GroupJournalView.as_view(),
        name="study-group-journal",
    ),
    path(
        "groups/<int:pk>/journal/grade/",
        GroupJournalGradeView.as_view(),
        name="study-group-journal-grade",
    ),
    path(
        "groups/<int:pk>/journal/comment/",
        GroupJournalCommentView.as_view(),
        name="study-group-journal-comment",
    ),
    path(
        "schedule/calendar/",
        ScheduleCalendarHeatmapView.as_view(),
        name="schedule-calendar-heatmap",
    ),
    path(
        "schedule/day/",
        ScheduleDayLessonsView.as_view(),
        name="schedule-day-lessons",
    ),
    path(
        "schedule/occupancy/",
        ScheduleOccupancyGridView.as_view(),
        name="schedule-occupancy-grid",
    ),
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
