"""Exp 1: select 60 s windows from PodcastFillers test episodes and cut 16 kHz mono clips."""
import random

import pandas as pd

from common import CLIPS, DATA, cut, save_json, RESULTS

random.seed(7)
WIN = 60.0
df = pd.read_csv(DATA / "PodcastFillers.csv")
df = df[df.episode_split_subset == "test"]
windows = []
for ep, g in df.groupby("podcast_filename"):
    src = DATA / "podcastfillers" / "data" / "test" / f"{ep}.mp3"
    if not src.exists():
        continue
    fill = g[g.label_consolidated_vocab.isin(["Uh", "Um"])]
    bad = g[g.label_full_vocab.isin(["Music", "Overlap"])]
    end = g.event_end_inepisode.max()
    cands = []
    for s in range(60, int(end - WIN), 15):
        e = s + WIN
        if ((bad.event_start_inepisode > s - 2) & (bad.event_start_inepisode < e + 2)).any():
            continue
        n = int(((fill.event_start_inepisode >= s) & (fill.event_end_inepisode <= e)).sum())
        cands.append((s, n))
    if not cands:
        continue
    # one high-density and one random window per episode (non-overlapping)
    hi = max(cands, key=lambda c: c[1])
    rest = [c for c in cands if abs(c[0] - hi[0]) >= WIN]
    pick = [hi] + ([random.choice(rest)] if rest else [])
    for s, n in pick:
        ev = fill[(fill.event_start_inepisode >= s) & (fill.event_end_inepisode <= s + WIN)]
        windows.append(
            {
                "id": f"pf{len(windows):02d}",
                "episode": ep,
                "start": float(s),
                "gt_count": n,
                "gt_events": [
                    {"t0": float(a - s), "t1": float(b - s), "label": l}
                    for a, b, l in zip(ev.event_start_inepisode, ev.event_end_inepisode, ev.label_consolidated_vocab)
                ],
            }
        )
for w in windows:
    out = CLIPS / f"{w['id']}.wav"
    if not out.exists():
        cut(DATA / "podcastfillers" / "data" / "test" / f"{w['episode']}.mp3", out, w["start"], WIN)
save_json(RESULTS / "exp1_windows.json", windows)
print(len(windows), "windows; total GT fillers", sum(w["gt_count"] for w in windows))
print(sorted(w["gt_count"] for w in windows))
