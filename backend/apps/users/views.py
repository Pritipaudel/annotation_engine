"""
Auth endpoints — register, login, refresh, profile.

Frontend flow:
  Login.tsx  →  POST /api/auth/login/  →  store tokens  →  redirect to /dashboard
"""

from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsAuthenticated

from . import services
from .serializers import LoginSerializer, RefreshSerializer, RegisterSerializer


class RegisterView(APIView):
    """POST /api/auth/register/"""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        ser = RegisterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = services.register_user(**ser.validated_data)
        return Response(result, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    """POST /api/auth/login/"""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        ser = LoginSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = services.login_user(**ser.validated_data)
        return Response(result)


class RefreshView(APIView):
    """POST /api/auth/refresh/"""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        ser = RefreshSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = services.refresh_tokens(ser.validated_data["refresh"])
        return Response(result)


class MeView(APIView):
    """GET /api/auth/me/ — returns the current user profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        result = services.get_user_profile(request.user.user_id)
        return Response(result)
