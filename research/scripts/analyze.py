"""Prototype of the proposed Talklith analysis (one recording -> one report JSON).

Usage: python analyze.py <audio-or-video> "<interview question>" [--no-content]

Pipeline (each step validated in REPORT.md):
  1. ffmpeg -> 16 kHz mono wav
  2. Whisper large-v3-turbo with a filler-preserving prompt -> words + timestamps (Exp 1)
  3. Silero VAD -> speech segments and pauses (Exp 2; replaces ffmpeg silencedetect)
  4. Praat F0 in semitones relative to the speaker -> pitch variation overall and per window (Exp 2, Exp 6)
  5. Hesitation pauses = VAD pause >= 0.5 s after a word without punctuation (Exp 4)
  6. Interview checklist via Gemini (Exp 5) + unsupported-claim guard on the rewrite (Exp 5b)
  7. Moments: up to 3 timestamped, measured events; one focus for the next attempt
"""
import json
import re
import sys
import tempfile
from pathlib import Path

import numpy as np
import parselmouth

sys.path.insert(0, str(Path(__file__).parent))
from common import FILLER_RE, ffmpeg  # noqa: E402
from delivery_metrics import vad_segments  # noqa: E402
from pause_rule import is_hesitation  # noqa: E402

FILLER_PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking."
WIN = 15.0  # seconds per window for "where in the answer" observations


def transcribe(wav):
    from faster_whisper import WhisperModel

    from common import loop_filter

    m = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=8)
    # Exp 1c: hotwords on every 30 s window + no conditioning avoids carrying a loop forward
    segs, _ = m.transcribe(wav, language="en", word_timestamps=True, initial_prompt=FILLER_PROMPT,
                           hotwords="Um, uh, umm, uhh, hmm.", condition_on_previous_text=False)
    words = [{"w": x.word.strip(), "t0": round(x.start, 2), "t1": round(x.end, 2)} for s in segs for x in s.words]
    return loop_filter(words)


def is_filler(w):
    return bool(FILLER_RE.fullmatch(re.sub(r"[^\w]", "", w).lower() or "-"))


def pitch_track(wav):
    snd = parselmouth.Sound(wav)
    p = snd.to_pitch(time_step=0.01, pitch_floor=60, pitch_ceiling=500)
    f = p.selected_array["frequency"]
    v = f[f > 0]
    q1, q3 = np.percentile(v, [25, 75])
    p = snd.to_pitch(time_step=0.01, pitch_floor=max(50, 0.75 * q1), pitch_ceiling=min(700, 1.5 * q3))
    f = p.selected_array["frequency"]
    t = p.xs()
    med = np.median(f[f > 0])
    st = np.where(f > 0, 12 * np.log2(np.maximum(f, 1) / med), np.nan)
    return t, st


def fmt(t):
    return f"{int(t // 60)}:{int(t % 60):02d}"


def analyze(path, question, content=True):
    tmp = Path(tempfile.mkdtemp())
    wav = str(tmp / "a.wav")
    ffmpeg("-i", str(path), "-ac", "1", "-ar", "16000", wav)
    words = transcribe(wav)
    segs, dur = vad_segments(wav)
    speech = sum(b - a for a, b in segs)
    lexical = [w for w in words if not is_filler(w["w"])]
    fillers = [w for w in words if is_filler(w["w"])]
    t, st = pitch_track(wav)

    # pauses + hesitation pauses
    pauses = []
    for a, b in zip(segs, segs[1:]):
        g0, g1 = a[1], b[0]
        if g1 - g0 < 0.5:
            continue
        idx = [i for i, w in enumerate(words) if w["t1"] <= g0 + 0.3]
        prev = words[idx[-1]]["w"] if idx else ""
        nxt = words[idx[-1] + 1]["w"] if idx and idx[-1] + 1 < len(words) else ""
        # rule v2 (user validation): a pause before a clause starter ("and", "where", "that"...) is natural
        pauses.append({"t": round(g0, 2), "dur": round(g1 - g0, 2), "hesitation": is_hesitation(prev, nxt), "after_word": prev, "before_word": nxt})
    first_word = words[0]["t0"] if words else None

    # windows: pace and pitch variation over time
    windows = []
    for w0 in np.arange(0, dur, WIN):
        w1 = min(dur, w0 + WIN)
        if w1 - w0 < 8:
            break
        n = sum(1 for w in lexical if w0 <= w["t0"] < w1)
        sp = sum(max(0, min(b, w1) - max(a, w0)) for a, b in segs)
        m = (t >= w0) & (t < w1)
        sd = float(np.nanstd(st[m])) if np.sum(~np.isnan(st[m])) > 50 else None
        windows.append({"from": fmt(w0), "to": fmt(w1), "t0": float(w0), "wpm_speaking": round(n / sp * 60) if sp > 3 else None, "pitch_sd_st": round(sd, 2) if sd else None})
    overall_sd = float(np.nanstd(st))
    delivery = {
        "duration_s": round(dur, 1),
        "time_to_first_word_s": first_word,
        "words": len(lexical),
        "wpm_total": round(len(lexical) / dur * 60),
        "wpm_speaking": round(len(lexical) / speech * 60) if speech else None,
        "fillers": len(fillers),
        "fillers_per_min": round(len(fillers) / dur * 60, 1),
        "filler_times": [fmt(f["t0"]) for f in fillers],
        "pitch_sd_st": round(overall_sd, 2),
        "pitch_range_p10_p90_st": round(float(np.nanpercentile(st, 90) - np.nanpercentile(st, 10)), 2),
        "pauses_ge_0_5s": len(pauses),
        "hesitation_pauses": [p for p in pauses if p["hesitation"]],
        "windows": windows,
        "method": "Whisper large-v3-turbo (filler prompt) word timestamps; Silero VAD; Praat F0 in semitones re: speaker median. "
                  "Values are relative to this speaker; there is no universal target.",
    }

    # measured moments (candidates), ranked by simple severity rules
    moments = []
    # densest filler stretch: 10 s sliding window, report non-overlapping windows with >= 4 fillers
    starts = sorted(f["t0"] for f in fillers)
    taken = -1e9
    dense = sorted(((sum(1 for x in starts if s <= x < s + 10), s) for s in starts), reverse=True)
    for n, s in dense:
        if n >= 4 and abs(s - taken) >= 10:
            moments.append({"t": s, "type": "filler_cluster", "detail": f"{n} fillers in 10 s", "severity": n})
            taken = s
    for p in delivery["hesitation_pauses"]:
        moments.append({"t": p["t"], "type": "hesitation_pause", "detail": f"{p['dur']:.1f} s pause after '{p['after_word']}'", "severity": 2 + p["dur"]})
    sds = [w["pitch_sd_st"] for w in windows if w["pitch_sd_st"]]
    if len(sds) >= 3:
        for w in windows:
            if w["pitch_sd_st"] and w["pitch_sd_st"] < 0.6 * np.median(sds):
                moments.append({"t": w["t0"], "type": "flat_intonation", "detail": f"pitch variation {w['pitch_sd_st']} st vs your median {np.median(sds):.1f}", "severity": 3})
    rates = [w["wpm_speaking"] for w in windows if w["wpm_speaking"]]
    if len(rates) >= 3:
        for w in windows:
            if w["wpm_speaking"] and w["wpm_speaking"] > 1.2 * np.median(rates):
                moments.append({"t": w["t0"], "type": "rushing", "detail": f"{w['wpm_speaking']} wpm vs your median {np.median(rates):.0f}", "severity": 2.5})
    moments.sort(key=lambda m: -m["severity"])
    for m in moments:
        m["at"] = fmt(m["t"])
    report = {"question": question, "transcript": " ".join(w["w"] for w in words), "delivery": delivery, "moments": moments[:3]}

    return report


def content_feedback(question, transcript, model="gemini-3.5-flash-lite"):
    from google.genai import types

    from common import gemini_call
    from exp5_content import PROPOSED_SCHEMA, PROPOSED_SYSTEM
    from exp5b_claim_guard import PROMPT as GUARD, SCHEMA as GUARD_SCHEMA

    user = json.dumps({"prompt": question, "audience": "Job Interviews", "transcript": transcript})
    r, _ = gemini_call(model, [user], types.GenerateContentConfig(system_instruction=PROPOSED_SYSTEM, response_mime_type="application/json", response_json_schema=PROPOSED_SCHEMA, temperature=0))
    c = json.loads(r.text)
    valid = lambda q: bool(q) and len(q) >= 8 and q in transcript  # noqa: E731
    for x in c["checks"]:
        if x["evidence"] and not valid(x["evidence"]):
            x["evidence"] = ""  # drop unverifiable quotes
    g, _ = gemini_call(model, [GUARD + f"ORIGINAL:\n{transcript}\n\nREWRITE:\n{c['top_fix']['rewrite']}"], types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=GUARD_SCHEMA, temperature=0))
    claims = json.loads(g.text)["unsupported_claims"]
    c["top_fix"]["rewrite_kind"] = "example_structure" if claims else "your_answer_improved"
    c["top_fix"]["unsupported_claims"] = claims
    return c


if __name__ == "__main__":
    src, q = sys.argv[1], sys.argv[2]
    rep = analyze(src, q, content=False)
    if "--no-content" not in sys.argv:
        rep["content"] = content_feedback(q, rep["transcript"])
    print(json.dumps(rep, indent=2, ensure_ascii=False))
