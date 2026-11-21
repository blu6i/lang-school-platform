"""Маршруты модуля пользователей."""
from django.urls import path

from src.users.views import CurrentUserView

urlpatterns = [
    path("me/", CurrentUserView.as_view(), name="current-user"),
]
