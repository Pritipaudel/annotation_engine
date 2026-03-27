"""
Extract cropped patches from images using bounding box coordinates.

For each bounding box, crops the region from the original image and saves
it as a separate JPEG file for downstream use (classification, review, etc).
"""

from __future__ import annotations

import logging
import os

from PIL import Image

logger = logging.getLogger("annotation_engine")


class PatchExtractor:
    """Crop and save image patches from bounding boxes."""

    @staticmethod
    def extract_patch(
        image: Image.Image,
        x_center: float,
        y_center: float,
        norm_w: float,
        norm_h: float,
    ) -> Image.Image:
        """
        Crop a patch from the image using YOLO normalized coordinates.

        Returns a PIL Image of the cropped region.
        """
        img_w, img_h = image.size

        w = norm_w * img_w
        h = norm_h * img_h
        x1 = x_center * img_w - w / 2
        y1 = y_center * img_h - h / 2

        # Clamp to image bounds
        x1 = max(0, int(x1))
        y1 = max(0, int(y1))
        x2 = min(img_w, int(x1 + w))
        y2 = min(img_h, int(y1 + h))

        if x2 <= x1 or y2 <= y1:
            raise ValueError(
                f"Invalid crop region: ({x1},{y1})-({x2},{y2}) "
                f"for image {img_w}x{img_h}"
            )

        return image.crop((x1, y1, x2, y2))

    @staticmethod
    def save_patches(
        image: Image.Image,
        annotations: list[dict],
        patches_dir: str,
        quality: int = 90,
    ) -> list[str]:
        """
        Extract and save patches for all annotations.

        Each patch is saved as {label}_{index}.jpg in patches_dir.
        Returns list of saved patch file paths (relative to dataset root).
        """
        os.makedirs(patches_dir, exist_ok=True)
        saved_paths = []

        label_counters: dict[str, int] = {}

        for ann in annotations:
            bbox = ann.get("bbox", {})
            label = ann.get("label", "unknown")

            idx = label_counters.get(label, 0)
            label_counters[label] = idx + 1

            try:
                patch = PatchExtractor.extract_patch(
                    image,
                    bbox["x_center"],
                    bbox["y_center"],
                    bbox["width"],
                    bbox["height"],
                )
                filename = f"{label}_{idx}.jpg"
                filepath = os.path.join(patches_dir, filename)
                patch.save(filepath, "JPEG", quality=quality)
                saved_paths.append(filepath)
                logger.debug("Saved patch: %s", filepath)
            except (ValueError, KeyError) as e:
                logger.warning("Failed to extract patch for %s_%d: %s", label, idx, e)
                saved_paths.append("")

        return saved_paths
