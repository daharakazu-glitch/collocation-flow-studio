#!/usr/bin/env python3
"""
Locate all generated col_001..col_120 realistic scene photos in the artifact directory,
resize & optimize each to 640px-wide 16:9 JPEG via macOS `sips`, and pack all 120 photos
into `images/photos.pack` + `images/manifest.json` (~4.5 MB total, only 2 repo files!).
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path("/Users/kazuyukiharada/.gemini/antigravity/brain/d27a63c8-c054-413e-b86d-22a4032e3171")
IMAGES_DIR = BASE_DIR / "images"
TMP_DIR = BASE_DIR / "scripts" / "_tmp_photos"


def find_source_photos(max_id: int = 120):
    found = {}
    missing = []
    for cid in range(1, max_id + 1):
        pad = f"{cid:03d}"
        candidates = list(ARTIFACT_DIR.glob(f"col_{pad}_*.jpg")) + list(
            ARTIFACT_DIR.glob(f"col_{pad}_*.jpeg")
        ) + list(ARTIFACT_DIR.glob(f"col_{pad}_*.png"))
        # Also allow exact col_001.jpg if present
        for ext in ("jpg", "jpeg", "png"):
            exact = ARTIFACT_DIR / f"col_{pad}.{ext}"
            if exact.exists():
                candidates.append(exact)
        if not candidates:
            missing.append(cid)
        else:
            newest = max(candidates, key=lambda p: p.stat().st_mtime)
            found[cid] = newest
    return found, missing


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--max-id", type=int, default=120)
    parser.add_argument("--check-only", action="store_true")
    parser.add_argument("--allow-partial", action="store_true")
    parser.add_argument("--quality", type=int, default=68)
    parser.add_argument("--max-dim", type=int, default=640)
    args = parser.parse_args()

    found, missing = find_source_photos(args.max_id)
    print(f"Found {len(found)}/{args.max_id} photos.")
    if missing:
        print(f"Missing IDs ({len(missing)}): {missing}")
    if args.check_only:
        sys.exit(0 if not missing else 2)

    if missing and not args.allow_partial:
        print("Cannot pack until all 120 photos are generated (or pass --allow-partial).", file=sys.stderr)
        sys.exit(1)

    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    pack_bytes = bytearray()
    photos_index = {}

    for cid in sorted(found.keys()):
        pad = f"{cid:03d}"
        src = found[cid]
        out_jpg = TMP_DIR / f"col_{pad}.jpg"
        subprocess.run(
            [
                "/usr/bin/sips",
                "-Z",
                str(args.max_dim),
                "-s",
                "format",
                "jpeg",
                "-s",
                "formatOptions",
                str(args.quality),
                str(src),
                "--out",
                str(out_jpg),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        data = out_jpg.read_bytes()
        offset = len(pack_bytes)
        pack_bytes.extend(data)
        photos_index[pad] = [offset, len(data)]

    pack_path = IMAGES_DIR / "photos.pack"
    pack_path.write_bytes(bytes(pack_bytes))

    manifest = {
        "version": 1,
        "packed": True,
        "mime": "image/jpeg",
        "count": len(photos_index),
        "photos": photos_index,
    }
    manifest_path = IMAGES_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    for p in TMP_DIR.glob("*"):
        p.unlink()
    TMP_DIR.rmdir()

    mb = len(pack_bytes) / (1024 * 1024)
    avg_kb = (len(pack_bytes) / len(photos_index)) / 1024
    print(f"SUCCESS! Packed {len(photos_index)} photos -> {pack_path.name} ({mb:.2f} MB, avg {avg_kb:.1f} KB/photo)")


if __name__ == "__main__":
    main()
