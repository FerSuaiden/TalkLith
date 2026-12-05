"""Exp 2: compute delivery metrics for every variant and summarize sensitivity/robustness."""
import numpy as np
import pandas as pd

from common import RESULTS, load_json, save_json
from delivery_metrics import delivery

clips = load_json(RESULTS / "exp2_clips.json")
rows = load_json(RESULTS / "exp2_metrics.json", [])
done = {(r["speaker"], r["variant"]) for r in rows}
for c in clips:
    n = len(c["text"].split())
    for v, p in c["variants"].items():
        if (c["speaker"], v) in done:
            continue
        m = delivery(p, n_words=n)
        rows.append({"speaker": c["speaker"], "sex": c["sex"], "variant": v, **m})
        save_json(RESULTS / "exp2_metrics.json", rows)
    print(c["speaker"], "done", flush=True)

df = pd.DataFrame(rows)
metrics = ["f0_sd_st", "f0_range_st", "wpm_total", "wpm_articulation", "vad_pauses_ge0.5s", "vad_pause_total_s",
           "ffmpeg_lowenergy_count", "ffmpeg_lowenergy_total_s", "intensity_sd_db"]
base = df[df.variant == "orig"].set_index("speaker")
summary = {}
for v in df.variant.unique():
    if v == "orig":
        continue
    d = df[df.variant == v].set_index("speaker")
    row = {}
    for m in metrics:
        a, b = base[m].astype(float), d[m].astype(float)
        if m.startswith("vad_pauses") or m.startswith("ffmpeg_lowenergy_count"):
            row[m] = f"{a.mean():.1f} -> {b.mean():.1f}"
        else:
            rel = (b - a) / a.replace(0, np.nan)
            row[m] = f"{np.nanmean(rel) * 100:+.0f}% (min {np.nanmin(rel) * 100:+.0f}%, max {np.nanmax(rel) * 100:+.0f}%)"
    summary[v] = row
save_json(RESULTS / "exp2_summary.json", summary)
pd.set_option("display.width", 250)
print(pd.DataFrame(summary).T.to_string())
