"""
ML Model service — CRUD and inference orchestration.

The ``run_inference`` function is the key integration point.  It:
  1. Loads the model metadata from MongoDB
  2. Resolves the image file path
  3. Runs the actual model (or a mock for development)
  4. Returns predictions in Konva-compatible format

Production integration
----------------------
Replace the ``_mock_predict`` function body with your actual inference
pipeline (e.g. YOLO, SAM, MaskRCNN).  The contract is simple:

  Input:  image file path (str), confidence threshold (float)
  Output: list of dicts matching the frontend Annotation interface
          { id, type, x, y, width, height, points?, label, color }
"""

import os
import random
import uuid
from datetime import datetime, timezone

from django.conf import settings

from core.exceptions import NotFoundError, ServiceError

from .models import MLModel


def _utcnow():
    return datetime.now(timezone.utc)


def _new_id():
    return uuid.uuid4().hex


# ── CRUD ────────────────────────────────────────────────────────────────────

def create_model(
    name: str,
    model_type: str,
    framework: str = "pytorch",
    description: str = "",
    labels: list[str] | None = None,
    file_path: str = "",
    created_by: str = "",
) -> MLModel:
    model = MLModel(
        name=name,
        model_type=model_type,
        framework=framework,
        description=description,
        labels=labels or [],
        file_path=file_path,
        created_by=created_by,
    )
    model.save()
    return model


def get_model(model_id: str) -> MLModel:
    m = MLModel.objects.filter(model_id=model_id).first()
    if not m:
        raise NotFoundError("ML Model")
    return m


def list_models(
    model_type: str = "",
    status: str = "",
    search: str = "",
) -> list[MLModel]:
    qs = MLModel.objects.order_by("-updated_at")
    if model_type:
        qs = qs.filter(model_type=model_type)
    if status:
        qs = qs.filter(status=status)
    if search:
        qs = qs.filter(name__icontains=search)
    return list(qs)


def update_model(model_id: str, **fields) -> MLModel:
    model = get_model(model_id)
    for key in ("name", "model_type", "framework", "description", "labels", "status"):
        if key in fields:
            setattr(model, key, fields[key])
    model.save()
    return model


def delete_model(model_id: str):
    model = get_model(model_id)
    if model.file_path:
        abs_path = os.path.join(settings.MEDIA_ROOT, model.file_path)
        if os.path.exists(abs_path):
            os.remove(abs_path)
    model.delete()


# ── Inference ───────────────────────────────────────────────────────────────

def run_inference(
    model_id: str,
    image_id: str = "",
    image_url: str = "",
    image_width: int = 0,
    image_height: int = 0,
    confidence_threshold: float = 0.5,
) -> list[dict]:
    """
    Run model inference on an image and return predictions as
    Konva-compatible annotation shapes.

    Resolves the image from ``image_id`` (DB lookup), ``image_url``,
    or uses provided dimensions for mock predictions.
    """
    model = get_model(model_id)

    if model.status != "active":
        raise ServiceError(
            f"Model '{model.name}' is not active (status: {model.status}).",
            status_code=400,
        )

    image_path = ""
    img_width = image_width
    img_height = image_height

    if image_id:
        from apps.images.models import Image

        img = Image.objects.filter(image_id=image_id).first()
        if img:
            image_path = os.path.join(str(settings.MEDIA_ROOT), img.file_path)
            img_width = img_width or img.width
            img_height = img_height or img.height

    if not image_path and image_url:
        image_path = image_url

    predictions = _run_model(
        model=model,
        image_path=image_path,
        image_width=img_width or 1000,
        image_height=img_height or 700,
        confidence_threshold=confidence_threshold,
    )

    return predictions


# ── Mock colour palette ─────────────────────────────────────────────────────

_FALLBACK_COLORS = [
    "#3B82F6", "#F97316", "#10B981", "#8B5CF6", "#EC4899",
    "#F59E0B", "#06B6D4", "#EF4444", "#A855F7", "#14B8A6",
]


def _color_for(label: str, idx: int) -> str:
    return _FALLBACK_COLORS[idx % len(_FALLBACK_COLORS)]


def _run_model(
    model: MLModel,
    image_path: str,
    image_width: int,
    image_height: int,
    confidence_threshold: float,
) -> list[dict]:
    """
    Model-type-aware mock inference.  Returns shapes whose ``type`` matches
    the model's annotation paradigm:

      - detection      -> type: "rectangle"
      - segmentation   -> type: "polygon"  (with points[])
      - classification -> type: "tag"      (image-level labels)

    Replace with real inference when model files are available.
    """
    import math

    label_pool = model.labels if model.labels else [
        "person", "car", "bicycle", "dog", "cat", "truck",
        "traffic light", "backpack", "umbrella", "chair",
    ]

    model_type = model.model_type or "detection"

    if model_type == "classification":
        return _mock_classification(label_pool, confidence_threshold)
    elif model_type == "segmentation":
        return _mock_segmentation(
            label_pool, image_width, image_height, confidence_threshold
        )
    else:
        return _mock_detection(
            label_pool, image_width, image_height, confidence_threshold
        )


def _mock_detection(label_pool, image_width, image_height, threshold):
    predictions = []
    num = random.randint(2, 6)
    for i in range(num):
        confidence = random.uniform(0.3, 0.99)
        if confidence < threshold:
            continue
        label = random.choice(label_pool)
        w = random.randint(40, min(250, image_width // 3))
        h = random.randint(40, min(200, image_height // 3))
        x = random.randint(10, max(11, image_width - w - 10))
        y = random.randint(10, max(11, image_height - h - 10))
        predictions.append({
            "id": f"pred_{_new_id()[:12]}",
            "type": "rectangle",
            "x": float(x), "y": float(y),
            "width": float(w), "height": float(h),
            "label": label,
            "color": _color_for(label, i),
        })
    return predictions


def _mock_segmentation(label_pool, image_width, image_height, threshold):
    import math

    predictions = []
    num = random.randint(1, 4)
    for i in range(num):
        confidence = random.uniform(0.3, 0.99)
        if confidence < threshold:
            continue
        label = random.choice(label_pool)
        cx = random.randint(image_width // 4, 3 * image_width // 4)
        cy = random.randint(image_height // 4, 3 * image_height // 4)
        r = random.randint(30, min(120, image_width // 4, image_height // 4))
        n_pts = random.randint(5, 10)
        points = []
        for j in range(n_pts):
            angle = 2 * math.pi * j / n_pts
            jitter = random.uniform(0.7, 1.3)
            px = cx + r * jitter * math.cos(angle)
            py = cy + r * jitter * math.sin(angle)
            points.extend([round(px, 1), round(py, 1)])
        xs = points[0::2]
        ys = points[1::2]
        predictions.append({
            "id": f"pred_{_new_id()[:12]}",
            "type": "polygon",
            "x": min(xs), "y": min(ys),
            "width": max(xs) - min(xs), "height": max(ys) - min(ys),
            "points": points,
            "label": label,
            "color": _color_for(label, i),
        })
    return predictions


def _mock_classification(label_pool, threshold):
    predictions = []
    num = random.randint(1, 3)
    used = set()
    for i in range(num):
        confidence = random.uniform(0.3, 0.99)
        if confidence < threshold:
            continue
        label = random.choice([l for l in label_pool if l not in used] or label_pool)
        used.add(label)
        predictions.append({
            "id": f"pred_{_new_id()[:12]}",
            "type": "tag",
            "x": 0, "y": 0, "width": 0, "height": 0,
            "label": label,
            "color": _color_for(label, i),
        })
    return predictions
