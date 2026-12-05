"""Exp 3: can an audio LLM perceive delivery differences? Blind ratings of controlled variants (one clip per call)."""
import json
import sys

from google.genai import types

from common import RESULTS, audio_part, gemini_call, load_json, save_json

PROMPT = (
    "You are an expert speaking coach listening to a recording of someone reading aloud. Rate ONLY the vocal "
    "delivery you can hear (not the content, not the audio quality).\n"
    "- pitch_variation: 1 = flat/monotone, 3 = moderate, 5 = highly varied, expressive intonation\n"
    "- pace: 1 = very slow, 3 = comfortable, 5 = very fast\n"
    "- estimated_wpm: your best estimate of words per minute\n"
    "- mid_sentence_pauses: number of noticeable pauses that interrupt a sentence (not between sentences)\n"
    "- audio_quality: 1 = very noisy or degraded, 5 = clean\n"
    "- feedback: one sentence of the single most useful vocal-delivery advice for this speaker"
)
SCHEMA = {
    "type": "object",
    "properties": {
        "pitch_variation": {"type": "integer", "minimum": 1, "maximum": 5},
        "pace": {"type": "integer", "minimum": 1, "maximum": 5},
        "estimated_wpm": {"type": "integer"},
        "mid_sentence_pauses": {"type": "integer"},
        "audio_quality": {"type": "integer", "minimum": 1, "maximum": 5},
        "feedback": {"type": "string"},
    },
    "required": ["pitch_variation", "pace", "estimated_wpm", "mid_sentence_pauses", "audio_quality", "feedback"],
}
VARIANTS = ["orig", "pitch_x0.25", "pitch_x0.0", "tempo_0.8", "tempo_1.25", "pauses_mid", "noise_snr10"]
model = sys.argv[1]
repeat_orig = "--repeat" in sys.argv
clips = load_json(RESULTS / "exp2_clips.json")
out = load_json(RESULTS / "exp3_gemini.json", {})
res = out.setdefault(model, {})
cfg = types.GenerateContentConfig(response_mime_type="application/json", response_json_schema=SCHEMA, temperature=0)
jobs = [(c["speaker"], v, c["variants"][v]) for c in clips for v in VARIANTS]
if repeat_orig:
    jobs = [(c["speaker"], "orig_repeat", c["variants"]["orig"]) for c in clips]
for spk, v, path in jobs:
    key = f"{spk}|{v}"
    if key in res:
        continue
    try:
        r, secs = gemini_call(model, [audio_part(path), PROMPT], cfg)
        res[key] = json.loads(r.text)
        res[key]["prompt_tokens"] = r.usage_metadata.prompt_token_count
    except Exception as e:
        print(key, "ERR", str(e)[:150], flush=True)
        break
    save_json(RESULTS / "exp3_gemini.json", out)
print(model, len(res), "ratings")
