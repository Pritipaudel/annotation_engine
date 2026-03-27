"""
Serializers that accept the exact frontend Annotation payload and
translate it for the YOLO detection pipeline.

Frontend sends shapes as:
    { id, type, x, y, width, height, label, color }

These are pixel coordinates from the Konva canvas. The service layer
handles conversion to YOLO normalized format.
"""

from rest_framework import serializers


class ShapeInputSerializer(serializers.Serializer):
    """Mirrors the frontend Annotation interface exactly."""
    id = serializers.CharField()
    type = serializers.CharField(default="rectangle")
    x = serializers.FloatField()
    y = serializers.FloatField()
    width = serializers.FloatField()
    height = serializers.FloatField()
    points = serializers.ListField(
        child=serializers.FloatField(), required=False, default=list
    )
    label = serializers.CharField(max_length=128)
    color = serializers.CharField(max_length=9, required=False, default="#3B82F6")


class SaveDetectionSerializer(serializers.Serializer):
    """
    Payload from the workbench on save/auto-save.

    image_name is required to key the annotation set.
    image_width/height are needed for YOLO normalization.
    """
    image_name = serializers.CharField(max_length=512)
    shapes = ShapeInputSerializer(many=True)
    image_width = serializers.IntegerField(min_value=1)
    image_height = serializers.IntegerField(min_value=1)
    image_url = serializers.URLField(required=False, default="", allow_blank=True)
    auto_save = serializers.BooleanField(default=False)
    status = serializers.ChoiceField(
        choices=["in_progress", "completed", "reviewed"],
        required=False,
        default="in_progress",
    )


class StatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=["in_progress", "completed", "reviewed"]
    )
