"""User validation 4: independent filler count with Gemini (verbatim) on each part, to cross-check Whisper."""
import json

from google.genai import types

from common import DATA, RESULTS, audio_part, count_fillers, gemini_call, load_json, save_json

SCHEMA = {"type": "object", "properties": {"transcript": {"type": "string"}}, "required": ["transcript"]}
PROMPT = ("Transcribe this English audio VERBATIM, exactly as spoken. Keep every disfluency: write each filled pause as "
          "'uh' or 'um', and keep repetitions and false starts. Do not clean up the speech.")
out = load_json(RESULTS / "user_gemini_fillers.json", {})
deliv = load_json(RESULTS / "user_delivery.json")
for i in range(2, 9):
    p = f"part{i}"
    if p in out:
        continue
    r, _ = gemini_call("gemini-3.5-flash-lite", [audio_part(DATA / "user_videos" / f"{p}_body.wav"), PROMPT],
                       types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=SCHEMA, temperature=0))
    t = json.loads(r.text)["transcript"]
    out[p] = {"gemini_fillers": count_fillers(t), "whisper_fillers": deliv[p]["fillers"], "gemini_text": t}
    save_json(RESULTS / "user_gemini_fillers.json", out)
    print(p, "whisper", deliv[p]["fillers"], "gemini", out[p]["gemini_fillers"], flush=True)
