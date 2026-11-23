"""Маршруты модуля пользователей и клиентов."""
from django.urls import path

from src.users.views import (
    ClientArchiveView,
    ClientChildrenCreateView,
    ClientConfirmPdnView,
    ClientDetailView,
    ClientGroupsView,
    ClientListCreateView,
    CurrentUserView,
)

urlpatterns = [
    path("me/", CurrentUserView.as_view(), name="current-user"),
    path("clients/", ClientListCreateView.as_view(), name="client-list-create"),
    path("clients/<int:pk>/", ClientDetailView.as_view(), name="client-detail"),
    path("clients/<int:pk>/children/", ClientChildrenCreateView.as_view(), name="client-children"),
    path("clients/<int:pk>/confirm-pdn/", ClientConfirmPdnView.as_view(), name="client-confirm-pdn"),
    path("clients/<int:pk>/archive/", ClientArchiveView.as_view(), name="client-archive"),
    path("clients/<int:pk>/groups/", ClientGroupsView.as_view(), name="client-groups"),
]
