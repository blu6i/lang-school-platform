"""Маршруты URL для эндпоинтов аутентификации под /api/auth/."""
from django.urls import path

from src.authn.views import (
    AccountDeactivateView,
    AccountRestoreView,
    LoginView,
    LogoutAllView,
    LogoutView,
    PasswordChangeView,
    PasswordResetConfirmView,
    RefreshView,
    SessionDetailView,
    SessionListView,
)
from src.users.staff_views import StaffInviteAcceptView, StaffInviteValidateView

urlpatterns = [
    path("login", LoginView.as_view(), name="auth-login"),
    path("refresh", RefreshView.as_view(), name="auth-refresh"),
    path("logout", LogoutView.as_view(), name="auth-logout"),
    path("logout-all", LogoutAllView.as_view(), name="auth-logout-all"),
    path("sessions", SessionListView.as_view(), name="auth-sessions"),
    path("sessions/<uuid:sid>", SessionDetailView.as_view(), name="auth-session-detail"),
    path("password/change", PasswordChangeView.as_view(), name="auth-password-change"),
    path(
        "password/reset/confirm",
        PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
    path(
        "account/deactivate",
        AccountDeactivateView.as_view(),
        name="auth-account-deactivate",
    ),
    path(
        "account/restore",
        AccountRestoreView.as_view(),
        name="auth-account-restore",
    ),
    path(
        "invite/validate",
        StaffInviteValidateView.as_view(),
        name="auth-invite-validate",
    ),
    path(
        "invite/accept",
        StaffInviteAcceptView.as_view(),
        name="auth-invite-accept",
    ),
]
