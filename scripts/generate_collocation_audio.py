#!/usr/bin/env python3
"""
Generate US / UK / JA Microsoft Neural TTS audio for all 120 collocations
(collocation phrase + example sentence with WordBoundary millisecond timings + Japanese cue)
and bundle them into compact binary packs: audio/us.pack, audio/uk.pack, audio/ja.pack + audio/manifest.json.
"""
import asyncio
import json
from pathlib import Path
import edge_tts

BASE_DIR = Path(__file__).resolve().parent.parent
EXPORT_JSON = BASE_DIR / "scripts" / "collocations_export.json"
AUDIO_DIR = BASE_DIR / "audio"
MANIFEST_PATH = AUDIO_DIR / "manifest.json"
TMP_DIR = BASE_DIR / "scripts" / "_tmp_mp3"

VOICES = {
    "us": ("en-US-AvaMultilingualNeural", "en-US-AndrewMultilingualNeural"),
    "uk": ("en-GB-SoniaNeural", "en-GB-RyanNeural"),
    "ja": ("ja-JP-NanamiNeural",),
}

FALLBACKS = {
    "en-US": "en-US-JennyNeural",
    "en-GB": "en-GB-LibbyNeural",
    "ja-JP": "ja-JP-KeitaNeural",
}


async def synth(sem: asyncio.Semaphore, text: str, voice: str, with_timings: bool):
    fb = FALLBACKS.get(voice[:5], "en-US-JennyNeural")
    clean_text = text.replace("—", ", ").replace(" / ", " or ")
    last_err = None
    for attempt in range(5):
        v = voice if attempt < 3 else fb
        try:
            async with sem:
                boundary = "WordBoundary" if with_timings else "SentenceBoundary"
                comm = edge_tts.Communicate(text=clean_text, voice=v, boundary=boundary)
                buf = bytearray()
                words = []
                async for msg in comm.stream():
                    t = msg.get("type")
                    if t == "audio":
                        buf.extend(msg["data"])
                    elif t == "WordBoundary" and with_timings:
                        words.append([int(msg["offset"] // 10000), msg.get("text", "")])
                if len(buf) < 150:
                    raise RuntimeError("Empty audio buffer")
                return bytes(buf), words
        except Exception as e:
            last_err = e
            await asyncio.sleep(1.0 * (attempt + 1))
    raise RuntimeError(f"Failed ({voice}) for '{text[:30]}': {last_err}")


async def cached_synth(sem: asyncio.Semaphore, cache_stem: str, text: str, voice: str, with_timings: bool):
    mp3_path = TMP_DIR / f"{cache_stem}.mp3"
    json_path = TMP_DIR / f"{cache_stem}.json"
    if mp3_path.exists() and mp3_path.stat().st_size > 150 and (not with_timings or json_path.exists()):
        data = mp3_path.read_bytes()
        words = json.loads(json_path.read_text(encoding="utf-8")) if with_timings else []
        return data, words

    data, words = await synth(sem, text, voice, with_timings)
    mp3_path.write_bytes(data)
    if with_timings:
        json_path.write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
    return data, words


async def process_item(sem: asyncio.Semaphore, idx: int, item: dict):
    cid = int(item["id"])
    pad = f"{cid:03d}"
    us_voice = VOICES["us"][idx % 2]
    uk_voice = VOICES["uk"][idx % 2]
    ja_voice = VOICES["ja"][0]

    us_col, us_col_w = await cached_synth(sem, f"us_{pad}_col", item["collocation"], us_voice, True)
    us_sent, us_sent_w = await cached_synth(sem, f"us_{pad}_sent", item["sentence"], us_voice, True)
    uk_col, uk_col_w = await cached_synth(sem, f"uk_{pad}_col", item["collocation"], uk_voice, True)
    uk_sent, uk_sent_w = await cached_synth(sem, f"uk_{pad}_sent", item["sentence"], uk_voice, True)
    ja_cue, _ = await cached_synth(sem, f"ja_{pad}", item["ja"], ja_voice, False)

    return cid, {
        "us_col": (us_col, us_col_w),
        "us_sent": (us_sent, us_sent_w),
        "uk_col": (uk_col, uk_col_w),
        "uk_sent": (uk_sent, uk_sent_w),
        "ja": (ja_cue, []),
    }


async def main():
    items = json.loads(EXPORT_JSON.read_text(encoding="utf-8"))
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    sem = asyncio.Semaphore(5)
    print(f"Synthesizing 600 neural clips across {len(items)} collocations...", flush=True)
    tasks = [process_item(sem, i, it) for i, it in enumerate(items)]
    results = {}
    done = 0
    for coro in asyncio.as_completed(tasks):
        cid, payload = await coro
        results[cid] = payload
        done += 1
        if done % 20 == 0 or done == len(items):
            print(f"Progress: {done}/{len(items)} items ({done * 5} clips)", flush=True)

    packs = {"us": bytearray(), "uk": bytearray(), "ja": bytearray()}
    clips = {}
    timings = {}

    def add_clip(group: str, key: str, audio_bytes: bytes, word_timings: list):
        offset = len(packs[group])
        packs[group].extend(audio_bytes)
        clips[key] = [group, offset, len(audio_bytes)]
        if word_timings:
            timings[key] = word_timings

    for it in sorted(items, key=lambda x: int(x["id"])):
        cid = int(it["id"])
        pad = f"{cid:03d}"
        r = results[cid]
        add_clip("us", f"us/{pad}_col", *r["us_col"])
        add_clip("us", f"us/{pad}_sent", *r["us_sent"])
        add_clip("uk", f"uk/{pad}_col", *r["uk_col"])
        add_clip("uk", f"uk/{pad}_sent", *r["uk_sent"])
        add_clip("ja", f"ja/{pad}", *r["ja"])

    for group, buf in packs.items():
        out_file = AUDIO_DIR / f"{group}.pack"
        out_file.write_bytes(bytes(buf))
        print(f"Wrote {out_file.name}: {len(buf) / (1024 * 1024):.2f} MB", flush=True)

    manifest = {
        "version": 1,
        "packed": True,
        "voices": {
            "us": list(VOICES["us"]),
            "uk": list(VOICES["uk"]),
            "ja": list(VOICES["ja"]),
        },
        "clips": clips,
        "timings": timings,
    }
    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    for p in TMP_DIR.glob("*"):
        p.unlink()
    TMP_DIR.rmdir()
    if EXPORT_JSON.exists():
        EXPORT_JSON.unlink()

    print(f"ALL DONE! Total packed clips: {len(clips)}, timing entries: {len(timings)}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
