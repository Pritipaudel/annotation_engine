"""
ML Model views — list, create, predict.

Frontend flows:
  ModelsDashboard      -> GET  /api/models/         (list all models)
  ModelsDashboard      -> POST /api/models/         (upload/register model)
  AnnotationWorkbench  -> GET  /api/models/active/  (list active models for selector)
  AnnotationWorkbench  -> POST /api/models/predict/ (run inference on current frame)
"""

import os
import uuid

from django.conf import settings
from rest_framework import status
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsAuthenticated

from . import services
from .serializers import MLModelCreateSerializer, MLModelSerializer, PredictRequestSerializer


def _get_permission_classes():
    if settings.DEBUG:
        return [AllowAny]
    return [IsAuthenticated]


def _get_user_id(request):
    if hasattr(request.user, "user_id"):
        return request.user.user_id
    return "anonymous"


class MLModelListView(APIView):
    parser_classes = [MultiPartParser, JSONParser]

    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request):
        model_type = request.query_params.get("type", "")
        search = request.query_params.get("search", "")
        stat = request.query_params.get("status", "")
        models = services.list_models(model_type=model_type, status=stat, search=search)
        return Response(MLModelSerializer(models, many=True).data)

    def post(self, request):
        ser = MLModelCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)

        file_path = ""
        model_file = request.FILES.get("file")
        if model_file:
            ext = os.path.splitext(model_file.name)[1].lower()
            filename = f"{uuid.uuid4().hex}{ext}"
            rel_path = os.path.join("models", filename)
            abs_path = os.path.join(settings.MEDIA_ROOT, rel_path)
            os.makedirs(os.path.dirname(abs_path), exist_ok=True)
            with open(abs_path, "wb") as dest:
                for chunk in model_file.chunks():
                    dest.write(chunk)
            file_path = rel_path

        model = services.create_model(
            **ser.validated_data,
            file_path=file_path,
            created_by=_get_user_id(request),
        )
        return Response(MLModelSerializer(model).data, status=status.HTTP_201_CREATED)


class MLModelDetailView(APIView):
    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request, model_id):
        model = services.get_model(model_id)
        return Response(MLModelSerializer(model).data)

    def patch(self, request, model_id):
        model = services.update_model(model_id, **request.data)
        return Response(MLModelSerializer(model).data)

    def delete(self, request, model_id):
        services.delete_model(model_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ActiveModelsView(APIView):
    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def get(self, request):
        models = services.list_models(status="active")
        data = [
            {
                "model_id": m.model_id,
                "name": m.name,
                "model_type": m.model_type,
                "framework": m.framework,
            }
            for m in models
        ]
        return Response(data)


class PredictView(APIView):
    def get_permissions(self):
        return [p() for p in _get_permission_classes()]

    def post(self, request):
        ser = PredictRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data

        model = services.get_model(d["model_id"])
        predictions = services.run_inference(
            model_id=d["model_id"],
            image_id=d.get("image_id", ""),
            image_url=d.get("image_url", ""),
            image_width=d.get("image_width", 0),
            image_height=d.get("image_height", 0),
            confidence_threshold=d.get("confidence_threshold", 0.5),
        )

        return Response({
            "model_id": model.model_id,
            "model_name": model.name,
            "model_type": model.model_type,
            "predictions": predictions,
        })
