"""Exp 4: (a) classify pauses as sentence/clause-boundary vs mid-clause using ASR punctuation + VAD;
(b) filler false positives of the filler-prompted Whisper on fluent read speech (truth: no fillers)."""
from faster_whisper import WhisperModel

from common import FILLER_RE, RESULTS, load_json, save_json
from delivery_metrics import vad_segments

PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking."
clips = load_json(RESULTS / "exp2_clips.json")
out = load_json(RESULTS / "exp4.json", {})
model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=8)


def classify(words, segs, min_pause=0.5):
    gaps = [(a[1], b[0]) for a, b in zip(segs, segs[1:]) if b[0] - a[1] >= min_pause]
    res = []
    for g0, g1 in gaps:
        before = [w for w in words if w["t1"] <= g0 + 0.3]
        after = [w for w in words if w["t0"] >= g1 - 0.3]
        if not before or not after:
            continue
        prev = before[-1]["w"].strip()
        boundary = prev[-1:] in ".,;:?!" if prev else False
        res.append({"t": round(g0, 2), "dur": round(g1 - g0, 2), "boundary": boundary, "prev": prev, "next": after[0]["w"].strip()})
    return res


for c in clips:
    for v in ("orig", "pauses_mid"):
        key = f"{c['speaker']}|{v}"
        if key in out:
            continue
        path = c["variants"][v]
        segs_, _ = model.transcribe(path, language="en", word_timestamps=True, initial_prompt=PROMPT, condition_on_previous_text=True)
        words = [{"w": x.word, "t0": x.start, "t1": x.end} for s in segs_ for x in s.words]
        segs, _ = vad_segments(path)
        pauses = classify(words, segs)
        out[key] = {
            "n_words_asr": len(words),
            "fillers": [w["w"] for w in words if FILLER_RE.fullmatch(w["w"].strip(" ,.?!-").lower() or "-")],
            "pauses": pauses,
            "mid_clause": sum(not p["boundary"] for p in pauses),
            "boundary": sum(p["boundary"] for p in pauses),
            "text": "".join(w["w"] for w in words),
        }
        save_json(RESULTS / "exp4.json", out)
        print(key, "mid", out[key]["mid_clause"], "boundary", out[key]["boundary"], "fillers", out[key]["fillers"], flush=True)
