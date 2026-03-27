from django.urls import path

from . import views

urlpatterns = [
    # Specific paths FIRST (before the generic <shape_id> pattern)
    path(
        "jobs/<str:job_id>/annotations/history/",
        views.AnnotationHistoryView.as_view(),
        name="annotation-history",
    ),
    path(
        "jobs/<str:job_id>/annotations/export/",
        views.AnnotationExportView.as_view(),
        name="annotation-export",
    ),
    path(
        "jobs/<str:job_id>/annotations/export-zip/",
        views.ExportZipView.as_view(),
        name="annotation-export-zip",
    ),
    path(
        "jobs/<str:job_id>/annotations/render/",
        views.AnnotationRenderView.as_view(),
        name="annotation-render",
    ),

    # Core annotation CRUD (per job)
    path(
        "jobs/<str:job_id>/annotations/",
        views.AnnotationStateView.as_view(),
        name="annotation-state",
    ),
    path(
        "jobs/<str:job_id>/annotations/<str:shape_id>/",
        views.AnnotationShapeDeleteView.as_view(),
        name="annotation-shape-delete",
    ),

    # Snapshot detail
    path(
        "annotations/snapshots/<str:snapshot_id>/",
        views.AnnotationSnapshotView.as_view(),
        name="annotation-snapshot",
    ),
]
