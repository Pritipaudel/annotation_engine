"""
YOLO Detection annotation service — the core orchestrator.

Save flow:
  1. Validate payload
  2. Build class map from labels
  3. Convert frontend pixel coords -> YOLO normalized
  4. Save/overwrite YOLO .txt label file
  5. Generate and save cropped patches
  6. Upsert MongoDB document
  7. Optionally create immutable snapshot

Load/Resume flow:
  1. Query MongoDB by (job_id, image_name)
  2. Convert YOLO normalized -> frontend pixel coords
  3. Return frontend-compatible annotation array
"""

from __future__ import annotations

import io
import logging
import os
import urllib.request
from datetime import datetime, timezone

from PIL import Image

from .models import BBox, DetectionAnnotation, DetectionBox, DetectionSnapshot, FilePaths
from .utils import DatasetFileManager, PatchExtractor, YOLOConverter

logger = logging.getLogger("annotation_engine")


def _utcnow():
    return datetime.now(timezone.utc)


# ── Label class mapping ────────────────────────────────────────────────────

DEFAULT_CLASS_MAP = {
    "person": 0,
    "vehicle": 1,
    "object": 2,
    "animal": 3,
    "building": 4,
    "text": 5,
}


def _build_class_map(shapes: list[dict], existing_map: dict | None = None) -> dict:
    """Build a label -> class_id mapping, preserving existing IDs."""
    class_map = dict(existing_map or DEFAULT_CLASS_MAP)
    next_id = max(class_map.values(), default=-1) + 1

    for shape in shapes:
        label = shape.get("label", "object")
        if label not in class_map:
            class_map[label] = next_id
            next_id += 1

    return class_map


# ── Save flow ──────────────────────────────────────────────────────────────

def save_detection_annotations(
    job_id: str,
    image_name: str,
    shapes: list[dict],
    image_width: int,
    image_height: int,
    image_url: str = "",
    image_data: bytes | None = None,
    saved_by: str = "",
    auto_save: bool = False,
) -> dict:
    """
    Full save flow:
      - Convert pixel coords to YOLO
      - Write .txt label file
      - Generate patches
      - Upsert MongoDB document
    """
    fm = DatasetFileManager()
    fm.ensure_dirs()

    # Load or download image for patch extraction
    pil_image = _load_image(fm, image_name, image_url, image_data)
    if pil_image:
        image_width = image_width or pil_image.size[0]
        image_height = image_height or pil_image.size[1]

    if image_width <= 0 or image_height <= 0:
        raise ValueError("image_width and image_height are required")

    # Get or create DB document
    doc = DetectionAnnotation.objects.filter(
        job_id=job_id, image_name=image_name
    ).first()
    existing_map = doc.class_map if doc else None

    # Build class map
    class_map = _build_class_map(shapes, existing_map)

    # Convert shapes to YOLO format + build detection boxes
    yolo_lines = []
    detection_boxes = []

    for shape in shapes:
        label = shape.get("label", "object")
        class_id = class_map.get(label, 0)

        x_c, y_c, w_n, h_n = YOLOConverter.pixel_to_yolo(
            shape["x"], shape["y"], shape["width"], shape["height"],
            image_width, image_height,
        )

        if not YOLOConverter.validate_bbox(x_c, y_c, w_n, h_n):
            logger.warning("Skipping invalid bbox for %s: (%s,%s,%s,%s)",
                           label, x_c, y_c, w_n, h_n)
            continue

        yolo_lines.append(YOLOConverter.format_yolo_line(class_id, x_c, y_c, w_n, h_n))
        detection_boxes.append({
            "class_id": class_id,
            "label": label,
            "bbox": {"x_center": x_c, "y_center": y_c, "width": w_n, "height": h_n},
            "frontend_id": shape.get("id", ""),
            "color": shape.get("color", "#3B82F6"),
        })

    # Write YOLO .txt label file
    label_path = fm.save_label_file(image_name, yolo_lines)

    # Generate patches
    patch_paths = []
    if pil_image and detection_boxes:
        fm.clear_patches(image_name)
        patches_dir = fm.get_patches_dir(image_name)
        patch_paths = PatchExtractor.save_patches(
            pil_image, detection_boxes, patches_dir
        )
        for i, pp in enumerate(patch_paths):
            if pp and i < len(detection_boxes):
                detection_boxes[i]["patch_path"] = fm.get_relative_path(pp)

    # Build embedded documents
    db_annotations = []
    for box_data in detection_boxes:
        db_annotations.append(DetectionBox(
            class_id=box_data["class_id"],
            label=box_data["label"],
            bbox=BBox(**box_data["bbox"]),
            patch_path=box_data.get("patch_path", ""),
            frontend_id=box_data.get("frontend_id", ""),
            color=box_data.get("color", "#3B82F6"),
        ))

    # Upsert MongoDB document
    if doc:
        doc.version += 1
    else:
        doc = DetectionAnnotation(
            job_id=job_id,
            image_name=image_name,
            version=1,
        )

    doc.annotations = db_annotations
    doc.file_paths = FilePaths(
        image_path=fm.get_relative_path(fm.get_image_path(image_name)),
        label_path=fm.get_relative_path(label_path),
        patches_dir=fm.get_relative_path(fm.get_patches_dir(image_name)),
    )
    doc.image_width = image_width
    doc.image_height = image_height
    doc.class_map = class_map
    doc.saved_by = saved_by
    doc.updated_at = _utcnow()
    doc.save()

    # Create snapshot on explicit save
    if not auto_save:
        _create_snapshot(doc)

    logger.info(
        "Saved %d detection annotations for job=%s image=%s (v%d)",
        len(db_annotations), job_id, image_name, doc.version,
    )

    return _doc_to_response(doc, image_width, image_height)


# ── Load/Resume flow ──────────────────────────────────────────────────────

def load_detection_annotations(
    job_id: str,
    image_name: str,
) -> dict:
    """
    Resume flow — loads saved annotations and converts back to
    frontend pixel coordinates.
    """
    doc = DetectionAnnotation.objects.filter(
        job_id=job_id, image_name=image_name
    ).first()

    if not doc:
        return {
            "job_id": job_id,
            "image_name": image_name,
            "shapes": [],
            "version": 0,
            "class_map": DEFAULT_CLASS_MAP,
            "status": "in_progress",
        }

    return _doc_to_response(doc, doc.image_width, doc.image_height)


def list_job_images(job_id: str) -> list[dict]:
    """List all annotated images for a job."""
    docs = DetectionAnnotation.objects.filter(job_id=job_id).order_by("image_name")
    return [
        {
            "image_name": d.image_name,
            "annotation_count": len(d.annotations),
            "version": d.version,
            "status": d.status,
            "updated_at": d.updated_at,
        }
        for d in docs
    ]


def update_status(job_id: str, image_name: str, status: str) -> dict:
    """Update the annotation status for an image."""
    doc = DetectionAnnotation.objects.filter(
        job_id=job_id, image_name=image_name
    ).first()
    if not doc:
        raise ValueError(f"No annotations found for {image_name} in job {job_id}")

    doc.status = status
    doc.updated_at = _utcnow()
    doc.save()

    return _doc_to_response(doc, doc.image_width, doc.image_height)


def get_history(job_id: str, image_name: str) -> list[dict]:
    """Return version history for an image's annotations."""
    snapshots = DetectionSnapshot.objects.filter(
        job_id=job_id, image_name=image_name
    ).order_by("-version")

    return [
        {
            "snapshot_id": s.snapshot_id,
            "version": s.version,
            "annotation_count": len(s.annotations),
            "saved_by": s.saved_by,
            "saved_at": s.saved_at,
        }
        for s in snapshots
    ]


def export_yolo_dataset(job_id: str) -> dict:
    """
    Export all detection annotations for a job in YOLO training format.

    Returns paths and class mapping needed for training.
    """
    fm = DatasetFileManager()
    docs = DetectionAnnotation.objects.filter(job_id=job_id)

    merged_class_map: dict[str, int] = {}
    images = []

    for doc in docs:
        merged_class_map.update(doc.class_map)
        images.append({
            "image_name": doc.image_name,
            "image_path": doc.file_paths.image_path if doc.file_paths else "",
            "label_path": doc.file_paths.label_path if doc.file_paths else "",
            "annotation_count": len(doc.annotations),
            "status": doc.status,
        })

    return {
        "job_id": job_id,
        "dataset_root": fm.base_dir,
        "class_map": merged_class_map,
        "class_names": {v: k for k, v in merged_class_map.items()},
        "images": images,
        "total_images": len(images),
        "total_annotations": sum(i["annotation_count"] for i in images),
    }


# ── Internal helpers ───────────────────────────────────────────────────────

def _load_image(
    fm: DatasetFileManager,
    image_name: str,
    image_url: str = "",
    image_data: bytes | None = None,
) -> Image.Image | None:
    """Load image from disk, bytes, or URL. Returns None if unavailable."""
    # From disk
    local_path = fm.get_image_path(image_name)
    if os.path.isfile(local_path):
        try:
            return Image.open(local_path).convert("RGB")
        except Exception:
            logger.warning("Could not open local image: %s", local_path)

    # From provided bytes
    if image_data:
        try:
            img = Image.open(io.BytesIO(image_data)).convert("RGB")
            fm.save_image(image_name, image_data)
            return img
        except Exception:
            logger.warning("Could not open image from bytes")

    # From URL
    if image_url:
        try:
            with urllib.request.urlopen(image_url, timeout=15) as resp:
                raw = resp.read()
            img = Image.open(io.BytesIO(raw)).convert("RGB")
            fm.save_image(image_name, raw)
            return img
        except Exception:
            logger.warning("Could not download image: %s", image_url)

    return None


def _doc_to_response(doc: DetectionAnnotation, img_w: int, img_h: int) -> dict:
    """Convert DB document to frontend-compatible response."""
    shapes = []
    for ann in doc.annotations:
        bbox = ann.bbox
        if img_w > 0 and img_h > 0:
            x, y, w, h = YOLOConverter.yolo_to_pixel(
                bbox.x_center, bbox.y_center, bbox.width, bbox.height,
                img_w, img_h,
            )
        else:
            x, y, w, h = 0, 0, 0, 0

        shapes.append({
            "id": ann.frontend_id or f"det_{ann.class_id}_{shapes.__len__()}",
            "type": "rectangle",
            "x": x,
            "y": y,
            "width": w,
            "height": h,
            "label": ann.label,
            "color": ann.color,
            "class_id": ann.class_id,
            "bbox": {
                "x_center": bbox.x_center,
                "y_center": bbox.y_center,
                "width": bbox.width,
                "height": bbox.height,
            },
            "patch_path": ann.patch_path,
        })

    return {
        "job_id": doc.job_id,
        "image_name": doc.image_name,
        "model_type": doc.model_type,
        "shapes": shapes,
        "file_paths": {
            "image_path": doc.file_paths.image_path if doc.file_paths else "",
            "label_path": doc.file_paths.label_path if doc.file_paths else "",
            "patches_dir": doc.file_paths.patches_dir if doc.file_paths else "",
        },
        "class_map": doc.class_map,
        "image_width": doc.image_width,
        "image_height": doc.image_height,
        "version": doc.version,
        "status": doc.status,
        "updated_at": doc.updated_at,
        "saved_by": doc.saved_by,
    }


def _create_snapshot(doc: DetectionAnnotation):
    """Create an immutable snapshot of the current annotation state."""
    annotations_data = []
    for ann in doc.annotations:
        annotations_data.append({
            "class_id": ann.class_id,
            "label": ann.label,
            "bbox": {
                "x_center": ann.bbox.x_center,
                "y_center": ann.bbox.y_center,
                "width": ann.bbox.width,
                "height": ann.bbox.height,
            },
            "patch_path": ann.patch_path,
            "frontend_id": ann.frontend_id,
            "color": ann.color,
        })

    DetectionSnapshot(
        job_id=doc.job_id,
        image_name=doc.image_name,
        version=doc.version,
        annotations=annotations_data,
        file_paths={
            "image_path": doc.file_paths.image_path if doc.file_paths else "",
            "label_path": doc.file_paths.label_path if doc.file_paths else "",
            "patches_dir": doc.file_paths.patches_dir if doc.file_paths else "",
        },
        class_map=doc.class_map,
        saved_by=doc.saved_by,
    ).save()
