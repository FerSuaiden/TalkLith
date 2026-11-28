"""Exp 5 analysis: compact view for manual judging + automatic checks (evidence validity, invented numbers, stability)."""
import re
import sys

import numpy as np

from common import DATA, RESULTS, load_json, save_json

MODEL = sys.argv[1] if len(sys.argv) > 1 else "gemini-3.5-flash-lite"
answers = {a["id"]: a for a in load_json(DATA / "exp5_answers.json")}
out = load_json(RESULTS / "exp5.json")
NUM = re.compile(r"\d[\d,.]*")


def valid(q, t):
    return bool(q) and len(q.strip()) >= 8 and q in t


stats = {"current": {"ev": [], "invented_numbers": 0, "rewrites": 0}, "proposed": {"ev": [], "invented_numbers": 0, "rewrites": 0}}
compact = {}
for aid, a in answers.items():
    t = a["transcript"]
    row = {"flaw": a["flaw"]}
    for run in ("r1", "r2"):
        c = out.get(f"{MODEL}|{run}|current|{aid}")
        p = out.get(f"{MODEL}|{run}|proposed|{aid}")
        if c:
            scores = [r["score"] for r in c["rubric"]]
            row[f"cur_{run}_mean_score"] = round(float(np.mean(scores)), 2) if scores else None
            row[f"cur_{run}_top"] = (c["recommendations"][0]["title"] + " :: " + c["recommendations"][0]["observation"])[:220] if c["recommendations"] else None
            for x in c["rubric"] + c["strengths"] + c["recommendations"]:
                stats["current"]["ev"].append(valid(x["evidence"], t))
            for rec in c["recommendations"]:
                if rec.get("alternative"):
                    stats["current"]["rewrites"] += 1
                    if set(NUM.findall(rec["alternative"])) - set(NUM.findall(t)):
                        stats["current"]["invented_numbers"] += 1
        if p:
            row[f"pro_{run}_failed"] = [x["check"] for x in p["checks"] if x["status"] == "fail"]
            row[f"pro_{run}_top"] = p["top_fix"]["check"] + " :: " + p["top_fix"]["title"]
            row[f"pro_{run}_rewrite"] = p["top_fix"]["rewrite"][:300]
            for x in p["checks"]:
                if x["evidence"]:
                    stats["proposed"]["ev"].append(valid(x["evidence"], t))
            for x in p["strengths"]:
                stats["proposed"]["ev"].append(valid(x["evidence"], t))
            stats["proposed"]["rewrites"] += 1
            if set(NUM.findall(p["top_fix"]["rewrite"])) - set(NUM.findall(t)):
                stats["proposed"]["invented_numbers"] += 1
    compact[aid] = row
summary = {k: {"evidence_valid_rate": round(float(np.mean(v["ev"])), 3), "n_quotes": len(v["ev"]),
               "rewrites_with_new_numbers": f"{v['invented_numbers']}/{v['rewrites']}"} for k, v in stats.items()}
strong = [a for a in answers if answers[a]["flaw"] == "none"]
weak = [a for a in answers if answers[a]["flaw"] != "none"]
for run in ("r1", "r2"):
    summary[f"current_{run}_mean_score_strong"] = round(float(np.mean([compact[a][f"cur_{run}_mean_score"] for a in strong])), 2)
    summary[f"current_{run}_mean_score_flawed"] = round(float(np.mean([compact[a][f"cur_{run}_mean_score"] for a in weak])), 2)
summary["proposed_top_fix_same_across_runs"] = sum(compact[a]["pro_r1_top"].split(" :: ")[0] == compact[a]["pro_r2_top"].split(" :: ")[0] for a in answers)
save_json(RESULTS / "exp5_compact.json", {"summary": summary, "items": compact})
print(summary)
for aid, r in compact.items():
    print("\n##", aid, r["flaw"])
    print("  CUR score", r["cur_r1_mean_score"], r["cur_r2_mean_score"], "| top:", r["cur_r1_top"])
    print("  PRO failed", r["pro_r1_failed"], "| top:", r["pro_r1_top"], "| r2 top:", r["pro_r2_top"].split(" :: ")[0])
    print("  PRO rewrite:", r["pro_r1_rewrite"][:200])
