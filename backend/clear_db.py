import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
django.setup()

from apps.projects.models import Project, Task, Job, Label
from apps.images.models import Image
from apps.annotations.models import AnnotationState, AnnotationSnapshot

def clear_db():
    print("Clearing Projects...")
    Project.drop_collection()
    print("Clearing Tasks...")
    Task.drop_collection()
    print("Clearing Jobs...")
    Job.drop_collection()
    print("Clearing Labels...")
    Label.drop_collection()
    print("Clearing Images...")
    Image.drop_collection()
    print("Clearing Annotation States...")
    AnnotationState.drop_collection()
    print("Clearing Annotation Snapshots...")
    AnnotationSnapshot.drop_collection()
    print("Database cleared successfully!")

if __name__ == '__main__':
    clear_db()
