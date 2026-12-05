"""Exp 6: split-half reliability. Is ~25 s of speech enough to measure a person's pitch variation, pace and pausing
consistently? Each LibriSpeech clip (orig) is split in two halves; we compare halves across the 12 speakers."""
import numpy as np
import soundfile as sf

from common import CLIPS, RESULTS, load_json, save_json
from delivery_metrics import delivery

clips = load_json(RESULTS / "exp2_clips.json")
rows = []
for c in clips:
    y, sr = sf.read(c["variants"]["orig"])
    words = c["text"].split()
    half = len(y) // 2
    # approximate word split by duration share (words are evenly spread in read speech)
    parts = [(y[:half], len(words) // 2), (y[half:], len(words) - len(words) // 2)]
    vals = []
    for i, (seg, n) in enumerate(parts):
        p = CLIPS / "exp2" / f"ls{c['speaker']}_half{i}.wav"
        sf.write(p, seg, sr)
        vals.append(delivery(p, n_words=n))
    rows.append({"speaker": c["speaker"], "h0": vals[0], "h1": vals[1]})


def icc_1(a, b):
    """ICC(1,1) one-way random effects for two measurements per subject."""
    x = np.vstack([a, b]).T
    n, k = x.shape
    grand = x.mean()
    msb = k * ((x.mean(axis=1) - grand) ** 2).sum() / (n - 1)
    msw = ((x - x.mean(axis=1, keepdims=True)) ** 2).sum() / (n * (k - 1))
    return (msb - msw) / (msb + (k - 1) * msw)


summary = {}
for m in ["f0_sd_st", "f0_range_st", "wpm_total", "wpm_articulation", "vad_pause_total_s", "vad_pauses_ge0.5s"]:
    a = np.array([r["h0"][m] for r in rows], dtype=float)
    b = np.array([r["h1"][m] for r in rows], dtype=float)
    summary[m] = {"icc": round(float(icc_1(a, b)), 2), "pearson": round(float(np.corrcoef(a, b)[0, 1]), 2),
                  "mean_abs_diff": round(float(np.abs(a - b).mean()), 2), "between_speaker_sd": round(float(np.concatenate([a, b]).std()), 2)}
save_json(RESULTS / "exp6_reliability.json", {"summary": summary, "rows": rows})
for k, v in summary.items():
    print(k, v)
