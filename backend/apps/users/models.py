"""
User document — stored in the ``users`` MongoDB collection.

We use MongoEngine instead of Django's built-in auth because the entire
data layer lives in MongoDB.  Passwords are hashed with bcrypt via
Django's ``make_password`` / ``check_password`` helpers.
"""

import uuid
from datetime import datetime, timezone

import mongoengine as me
from django.contrib.auth.hashers import check_password, make_password


def _utcnow():
    return datetime.now(timezone.utc)


def _new_id():
    return uuid.uuid4().hex


class User(me.Document):
    user_id = me.StringField(default=_new_id, required=True, unique=True)
    email = me.EmailField(required=True, unique=True)
    username = me.StringField(required=True, max_length=64)
    password_hash = me.StringField(required=True)
    avatar_url = me.StringField(default="")

    is_active = me.BooleanField(default=True)

    created_at = me.DateTimeField(default=_utcnow)
    last_login = me.DateTimeField(default=None)

    meta = {
        "collection": "users",
        "ordering": ["-created_at"],
        "indexes": [
            {"fields": ["user_id"], "unique": True},
            {"fields": ["email"], "unique": True},
            "username",
        ],
    }

    def set_password(self, raw_password: str):
        self.password_hash = make_password(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password(raw_password, self.password_hash)

    def __str__(self):
        return f"User({self.username})"
