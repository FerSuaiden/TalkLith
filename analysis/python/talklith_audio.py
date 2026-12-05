#!/usr/bin/env python3
"""Talklith audio feature extractor (called by the worker as a subprocess).

Input: a 16 kHz mono WAV produced by ffmpeg. Output (stdout): one JSON object with
  words     verbatim words with timestamps; filled pauses ("um", "uh") are kept and flagged
  speech    voice-activity segments (Silero VAD, bundled with faster-whisper; no torch)
  pitch     F0 variation in semitones relative to the speaker's own median (Praat), overall and per window

Validation of each choice is documented in research/REPORT.md:
  - default Whisper drops most fillers; a filler-rich prompt + hotwords on every window keeps ~86-99% of them
  - conditioning on previous text can trigger repetition loops; a loop filter removes "uh uh uh" bursts
  - VAD pauses are robust to gain and noise, unlike a fixed -35 dB energy threshold
  - semitone pitch variation is invariant to gain/noise/codec and stable within a speaker (ICC 0.92);
    a 75 Hz floor keeps 50/60 Hz mains hum from causing octave jumps
"""
import argparse
import json
import os
import re
import sys
import time

FILLER_PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking."
HOTWORDS = "Um, uh, umm, uhh, hmm."
FILLER_RE = re.compile(r"^(u+h+m*|u+m+|e+r+m+|e+r+|a+h+|h+m+)$", re.IGNORECASE)
WINDOW_S = 15.0
PITCH_FLOOR = 75.0


def is_filler(word):
    return bool(FILLER_RE.match(re.sub(r"[^\w]", "", word)))


def loop_filter(words):
    """Drop Whisper repetition loops: 4+ consecutive filler tokens starting less than 0.25 s apart.
    Real filled pauses take at least a few hundred milliseconds each, so natural "um, um, um" survives."""
    out, i = [], 0
    while i < len(words):
        if not words[i]["filler"]:
            out.append(words[i])
            i += 1
            continue
        j = i + 1
        while j < len(words) and words[j]["filler"] and words[j]["t0"] - words[j - 1]["t0"] < 0.25:
            j += 1
        if j - i < 4:
            out += words[i:j]
        i = j
    return out


_MODELS = {}


def load_model(model_name, threads):
    """Loading Whisper takes ~15 s; in --serve mode it happens once per worker process."""
    key = (model_name, threads)
    if key not in _MODELS:
        from faster_whisper import WhisperModel

        _MODELS[key] = WhisperModel(
            model_name,
            device="cpu",
            compute_type="int8",
            cpu_threads=threads,
            download_root=os.environ.get("TALKLITH_MODEL_DIR") or None,
        )
    return _MODELS[key]


def transcribe(path, model_name, threads):
    model = load_model(model_name, threads)
    segments, _ = model.transcribe(
        path,
        language="en",
        word_timestamps=True,
        initial_prompt=FILLER_PROMPT,
        hotwords=HOTWORDS,
        condition_on_previous_text=False,
        vad_filter=False,
    )
    words = []
    for seg in segments:
        for w in seg.words or []:
            text = w.word.strip()
            if not text:
                continue
            words.append({"w": text, "t0": round(w.start, 2), "t1": round(w.end, 2), "p": round(w.probability, 3), "filler": is_filler(text)})
    return loop_filter(words)


def speech_segments(audio):
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    opts = VadOptions(threshold=0.5, min_speech_duration_ms=250, min_silence_duration_ms=250, speech_pad_ms=30)
    return [[round(s["start"] / 16000, 2), round(s["end"] / 16000, 2)] for s in get_speech_timestamps(audio, opts)]


def pitch_features(path, duration):
    import numpy as np
    import parselmouth

    snd = parselmouth.Sound(path)
    # A 75 Hz floor matters: with a lower floor, mains hum (50/60 Hz) and creaky voice make the tracker jump an octave
    # between ~60 Hz and the real voice, inflating variation 2-3x on real laptop recordings (research/REPORT.md).
    first = snd.to_pitch(time_step=0.01, pitch_floor=PITCH_FLOOR, pitch_ceiling=600).selected_array["frequency"]
    voiced = first[first > 0]
    if len(voiced) < 50:
        return None
    q1, q3 = np.percentile(voiced, [25, 75])
    p = snd.to_pitch(time_step=0.01, pitch_floor=max(PITCH_FLOOR, 0.75 * q1), pitch_ceiling=min(700, 1.5 * q3))
    f0 = p.selected_array["frequency"]
    t = np.array(p.xs())
    med = float(np.median(f0[f0 > 0]))
    st = np.where(f0 > 0, 12 * np.log2(np.maximum(f0, 1e-6) / med), np.nan)
    ok = ~np.isnan(st)
    windows = []
    start = 0.0
    while start < duration - 8:
        end = min(duration, start + WINDOW_S)
        m = (t >= start) & (t < end) & ok
        windows.append({"t0": round(start, 2), "t1": round(end, 2), "sd": round(float(np.std(st[m])), 2) if m.sum() >= 50 else None})
        start += WINDOW_S
    return {
        "median_hz": round(med, 1),
        "sd_st": round(float(np.std(st[ok])), 2),
        "range_st": round(float(np.percentile(st[ok], 90) - np.percentile(st[ok], 10)), 2),
        "voiced_s": round(float(ok.sum()) * 0.01, 2),
        "windows": windows,
    }


def analyze(path, model_name, threads):
    from faster_whisper.audio import decode_audio

    started = time.time()
    audio = decode_audio(path, sampling_rate=16000)
    duration = round(len(audio) / 16000, 2)
    speech = speech_segments(audio)
    t_vad = time.time()
    words = transcribe(path, model_name, threads)
    t_asr = time.time()
    pitch = pitch_features(path, duration)
    out = {
        "version": 1,
        "duration": duration,
        "words": words,
        "speech": speech,
        "pitch": pitch,
        "timing": {"vad_s": round(t_vad - started, 1), "asr_s": round(t_asr - t_vad, 1), "pitch_s": round(time.time() - t_asr, 1)},
        "engine": {"asr": f"faster-whisper {model_name} int8, filler prompt + hotwords", "vad": "silero v6 (faster-whisper)", "pitch": "praat (parselmouth)"},
    }
    return out


def serve(model_name, threads):
    """Line protocol for the worker: one JSON request per stdin line, one JSON response per stdout line.
    Request {"id": "...", "input": "/path.wav"} -> {"id": "...", "ok": true, "result": {...}} or {"id", "ok": false, "error"}."""
    load_model(model_name, threads)
    print(json.dumps({"ready": True}), flush=True)
    for line in sys.stdin:
        if not line.strip():
            continue
        req = {}
        try:
            req = json.loads(line)
            res = {"id": req.get("id"), "ok": True, "result": analyze(req["input"], model_name, threads)}
        except Exception as e:  # noqa: BLE001
            res = {"id": req.get("id"), "ok": False, "error": type(e).__name__ + ": " + str(e)[:400]}
        print(json.dumps(res, separators=(",", ":")), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input", nargs="?")
    ap.add_argument("--serve", action="store_true", help="keep the model loaded and read requests from stdin")
    ap.add_argument("--model", default=os.environ.get("WHISPER_MODEL", "large-v3-turbo"))
    ap.add_argument("--threads", type=int, default=int(os.environ.get("WHISPER_THREADS", "0") or 0) or max(1, (os.cpu_count() or 2)))
    args = ap.parse_args()
    if args.serve:
        return serve(args.model, args.threads)
    if not args.input:
        ap.error("input is required unless --serve is used")
    json.dump(analyze(args.input, args.model, args.threads), sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"error": type(e).__name__, "message": str(e)[:500]}), file=sys.stderr)
        sys.exit(1)
