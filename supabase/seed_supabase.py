"""
Upload public/data/patterns_clean.json and public/data/puzzles_clean.json into Supabase.

Usage (local or Google Colab):
  pip install supabase
  export SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
  export SUPABASE_SERVICE_KEY="YOUR_SERVICE_ROLE_KEY"   # Settings -> API -> service_role (secret)
  python supabase/seed_supabase.py
"""
import json
import os
from pathlib import Path
from supabase import create_client

SUPABASE_URL = os.environ.get("SUPABASE_URL") or input("Supabase Project URL: ").strip()
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_KEY") or input("Supabase service_role key: ").strip()

sb = create_client(SUPABASE_URL, SUPABASE_KEY)

base = Path(__file__).resolve().parent.parent / "public" / "data"
patterns = json.loads((base / "patterns_clean.json").read_text(encoding="utf-8"))
puzzles = json.loads((base / "puzzles_clean.json").read_text(encoding="utf-8"))

print(f"Uploading {len(patterns)} patterns...")
sb.table("patterns").upsert(patterns, on_conflict="cluster_id").execute()
print("Patterns uploaded.")

BATCH = 250
print(f"Uploading {len(puzzles)} puzzles in batches of {BATCH}...")
for i in range(0, len(puzzles), BATCH):
    chunk = puzzles[i : i + BATCH]
    sb.table("puzzles").upsert(chunk, on_conflict="id").execute()
    print(f"  Uploaded {min(i + BATCH, len(puzzles))}/{len(puzzles)}")

print("All done! Your Supabase database is seeded and ready.")
