"""Exp 1: run faster-whisper configurations on the filler windows."""
import sys
import time

from faster_whisper import WhisperModel

from common import CLIPS, FILLER_RE, RESULTS, load_json, save_json

FILLER_PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking."
CONFIGS = {
    "whisper-small.en": ("small.en", None),
    "whisper-turbo": ("large-v3-turbo", None),
    "whisper-turbo+prompt": ("large-v3-turbo", FILLER_PROMPT),
}
windows = load_json(RESULTS / "exp1_windows.json")
out = load_json(RESULTS / "exp1_whisper.json", {})
only = sys.argv[1:] or list(CONFIGS)
models = {}
for name in only:
    size, prompt = CONFIGS[name]
    m = models.get(size) or WhisperModel(size, device="cpu", compute_type="int8", cpu_threads=8)
    models[size] = m
    res = out.setdefault(name, {})
    for w in windows:
        if w["id"] in res:
            continue
        t = time.time()
        segs, _ = m.transcribe(
            str(CLIPS / f"{w['id']}.wav"),
            language="en",
            word_timestamps=True,
            initial_prompt=prompt,
            vad_filter=False,
            condition_on_previous_text=prompt is not None,
        )
        words = [{"w": x.word, "t0": x.start, "t1": x.end} for s in segs for x in s.words]
        text = "".join(x["w"] for x in words)
        res[w["id"]] = {
            "text": text,
            "fillers": [x for x in words if FILLER_RE.fullmatch(x["w"].strip(" ,.?!-").lower() or "-")],
            "seconds": round(time.time() - t, 1),
        }
        save_json(RESULTS / "exp1_whisper.json", out)
        print(name, w["id"], "gt", w["gt_count"], "pred", len(res[w["id"]]["fillers"]), res[w["id"]]["seconds"], "s", flush=True)
