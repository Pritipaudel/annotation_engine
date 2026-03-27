from django.urls import path

from . import views

urlpatterns = [
    path("tasks/<str:task_id>/data/", views.TaskDataUploadView.as_view(), name="task-data"),
    path("jobs/<str:job_id>/data/", views.JobDataView.as_view(), name="job-data"),
    path("images/<str:image_id>/file/", views.ImageFileView.as_view(), name="image-file"),
]
