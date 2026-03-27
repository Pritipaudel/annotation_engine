"""
Business logic for user registration, login, and profile retrieval.
Views remain thin — they validate input and call these functions.
"""

from datetime import datetime, timezone

from core.authentication import generate_access_token, generate_refresh_token
from core.exceptions import ConflictError, NotFoundError, ServiceError

from .models import User


def register_user(email: str, username: str, password: str) -> dict:
    if User.objects.filter(email=email).first():
        raise ConflictError("A user with this email already exists.")

    user = User(email=email, username=username)
    user.set_password(password)
    user.save()

    return {
        "user_id": user.user_id,
        "email": user.email,
        "username": user.username,
        "access": generate_access_token(user.user_id, user.email),
        "refresh": generate_refresh_token(user.user_id),
    }


def login_user(email: str, password: str) -> dict:
    user = User.objects.filter(email=email).first()
    if not user and "@" not in email:
        user = User.objects.filter(username=email).first()
    if not user or not user.check_password(password):
        raise ServiceError("Invalid email or password.", status_code=401)

    if not user.is_active:
        raise ServiceError("Account is deactivated.", status_code=403)

    user.last_login = datetime.now(timezone.utc)
    user.save()

    return {
        "user_id": user.user_id,
        "email": user.email,
        "username": user.username,
        "access": generate_access_token(user.user_id, user.email),
        "refresh": generate_refresh_token(user.user_id),
    }


def refresh_tokens(refresh_token_str: str) -> dict:
    from core.authentication import decode_token

    payload = decode_token(refresh_token_str, expected_type="refresh")

    user = User.objects.filter(user_id=payload["user_id"]).first()
    if not user:
        raise NotFoundError("User")

    return {
        "access": generate_access_token(user.user_id, user.email),
        "refresh": generate_refresh_token(user.user_id),
    }


def get_user_profile(user_id: str) -> dict:
    user = User.objects.filter(user_id=user_id).first()
    if not user:
        raise NotFoundError("User")

    return {
        "user_id": user.user_id,
        "email": user.email,
        "username": user.username,
        "avatar_url": user.avatar_url,
        "created_at": user.created_at,
    }


def list_users_for_assign(search: str = "", limit: int = 200) -> list[dict]:
    """Usernames for task/job assignee dropdowns."""
    qs = User.objects.filter(is_active=True).order_by("username")
    if search:
        qs = qs.filter(username__icontains=search)
    return [
        {
            "user_id": u.user_id,
            "username": u.username,
            "email": u.email,
        }
        for u in qs[:limit]
    ]
