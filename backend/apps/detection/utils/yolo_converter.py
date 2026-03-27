"""
Convert between frontend Konva-native pixel coordinates and YOLO normalized format.

Frontend sends:
    { x, y, width, height }  — pixel coords (top-left origin)

YOLO expects:
    <class_id> <x_center> <y_center> <width> <height>  — normalized [0,1]
"""

from __future__ import annotations


class YOLOConverter:
    """Stateless converter between pixel and YOLO coordinate systems."""

    @staticmethod
    def pixel_to_yolo(
        x: float,
        y: float,
        w: float,
        h: float,
        img_width: int,
        img_height: int,
    ) -> tuple[float, float, float, float]:
        """
        Convert top-left pixel bbox to YOLO normalized center format.

        Returns (x_center, y_center, width, height) all in [0, 1].
        """
        if img_width <= 0 or img_height <= 0:
            raise ValueError(f"Invalid image dimensions: {img_width}x{img_height}")

        x_center = (x + w / 2) / img_width
        y_center = (y + h / 2) / img_height
        norm_w = w / img_width
        norm_h = h / img_height

        return (
            round(max(0.0, min(1.0, x_center)), 6),
            round(max(0.0, min(1.0, y_center)), 6),
            round(max(0.0, min(1.0, norm_w)), 6),
            round(max(0.0, min(1.0, norm_h)), 6),
        )

    @staticmethod
    def yolo_to_pixel(
        x_center: float,
        y_center: float,
        norm_w: float,
        norm_h: float,
        img_width: int,
        img_height: int,
    ) -> tuple[float, float, float, float]:
        """
        Convert YOLO normalized center bbox to top-left pixel coords.

        Returns (x, y, width, height) in pixels.
        """
        w = norm_w * img_width
        h = norm_h * img_height
        x = x_center * img_width - w / 2
        y = y_center * img_height - h / 2

        return (round(x, 1), round(y, 1), round(w, 1), round(h, 1))

    @staticmethod
    def format_yolo_line(class_id: int, x_c: float, y_c: float, w: float, h: float) -> str:
        """Format a single YOLO annotation line."""
        return f"{class_id} {x_c:.6f} {y_c:.6f} {w:.6f} {h:.6f}"

    @staticmethod
    def parse_yolo_line(line: str) -> tuple[int, float, float, float, float] | None:
        """Parse a YOLO annotation line. Returns None for invalid lines."""
        parts = line.strip().split()
        if len(parts) != 5:
            return None
        try:
            class_id = int(parts[0])
            x_c, y_c, w, h = (float(p) for p in parts[1:])
            return (class_id, x_c, y_c, w, h)
        except (ValueError, IndexError):
            return None

    @staticmethod
    def validate_bbox(x_c: float, y_c: float, w: float, h: float) -> bool:
        """Check that all YOLO values are in valid range."""
        return all(0.0 <= v <= 1.0 for v in (x_c, y_c, w, h)) and w > 0 and h > 0
