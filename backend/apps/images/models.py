"""
Image document — one record per uploaded image file.

Each image belongs to a Task and has a ``frame_index`` that defines its
position in the task's image sequence.  The AnnotationWorkbench loads
images by job (which references a task + frame range), so indexes on
``task_id`` and ``frame_index`` are critical for fast frame retrieval.
"""

import uuid
from datetime import datetime, timezone

import mongoengine as me


def _utcnow():
    return datetime.now(timezone.utc)


def _new_id():
    return uuid.uuid4().hex


class Image(me.Document):
    image_id = me.StringField(default=_new_id, required=True, unique=True)
    task_id = me.StringField(required=True)
    frame_index = me.IntField(required=True, min_value=0)

    file_path = me.StringField(required=True, max_length=512)
    original_filename = me.StringField(max_length=256, default="")
    width = me.IntField(default=0)
    height = me.IntField(default=0)
    file_size = me.IntField(default=0)
    mime_type = me.StringField(max_length=64, default="image/jpeg")

    uploaded_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "images",
        "ordering": ["frame_index"],
        "indexes": [
            {"fields": ["image_id"], "unique": True},
            ("task_id", "frame_index"),
        ],
    }

    def __str__(self):
        return f"Image({self.image_id} frame={self.frame_index})"
