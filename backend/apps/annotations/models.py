"""
Annotation documents — the heart of the platform.

Schema design
-------------
``AnnotationState`` stores the *live working state* for a single frame in a
job.  Its ``shapes`` list is an exact mirror of the frontend's
``Annotation[]`` array, using Konva-native coordinates so the frontend can
render them without any transformation.

``AnnotationSnapshot`` stores *immutable version snapshots* created on every
explicit save.  This supports undo-across-sessions, collaborative audit
trails, and ML-dataset export.

The shapes list is embedded (not a separate collection) because:
  - The frontend always reads/writes ALL shapes for a frame at once
  - Atomic document-level writes prevent partial-save corruption
  - A single findOne returns everything needed to resume annotation
"""

import uuid
from datetime import datetime, timezone

import mongoengine as me


def _utcnow():
    return datetime.now(timezone.utc)


def _new_id():
    return uuid.uuid4().hex


# ---------------------------------------------------------------------------
# Embedded: a single shape (rectangle or polygon) — Konva-native format
# ---------------------------------------------------------------------------
class Shape(me.EmbeddedDocument):
    """
    Exact mirror of the frontend ``Annotation`` interface:

        interface Annotation {
          id: string;
          type: 'rectangle' | 'polygon' | 'tag';
          x: number;  y: number;  width: number;  height: number;
          points?: number[];
          label: string;  color: string;
          parentLabel?: string;
          attributes?: Record<string, string | boolean | number>;
        }

    The field names are intentionally identical so the frontend can send/receive
    this JSON without any mapping layer.
    """

    id = me.StringField(required=True)
    type = me.StringField(choices=("rectangle", "polygon", "tag"), required=True)

    x = me.FloatField(default=0)
    y = me.FloatField(default=0)
    width = me.FloatField(default=0)
    height = me.FloatField(default=0)

    points = me.ListField(me.FloatField(), default=list)

    label = me.StringField(required=True, max_length=128)
    parent_label = me.StringField(default="", max_length=128)
    color = me.StringField(max_length=9, default="#3B82F6")
    attributes = me.DictField(default=dict)

    meta = {"strict": False}


# ---------------------------------------------------------------------------
# Top-level: live annotation state (one per job + frame)
# ---------------------------------------------------------------------------
class AnnotationState(me.Document):
    """
    The mutable, current annotation state for a single frame within a job.
    Every auto-save or explicit save overwrites this document.

    Keyed by ``(job_id, frame)`` — guaranteed unique.
    """

    ANNOTATION_TYPES = ("detection", "segmentation", "classification")

    job_id = me.StringField(required=True)
    frame = me.IntField(required=True, min_value=0)

    shapes = me.EmbeddedDocumentListField(Shape, default=list)
    version = me.IntField(default=1)
    annotation_type = me.StringField(
        choices=ANNOTATION_TYPES, default="detection"
    )

    last_saved_by = me.StringField(max_length=128, default="")
    updated_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "annotation_states",
        "ordering": ["frame"],
        "indexes": [
            {"fields": ["job_id", "frame"], "unique": True},
            "job_id",
        ],
    }

    def __str__(self):
        return f"AnnotationState(job={self.job_id}, frame={self.frame})"


# ---------------------------------------------------------------------------
# Top-level: immutable version snapshot
# ---------------------------------------------------------------------------
class AnnotationSnapshot(me.Document):
    """
    Immutable record created on each explicit save (not auto-save).

    Supports: version history, collaborative audit, ML-dataset export.
    """

    snapshot_id = me.StringField(default=_new_id, required=True, unique=True)
    job_id = me.StringField(required=True)
    frame = me.IntField(required=True, min_value=0)
    version = me.IntField(required=True, min_value=1)

    shapes = me.ListField(me.DictField())
    saved_by = me.StringField(max_length=128, default="")
    saved_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "annotation_snapshots",
        "ordering": ["-version"],
        "indexes": [
            {"fields": ["snapshot_id"], "unique": True},
            ("job_id", "frame", "-version"),
            {"fields": ["job_id", "frame", "version"], "unique": True},
        ],
    }

    def __str__(self):
        return f"Snapshot(job={self.job_id}, frame={self.frame}, v{self.version})"
