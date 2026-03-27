from django.urls import path

from . import views

urlpatterns = [
    # Projects
    path("projects/", views.ProjectListView.as_view(), name="project-list"),
    path("projects/<str:project_id>/", views.ProjectDetailView.as_view(), name="project-detail"),

    # Tasks (nested under project + standalone)
    path("projects/<str:project_id>/tasks/", views.TaskListView.as_view(), name="project-task-list"),
    path("tasks/", views.TaskListView.as_view(), name="task-list"),
    path("tasks/<str:task_id>/", views.TaskDetailView.as_view(), name="task-detail"),

    # Jobs (nested under task + standalone)
    path("tasks/<str:task_id>/jobs/", views.JobListView.as_view(), name="task-job-list"),
    path("jobs/", views.JobListView.as_view(), name="job-list"),
    path("jobs/<str:job_id>/", views.JobDetailView.as_view(), name="job-detail"),
]
