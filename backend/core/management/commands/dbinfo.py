"""
Management command to inspect MongoDB collections and their documents.

Usage:
    python manage.py dbinfo           # summary of all collections
    python manage.py dbinfo --full    # show sample documents from each collection
"""

import json

from django.core.management.base import BaseCommand
from mongoengine import get_db


class Command(BaseCommand):
    help = "Show all MongoDB collections, document counts, and sample data"

    def add_arguments(self, parser):
        parser.add_argument(
            "--full",
            action="store_true",
            help="Show sample documents from each collection",
        )
        parser.add_argument(
            "--collection",
            type=str,
            default="",
            help="Show all documents from a specific collection",
        )

    def handle(self, *args, **options):
        db = get_db()
        db_name = db.name
        show_full = options["full"]
        target_collection = options["collection"]

        self.stdout.write("=" * 70)
        self.stdout.write(f"  MongoDB Database: {db_name}")
        self.stdout.write("=" * 70)

        collections = sorted(db.list_collection_names())

        if not collections:
            self.stdout.write("\n  (no collections found)\n")
            return

        if target_collection:
            if target_collection not in collections:
                self.stdout.write(
                    f"\n  Collection '{target_collection}' not found."
                )
                self.stdout.write(f"  Available: {', '.join(collections)}\n")
                return
            collections = [target_collection]
            show_full = True

        total_docs = 0

        for name in collections:
            coll = db[name]
            count = coll.count_documents({})
            total_docs += count

            self.stdout.write(f"\n  {name}")
            self.stdout.write(f"  {'~' * len(name)}")
            self.stdout.write(f"  Documents: {count}")

            indexes = list(coll.list_indexes())
            idx_names = [
                ix["name"] for ix in indexes if ix["name"] != "_id_"
            ]
            if idx_names:
                self.stdout.write(f"  Indexes:   {', '.join(idx_names)}")

            if show_full or target_collection:
                limit = 100 if target_collection else 2
                docs = list(coll.find().sort("_id", -1).limit(limit))
                if docs:
                    self.stdout.write(f"  {'- ' * 30}")
                    for i, doc in enumerate(docs):
                        doc_clean = _serialize(doc)
                        pretty = json.dumps(doc_clean, indent=4, default=str)
                        label = f"  Document {i + 1}:"
                        self.stdout.write(label)
                        for line in pretty.split("\n"):
                            self.stdout.write(f"    {line}")
                else:
                    self.stdout.write("  (empty)")

        self.stdout.write("\n" + "=" * 70)
        self.stdout.write(
            f"  Total: {len(collections)} collections, {total_docs} documents"
        )
        self.stdout.write("=" * 70 + "\n")


def _serialize(doc):
    """Convert MongoDB document to JSON-safe dict."""
    result = {}
    for key, value in doc.items():
        if key == "_id":
            result["_id"] = str(value)
        elif isinstance(value, list):
            result[key] = [_serialize(v) if isinstance(v, dict) else v for v in value]
        elif isinstance(value, dict):
            result[key] = _serialize(value)
        else:
            result[key] = value
    return result
