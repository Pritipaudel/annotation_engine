from rest_framework import serializers


class MLModelSerializer(serializers.Serializer):
    model_id = serializers.CharField(read_only=True)
    name = serializers.CharField(max_length=256)
    model_type = serializers.ChoiceField(
        choices=["detection", "classification", "segmentation", "instance", "keypoint"],
    )
    framework = serializers.ChoiceField(
        choices=["pytorch", "tensorflow", "onnx", "keras"],
        default="pytorch",
        required=False,
    )
    description = serializers.CharField(required=False, default="", allow_blank=True)
    file_path = serializers.CharField(read_only=True)
    labels = serializers.ListField(
        child=serializers.CharField(max_length=128),
        required=False,
        default=list,
    )
    status = serializers.CharField(read_only=True)
    accuracy = serializers.CharField(read_only=True)
    created_by = serializers.CharField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)


class MLModelCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=256)
    model_type = serializers.ChoiceField(
        choices=["detection", "classification", "segmentation", "instance", "keypoint"],
    )
    framework = serializers.ChoiceField(
        choices=["pytorch", "tensorflow", "onnx", "keras"],
        default="pytorch",
        required=False,
    )
    description = serializers.CharField(required=False, default="", allow_blank=True)
    labels = serializers.ListField(
        child=serializers.CharField(max_length=128),
        required=False,
        default=list,
    )


class PredictRequestSerializer(serializers.Serializer):
    model_id = serializers.CharField()
    image_url = serializers.CharField(required=False, default="", allow_blank=True)
    image_id = serializers.CharField(required=False, default="", allow_blank=True)
    image_width = serializers.IntegerField(required=False, default=0)
    image_height = serializers.IntegerField(required=False, default=0)
    confidence_threshold = serializers.FloatField(default=0.5, min_value=0, max_value=1)
