from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path

urlpatterns = [
    path("api/auth/", include("apps.users.urls")),
    path("api/", include("apps.projects.urls")),
    path("api/", include("apps.images.urls")),
    path("api/", include("apps.annotations.urls")),
    path("api/", include("apps.ml_models.urls")),
    path("api/", include("apps.detection.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
