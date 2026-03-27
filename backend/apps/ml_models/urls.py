from django.urls import path

from . import views

urlpatterns = [
    path("models/active/", views.ActiveModelsView.as_view(), name="models-active"),
    path("models/predict/", views.PredictView.as_view(), name="models-predict"),
    path("models/", views.MLModelListView.as_view(), name="models-list"),
    path("models/<str:model_id>/", views.MLModelDetailView.as_view(), name="models-detail"),
]
