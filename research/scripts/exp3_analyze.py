"""Exp 3 analysis: does the LLM rating move in the right direction for each manipulation?"""
import numpy as np
import pandas as pd

from common import RESULTS, load_json, save_json

out = load_json(RESULTS / "exp3_gemini.json", {})
metrics = load_json(RESULTS / "exp2_metrics.json")
true_wpm = {(m["speaker"], m["variant"]): m["wpm_total"] for m in metrics}
summary = {}
for model, res in out.items():
    rows = []
    for k, v in res.items():
        spk, var = k.split("|")
        rows.append({"speaker": spk, "variant": var, **{x: v[x] for x in ["pitch_variation", "pace", "estimated_wpm", "mid_sentence_pauses", "audio_quality"]},
                     "true_wpm": true_wpm.get((spk, var.replace("_repeat", "")))})
    df = pd.DataFrame(rows)
    g = df.groupby("variant")[["pitch_variation", "pace", "estimated_wpm", "true_wpm", "mid_sentence_pauses", "audio_quality"]].mean().round(2)
    base = df[df.variant == "orig"].set_index("speaker")
    paired = {}
    for var in df.variant.unique():
        if var == "orig":
            continue
        d = df[df.variant == var].set_index("speaker")
        idx = base.index.intersection(d.index)
        paired[var] = {
            "n": len(idx),
            "pitch_lower_than_orig_%": round(float((d.loc[idx, "pitch_variation"] < base.loc[idx, "pitch_variation"]).mean() * 100)),
            "pitch_higher_than_orig_%": round(float((d.loc[idx, "pitch_variation"] > base.loc[idx, "pitch_variation"]).mean() * 100)),
            "pace_higher_than_orig_%": round(float((d.loc[idx, "pace"] > base.loc[idx, "pace"]).mean() * 100)),
            "pace_lower_than_orig_%": round(float((d.loc[idx, "pace"] < base.loc[idx, "pace"]).mean() * 100)),
            "pauses_more_than_orig_%": round(float((d.loc[idx, "mid_sentence_pauses"] > base.loc[idx, "mid_sentence_pauses"]).mean() * 100)),
        }
    wpm = df.dropna(subset=["true_wpm"])
    summary[model] = {
        "means": g.to_dict(orient="index"),
        "paired_vs_orig": paired,
        "wpm_corr": round(float(np.corrcoef(wpm.estimated_wpm, wpm.true_wpm)[0, 1]), 3),
        "wpm_mae": round(float((wpm.estimated_wpm - wpm.true_wpm).abs().mean()), 1),
    }
    print("==", model)
    print(g.to_string())
    print(pd.DataFrame(paired).T.to_string())
    print("wpm corr", summary[model]["wpm_corr"], "mae", summary[model]["wpm_mae"])
save_json(RESULTS / "exp3_summary.json", summary)
