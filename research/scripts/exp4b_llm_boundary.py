"""Exp 4b: classify each pause as boundary vs mid-phrase from TEXT ONLY (punctuation removed), using an LLM.
Whisper tends to put a comma wherever the speaker paused, which hides hesitation pauses."""
import json
import re

from google.genai import types

from common import RESULTS, gemini_call, load_json, save_json

MODEL = "gemini-3.5-flash-lite"
data = load_json(RESULTS / "exp4.json")
out = load_json(RESULTS / "exp4b.json", {})
SCHEMA = {
    "type": "object",
    "properties": {"labels": {"type": "array", "items": {"type": "string", "enum": ["boundary", "mid_phrase"]}}},
    "required": ["labels"],
}
PROMPT = (
    "Below is a transcript with punctuation removed. Each [P#] marks where the speaker paused. For each marker in order, "
    "decide from the grammar and meaning whether a written sentence or clause boundary would naturally fall there "
    "('boundary', e.g. where a period, comma before a new clause, or list break belongs) or whether the pause interrupts "
    "a phrase that should flow together ('mid_phrase', e.g. between an article and its noun, a verb and its object, or "
    "inside a name). Return exactly one label per marker, in order.\n\n"
)
for key, d in data.items():
    if key in out or not d["pauses"]:
        continue
    text = d["text"]
    # rebuild transcript with markers using the word before each pause
    words = re.findall(r"\S+", text)
    clean = [re.sub(r"[^\w'-]", "", w).lower() for w in words]
    marked, pi, wi = [], 0, 0
    # place markers after the n-th word that matches p['prev'] sequentially
    targets = [re.sub(r"[^\w'-]", "", p["prev"]).lower() for p in d["pauses"]]
    for i, w in enumerate(clean):
        marked.append(w)
        if pi < len(targets) and w == targets[pi]:
            nxt = re.sub(r"[^\w'-]", "", d["pauses"][pi]["next"]).lower()
            if i + 1 < len(clean) and clean[i + 1] == nxt:
                marked.append(f"[P{pi + 1}]")
                pi += 1
    if pi != len(targets):
        print(key, "marker alignment incomplete", pi, len(targets))
    r, _ = gemini_call(MODEL, [PROMPT + " ".join(marked)], types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=SCHEMA, temperature=0))
    labels = json.loads(r.text)["labels"]
    out[key] = {"n_markers": pi, "labels": labels, "mid": labels.count("mid_phrase"), "boundary": labels.count("boundary")}
    save_json(RESULTS / "exp4b.json", out)
    print(key, out[key]["mid"], "mid /", pi, "markers", flush=True)
