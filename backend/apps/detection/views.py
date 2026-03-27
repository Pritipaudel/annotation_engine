"""
YOLO Detection API views.

Frontend flows:
  Workbench mount  -> GET  /api/detection/<job_id>/annotations/<image_name>/   (resume)
  Save button      -> PUT  /api/detection/<job_id>/annotations/                (save)
  Auto-save timer  -> PUT  /api/detection/<job_id>/annotations/                (auto_save=true)
  Job images list  -> GET  /api/detection/<job_id>/images/
  Status update    -> PATCH /api/detection/<job_id>/annotations/<image_name>/status/
  Version history  -> GET  /api/detection/<job_id>/annotations/<image_name>/history/
  YOLO export      -> GET  /api/detection/<job_id>/export/
"""

import os

from django.conf import settings
from rest_framework import status
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsAuthenticated

from . import services
from .serializers import SaveDetectionSerializer, StatusUpdateSerializer


def _get_permission_classes():
    if settings.DEBUG:
        return [AllowAny]
    return [IsAuthenticated]


def _get_user_id(request):
    if hasattr(request.user, "user_id"):
        return request.user.user_id
    return "anonymous"


class DetectionSaveView(APIView):
    """
    PUT /api/detection/<job_id>/annotations/

    Save/auto-save detection annotations for an image within a job.
    Handles YOLO conversion, label file writing, and patch generation.
    """
    parser_classes = [MultiPartParser, JSONParser]

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def put(self, request, job_id):
        ser = SaveDetectionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        # Handle uploaded image file
        image_data = None
        image_file = request.FILES.get("image")
        if image_file:
            image_data = image_file.read()

        result = services.save_detection_annotations(
            job_id=job_id,
            image_name=d["image_name"],
            shapes=d["shapes"],
            image_width=d["image_width"],
            image_height=d["image_height"],
            image_url=d.get("image_url", ""),
            image_data=image_data,
            saved_by=_get_user_id(request),
            auto_save=d.get("auto_save", False),
        )

        return Response(result)


class DetectionLoadView(APIView):
    """
    GET /api/detection/<job_id>/annotations/<image_name>/

    Resume flow — returns annotations in frontend-compatible format
    with pixel coordinates reconstructed from YOLO normalized values.
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id, image_name):
        result = services.load_detection_annotations(job_id, image_name)
        return Response(result)


class DetectionJobImagesView(APIView):
    """
    GET /api/detection/<job_id>/images/

    List all annotated images for a job with annotation counts.
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id):
        images = services.list_job_images(job_id)
        return Response({"job_id": job_id, "images": images})


class DetectionStatusView(APIView):
    """
    PATCH /api/detection/<job_id>/annotations/<image_name>/status/

    Update annotation status (in_progress -> completed -> reviewed).
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def patch(self, request, job_id, image_name):
        ser = StatusUpdateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = services.update_status(
            job_id, image_name, ser.validated_data["status"]
        )
        return Response(result)


class DetectionHistoryView(APIView):
    """
    GET /api/detection/<job_id>/annotations/<image_name>/history/

    Return version history for an image's annotations.
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id, image_name):
        history = services.get_history(job_id, image_name)
        return Response(history)


class DetectionExportView(APIView):
    """
    GET /api/detection/<job_id>/export/

    Export entire job as YOLO training dataset info.
    Returns dataset paths, class mapping, and per-image details.
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id):
        export = services.export_yolo_dataset(job_id)
        return Response(export)
