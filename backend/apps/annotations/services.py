"""
Annotation engine — save, auto-save, resume, history, and export.

This is the most performance-critical service in the platform.  Every
annotation action in the frontend eventually calls one of these functions.

Save strategies
---------------
1. **Auto-save** (PUT with ``auto_save=true``):
   - Overwrites the AnnotationState document atomically
   - Increments version
   - Does NOT create a snapshot (too frequent)

2. **Explicit save** (PUT with ``auto_save=false``):
   - Overwrites the AnnotationState document
   - Increments version
   - Creates an immutable AnnotationSnapshot for the version timeline

Resume flow
-----------
GET /api/jobs/<id>/annotations/?frame=0 returns the AnnotationState document
whose ``shapes`` array is directly renderable by Konva — no transformation needed.
"""

import io
import logging
from datetime import datetime, timezone

from core.exceptions import NotFoundError

from .models import AnnotationSnapshot, AnnotationState, Shape

logger = logging.getLogger("annotation_engine")


def _utcnow():
    return datetime.now(timezone.utc)


def load_annotations(job_id: str, frame: int) -> dict:
    """
    Resume flow — returns the current annotation state for a frame,
    or an empty state if no annotations exist yet.
    """
    state = AnnotationState.objects.filter(job_id=job_id, frame=frame).first()
    if not state:
        return {
            "job_id": job_id,
            "frame": frame,
            "shapes": [],
            "version": 0,
            "annotation_type": "detection",
        }

    return {
        "job_id": state.job_id,
        "frame": state.frame,
        "shapes": [_shape_to_dict(s) for s in state.shapes],
        "version": state.version,
        "annotation_type": state.annotation_type or "detection",
        "updated_at": state.updated_at,
        "last_saved_by": state.last_saved_by,
    }


def save_annotations(
    job_id: str,
    frame: int,
    shapes_data: list[dict],
    saved_by: str = "",
    auto_save: bool = False,
    annotation_type: str = "detection",
) -> dict:
    """
    Atomic upsert of the entire shapes list for a frame.

    When ``auto_save`` is False, also creates an immutable snapshot.
    """
    state = AnnotationState.objects.filter(job_id=job_id, frame=frame).first()
    if state:
        state.version += 1
    else:
        state = AnnotationState(job_id=job_id, frame=frame, version=1)

    state.shapes = [_dict_to_shape(s) for s in shapes_data]
    state.annotation_type = annotation_type
    state.last_saved_by = saved_by
    state.updated_at = _utcnow()
    state.save()

    if not auto_save:
        _create_snapshot(state)

    return {
        "job_id": state.job_id,
        "frame": state.frame,
        "shapes": [_shape_to_dict(s) for s in state.shapes],
        "version": state.version,
        "annotation_type": state.annotation_type,
        "updated_at": state.updated_at,
    }


def delete_annotation_shape(job_id: str, frame: int, shape_id: str) -> dict:
    """Remove a single shape from the state by its frontend ``id``."""
    state = AnnotationState.objects.filter(job_id=job_id, frame=frame).first()
    if not state:
        raise NotFoundError("Annotation state")

    before_count = len(state.shapes)
    state.shapes = [s for s in state.shapes if s.id != shape_id]
    if len(state.shapes) == before_count:
        raise NotFoundError("Shape")

    state.version += 1
    state.updated_at = _utcnow()
    state.save()

    return {
        "job_id": state.job_id,
        "frame": state.frame,
        "shapes": [_shape_to_dict(s) for s in state.shapes],
        "version": state.version,
    }


def get_history(job_id: str, frame: int) -> list[dict]:
    """Return the version timeline for a frame."""
    snapshots = AnnotationSnapshot.objects.filter(
        job_id=job_id, frame=frame
    ).order_by("-version")

    return [
        {
            "snapshot_id": s.snapshot_id,
            "version": s.version,
            "shape_count": len(s.shapes),
            "saved_by": s.saved_by,
            "saved_at": s.saved_at,
        }
        for s in snapshots
    ]


def get_snapshot(snapshot_id: str) -> dict:
    """Return a full snapshot by ID — used for rollback or export."""
    snap = AnnotationSnapshot.objects.filter(snapshot_id=snapshot_id).first()
    if not snap:
        raise NotFoundError("Snapshot")
    return {
        "snapshot_id": snap.snapshot_id,
        "job_id": snap.job_id,
        "frame": snap.frame,
        "version": snap.version,
        "shapes": snap.shapes,
        "saved_by": snap.saved_by,
        "saved_at": snap.saved_at,
    }


def export_annotations(job_id: str) -> list[dict]:
    """
    Export all annotated patches as a flat list of metadata objects.
    Each rectangle shape on a frame corresponds to one patch.
    """
    states = AnnotationState.objects.filter(job_id=job_id).order_by("frame")
    patches = []

    for state in states:
        patch_idx = 0
        for shape in state.shapes:
            if shape.type != "rectangle":
                continue

            # Format info for the patch
            patches.append({
                "job_id": state.job_id,
                "frame": state.frame,
                "patch_index": patch_idx,
                "label": shape.label,
                "patch_width": shape.width,
                "patch_height": shape.height,
                # Local coords relative to patch
                "x": 0,
                "y": 0,
                "width": shape.width,
                "height": shape.height,
                # Reference back to original frame
                "original_x": shape.x,
                "original_y": shape.y,
                "color": shape.color,
                "attributes": shape.attributes or {},
                "parent_label": shape.parent_label or "",
            })
            patch_idx += 1

    return patches


# ── Internal helpers ────────────────────────────────────────────────────────

def _shape_to_dict(shape: Shape) -> dict:
    """Convert an embedded Shape document to the frontend-compatible dict."""
    d = {
        "id": shape.id,
        "type": shape.type,
        "x": shape.x,
        "y": shape.y,
        "width": shape.width,
        "height": shape.height,
        "label": shape.label,
        "color": shape.color,
    }
    if shape.points:
        d["points"] = shape.points
    if shape.parent_label:
        d["parentLabel"] = shape.parent_label
    if shape.attributes:
        d["attributes"] = shape.attributes
    return d


def _dict_to_shape(data: dict) -> Shape:
    """Convert a frontend annotation dict into an embedded Shape document."""
    return Shape(
        id=data["id"],
        type=data.get("type", "rectangle"),
        x=data.get("x", 0),
        y=data.get("y", 0),
        width=data.get("width", 0),
        height=data.get("height", 0),
        points=data.get("points", []),
        label=data["label"],
        parent_label=data.get("parent_label", data.get("parentLabel", "")),
        color=data.get("color", "#3B82F6"),
        attributes=data.get("attributes", {}),
    )


def _create_snapshot(state: AnnotationState):
    AnnotationSnapshot(
        job_id=state.job_id,
        frame=state.frame,
        version=state.version,
        shapes=[_shape_to_dict(s) for s in state.shapes],
        saved_by=state.last_saved_by,
    ).save()


# ── Image rendering ────────────────────────────────────────────────────────

def render_annotated_image(
    image_path: str | None,
    shapes: list[dict],
    image_url: str = "",
    width: int = 1280,
    height: int = 720,
) -> bytes:
    """
    Draw annotation shapes on top of an image and return PNG bytes.

    If ``image_path`` exists on disk, uses that file.
    If ``image_url`` is given, downloads it.
    Otherwise creates a blank canvas of ``width`` x ``height``.
    """
    from PIL import Image, ImageDraw, ImageFont

    img = None

    if image_path:
        try:
            img = Image.open(image_path).convert("RGBA")
        except Exception:
            logger.warning("Could not open local image: %s", image_path)

    if img is None and image_url:
        try:
            import urllib.request
            with urllib.request.urlopen(image_url, timeout=10) as resp:
                img = Image.open(io.BytesIO(resp.read())).convert("RGBA")
        except Exception:
            logger.warning("Could not download image: %s", image_url)

    if img is None:
        img = Image.new("RGBA", (width, height), (30, 30, 46, 255))

    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    try:
        font = ImageFont.truetype("arial.ttf", 14)
    except Exception:
        font = ImageFont.load_default()

    for shape in shapes:
        color_hex = shape.get("color", "#3B82F6")
        r, g, b = _hex_to_rgb(color_hex)
        fill_color = (r, g, b, 50)
        stroke_color = (r, g, b, 220)
        label = shape.get("label", "")
        shape_type = shape.get("type", "rectangle")

        if shape_type == "polygon":
            pts = shape.get("points", [])
            if len(pts) >= 6:
                polygon_coords = [(pts[i], pts[i + 1]) for i in range(0, len(pts), 2)]
                draw.polygon(polygon_coords, fill=fill_color, outline=stroke_color)
                if label:
                    draw.text(
                        (pts[0], pts[1] - 18),
                        label,
                        fill=stroke_color,
                        font=font,
                    )
        else:
            x = shape.get("x", 0)
            y = shape.get("y", 0)
            w = shape.get("width", 0)
            h = shape.get("height", 0)
            draw.rectangle([x, y, x + w, y + h], fill=fill_color, outline=stroke_color, width=2)
            if label:
                text_bg = [x, y - 20, x + len(label) * 9 + 8, y]
                draw.rectangle(text_bg, fill=(r, g, b, 180))
                draw.text((x + 4, y - 18), label, fill=(255, 255, 255, 255), font=font)

    result = Image.alpha_composite(img, overlay).convert("RGB")
    buf = io.BytesIO()
    result.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    hex_color = hex_color.lstrip("#")
    if len(hex_color) != 6:
        return (59, 130, 246)
    return (int(hex_color[0:2], 16), int(hex_color[2:4], 16), int(hex_color[4:6], 16))
