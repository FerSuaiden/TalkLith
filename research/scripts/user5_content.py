"""User validation 5: full prototype report for the three scripted interview answers (parts 6-8),
plus the CURRENT Talklith prompt for comparison and a second run of the proposed prompt for stability."""
import json

from google.genai import types

from analyze import analyze, content_feedback
from common import DATA, RESULTS, gemini_call, load_json, save_json
from exp5_content import CURRENT_SCHEMA, CURRENT_SYSTEM

Q = {"part6": "Tell me about a time you had a conflict with a coworker.",
     "part7": "Tell me about a time you failed.",
     "part8": "Tell me about a project you're proud of."}
FW = {"part6": "Situation → Task → Action → Result", "part7": "Situation → Task → Action → Result", "part8": "Situation → Task → Action → Result"}
out = load_json(RESULTS / "user_content.json", {})
for p, q in Q.items():
    if p in out:
        continue
    rep = analyze(DATA / "user_videos" / f"{p}_body.wav", q, content=False)
    rep["content"] = content_feedback(q, rep["transcript"])
    rep["content_run2"] = content_feedback(q, rep["transcript"])
    user = json.dumps({"prompt": q, "framework": FW[p], "audience": "Job Interviews", "transcript": rep["transcript"]})
    r, _ = gemini_call("gemini-3.5-flash-lite", [user], types.GenerateContentConfig(system_instruction=CURRENT_SYSTEM, response_mime_type="application/json", response_json_schema=CURRENT_SCHEMA, temperature=0))
    rep["current_prompt"] = json.loads(r.text)
    out[p] = rep
    save_json(RESULTS / "user_content.json", out)
    c, c2, cur = rep["content"], rep["content_run2"], rep["current_prompt"]
    print("==", p, q)
    print("  moments:", [(m["at"], m["type"], m["detail"]) for m in rep["moments"]])
    print("  proposed failed:", [x["check"] for x in c["checks"] if x["status"] == "fail"], "| top:", c["top_fix"]["check"], "-", c["top_fix"]["title"], "| run2 top:", c2["top_fix"]["check"])
    print("  rewrite kind:", c["top_fix"]["rewrite_kind"], "| unsupported:", c["top_fix"]["unsupported_claims"][:3])
    print("  current: mean score", round(sum(x["score"] for x in cur["rubric"]) / max(1, len(cur["rubric"])), 2),
          "| scores", {x["dimension"]: x["score"] for x in cur["rubric"]}, "| top rec:", cur["recommendations"][0]["title"] if cur["recommendations"] else None)
