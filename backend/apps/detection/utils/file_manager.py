"""
Manage the YOLO-compatible dataset directory structure:

    dataset/
      detection/
        images/
          {image_name}.jpg
        labels/
          {image_name}.txt
        patches/
          {image_name}/
            {label}_{index}.jpg
"""

from __future__ import annotations

import logging
import os
import shutil

from django.conf import settings

logger = logging.getLogger("annotation_engine")


class DatasetFileManager:
    """Manage dataset file structure for YOLO detection annotations."""

    def __init__(self, base_dir: str | None = None):
        self.base_dir = base_dir or os.path.join(
            str(settings.MEDIA_ROOT), "dataset", "detection"
        )

    @property
    def images_dir(self) -> str:
        return os.path.join(self.base_dir, "images")

    @property
    def labels_dir(self) -> str:
        return os.path.join(self.base_dir, "labels")

    @property
    def patches_dir(self) -> str:
        return os.path.join(self.base_dir, "patches")

    def ensure_dirs(self):
        """Create the dataset directory structure if it doesn't exist."""
        for d in (self.images_dir, self.labels_dir, self.patches_dir):
            os.makedirs(d, exist_ok=True)

    def image_stem(self, image_name: str) -> str:
        """Get filename without extension."""
        return os.path.splitext(image_name)[0]

    def get_image_path(self, image_name: str) -> str:
        return os.path.join(self.images_dir, image_name)

    def get_label_path(self, image_name: str) -> str:
        stem = self.image_stem(image_name)
        return os.path.join(self.labels_dir, f"{stem}.txt")

    def get_patches_dir(self, image_name: str) -> str:
        stem = self.image_stem(image_name)
        return os.path.join(self.patches_dir, stem)

    def save_image(self, image_name: str, image_bytes: bytes) -> str:
        """Save the original image to the images/ directory."""
        self.ensure_dirs()
        path = self.get_image_path(image_name)
        with open(path, "wb") as f:
            f.write(image_bytes)
        logger.info("Saved image: %s", path)
        return path

    def save_label_file(self, image_name: str, yolo_lines: list[str]) -> str:
        """
        Write YOLO label .txt file.

        Overwrites existing file (idempotent for re-annotation).
        """
        self.ensure_dirs()
        path = self.get_label_path(image_name)
        with open(path, "w", encoding="utf-8") as f:
            for line in yolo_lines:
                f.write(line.strip() + "\n")
        logger.info("Saved label file: %s (%d lines)", path, len(yolo_lines))
        return path

    def read_label_file(self, image_name: str) -> list[str]:
        """Read YOLO label .txt file. Returns empty list if not found."""
        path = self.get_label_path(image_name)
        if not os.path.exists(path):
            return []
        with open(path, "r", encoding="utf-8") as f:
            return [line.strip() for line in f if line.strip()]

    def clear_patches(self, image_name: str):
        """Remove all patches for an image (before re-generating)."""
        patches = self.get_patches_dir(image_name)
        if os.path.isdir(patches):
            shutil.rmtree(patches)
            logger.debug("Cleared patches dir: %s", patches)

    def image_exists(self, image_name: str) -> bool:
        return os.path.isfile(self.get_image_path(image_name))

    def get_relative_path(self, abs_path: str) -> str:
        """Convert absolute path to path relative to MEDIA_ROOT."""
        media_root = str(settings.MEDIA_ROOT)
        if abs_path.startswith(media_root):
            return abs_path[len(media_root):].lstrip(os.sep).replace("\\", "/")
        return abs_path.replace("\\", "/")

    def list_images(self) -> list[str]:
        """List all image files in the images/ directory."""
        if not os.path.isdir(self.images_dir):
            return []
        exts = {".jpg", ".jpeg", ".png", ".bmp", ".tiff", ".webp"}
        return sorted(
            f for f in os.listdir(self.images_dir)
            if os.path.splitext(f)[1].lower() in exts
        )
