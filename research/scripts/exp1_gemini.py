"""Exp 1: Gemini verbatim transcription with filler timestamps."""
import json
import sys

from google.genai import types

from common import CLIPS, RESULTS, audio_part, count_fillers, gemini_call, load_json, save_json

PROMPT = (
    "Transcribe this English audio VERBATIM, exactly as spoken. Keep every disfluency: write each filled pause "
    "as 'uh' or 'um', and keep repetitions and false starts. Do not clean up the speech. "
    "Then list every 'uh' and 'um' you transcribed with its approximate start time in seconds from the beginning "
    "of the audio."
)
SCHEMA = {
    "type": "object",
    "properties": {
        "transcript": {"type": "string"},
        "fillers": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"word": {"type": "string", "enum": ["uh", "um"]}, "start_s": {"type": "number"}},
                "required": ["word", "start_s"],
            },
        },
    },
    "required": ["transcript", "fillers"],
}
model = sys.argv[1]
windows = load_json(RESULTS / "exp1_windows.json")
out = load_json(RESULTS / "exp1_gemini.json", {})
res = out.setdefault(model, {})
cfg = types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=SCHEMA, temperature=0)
for w in windows:
    if w["id"] in res:
        continue
    try:
        r, secs = gemini_call(model, [audio_part(CLIPS / f"{w['id']}.wav"), PROMPT], cfg)
    except Exception as e:
        print(model, w["id"], "ERR", str(e)[:160], flush=True)
        break
    try:
        data = json.loads(r.text)
    except Exception:
        data = {"transcript": r.text or "", "fillers": []}
    u = r.usage_metadata
    res[w["id"]] = {
        "text": data.get("transcript", ""),
        "fillers": data.get("fillers", []),
        "text_filler_count": count_fillers(data.get("transcript", "")),
        "seconds": round(secs, 1),
        "prompt_tokens": u.prompt_token_count,
        "output_tokens": u.candidates_token_count,
        "details": [(d.modality.name, d.token_count) for d in (u.prompt_tokens_details or [])],
    }
    save_json(RESULTS / "exp1_gemini.json", out)
    print(model, w["id"], "gt", w["gt_count"], "pred", res[w["id"]]["text_filler_count"], len(res[w["id"]]["fillers"]), res[w["id"]]["seconds"], "s", flush=True)
