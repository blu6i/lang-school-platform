"""Маршруты модуля пользователей и клиентов."""
from django.urls import path

from src.users.staff_views import (
    StaffDeactivateView,
    StaffDetailUpdateView,
    StaffListCreateView,
    StaffResendInviteView,
    StaffResetSessionsView,
    StaffRestoreView,
)
from src.users.teacher_views import (
    TeacherAvailabilityView,
    TeacherDetailView,
    TeacherGroupsListView,
    TeacherListCreateView,
    TeacherQualificationDetailView,
    TeacherQualificationListCreateView,
    TeacherStatusView,
)
from src.users.views import (
    AccountRecoveryRequestListCreateView,
    ApproveAccountRecoveryRequestView,
    ClientArchiveView,
    ClientChildrenCreateView,
    ClientConfirmConsentView,
    ClientConfirmPdnView,
    ClientContractsView,
    ClientDetailView,
    ClientGroupsView,
    ClientListCreateView,
    ClientRevokeConsentView,
    ClientSelfRevokePdnView,
    CurrentUserView,
    LegalDocumentListView,
    MyCertificatePublicationView,
    RejectAccountRecoveryRequestView,
    RestoreAnonymizedAccountView,
)

urlpatterns = [
    path("me/", CurrentUserView.as_view(), name="current-user"),
    path("me/revoke-pdn/", ClientSelfRevokePdnView.as_view(), name="client-self-revoke-pdn"),
    path(
        "restore-anonymized/",
        RestoreAnonymizedAccountView.as_view(),
        name="restore-anonymized-account",
    ),
    path(
        "recovery-requests/",
        AccountRecoveryRequestListCreateView.as_view(),
        name="recovery-request-list-create",
    ),
    path(
        "recovery-requests/<int:pk>/approve/",
        ApproveAccountRecoveryRequestView.as_view(),
        name="recovery-request-approve",
    ),
    path(
        "recovery-requests/<int:pk>/reject/",
        RejectAccountRecoveryRequestView.as_view(),
        name="recovery-request-reject",
    ),
    path("legal-documents/", LegalDocumentListView.as_view(), name="legal-document-list"),
    path("clients/", ClientListCreateView.as_view(), name="client-list-create"),
    path("clients/<int:pk>/", ClientDetailView.as_view(), name="client-detail"),
    path("clients/<int:pk>/children/", ClientChildrenCreateView.as_view(), name="client-children"),
    path("clients/<int:pk>/contracts/", ClientContractsView.as_view(), name="client-contracts"),
    path("clients/<int:pk>/confirm-pdn/", ClientConfirmPdnView.as_view(), name="client-confirm-pdn"),
    path(
        "clients/<int:pk>/confirm-consent/",
        ClientConfirmConsentView.as_view(),
        name="client-confirm-consent",
    ),
    path(
        "clients/<int:pk>/revoke-consent/",
        ClientRevokeConsentView.as_view(),
        name="client-revoke-consent",
    ),
    path("clients/<int:pk>/archive/", ClientArchiveView.as_view(), name="client-archive"),
    path("clients/<int:pk>/groups/", ClientGroupsView.as_view(), name="client-groups"),
    path(
        "my-certificate-publication/",
        MyCertificatePublicationView.as_view(),
        name="my-certificate-publication",
    ),
    path("teachers/", TeacherListCreateView.as_view(), name="teacher-list-create"),
    path("teachers/<int:pk>/", TeacherDetailView.as_view(), name="teacher-detail"),
    path("teachers/<int:pk>/status/", TeacherStatusView.as_view(), name="teacher-status"),
    path(
        "teachers/<int:pk>/qualifications/",
        TeacherQualificationListCreateView.as_view(),
        name="teacher-qualification-create",
    ),
    path(
        "teachers/<int:pk>/qualifications/<int:qid>/",
        TeacherQualificationDetailView.as_view(),
        name="teacher-qualification-detail",
    ),
    path(
        "teachers/<int:pk>/availability/",
        TeacherAvailabilityView.as_view(),
        name="teacher-availability",
    ),
    path(
        "teachers/<int:pk>/groups/",
        TeacherGroupsListView.as_view(),
        name="teacher-groups",
    ),
    path("staff/", StaffListCreateView.as_view(), name="staff-list-create"),
    path("staff/<int:pk>/", StaffDetailUpdateView.as_view(), name="staff-detail-update"),
    path(
        "staff/<int:pk>/resend-invite/",
        StaffResendInviteView.as_view(),
        name="staff-resend-invite",
    ),
    path(
        "staff/<int:pk>/deactivate/",
        StaffDeactivateView.as_view(),
        name="staff-deactivate",
    ),
    path(
        "staff/<int:pk>/restore/",
        StaffRestoreView.as_view(),
        name="staff-restore",
    ),
    path(
        "staff/<int:pk>/reset-sessions/",
        StaffResetSessionsView.as_view(),
        name="staff-reset-sessions",
    ),
]
