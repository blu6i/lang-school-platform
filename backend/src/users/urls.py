"""Маршруты модуля пользователей."""
from django.urls import path

from src.users.views import ClientCreateView, CurrentUserView

urlpatterns = [
    path("me/", CurrentUserView.as_view(), name="current-user"),
    path("clients/", ClientCreateView.as_view(), name="client-create"),
]
