from django.urls import path

from . import views

urlpatterns = [
    # Specific paths first
    path(
        "detection/<str:job_id>/images/",
        views.DetectionJobImagesView.as_view(),
        name="detection-job-images",
    ),
    path(
        "detection/<str:job_id>/export/",
        views.DetectionExportView.as_view(),
        name="detection-export",
    ),
    path(
        "detection/<str:job_id>/annotations/<str:image_name>/history/",
        views.DetectionHistoryView.as_view(),
        name="detection-history",
    ),
    path(
        "detection/<str:job_id>/annotations/<str:image_name>/status/",
        views.DetectionStatusView.as_view(),
        name="detection-status",
    ),

    # Load single image annotations
    path(
        "detection/<str:job_id>/annotations/<str:image_name>/",
        views.DetectionLoadView.as_view(),
        name="detection-load",
    ),

    # Save annotations (image_name is in the payload)
    path(
        "detection/<str:job_id>/annotations/",
        views.DetectionSaveView.as_view(),
        name="detection-save",
    ),
]
