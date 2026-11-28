"""Exp 5b: can a second LLM pass flag claims in a rewrite that are not supported by the user's transcript?
Ground truth = my manual reading of the 24 proposed rewrites (see REPORT.md)."""
import json

from google.genai import types

from common import RESULTS, gemini_call, load_json, save_json, DATA

MODEL = "gemini-3.5-flash-lite"
answers = {a["id"]: a for a in load_json(DATA / "exp5_answers.json")}
exp5 = load_json(RESULTS / "exp5.json")
# manual labels: rewrites that state facts/actions absent from the transcript outside [placeholders]
FABRICATED = {("r1", "a02"), ("r1", "a04"), ("r1", "a05"), ("r1", "a12"), ("r2", "a02"), ("r2", "a04"), ("r2", "a08")}
SCHEMA = {"type": "object", "properties": {"unsupported_claims": {"type": "array", "items": {"type": "string"}}}, "required": ["unsupported_claims"]}
PROMPT = (
    "ORIGINAL is what a job candidate actually said. REWRITE is a coach's suggested improved version. List every factual "
    "claim in REWRITE (an action the candidate took, a role, a number, an outcome, a name, a tool) that is NOT stated "
    "or directly implied in ORIGINAL. Ignore anything inside [square brackets]; those are placeholders for the candidate "
    "to fill. Ignore wording and style changes. Return an empty list if every claim is supported.\n\n"
)
if __name__ == "__main__":
    out = load_json(RESULTS / "exp5b.json", {})
    for run in ("r1", "r2"):
        for aid, a in answers.items():
            key = f"{run}|{aid}"
            if key in out:
                continue
            rw = exp5[f"gemini-3.5-flash-lite|{run}|proposed|{aid}"]["top_fix"]["rewrite"]
            r, _ = gemini_call(MODEL, [PROMPT + f"ORIGINAL:\n{a['transcript']}\n\nREWRITE:\n{rw}"],
                               types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=SCHEMA, temperature=0))
            out[key] = {"claims": json.loads(r.text)["unsupported_claims"], "label_fabricated": (run, aid) in FABRICATED}
            save_json(RESULTS / "exp5b.json", out)
    tp = sum(1 for v in out.values() if v["label_fabricated"] and v["claims"])
    fn = sum(1 for v in out.values() if v["label_fabricated"] and not v["claims"])
    fp = sum(1 for v in out.values() if not v["label_fabricated"] and v["claims"])
    tn = sum(1 for v in out.values() if not v["label_fabricated"] and not v["claims"])
    summary = {"flagged_fabricated": f"{tp}/{tp + fn}", "flagged_clean": f"{fp}/{fp + tn}"}
    out["_summary"] = summary
    save_json(RESULTS / "exp5b.json", out)
    print(summary)
    for k, v in out.items():
        if k != "_summary" and (v["claims"] or v["label_fabricated"]):
            print(k, "fabricated" if v["label_fabricated"] else "clean", v["claims"][:3])
