"""User validation 1: extract audio and transcribe each user video (filler-preserving Whisper, word timestamps)."""
from pathlib import Path

from faster_whisper import WhisperModel

from common import DATA, RESULTS, ffmpeg, load_json, loop_filter, save_json

PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking."
VID = DATA / "user_videos"
out = load_json(RESULTS / "user_transcripts.json", {})
model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=8)
for i, v in enumerate(sorted(VID.glob("*.webm")), start=1):
    wav = VID / f"part{i}.wav"
    if not wav.exists():
        ffmpeg("-i", str(v), "-vn", "-ac", "1", "-ar", "16000", str(wav))
    if f"part{i}" in out:
        continue
    segs, _ = model.transcribe(str(wav), language="en", word_timestamps=True, initial_prompt=PROMPT,
                               hotwords="Um, uh, umm, uhh, hmm.", condition_on_previous_text=False)
    words = loop_filter([{"w": x.word.strip(), "t0": round(x.start, 2), "t1": round(x.end, 2)} for s in segs for x in s.words])
    out[f"part{i}"] = {"video": v.name, "wav": str(wav), "words": words, "text": " ".join(w["w"] for w in words)}
    save_json(RESULTS / "user_transcripts.json", out)
    print(f"part{i}", v.name, "|", out[f"part{i}"]["text"][:160], flush=True)
