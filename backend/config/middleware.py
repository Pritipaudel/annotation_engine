"""
Custom middleware for logging and security.
"""

import logging
import time

logger = logging.getLogger("annotation_engine")


class RequestLoggingMiddleware:
    """
    Logs every request with method, path, status code, and duration.
    Helps debug frontend-backend integration and spot slow endpoints.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        start = time.monotonic()
        response = self.get_response(request)
        duration_ms = (time.monotonic() - start) * 1000

        logger.info(
            "%s %s %d (%.0fms)",
            request.method,
            request.get_full_path(),
            response.status_code,
            duration_ms,
        )
        return response
