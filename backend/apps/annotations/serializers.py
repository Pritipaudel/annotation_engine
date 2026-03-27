"""
Serializers that mirror the frontend Annotation interface exactly.

The ``ShapeSerializer`` field names intentionally match the frontend's
TypeScript interface so JSON payloads flow through without mapping.
"""

from rest_framework import serializers


class ShapeSerializer(serializers.Serializer):
    """
    Mirrors frontend ``Annotation`` interface:
    { id, type, x, y, width, height, points?, label, parentLabel?, attributes?, color }
    """

    id = serializers.CharField()
    type = serializers.ChoiceField(choices=["rectangle", "polygon", "tag"])
    x = serializers.FloatField(required=False, default=0)
    y = serializers.FloatField(required=False, default=0)
    width = serializers.FloatField(required=False, default=0)
    height = serializers.FloatField(required=False, default=0)
    points = serializers.ListField(
        child=serializers.FloatField(), required=False, default=list
    )
    label = serializers.CharField(max_length=128)
    parent_label = serializers.CharField(
        max_length=128, required=False, default="", allow_blank=True
    )
    color = serializers.CharField(max_length=9, required=False, default="#3B82F6")
    attributes = serializers.DictField(required=False, default=dict)


class SaveAnnotationsSerializer(serializers.Serializer):
    """
    Payload the frontend sends on save / auto-save.
    """

    frame = serializers.IntegerField(min_value=0)
    shapes = ShapeSerializer(many=True)
    auto_save = serializers.BooleanField(default=False)
    annotation_type = serializers.ChoiceField(
        choices=["detection", "segmentation", "classification"],
        required=False,
        default="detection",
    )


class AnnotationStateSerializer(serializers.Serializer):
    job_id = serializers.CharField(read_only=True)
    frame = serializers.IntegerField(read_only=True)
    shapes = ShapeSerializer(many=True, read_only=True)
    version = serializers.IntegerField(read_only=True)
    annotation_type = serializers.CharField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True, required=False)
    last_saved_by = serializers.CharField(read_only=True, required=False)


class SnapshotSummarySerializer(serializers.Serializer):
    snapshot_id = serializers.CharField(read_only=True)
    version = serializers.IntegerField(read_only=True)
    shape_count = serializers.IntegerField(read_only=True)
    saved_by = serializers.CharField(read_only=True)
    saved_at = serializers.DateTimeField(read_only=True)


class SnapshotDetailSerializer(serializers.Serializer):
    snapshot_id = serializers.CharField(read_only=True)
    job_id = serializers.CharField(read_only=True)
    frame = serializers.IntegerField(read_only=True)
    version = serializers.IntegerField(read_only=True)
    shapes = serializers.ListField(read_only=True)
    saved_by = serializers.CharField(read_only=True)
    saved_at = serializers.DateTimeField(read_only=True)


class ExportFrameSerializer(serializers.Serializer):
    frame = serializers.IntegerField(read_only=True)
    shapes = ShapeSerializer(many=True, read_only=True)
