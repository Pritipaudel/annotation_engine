"""
Views for Projects, Tasks, and Jobs.

Frontend flows served:
  ProjectsDashboard  →  GET  /api/projects/
  CreateProject      →  POST /api/projects/
  ProjectDetail      →  GET  /api/projects/:id/
  TaskDetail         →  GET  /api/tasks/:id/
  JobsList           →  GET  /api/jobs/
  AnnotationWorkbench loads job →  GET /api/jobs/:id/
"""

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsAuthenticated

from . import services
from .serializers import (
    JobCreateSerializer,
    JobSerializer,
    JobUpdateSerializer,
    ProjectCreateSerializer,
    ProjectSerializer,
    TaskCreateSerializer,
    TaskSerializer,
    TaskUpdateSerializer,
)


# ── Projects ────────────────────────────────────────────────────────────────

class ProjectListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        search = request.query_params.get("search", "")
        projects = services.list_projects(
            created_by=request.user.user_id, search=search
        )
        return Response(ProjectSerializer(projects, many=True).data)

    def post(self, request):
        ser = ProjectCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        project = services.create_project(
            **ser.validated_data, created_by=request.user.user_id
        )
        return Response(
            ProjectSerializer(project).data, status=status.HTTP_201_CREATED
        )


class ProjectDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        project = services.get_project(project_id)
        return Response(ProjectSerializer(project).data)

    def put(self, request, project_id):
        ser = ProjectCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        project = services.update_project(project_id, **ser.validated_data)
        return Response(ProjectSerializer(project).data)

    def delete(self, request, project_id):
        services.delete_project(project_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


# ── Tasks ───────────────────────────────────────────────────────────────────

class TaskListView(APIView):
    """
    GET  /api/tasks/                     — all tasks (TasksList page)
    GET  /api/projects/:id/tasks/        — tasks for a project (ProjectDetail)
    POST /api/projects/:id/tasks/        — create task in project
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, project_id=None):
        if project_id:
            tasks = services.list_tasks_for_project(project_id)
        else:
            search = request.query_params.get("search", "")
            tasks = services.list_tasks(search=search)
        return Response(TaskSerializer(tasks, many=True).data)

    def post(self, request, project_id=None):
        if not project_id:
            return Response(
                {"error": "project_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser = TaskCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        task = services.create_task(
            project_id=project_id,
            created_by=request.user.user_id,
            **ser.validated_data,
        )
        return Response(TaskSerializer(task).data, status=status.HTTP_201_CREATED)


class TaskDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, task_id):
        task = services.get_task(task_id)
        return Response(TaskSerializer(task).data)

    def patch(self, request, task_id):
        ser = TaskUpdateSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        task = services.update_task(task_id, **ser.validated_data)
        return Response(TaskSerializer(task).data)

    def delete(self, request, task_id):
        services.delete_task(task_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


# ── Jobs ────────────────────────────────────────────────────────────────────

class JobListView(APIView):
    """
    GET  /api/jobs/                  — all jobs (JobsList page)
    GET  /api/tasks/:id/jobs/        — jobs for a task (TaskDetail)
    POST /api/tasks/:id/jobs/        — create job in task
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, task_id=None):
        if task_id:
            jobs = services.list_jobs_for_task(task_id)
        else:
            search = request.query_params.get("search", "")
            assignee = request.query_params.get("assignee", "")
            jobs = services.list_jobs(search=search, assignee=assignee)
        return Response(JobSerializer(jobs, many=True).data)

    def post(self, request, task_id=None):
        if not task_id:
            return Response(
                {"error": "task_id is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser = JobCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        jobs = services.create_job(task_id=task_id, **ser.validated_data)
        return Response(
            JobSerializer(jobs, many=True).data, status=status.HTTP_201_CREATED
        )


class JobDetailView(APIView):
    """
    GET    /api/jobs/:id/     — the workbench loads this to get job metadata
    PATCH  /api/jobs/:id/     — update assignee, stage, state
    DELETE /api/jobs/:id/     — delete job and its annotation data
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, job_id):
        print(f"JobDetailView.get called with job_id={job_id}")
        job = services.get_job(job_id)
        task = services.get_task(job.task_id)
        project = services.get_project(task.project_id)
        return Response(
            {
                **JobSerializer(job).data,
                "task": TaskSerializer(task).data,
                "project": ProjectSerializer(project).data,
            }
        )

    def patch(self, request, job_id):
        ser = JobUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        job = services.update_job(job_id, **ser.validated_data)
        return Response(JobSerializer(job).data)

    def delete(self, request, job_id):
        services.delete_job(job_id)
        return Response(status=status.HTTP_204_NO_CONTENT)
