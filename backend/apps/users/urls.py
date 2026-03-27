from django.urls import path

from . import views

from . import assign_views

urlpatterns = [
    path("register/", views.RegisterView.as_view(), name="auth-register"),
    path("login/", views.LoginView.as_view(), name="auth-login"),
    path("refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("users/assign/", assign_views.UserAssignListView.as_view(), name="users-assign-list"),
]
