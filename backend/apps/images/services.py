"""
Business logic for image upload, listing, and retrieval.

Images belong to Tasks.  When images are uploaded, each file gets a
sequential ``frame_index`` and the parent Task's ``frame_count`` is updated.
"""

import os
import uuid

from django.conf import settings
from PIL import Image as PILImage

from core.exceptions import NotFoundError

from .models import Image


def upload_images(task_id: str, files: list) -> list[Image]:
    """
    Accepts a list of uploaded files, persists them to disk, creates
    Image documents, and updates the task's frame_count.
    """
    from apps.projects.services import get_task

    task = get_task(task_id)
    existing_count = Image.objects.filter(task_id=task_id).count()

    created = []
    for idx, f in enumerate(files):
        ext = os.path.splitext(f.name)[1].lower()
        filename = f"{uuid.uuid4().hex}{ext}"
        rel_path = os.path.join("images", task_id, filename)
        abs_path = os.path.join(settings.MEDIA_ROOT, rel_path)

        os.makedirs(os.path.dirname(abs_path), exist_ok=True)
        with open(abs_path, "wb") as dest:
            for chunk in f.chunks():
                dest.write(chunk)

        w, h = 0, 0
        try:
            with PILImage.open(abs_path) as pil_img:
                w, h = pil_img.size
        except Exception:
            pass

        img = Image(
            task_id=task_id,
            frame_index=existing_count + idx,
            file_path=rel_path,
            original_filename=f.name,
            width=w,
            height=h,
            file_size=f.size,
            mime_type=f.content_type or "image/jpeg",
        )
        img.save()
        created.append(img)

    new_frame_count = existing_count + len(files)
    old_frame_count = task.frame_count or 0
    task.frame_count = new_frame_count
    task.save()

    # ── Sync job stop_frame to cover newly uploaded images ──────────
    # Any job whose stop_frame was at the old boundary (or 0 for a fresh task)
    # gets expanded to cover all frames.
    from apps.projects.models import Job
    stale_limit = max(0, old_frame_count - 1) if old_frame_count > 0 else 0
    jobs_to_update = Job.objects.filter(
        task_id=task_id, stop_frame__lte=stale_limit,
    )
    new_stop = max(0, new_frame_count - 1)
    for job in jobs_to_update:
        job.stop_frame = new_stop
        job.save()

    return created


def list_images_for_task(task_id: str) -> list[Image]:
    return list(Image.objects.filter(task_id=task_id).order_by("frame_index"))


def get_image(image_id: str) -> Image:
    img = Image.objects.filter(image_id=image_id).first()
    if not img:
        raise NotFoundError("Image")
    return img


def get_images_for_job(job_id: str) -> list[Image]:
    """
    Returns the ordered list of images that fall within the job's
    frame range (start_frame .. stop_frame inclusive).
    """
    from apps.projects.services import get_job

    job = get_job(job_id)
    return list(
        Image.objects.filter(
            task_id=job.task_id,
            frame_index__gte=job.start_frame,
            frame_index__lte=job.stop_frame,
        ).order_by("frame_index")
    )
