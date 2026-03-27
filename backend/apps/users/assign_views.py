"""User listing for assignee dropdowns (authenticated)."""

from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsAuthenticated

from . import services


class UserAssignListView(APIView):
    """GET /api/users/assign/?search= — list users for assignee selects."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        search = request.query_params.get("search", "")
        users = services.list_users_for_assign(search=search)
        return Response(users)
