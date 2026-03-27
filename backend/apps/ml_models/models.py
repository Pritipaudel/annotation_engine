"""
ML Model document — tracks uploaded/registered models that can run
inference on annotation frames.

Each model stores metadata (name, type, framework, file path) and its
operational status.  The ``predict`` endpoint in the views layer delegates
actual inference to a pluggable backend; the model document only stores
the configuration needed to locate and invoke the model.
"""

import uuid
from datetime import datetime, timezone

import mongoengine as me


def _utcnow():
    return datetime.now(timezone.utc)


def _new_id():
    return uuid.uuid4().hex


class MLModel(me.Document):
    TYPES = (
        "detection",
        "classification",
        "segmentation",
        "instance",
        "keypoint",
    )
    FRAMEWORKS = ("pytorch", "tensorflow", "onnx", "keras")
    STATUSES = ("active", "training", "inactive", "error")

    model_id = me.StringField(default=_new_id, required=True, unique=True)
    name = me.StringField(required=True, max_length=256)
    model_type = me.StringField(choices=TYPES, required=True)
    framework = me.StringField(choices=FRAMEWORKS, default="pytorch")
    description = me.StringField(default="")

    file_path = me.StringField(max_length=512, default="")
    labels = me.ListField(me.StringField(max_length=128), default=list)

    status = me.StringField(choices=STATUSES, default="active")
    accuracy = me.StringField(max_length=16, default="")
    created_by = me.StringField(max_length=128, default="")

    created_at = me.DateTimeField(default=_utcnow)
    updated_at = me.DateTimeField(default=_utcnow)

    meta = {
        "collection": "ml_models",
        "ordering": ["-updated_at"],
        "indexes": [
            {"fields": ["model_id"], "unique": True},
            "model_type",
            "status",
            "created_by",
        ],
    }

    def clean(self):
        self.updated_at = _utcnow()

    def __str__(self):
        return f"MLModel({self.name})"
