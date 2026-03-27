"""
YOLO Detection annotation documents.

Schema mirrors the spec:
  - Each document represents one image's annotations within a job
  - annotations[] stores YOLO-format bboxes with label + patch path
  - file_paths tracks where raw image, label .txt, and patches live on disk

Designed for extendability: model_type field allows future segmentation/
classification support without schema changes.
"""

import uuid
from datetime import datetime, timezone

import mongoengine as me


def _utcnow():
    return datetime.now(timezone.utc)


def _new_id():
    return uuid.uuid4().hex


class BBox(me.EmbeddedDocument):
    """YOLO normalized bounding box."""
    x_center = me.FloatField(required=True)
    y_center = me.FloatField(required=True)
    width = me.FloatField(required=True)
    height = me.FloatField(required=True)

    meta = {"strict": False}


class DetectionBox(me.EmbeddedDocument):
    """Single detection annotation with YOLO bbox + metadata."""
    class_id = me.IntField(required=True, min_value=0)
    label = me.StringField(required=True, max_length=128)
    bbox = me.EmbeddedDocumentField(BBox, required=True)
    patch_path = me.StringField(default="")
    confidence = me.FloatField(min_value=0, max_value=1, default=1.0)

    # frontend annotation id for mapping back
    frontend_id = me.StringField(default="")
    color = me.StringField(max_length=9, default="#3B82F6")

    meta = {"strict": False}


class FilePaths(me.EmbeddedDocument):
    """Paths to files on disk for this annotation set."""
    image_path = me.StringField(default="")
    label_path = me.StringField(default="")
    patches_dir = me.StringField(default="")

    meta = {"strict": False}


MODEL_TYPES = ("detection", "segmentation", "classification")
STATUS_CHOICES = ("in_progress", "completed", "reviewed")


class DetectionAnnotation(me.Document):
    """
    One image's detection annotations within a job.

    Keyed by (job_id, image_name) — unique per image per job.
    """

    annotation_id = me.StringField(default=_new_id, required=True, unique=True)
    job_id = me.StringField(required=True)
    image_name = me.StringField(required=True, max_length=512)
    model_type = me.StringField(default="detection", choices=MODEL_TYPES)

    annotations = me.EmbeddedDocumentListField(DetectionBox, default=list)
    file_paths = me.EmbeddedDocumentField(FilePaths, default=FilePaths)

    # image dimensions (needed for YOLO normalization)
    image_width = me.IntField(default=0)
    image_height = me.IntField(default=0)

    # label class mapping for this annotation set
    class_map = me.DictField(default=dict)

    version = me.IntField(default=1)
    status = me.StringField(default="in_progress", choices=STATUS_CHOICES)
    saved_by = me.StringField(max_length=128, default="")
    updated_at = me.DateTimeField(default=_utcnow)
    created_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "detection_annotations",
        "ordering": ["-updated_at"],
        "indexes": [
            {"fields": ["annotation_id"], "unique": True},
            {"fields": ["job_id", "image_name"], "unique": True},
            "job_id",
            "status",
        ],
    }

    def __str__(self):
        return (
            f"DetectionAnnotation(job={self.job_id}, "
            f"image={self.image_name}, v{self.version})"
        )


class DetectionSnapshot(me.Document):
    """Immutable version snapshot created on explicit saves."""

    snapshot_id = me.StringField(default=_new_id, required=True, unique=True)
    job_id = me.StringField(required=True)
    image_name = me.StringField(required=True)
    version = me.IntField(required=True)

    annotations = me.ListField(me.DictField())
    file_paths = me.DictField(default=dict)
    class_map = me.DictField(default=dict)

    saved_by = me.StringField(max_length=128, default="")
    saved_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "detection_snapshots",
        "ordering": ["-version"],
        "indexes": [
            {"fields": ["snapshot_id"], "unique": True},
            ("job_id", "image_name", "-version"),
        ],
    }
