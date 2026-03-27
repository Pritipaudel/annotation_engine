from rest_framework import serializers


class LabelAttributeSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=64)
    input_type = serializers.ChoiceField(
        choices=["select", "radio", "checkbox", "number", "text"],
        default="select",
    )
    values = serializers.ListField(
        child=serializers.CharField(max_length=128),
        required=False,
        default=list,
    )


class LabelSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=64)
    parent_name = serializers.CharField(
        max_length=64, required=False, default="", allow_blank=True
    )
    label_type = serializers.ChoiceField(
        choices=[
            "any", "rectangle", "polygon", "polyline", "points",
            "cuboid", "ellipse", "skeleton", "tag", "mask",
        ],
        default="any",
        required=False,
    )
    color = serializers.CharField(max_length=9, required=False, default="#3B82F6")
    attributes = LabelAttributeSerializer(many=True, required=False, default=list)


class ProjectSerializer(serializers.Serializer):
    project_id = serializers.CharField(read_only=True)
    name = serializers.CharField(max_length=256)
    labels = LabelSerializer(many=True, required=False, default=list)
    created_by = serializers.CharField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)
    task_count = serializers.SerializerMethodField()

    def get_task_count(self, obj):
        from .models import Task

        return Task.objects.filter(project_id=obj.project_id).count()


class ProjectCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=256)
    labels = LabelSerializer(many=True, required=False, default=list)


# ── Task ────────────────────────────────────────────────────────────────────

def _serialize_embedded_labels(labels):
    out = []
    for l in labels or []:
        out.append(
            {
                "name": l.name,
                "parent_name": getattr(l, "parent_name", "") or "",
                "label_type": l.label_type,
                "color": l.color,
                "attributes": [
                    {
                        "name": a.name,
                        "input_type": a.input_type,
                        "values": list(a.values or []),
                    }
                    for a in (l.attributes or [])
                ],
            }
        )
    return out


class TaskSerializer(serializers.Serializer):
    task_id = serializers.CharField(read_only=True)
    name = serializers.CharField(max_length=256)
    project_id = serializers.CharField(read_only=True)
    subset = serializers.CharField(read_only=True)
    annotation_type = serializers.CharField(read_only=True)
    issue_tracker = serializers.CharField(read_only=True)
    frame_count = serializers.IntegerField(read_only=True)
    assignee = serializers.CharField(read_only=True)
    default_ml_model_id = serializers.CharField(read_only=True)
    labels = serializers.SerializerMethodField()
    created_by = serializers.CharField(read_only=True)
    created_by_username = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)
    job_count = serializers.SerializerMethodField()

    def get_labels(self, obj):
        return _serialize_embedded_labels(getattr(obj, "labels", None))

    def get_created_by_username(self, obj):
        uid = getattr(obj, "created_by", "") or ""
        if not uid:
            return ""
        from apps.users.models import User

        u = User.objects.filter(user_id=uid).first()
        return u.username if u else ""

    def get_job_count(self, obj):
        from .models import Job

        return Job.objects.filter(task_id=obj.task_id).count()


class TaskCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=256)
    subset = serializers.ChoiceField(
        choices=["Train", "Validation", "Test"],
        default="Train",
        required=False,
    )
    annotation_type = serializers.ChoiceField(
        choices=["detection", "segmentation", "classification"],
        default="detection",
        required=False,
    )
    assignee = serializers.CharField(
        max_length=128, required=False, default="", allow_blank=True
    )
    default_ml_model_id = serializers.CharField(
        max_length=64, required=False, default="", allow_blank=True
    )
    labels = LabelSerializer(many=True, required=False, default=list)


class TaskUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=256, required=False)
    subset = serializers.ChoiceField(
        choices=["Train", "Validation", "Test"], required=False
    )
    annotation_type = serializers.ChoiceField(
        choices=["detection", "segmentation", "classification"], required=False
    )
    issue_tracker = serializers.CharField(required=False, allow_blank=True)
    assignee = serializers.CharField(
        max_length=128, required=False, allow_blank=True
    )
    default_ml_model_id = serializers.CharField(
        max_length=64, required=False, allow_blank=True
    )
    labels = LabelSerializer(many=True, required=False)


# ── Job ─────────────────────────────────────────────────────────────────────

class JobSerializer(serializers.Serializer):
    job_id = serializers.CharField(read_only=True)
    task_id = serializers.CharField(read_only=True)
    task_name = serializers.SerializerMethodField()
    project_name = serializers.SerializerMethodField()
    assignee = serializers.CharField(required=False, default="")
    stage = serializers.CharField(read_only=True)
    state = serializers.CharField(read_only=True)
    job_type = serializers.CharField(read_only=True)
    frame_selection_method = serializers.CharField(read_only=True)
    quantity = serializers.IntegerField(read_only=True)
    seed = serializers.IntegerField(read_only=True, allow_null=True)
    start_frame = serializers.IntegerField(read_only=True)
    stop_frame = serializers.IntegerField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    def get_task_name(self, obj):
        from .models import Task
        task = Task.objects.filter(task_id=obj.task_id).first()
        return task.name if task else ""

    def get_project_name(self, obj):
        from .models import Task, Project
        task = Task.objects.filter(task_id=obj.task_id).first()
        if not task:
            return ""
        project = Project.objects.filter(project_id=task.project_id).first()
        return project.name if project else ""


class JobCreateSerializer(serializers.Serializer):
    assignee = serializers.CharField(required=False, default="", allow_blank=True)
    job_type = serializers.ChoiceField(
        choices=["ground_truth", "consensus"],
        default="ground_truth",
        required=False,
    )
    frame_selection_method = serializers.ChoiceField(
        choices=["random", "random_per_job"],
        default="random",
        required=False,
    )
    quantity = serializers.IntegerField(default=1, required=False)
    frame_count = serializers.IntegerField(default=1, required=False)
    seed = serializers.IntegerField(required=False, allow_null=True, default=None)


class JobUpdateSerializer(serializers.Serializer):
    assignee = serializers.CharField(required=False, allow_blank=True)
    stage = serializers.ChoiceField(
        choices=["annotation", "validation", "acceptance"], required=False
    )
    state = serializers.ChoiceField(
        choices=["new", "in_progress", "completed", "rejected"], required=False
    )
