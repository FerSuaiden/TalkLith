"""Shared helpers for Talklith research experiments."""
import json
import os
import re
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RESULTS = ROOT / "results"
CLIPS = DATA / "clips"
CLIPS.mkdir(parents=True, exist_ok=True)
RESULTS.mkdir(parents=True, exist_ok=True)

FILLER_RE = re.compile(r"\b(u+h+m*|u+m+|e+r+m+|e+r+|a+h+)\b", re.IGNORECASE)


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def cut(src, dst, start, dur, sr=16000):
    ffmpeg("-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", str(src), "-ac", "1", "-ar", str(sr), str(dst))


def count_fillers(text):
    return len(FILLER_RE.findall(text or ""))


def save_json(path, obj):
    Path(path).write_text(json.dumps(obj, indent=2, ensure_ascii=False))


def load_json(path, default=None):
    p = Path(path)
    return json.loads(p.read_text()) if p.exists() else default


_gemini = None


def gemini():
    global _gemini
    if _gemini is None:
        from google import genai

        _gemini = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    return _gemini


def gemini_call(model, parts, config=None, retries=6):
    """Call Gemini with retry on transient 503/429. Returns (response, seconds)."""
    from google.genai import errors

    delay = 8
    for attempt in range(retries):
        t = time.time()
        try:
            r = gemini().models.generate_content(model=model, contents=parts, config=config)
            return r, time.time() - t
        except errors.APIError as e:
            code = getattr(e, "code", None)
            if code in (429, 500, 503) and attempt < retries - 1:
                time.sleep(delay)
                delay = min(delay * 2, 90)
                continue
            raise


def audio_part(path, mime=None):
    from google.genai import types

    p = Path(path)
    mime = mime or {".wav": "audio/wav", ".mp3": "audio/mp3", ".flac": "audio/flac"}[p.suffix]
    return types.Part.from_bytes(data=p.read_bytes(), mime_type=mime)


def is_filler_word(w):
    return bool(FILLER_RE.fullmatch(re.sub(r"[^\w]", "", w).lower() or "-"))


def loop_filter(words):
    """Drop runs of >=4 consecutive filler tokens packed into <1.5 s per 4 tokens (Whisper repetition-loop signature)."""
    out, i = [], 0
    while i < len(words):
        j = i
        while j < len(words) and is_filler_word(words[j]["w"]):
            j += 1
        run = words[i:j]
        if len(run) >= 4 and (run[-1]["t1"] - run[0]["t0"]) < 1.5 * len(run) / 4:
            i = j
            continue
        if run:
            out += run
            i = j
        else:
            out.append(words[i])
            i += 1
    return out
