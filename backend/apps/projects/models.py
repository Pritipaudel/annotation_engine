"""
Project, Task, and Job documents.

Hierarchy:  Project → Task → Job

These three are in the same app because they form a tight aggregate that the
frontend always navigates as a unit (ProjectDetail → TaskDetail → Workbench).

Labels are embedded inside Project because they are always loaded with the
project and the frontend label-constructor edits them in place.
"""

import uuid
from datetime import datetime, timezone

import mongoengine as me


def _utcnow():
    return datetime.now(timezone.utc)


def _new_id():
    return uuid.uuid4().hex


# ---------------------------------------------------------------------------
# Embedded: Label attribute (select, radio, checkbox, number, text)
# ---------------------------------------------------------------------------
class LabelAttribute(me.EmbeddedDocument):
    name = me.StringField(required=True, max_length=64)
    input_type = me.StringField(
        choices=("select", "radio", "checkbox", "number", "text"),
        default="select",
    )
    values = me.ListField(me.StringField(max_length=128), default=list)

    meta = {"strict": False}


# ---------------------------------------------------------------------------
# Embedded: Label definition
# ---------------------------------------------------------------------------
class Label(me.EmbeddedDocument):
    """
    Matches the frontend's label constructor in ProjectDetail / CreateProject.
    Stored here so the AnnotationWorkbench can fetch labels for its palette
    without a separate collection.

    Hierarchy is expressed via ``parent_name``: a label with
    parent_name="dog" is a child of the label named "dog".
    """

    name = me.StringField(required=True, max_length=64)
    parent_name = me.StringField(default="", max_length=64)
    label_type = me.StringField(
        choices=("any", "rectangle", "polygon", "polyline", "points", "cuboid",
                 "ellipse", "skeleton", "tag", "mask"),
        default="any",
    )
    color = me.StringField(max_length=9, default="#3B82F6")
    attributes = me.EmbeddedDocumentListField(LabelAttribute, default=list)

    meta = {"strict": False}


# ---------------------------------------------------------------------------
# Top-level: Project
# ---------------------------------------------------------------------------
class Project(me.Document):
    project_id = me.StringField(default=_new_id, required=True, unique=True)
    name = me.StringField(required=True, max_length=256)
    labels = me.EmbeddedDocumentListField(Label, default=list)

    created_by = me.StringField(max_length=64, default="")
    created_at = me.DateTimeField(default=_utcnow)
    updated_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "projects",
        "ordering": ["-updated_at"],
        "indexes": [
            {"fields": ["project_id"], "unique": True},
            "created_by",
        ],
    }

    def clean(self):
        self.updated_at = _utcnow()

    def __str__(self):
        return f"Project({self.name})"


# ---------------------------------------------------------------------------
# Top-level: Task (belongs to a Project, holds uploaded images)
# ---------------------------------------------------------------------------
class Task(me.Document):
    SUBSETS = ("Train", "Validation", "Test")
    ANNOTATION_TYPES = ("detection", "segmentation", "classification")

    task_id = me.StringField(default=_new_id, required=True, unique=True)
    name = me.StringField(required=True, max_length=256)
    project_id = me.StringField(required=True)

    subset = me.StringField(choices=SUBSETS, default="Train")
    annotation_type = me.StringField(choices=ANNOTATION_TYPES, default="detection")
    issue_tracker = me.StringField(default="")
    frame_count = me.IntField(default=0)

    # Optional task-level assignee (username); new jobs inherit if no assignee set
    assignee = me.StringField(max_length=128, default="")
    # Task-specific label set (optional); if empty, AnnotationWorkbench uses project labels
    labels = me.EmbeddedDocumentListField(Label, default=list)
    # Optional default ML model for this task (model_id hex)
    default_ml_model_id = me.StringField(default="", max_length=64)

    created_by = me.StringField(max_length=64, default="")
    created_at = me.DateTimeField(default=_utcnow)
    updated_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "tasks",
        "ordering": ["-updated_at"],
        "indexes": [
            {"fields": ["task_id"], "unique": True},
            "project_id",
        ],
    }

    def clean(self):
        self.updated_at = _utcnow()

    def __str__(self):
        return f"Task({self.name})"


# ---------------------------------------------------------------------------
# Top-level: Job (belongs to a Task, assigned to a user, opens the workbench)
# ---------------------------------------------------------------------------
class Job(me.Document):
    STAGES = ("annotation", "validation", "acceptance")
    STATES = ("new", "in_progress", "completed", "rejected")
    JOB_TYPES = ("ground_truth", "consensus")
    FRAME_SELECTION_METHODS = ("random", "random_per_job")

    job_id = me.StringField(default=_new_id, required=True, unique=True)
    task_id = me.StringField(required=True)

    assignee = me.StringField(max_length=128, default="")
    stage = me.StringField(choices=STAGES, default="annotation")
    state = me.StringField(choices=STATES, default="new")

    job_type = me.StringField(choices=JOB_TYPES, default="ground_truth")
    frame_selection_method = me.StringField(
        choices=FRAME_SELECTION_METHODS, default="random"
    )
    quantity = me.IntField(default=1)
    seed = me.IntField(default=None)

    start_frame = me.IntField(default=0)
    stop_frame = me.IntField(default=0)

    created_at = me.DateTimeField(default=_utcnow)
    updated_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "jobs",
        "ordering": ["-updated_at"],
        "indexes": [
            {"fields": ["job_id"], "unique": True},
            "task_id",
            "assignee",
        ],
    }

    def clean(self):
        self.updated_at = _utcnow()

    def __str__(self):
        return f"Job({self.job_id})"
