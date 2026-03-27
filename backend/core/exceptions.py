"""
Centralised exception handling for all API views.

Converts known exception types into clean JSON error responses so the
frontend always receives a predictable { "error": "...", "detail": ... } shape.
"""

import logging
import traceback

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("annotation_engine")


class ServiceError(Exception):
    """Raised by service-layer functions to signal a business-rule violation."""

    def __init__(self, message: str, status_code: int = 400):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class NotFoundError(ServiceError):
    def __init__(self, resource: str = "Resource"):
        super().__init__(f"{resource} not found.", status_code=404)


class ConflictError(ServiceError):
    def __init__(self, message: str = "Conflict."):
        super().__init__(message, status_code=409)


def api_exception_handler(exc, context):
    """Drop-in replacement for DRF's default handler."""

    if isinstance(exc, ServiceError):
        return Response(
            {"error": exc.message},
            status=exc.status_code,
        )

    response = drf_exception_handler(exc, context)
    if response is not None:
        return response

    logger.error(
        "Unhandled exception in %s: %s\n%s",
        context.get("view"),
        exc,
        traceback.format_exc(),
    )
    return Response(
        {"error": "Internal server error."},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
