"""
Annotation engine views — the endpoints the AnnotationWorkbench talks to.

Frontend flows:
  Workbench mount  -> GET  /api/jobs/:id/annotations/?frame=0   (resume)
  Auto-save timer  -> PUT  /api/jobs/:id/annotations/           (auto_save=true)
  Save button      -> PUT  /api/jobs/:id/annotations/           (auto_save=false)
  Delete shape     -> DELETE /api/jobs/:id/annotations/<shape_id>/?frame=0
  History tab      -> GET  /api/jobs/:id/annotations/history/?frame=0
  Export           -> GET  /api/jobs/:id/annotations/export/
  Render image     -> POST /api/jobs/:id/annotations/render/
"""

import logging
import os

from django.conf import settings
from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger("annotation_engine")

from core.permissions import IsAuthenticated

from . import services
from .serializers import SaveAnnotationsSerializer


def _get_permission_classes():
    if settings.DEBUG:
        return [AllowAny]
    return [IsAuthenticated]


def _get_user_id(request):
    if hasattr(request.user, "user_id"):
        return request.user.user_id
    return "anonymous"


class AnnotationStateView(APIView):
    """
    GET  -- load annotations for a frame (resume flow)
    PUT  -- save/auto-save all annotations for a frame
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id):
        frame = int(request.query_params.get("frame", 0))
        result = services.load_annotations(job_id, frame)
        return Response(result)

    def put(self, request, job_id):
        ser = SaveAnnotationsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        result = services.save_annotations(
            job_id=job_id,
            frame=d["frame"],
            shapes_data=d["shapes"],
            saved_by=_get_user_id(request),
            auto_save=d.get("auto_save", False),
            annotation_type=d.get("annotation_type", "detection"),
        )
        return Response(result)


class AnnotationShapeDeleteView(APIView):
    """DELETE /api/jobs/<job_id>/annotations/<shape_id>/?frame=0"""

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def delete(self, request, job_id, shape_id):
        frame = int(request.query_params.get("frame", 0))
        result = services.delete_annotation_shape(job_id, frame, shape_id)
        return Response(result)


class AnnotationHistoryView(APIView):
    """GET /api/jobs/<job_id>/annotations/history/?frame=0"""

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id):
        frame = int(request.query_params.get("frame", 0))
        history = services.get_history(job_id, frame)
        return Response(history)


class AnnotationSnapshotView(APIView):
    """GET /api/annotations/snapshots/<snapshot_id>/"""

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, snapshot_id):
        result = services.get_snapshot(snapshot_id)
        return Response(result)


class AnnotationExportView(APIView):
    """
    GET /api/jobs/<job_id>/annotations/export/

    Returns all frames and their annotations for ML pipeline consumption.
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id):
        frames = services.export_annotations(job_id)
        return Response({"job_id": job_id, "frames": frames})


class ExportZipView(APIView):
    """
    GET /api/jobs/<job_id>/annotations/export-zip/?format=yolo|coco|custom

    Returns a ZIP archive with the folder structure:
      {annotation_type}/images/  + {annotation_type}/labels/
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id):
        from .exporters import get_exporter

        fmt = request.query_params.get("export_format", request.query_params.get("format", "yolo"))
        img_w = int(request.query_params.get("image_width", 1280))
        img_h = int(request.query_params.get("image_height", 720))

        first_state = services.load_annotations(job_id, 0)
        ann_type = first_state.get("annotation_type", "detection")

        def image_resolver(frame: int):
            from apps.images.models import Image as ImageModel
            img = ImageModel.objects.filter(
                task_id__in=_get_task_ids_for_job(job_id),
            ).skip(frame).first()
            if img:
                path = os.path.join(str(settings.MEDIA_ROOT), img.file_path)
                return (path, img.width or img_w, img.height or img_h)
            return (None, img_w, img_h)

        try:
            exporter = get_exporter(fmt, job_id, ann_type)
            zip_bytes = exporter.export_to_zip(
                image_resolver=image_resolver,
                image_width=img_w,
                image_height=img_h,
            )
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.exception("Export failed for job %s", job_id)
            return Response(
                {"error": f"Export failed: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        response = HttpResponse(zip_bytes, content_type="application/zip")
        response["Content-Disposition"] = (
            f'attachment; filename="export_{job_id}_{fmt}.zip"'
        )
        return response


def _get_task_ids_for_job(job_id: str) -> list[str]:
    """Resolve task_id from a job_id."""
    from apps.projects.models import Job
    job = Job.objects.filter(job_id=job_id).first()
    return [job.task_id] if job else []


class AnnotationRenderView(APIView):
    """
    GET /api/jobs/<job_id>/annotations/render/?frame=0

    Returns a PNG image with annotations drawn on top of the original image.
    Used by the Export page to download annotated images.
    """

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, job_id):
        frame = int(request.query_params.get("frame", 0))
        image_id = request.query_params.get("image_id", "")
        image_url = request.query_params.get("image_url", "")

        state = services.load_annotations(job_id, frame)
        shapes = state.get("shapes", [])

        image_path = None
        if image_id:
            from apps.images.models import Image

            img = Image.objects.filter(image_id=image_id).first()
            if img:
                image_path = os.path.join(str(settings.MEDIA_ROOT), img.file_path)

        try:
            img_bytes = services.render_annotated_image(
                image_path, shapes, image_url=image_url
            )
            response = HttpResponse(img_bytes, content_type="image/png")
            response["Content-Disposition"] = (
                f'attachment; filename="job_{job_id}_frame_{frame}_annotated.png"'
            )
            return response
        except Exception as e:
            return Response(
                {"error": f"Render failed: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
