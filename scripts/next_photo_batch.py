#!/usr/bin/env python3
"""
Inspects which col_001..col_120 photos already exist in the artifact directory,
and prints the next N missing photo entries (default 14 = 1 full 5-hour quota window)
grouped into subagent batches of 5/5/4 so the parent agent can invoke image-generator cleanly.
"""
import argparse
import json
from pathlib import Path
from pack_photos import find_source_photos

BASE_DIR = Path(__file__).resolve().parent.parent
PROMPTS_JSON = BASE_DIR / "scripts" / "photo_prompts.json"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=14)
    parser.add_argument("--group-size", type=int, default=5)
    args = parser.parse_args()

    prompts_by_id = {
        int(entry["id"]): entry
        for entry in json.loads(PROMPTS_JSON.read_text(encoding="utf-8"))
    }
    found, missing = find_source_photos(120)
    print(f"=== Photo Progress: {len(found)}/120 completed, {len(missing)} remaining ===")
    if not missing:
        print("ALL 120 PHOTOS ARE COMPLETE!")
        return

    next_ids = missing[: args.limit]
    print(f"Next batch ({len(next_ids)} IDs): {next_ids}\n")

    for g_idx in range(0, len(next_ids), args.group_size):
        chunk = next_ids[g_idx : g_idx + args.group_size]
        print(f"--- Subagent Group {g_idx // args.group_size + 1} (IDs {chunk[0]}..{chunk[-1]}) ---")
        for i, cid in enumerate(chunk, 1):
            p = prompts_by_id[cid]
            print(f"{i}. ImageName: `{p['imageName']}` — {p['prompt']}")
        print()


if __name__ == "__main__":
    main()
