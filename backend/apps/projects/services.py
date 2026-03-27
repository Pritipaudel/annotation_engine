"""
Business logic for Projects, Tasks, and Jobs.

All queries/mutations go through these functions so views stay thin
and logic is testable without HTTP.
"""

from datetime import datetime, timezone

from core.exceptions import NotFoundError, ServiceError

from .models import Job, Label, LabelAttribute, Project, Task


def _utcnow():
    return datetime.now(timezone.utc)


# ── Projects ────────────────────────────────────────────────────────────────

def create_project(name: str, labels: list[dict], created_by: str = "") -> Project:
    project = Project(name=name, created_by=created_by)
    project.labels = _build_labels(labels)
    project.save()
    return project


def get_project(project_id: str) -> Project:
    p = Project.objects.filter(project_id=project_id).first()
    if not p:
        raise NotFoundError("Project")
    return p


def list_projects(created_by: str | None = None, search: str = "") -> list:
    qs = Project.objects.order_by("-updated_at")
    if created_by:
        qs = qs.filter(created_by=created_by)
    if search:
        qs = qs.filter(name__icontains=search)
    return list(qs)


def update_project(project_id: str, **fields) -> Project:
    project = get_project(project_id)
    if "name" in fields:
        project.name = fields["name"]
    if "labels" in fields:
        project.labels = _build_labels(fields["labels"])
    project.save()
    return project


def delete_project(project_id: str):
    project = get_project(project_id)
    Task.objects.filter(project_id=project_id).delete()
    project.delete()


def _build_labels(raw: list[dict]) -> list[Label]:
    labels = []
    for item in raw:
        attrs = [
            LabelAttribute(
                name=a.get("name", ""),
                input_type=a.get("input_type", a.get("type", "select")),
                values=a.get("values", []),
            )
            for a in item.get("attributes", [])
        ]
        labels.append(
            Label(
                name=item["name"],
                parent_name=item.get("parent_name", item.get("parentName", "")),
                label_type=item.get("label_type", item.get("type", "any")),
                color=item.get("color", "#3B82F6"),
                attributes=attrs,
            )
        )
    return labels


# ── Tasks ───────────────────────────────────────────────────────────────────

def create_task(
    project_id: str,
    name: str,
    created_by: str = "",
    subset: str = "Train",
    annotation_type: str = "detection",
    assignee: str = "",
    labels: list[dict] | None = None,
    default_ml_model_id: str = "",
) -> Task:
    get_project(project_id)
    task = Task(
        name=name,
        project_id=project_id,
        subset=subset,
        annotation_type=annotation_type,
        created_by=created_by,
        assignee=assignee or "",
        default_ml_model_id=default_ml_model_id or "",
    )
    if labels:
        task.labels = _build_labels(labels)
    task.save()

    # Auto-create a default job covering all frames (CVAT behaviour)
    fc = task.frame_count or 0
    _create_single_job(
        task_id=task.task_id,
        assignee=assignee or "",
        start_frame=0,
        stop_frame=max(0, fc - 1) if fc > 0 else 0,
        job_type="ground_truth",
        frame_selection_method="random",
        quantity=1,
        seed=None,
    )

    return task


def get_task(task_id: str) -> Task:
    t = Task.objects.filter(task_id=task_id).first()
    if not t:
        raise NotFoundError("Task")
    return t


def list_tasks_for_project(project_id: str) -> list:
    return list(Task.objects.filter(project_id=project_id).order_by("-updated_at"))


def list_tasks(search: str = "") -> list:
    qs = Task.objects.order_by("-updated_at")
    if search:
        qs = qs.filter(name__icontains=search)
    return list(qs)


def update_task(task_id: str, **fields) -> Task:
    task = get_task(task_id)
    for key in ("name", "subset", "annotation_type", "issue_tracker", "assignee", "default_ml_model_id"):
        if key in fields:
            setattr(task, key, fields[key] or "")
    if "labels" in fields and fields["labels"] is not None:
        task.labels = _build_labels(fields["labels"])
    task.save()
    return task


def delete_task(task_id: str):
    task = get_task(task_id)
    Job.objects.filter(task_id=task_id).delete()
    task.delete()


# ── Jobs ────────────────────────────────────────────────────────────────────

def _create_single_job(
    task_id: str,
    assignee: str = "",
    start_frame: int = 0,
    stop_frame: int = 0,
    job_type: str = "ground_truth",
    frame_selection_method: str = "random",
    quantity: int = 1,
    seed: int | None = None,
) -> Job:
    """Create exactly one Job document."""
    task = get_task(task_id)
    effective_assignee = (assignee or "").strip() or (task.assignee or "")
    s, t = int(start_frame), int(stop_frame)
    if t < s:
        s, t = t, s
    job = Job(
        task_id=task_id,
        assignee=effective_assignee,
        start_frame=s,
        stop_frame=t,
        job_type=job_type,
        frame_selection_method=frame_selection_method,
        quantity=quantity,
        seed=seed,
    )
    job.save()
    return job


def create_job(
    task_id: str,
    assignee: str = "",
    job_type: str = "ground_truth",
    frame_selection_method: str = "random",
    quantity: int = 1,
    frame_count: int = 1,
    seed: int | None = None,
) -> list[Job]:
    """
    CVAT-style job creation.

    Creates *quantity* jobs, each spanning *frame_count* frames. Frames are
    assigned sequentially starting after the last existing job's stop_frame.
    Returns the list of created Job documents.
    """
    task = get_task(task_id)
    total_frames = task.frame_count or 0

    # Determine starting frame: after last existing job, or 0
    existing = list(Job.objects.filter(task_id=task_id).order_by("-stop_frame")[:1])
    next_start = (existing[0].stop_frame + 1) if existing else 0

    created_jobs: list[Job] = []
    for _ in range(max(1, int(quantity))):
        fc = max(1, int(frame_count))
        start = next_start
        stop = min(start + fc - 1, max(0, total_frames - 1)) if total_frames > 0 else start
        job = _create_single_job(
            task_id=task_id,
            assignee=assignee,
            start_frame=start,
            stop_frame=stop,
            job_type=job_type,
            frame_selection_method=frame_selection_method,
            quantity=quantity,
            seed=seed,
        )
        created_jobs.append(job)
        next_start = stop + 1

    return created_jobs


def get_job(job_id: str) -> Job:
    j = Job.objects.filter(job_id=job_id).first()
    if not j:
        raise NotFoundError("Job")
    return j


def list_jobs_for_task(task_id: str) -> list:
    return list(Job.objects.filter(task_id=task_id).order_by("-updated_at"))


def list_jobs(search: str = "", assignee: str = "") -> list:
    qs = Job.objects.order_by("-updated_at")
    if assignee:
        qs = qs.filter(assignee=assignee)
    elif search:
        qs = qs.filter(assignee__icontains=search)
    return list(qs)


def update_job(job_id: str, **fields) -> Job:
    job = get_job(job_id)
    for key in ("assignee", "stage", "state"):
        if key in fields:
            setattr(job, key, fields[key])
    job.save()
    return job


def delete_job(job_id: str):
    """
    Remove a job and all MongoDB annotation state / snapshots for that job.
    """
    job = get_job(job_id)
    try:
        from apps.annotations.models import AnnotationSnapshot, AnnotationState

        AnnotationState.objects.filter(job_id=job_id).delete()
        AnnotationSnapshot.objects.filter(job_id=job_id).delete()
    except Exception:
        # Mongo may be unavailable in some dev/test setups; still delete the job doc
        pass
    job.delete()
