"""
JWT authentication backend for DRF, built on top of MongoEngine User documents.

We cannot use SimpleJWT because it depends on Django's ORM-based User model.
Instead we use PyJWT directly and wire it into DRF's authentication framework.
"""

import logging
from datetime import datetime, timedelta, timezone

import jwt
from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

logger = logging.getLogger("annotation_engine")

ALGORITHM = "HS256"


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def generate_access_token(user_id: str, email: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "type": "access",
        "iat": _now_utc(),
        "exp": _now_utc() + timedelta(minutes=settings.JWT_ACCESS_LIFETIME_MINUTES),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def generate_refresh_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "type": "refresh",
        "iat": _now_utc(),
        "exp": _now_utc() + timedelta(days=settings.JWT_REFRESH_LIFETIME_DAYS),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str, expected_type: str = "access") -> dict:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise AuthenticationFailed("Token has expired.")
    except jwt.InvalidTokenError:
        raise AuthenticationFailed("Invalid token.")

    if payload.get("type") != expected_type:
        raise AuthenticationFailed(f"Expected {expected_type} token.")

    return payload


class _MongoUser:
    """
    Lightweight wrapper so DRF's request.user has .is_authenticated and
    the attributes views expect, without importing the User document at
    module level (avoids circular imports).
    """

    is_authenticated = True

    def __init__(self, user_doc):
        self._doc = user_doc
        self.id = str(user_doc.id)
        self.user_id = user_doc.user_id
        self.email = user_doc.email
        self.username = user_doc.username

    def __str__(self):
        return self.email


class JWTAuthentication(BaseAuthentication):
    """
    DRF authentication class.  Reads the `Authorization: Bearer <token>` header,
    validates the JWT, and attaches the MongoEngine User document to the request.
    """

    keyword = "Bearer"

    def authenticate(self, request):
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if not auth_header.startswith(f"{self.keyword} "):
            return None

        token = auth_header[len(self.keyword) + 1 :]
        payload = decode_token(token, expected_type="access")

        from apps.users.models import User

        try:
            user = User.objects.get(user_id=payload["user_id"])
        except User.DoesNotExist:
            raise AuthenticationFailed("User not found.")

        return (_MongoUser(user), token)
