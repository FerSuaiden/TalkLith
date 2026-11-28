"""Exp 1 analysis: filler recall (time-matched for Whisper) and per-clip count agreement for all systems."""
import numpy as np
from scipy.stats import pearsonr, spearmanr

from common import RESULTS, load_json, save_json

windows = load_json(RESULTS / "exp1_windows.json")
W = {w["id"]: w for w in windows}
systems = {}
for name, res in (load_json(RESULTS / "exp1_whisper.json", {}) or {}).items():
    systems[name] = {k: {"count": len(v["fillers"]), "times": [(f["t0"], f["t1"]) for f in v["fillers"]]} for k, v in res.items()}
for name, res in (load_json(RESULTS / "exp1_gemini.json", {}) or {}).items():
    systems[name] = {k: {"count": v["text_filler_count"], "listed": [f["start_s"] for f in v["fillers"]]} for k, v in res.items()}


def time_match(pred, gt, tol=0.25):
    """Greedy one-to-one matching of predicted intervals to GT intervals with tolerance (seconds)."""
    used = set()
    hits = 0
    for p0, p1 in pred:
        for i, g in enumerate(gt):
            if i in used:
                continue
            if p0 <= g["t1"] + tol and p1 >= g["t0"] - tol:
                used.add(i)
                hits += 1
                break
    return hits


def point_match(points, gt, tol=1.5):
    used = set()
    hits = 0
    for p in points:
        for i, g in enumerate(gt):
            if i not in used and g["t0"] - tol <= p <= g["t1"] + tol:
                used.add(i)
                hits += 1
                break
    return hits


summary = {}
for name, res in systems.items():
    ids = [i for i in W if i in res]
    gt = np.array([W[i]["gt_count"] for i in ids])
    pr = np.array([res[i]["count"] for i in ids])
    row = {
        "clips": len(ids),
        "gt_total": int(gt.sum()),
        "pred_total": int(pr.sum()),
        "count_ratio": round(pr.sum() / gt.sum(), 3),
        "pearson_r": round(pearsonr(gt, pr)[0], 3) if pr.std() > 0 else None,
        "spearman_rho": round(spearmanr(gt, pr)[0], 3) if pr.std() > 0 else None,
        "mae_per_min": round(float(np.abs(gt - pr).mean()), 2),
    }
    if "times" in res[ids[0]]:
        hits = sum(time_match(res[i]["times"], W[i]["gt_events"]) for i in ids)
        row["time_matched_recall"] = round(hits / gt.sum(), 3)
        row["time_matched_precision_lower_bound"] = round(hits / max(1, pr.sum()), 3)
    if "listed" in res[ids[0]]:
        listed = sum(len(res[i]["listed"]) for i in ids)
        hits = sum(point_match(res[i]["listed"], W[i]["gt_events"]) for i in ids)
        row["listed_timestamps"] = listed
        row["listed_timestamp_hits_1.5s"] = hits
        row["listed_timestamp_precision"] = round(hits / max(1, listed), 3)
    summary[name] = row
save_json(RESULTS / "exp1_summary.json", summary)
for k, v in summary.items():
    print(k, v)
