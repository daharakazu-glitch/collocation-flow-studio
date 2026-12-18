#!/usr/bin/env python3
"""
Locate all generated col_001..col_120 realistic scene photos across artifact directories,
preserve any already-packed photos from `images/photos.pack` + `images/manifest.json`,
resize & optimize newly added photos to 640px-wide 16:9 JPEG via macOS `sips`, and pack
them into `images/photos.pack` + `images/manifest.json` (only 2 repo files!).
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_ARTIFACT_DIRS = [
    Path("/Users/kazuyukiharada/.gemini/antigravity/brain/d27a63c8-c054-413e-b86d-22a4032e3171"),
    Path("/Users/kazuyukiharada/.gemini/antigravity/brain/21655d1f-cd4f-483c-8759-deaa3ffdf189"),
    Path("/Users/kazuyukiharada/.gemini/antigravity/brain/aa3d1e31-b143-467b-bbf4-af9a870539d6"),
]
IMAGES_DIR = BASE_DIR / "images"
TMP_DIR = BASE_DIR / "scripts" / "_tmp_photos"


def load_existing_pack():
    """Return {int_id: bytes} for photos already stored inside images/photos.pack."""
    manifest_path = IMAGES_DIR / "manifest.json"
    pack_path = IMAGES_DIR / "photos.pack"
    if not manifest_path.exists() or not pack_path.exists():
        return {}
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        pack_bytes = pack_path.read_bytes()
        existing = {}
        for pad, bounds in (manifest.get("photos") or {}).items():
            offset, length = bounds
            if 0 <= offset and length > 0 and offset + length <= len(pack_bytes):
                existing[int(pad)] = pack_bytes[offset : offset + length]
        return existing
    except Exception:
        return {}


def find_source_photos(max_id: int = 120, extra_dirs=None, include_existing_pack: bool = True):
    search_dirs = list(DEFAULT_ARTIFACT_DIRS)
    if extra_dirs:
        search_dirs.extend(Path(d) for d in extra_dirs)

    accessible_dirs = []
    for d in search_dirs:
        try:
            if d.is_dir():
                accessible_dirs.append(d)
        except PermissionError:
            continue

    existing_pack = load_existing_pack() if include_existing_pack else {}
    found_files = {}
    found_any = {}
    missing = []

    for cid in range(1, max_id + 1):
        pad = f"{cid:03d}"
        candidates = []
        for d in accessible_dirs:
            try:
                candidates.extend(d.glob(f"col_{pad}_*.jpg"))
                candidates.extend(d.glob(f"col_{pad}_*.jpeg"))
                candidates.extend(d.glob(f"col_{pad}_*.png"))
                for ext in ("jpg", "jpeg", "png"):
                    exact = d / f"col_{pad}.{ext}"
                    if exact.exists():
                        candidates.append(exact)
            except PermissionError:
                continue

        if candidates:
            newest = max(candidates, key=lambda p: p.stat().st_mtime)
            found_files[cid] = newest
            found_any[cid] = newest
        elif cid in existing_pack:
            found_any[cid] = existing_pack[cid]
        else:
            missing.append(cid)

    return found_any, missing


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--max-id", type=int, default=120)
    parser.add_argument("--check-only", action="store_true")
    parser.add_argument("--allow-partial", action="store_true")
    parser.add_argument("--quality", type=int, default=68)
    parser.add_argument("--max-dim", type=int, default=640)
    parser.add_argument("--source-dir", action="append", default=[])
    args = parser.parse_args()

    found, missing = find_source_photos(args.max_id, extra_dirs=args.source_dir, include_existing_pack=True)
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
    new_count = 0
    preserved_count = 0

    for cid in sorted(found.keys()):
        pad = f"{cid:03d}"
        item = found[cid]
        if isinstance(item, (bytes, bytearray)):
            data = bytes(item)
            preserved_count += 1
        else:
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
                    str(item),
                    "--out",
                    str(out_jpg),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            data = out_jpg.read_bytes()
            new_count += 1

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
    print(
        f"SUCCESS! Packed {len(photos_index)} photos ({preserved_count} preserved + {new_count} newly encoded) "
        f"-> {pack_path.name} ({mb:.2f} MB, avg {avg_kb:.1f} KB/photo)"
    )


if __name__ == "__main__":
    main()
