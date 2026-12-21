#!/usr/bin/env python3
"""
Convert Whisper output (<yt_id>.whisper.json) into compact site transcripts.

Output: public/transcripts/<yt_id>.json
  {"yt_id", "title", "language", "disclaimer", "segments": [{"t": <sec, 1 decimal>, "text": "..."}]}

Cleaning:
- Drops runs of 3+ identical consecutive segments (Whisper hallucination loops).
- Drops short phrases repeated 10+ times in one lecture (e.g. 'Thank you.').
- Drops empty segments.
Usage: python3 scripts/build_transcripts.py <whisper_json_dir> [yt_id ...]
"""
import json
import os
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(REPO, "public", "transcripts")
LECTURES = os.path.join(REPO, "data", "lectures.json")
DISCLAIMER = "Auto-generated transcript; may contain errors. Use the audio as the reference."
MIN_RUN = 3
# Short phrases Whisper repeats in silence/kirtan. Dropped when they recur often in one lecture.
STOCK_MAX_LEN = 30
STOCK_MIN_COUNT = 10


def clean(segments):
    counts = {}
    for seg in segments:
        key = seg["text"].strip().lower()
        counts[key] = counts.get(key, 0) + 1
    segments = [
        seg for seg in segments
        if not (len(seg["text"].strip()) <= STOCK_MAX_LEN and counts[seg["text"].strip().lower()] >= STOCK_MIN_COUNT)
    ]
    out, i = [], 0
    while i < len(segments):
        text = segments[i]["text"].strip()
        j = i
        while j < len(segments) and segments[j]["text"].strip() == text:
            j += 1
        run = j - i
        if text and run < MIN_RUN:
            out.extend({"t": round(segments[k]["start"], 1), "text": text} for k in range(i, j))
        i = j
    return out


def main():
    src_dir = sys.argv[1]
    wanted = set(sys.argv[2:])
    titles = {x["yt_id"]: x for x in json.load(open(LECTURES))}
    os.makedirs(OUT_DIR, exist_ok=True)
    for name in sorted(os.listdir(src_dir)):
        if not name.endswith(".whisper.json"):
            continue
        yt_id = name[: -len(".whisper.json")]
        if wanted and yt_id not in wanted:
            continue
        raw = json.load(open(os.path.join(src_dir, name)))
        segs = clean(raw["segments"])
        meta = titles.get(yt_id, {})
        doc = {
            "yt_id": yt_id,
            "title": meta.get("title", yt_id),
            "language": raw.get("language", ""),
            "disclaimer": DISCLAIMER,
            "segments": segs,
        }
        with open(os.path.join(OUT_DIR, f"{yt_id}.json"), "w", encoding="utf-8") as f:
            json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
        print(f"{yt_id}: {len(raw['segments'])} -> {len(segs)} segments")


if __name__ == "__main__":
    main()
