from rest_framework import serializers


class ImageSerializer(serializers.Serializer):
    image_id = serializers.CharField(read_only=True)
    task_id = serializers.CharField(read_only=True)
    frame_index = serializers.IntegerField(read_only=True)
    file_path = serializers.CharField(read_only=True)
    original_filename = serializers.CharField(read_only=True)
    width = serializers.IntegerField(read_only=True)
    height = serializers.IntegerField(read_only=True)
    file_size = serializers.IntegerField(read_only=True)
    mime_type = serializers.CharField(read_only=True)
    uploaded_at = serializers.DateTimeField(read_only=True)
