"""User validation 3: delivery metrics on parts 2-8 (part 2 natural, 3 monotone, 4 rushed, 5 fillers+pauses).
The spoken 'Part N' label is cut off before measuring."""
import numpy as np
import soundfile as sf

from common import DATA, RESULTS, is_filler_word, load_json, save_json
from delivery_metrics import delivery, vad_segments

tr = load_json(RESULTS / "user_transcripts.json")
out = {}
for p in [f"part{i}" for i in range(2, 9)]:
    d = tr[p]
    words = d["words"]
    # drop "Part N" label (first two tokens)
    start = words[2]["t0"] - 0.2 if words[0]["w"].lower().startswith("part") else 0
    words = [w for w in words if w["t0"] >= start]
    y, sr = sf.read(d["wav"])
    seg = y[int(start * sr):]
    clip = DATA / "user_videos" / f"{p}_body.wav"
    sf.write(clip, seg, sr)
    lexical = [w for w in words if not is_filler_word(w["w"])]
    fillers = [w for w in words if is_filler_word(w["w"])]
    m = delivery(clip, n_words=len(lexical))
    # hesitation pauses (VAD pause >= 0.5 s after a word without punctuation)
    segs, _ = vad_segments(clip)
    hes = []
    for a, b in zip(segs, segs[1:]):
        if b[0] - a[1] < 0.5:
            continue
        before = [w for w in words if w["t1"] - start <= a[1] + 0.3]
        prev = before[-1]["w"] if before else ""
        hes.append({"at_s": round(a[1], 1), "dur": round(b[0] - a[1], 2), "after": prev, "mid_sentence": bool(prev) and prev[-1:] not in ".,;:?!"})
    out[p] = {**{k: (round(v, 2) if isinstance(v, float) else v) for k, v in m.items()},
              "fillers": len(fillers), "filler_tokens": [f["w"] for f in fillers], "pauses": hes}
    print(p, {k: out[p][k] for k in ["duration_s", "wpm_total", "wpm_articulation", "f0_sd_st", "f0_range_st", "vad_pauses_ge0.5s", "ffmpeg_lowenergy_total_s", "fillers"]})
save_json(RESULTS / "user_delivery.json", out)
print("part5 pauses:", out["part5"]["pauses"])
print("part5 fillers:", out["part5"]["filler_tokens"])
