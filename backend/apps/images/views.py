"""
Image upload and retrieval views.

Frontend flows:
  ProjectDetail "Create Task" modal → POST /api/tasks/:id/data/  (upload images)
  AnnotationWorkbench → GET /api/jobs/:id/data/  (list frames for the job)
"""

import os

from django.conf import settings
from django.http import FileResponse
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsAuthenticated

from . import services
from .serializers import ImageSerializer


class TaskDataUploadView(APIView):
    """
    POST /api/tasks/<task_id>/data/

    Multipart upload of one or more images to a task.
    The ``ProjectDetail`` component's "Create Task" modal sends files here.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def post(self, request, task_id):
        files = request.FILES.getlist("images")
        if not files:
            return Response(
                {"error": "No image files provided."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        images = services.upload_images(task_id, files)
        return Response(
            ImageSerializer(images, many=True).data,
            status=status.HTTP_201_CREATED,
        )

    def get(self, request, task_id):
        """GET /api/tasks/<task_id>/data/ — list all images for a task."""
        images = services.list_images_for_task(task_id)
        return Response(ImageSerializer(images, many=True).data)


class JobDataView(APIView):
    """
    GET /api/jobs/<job_id>/data/

    Returns the ordered image list for a job's frame range.
    The AnnotationWorkbench calls this on mount to get the image URLs
    for the frame slider.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, job_id):
        images = services.get_images_for_job(job_id)
        data = ImageSerializer(images, many=True).data
        for item in data:
            item["url"] = request.build_absolute_uri(
                f"{settings.MEDIA_URL}{item['file_path']}"
            )
        return Response(data)


class ImageFileView(APIView):
    """
    GET /api/images/<image_id>/file/

    Serves the raw image file.  In production this would be handled by
    Nginx / a CDN, but for development we serve through Django.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, image_id):
        img = services.get_image(image_id)
        file_path = os.path.join(settings.MEDIA_ROOT, img.file_path)
        if not os.path.exists(file_path):
            return Response(
                {"error": "File not found on disk."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return FileResponse(
            open(file_path, "rb"),
            content_type=img.mime_type,
        )
