"""
Multi-format annotation exporters.

Each exporter reads generic AnnotationState data (pixel coords) from MongoDB
and writes format-specific files into a temporary directory. The ExportZipView
bundles the result into a downloadable ZIP.

Supported formats:
  - YOLO: images/ + labels/*.txt  (class_id x_center y_center w h)
  - COCO: coco.json               (COCO Object Detection format)
  - Custom: images/ + labels/*.json (one JSON per patch with shape details)
"""

from __future__ import annotations

import io
import json
import logging
import os
import shutil
import tempfile
import zipfile
from abc import ABC, abstractmethod
from datetime import datetime, timezone

from .models import AnnotationState

logger = logging.getLogger("annotation_engine")


class BaseExporter(ABC):
    """Common logic shared by all exporters."""

    def __init__(self, job_id: str, annotation_type: str = "detection"):
        self.job_id = job_id
        self.annotation_type = annotation_type

    @abstractmethod
    def export_frame(
        self,
        out_dir: str,
        frame: int,
        shapes: list[dict],
        image_path: str | None,
        image_width: int,
        image_height: int,
        class_map: dict[str, int],
    ) -> None:
        ...

    def build_class_map(self, states: list) -> dict[str, int]:
        """Build a label -> class_id mapping from all annotation states."""
        labels: set[str] = set()
        for state in states:
            for shape in state.shapes:
                labels.add(shape.label)
        return {label: idx for idx, label in enumerate(sorted(labels))}

    def export_to_zip(
        self,
        image_resolver=None,
        image_width: int = 1280,
        image_height: int = 720,
    ) -> bytes:
        """
        Export all frames for a job into a ZIP archive.
        """
        from .services import _shape_to_dict

        states = list(
            AnnotationState.objects.filter(job_id=self.job_id).order_by("frame")
        )
        if not states:
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w"):
                pass
            return buf.getvalue()

        class_map = self.build_class_map(states)
        tmp_dir = tempfile.mkdtemp(prefix=f"export_{self.job_id}_")

        images_dir = os.path.join(tmp_dir, "images")
        labels_dir = os.path.join(tmp_dir, "labels")
        os.makedirs(images_dir, exist_ok=True)
        os.makedirs(labels_dir, exist_ok=True)

        try:
            for state in states:
                shapes = [_shape_to_dict(s) for s in state.shapes]

                img_path = None
                img_w, img_h = image_width, image_height
                if image_resolver:
                    try:
                        img_path, img_w, img_h = image_resolver(state.frame)
                    except Exception:
                        pass

                self.export_frame(
                    out_dir=tmp_dir,
                    frame=state.frame,
                    shapes=shapes,
                    image_path=img_path,
                    image_width=img_w,
                    image_height=img_h,
                    class_map=class_map,
                )

            classes_path = os.path.join(tmp_dir, "classes.txt")
            with open(classes_path, "w", encoding="utf-8") as f:
                for label, idx in sorted(class_map.items(), key=lambda x: x[1]):
                    f.write(f"{idx}: {label}\n")

            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
                for root, _dirs, files in os.walk(tmp_dir):
                    for fn in files:
                        abs_path = os.path.join(root, fn)
                        arc_name = os.path.relpath(abs_path, tmp_dir)
                        zf.write(abs_path, arc_name)

            return buf.getvalue()
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)


class YOLOExporter(BaseExporter):
    """
    Exports annotations as annotated patches in YOLO format.

    Directory structure:
        {annotation_type}/
          images/              ← patch images (frame_000000_patch_000.jpg)
          labels/              ← one .txt per patch (class_id 0.5 0.5 1.0 1.0)
        classes.txt
    """

    def export_frame(self, out_dir, frame, shapes, image_path,
                     image_width, image_height, class_map):
        images_dir = os.path.join(out_dir, "images")
        labels_dir = os.path.join(out_dir, "labels")

        if image_path and os.path.isfile(image_path):
            from PIL import Image as PILImage
            try:
                img = PILImage.open(image_path)
                patch_idx = 0
                for shape in shapes:
                    if shape.get("type") != "rectangle":
                        continue
                    label = shape.get("label", "object")
                    class_id = class_map.get(label, 0)
                    
                    x = max(0, int(shape.get("x", 0)))
                    y = max(0, int(shape.get("y", 0)))
                    w = int(shape.get("width", 0))
                    h = int(shape.get("height", 0))
                    if w <= 0 or h <= 0:
                        continue

                    # Crop and save patch image
                    crop = img.crop((x, y, min(x + w, img.width), min(y + h, img.height)))
                    if crop.mode in ("RGBA", "P"):
                        crop = crop.convert("RGB")
                    patch_name = f"frame_{frame:06d}_patch_{patch_idx:03d}"
                    crop.save(os.path.join(images_dir, f"{patch_name}.jpg"), "JPEG")

                    # Since the patch IS the object, center is 0.5 0.5 and size is 1.0 1.0
                    with open(os.path.join(labels_dir, f"{patch_name}.txt"), "w") as f:
                        f.write(f"{class_id} 0.500000 0.500000 1.000000 1.000000\n")

                    patch_idx += 1
            except Exception as e:
                logger.warning("Could not crop patches for frame %d: %s", frame, e)


class COCOExporter(BaseExporter):
    """Exports patches in COCO JSON format."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._coco_data = {
            "info": {
                "description": f"Annotations for job {self.job_id}",
                "date_created": datetime.now(timezone.utc).isoformat(),
                "version": "1.0",
            },
            "images": [],
            "annotations": [],
            "categories": [],
        }
        self._ann_id = 1
        self._categories_built = False

    def export_frame(self, out_dir, frame, shapes, image_path,
                     image_width, image_height, class_map):
        images_dir = os.path.join(out_dir, "images")

        if not self._categories_built:
            self._coco_data["categories"] = [
                {"id": idx, "name": label}
                for label, idx in sorted(class_map.items(), key=lambda x: x[1])
            ]
            self._categories_built = True

        if image_path and os.path.isfile(image_path):
            from PIL import Image as PILImage
            try:
                img = PILImage.open(image_path)
                patch_idx = 0
                for shape in shapes:
                    if shape.get("type") != "rectangle": continue
                    
                    label = shape.get("label", "object")
                    cat_id = class_map.get(label, 0)
                    
                    x = max(0, int(shape.get("x", 0)))
                    y = max(0, int(shape.get("y", 0)))
                    w = int(shape.get("width", 0))
                    h = int(shape.get("height", 0))
                    if w <= 0 or h <= 0: continue
                    
                    crop = img.crop((x, y, min(x+w, img.width), min(y+h, img.height)))
                    if crop.mode in ("RGBA", "P"):
                        crop = crop.convert("RGB")
                    patch_name = f"frame_{frame:06d}_patch_{patch_idx:03d}"
                    img_filename = f"images/{patch_name}.jpg"
                    crop.save(os.path.join(images_dir, f"{patch_name}.jpg"), "JPEG")
                    
                    # Store 32-bit int hash to avoid negative/large COCO IDs
                    image_id = abs(hash(f"{frame}_{patch_idx}")) % (10 ** 8)
                    
                    self._coco_data["images"].append({
                        "id": image_id,
                        "file_name": img_filename,
                        "width": crop.width,
                        "height": crop.height,
                    })
                    
                    self._coco_data["annotations"].append({
                        "id": self._ann_id,
                        "image_id": image_id,
                        "category_id": cat_id,
                        "bbox": [0, 0, crop.width, crop.height],
                        "area": crop.width * crop.height,
                        "iscrowd": 0,
                    })
                    self._ann_id += 1
                    patch_idx += 1
            except Exception as e:
                logger.warning("Could not crop COCO patches: %s", e)

    def export_to_zip(self, image_resolver=None, image_width=1280, image_height=720):
        from .services import _shape_to_dict

        states = list(
            AnnotationState.objects.filter(job_id=self.job_id).order_by("frame")
        )
        if not states:
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w"):
                pass
            return buf.getvalue()

        class_map = self.build_class_map(states)
        tmp_dir = tempfile.mkdtemp(prefix=f"export_{self.job_id}_")
        images_dir = os.path.join(tmp_dir, "images")
        os.makedirs(images_dir, exist_ok=True)

        try:
            for state in states:
                shapes = [_shape_to_dict(s) for s in state.shapes]
                img_path = None
                img_w, img_h = image_width, image_height
                if image_resolver:
                    try:
                        img_path, img_w, img_h = image_resolver(state.frame)
                    except Exception:
                        pass

                self.export_frame(
                    out_dir=tmp_dir,
                    frame=state.frame,
                    shapes=shapes,
                    image_path=img_path,
                    image_width=img_w,
                    image_height=img_h,
                    class_map=class_map,
                )

            coco_path = os.path.join(tmp_dir, "coco.json")
            with open(coco_path, "w", encoding="utf-8") as f:
                json.dump(self._coco_data, f, indent=2)

            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
                for root, _dirs, files in os.walk(tmp_dir):
                    for fn in files:
                        abs_path = os.path.join(root, fn)
                        arc_name = os.path.relpath(abs_path, tmp_dir)
                        zf.write(abs_path, arc_name)

            return buf.getvalue()
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)


class CustomExporter(BaseExporter):
    """Exports patches as one JSON file per patch with shape details."""

    def export_frame(self, out_dir, frame, shapes, image_path,
                     image_width, image_height, class_map):
        images_dir = os.path.join(out_dir, "images")
        labels_dir = os.path.join(out_dir, "labels")
        
        if image_path and os.path.isfile(image_path):
            from PIL import Image as PILImage
            try:
                img = PILImage.open(image_path)
                patch_idx = 0
                for shape in shapes:
                    if shape.get("type") != "rectangle": continue
                    label = shape.get("label", "object")
                    x = max(0, int(shape.get("x", 0)))
                    y = max(0, int(shape.get("y", 0)))
                    w = int(shape.get("width", 0))
                    h = int(shape.get("height", 0))
                    if w <= 0 or h <= 0: continue
                    
                    crop = img.crop((x, y, min(x+w, img.width), min(y+h, img.height)))
                    if crop.mode in ("RGBA", "P"):
                        crop = crop.convert("RGB")
                    patch_name = f"frame_{frame:06d}_patch_{patch_idx:03d}"
                    crop.save(os.path.join(images_dir, f"{patch_name}.jpg"), "JPEG")
                    
                    entry = {
                        "frame": frame,
                        "patch_index": patch_idx,
                        "image_width": crop.width,
                        "image_height": crop.height,
                        "annotation_count": 1,
                        "annotations": [{
                            "label": label,
                            "type": "rectangle",
                            "x": 0, "y": 0,
                            "width": crop.width,
                            "height": crop.height,
                            "color": shape.get("color", "#3B82F6")
                        }]
                    }
                    if shape.get("points"):
                        entry["annotations"][0]["points"] = shape["points"]
                    if shape.get("parentLabel"):
                        entry["annotations"][0]["parent_label"] = shape["parentLabel"]

                    with open(os.path.join(labels_dir, f"{patch_name}.json"), "w", encoding="utf-8") as f:
                        json.dump(entry, f, indent=2)
                    patch_idx += 1
            except Exception as e:
                logger.warning("Could not crop custom patches: %s", e)


EXPORTERS = {
    "yolo": YOLOExporter,
    "coco": COCOExporter,
    "custom": CustomExporter,
}


def get_exporter(fmt: str, job_id: str, annotation_type: str = "detection") -> BaseExporter:
    cls = EXPORTERS.get(fmt)
    if not cls:
        raise ValueError(f"Unknown export format: {fmt}. Valid: {list(EXPORTERS.keys())}")
    return cls(job_id=job_id, annotation_type=annotation_type)
