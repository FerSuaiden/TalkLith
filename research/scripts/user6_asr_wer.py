"""User validation 6: which transcription is most accurate on the user's real recordings?
Reference = the script text the user read (they deviated a little, so WER has a small floor). Fillers are removed
from hypotheses before scoring; numbers are spelled out on both sides."""
import json
import re
import sys
import time

from faster_whisper import WhisperModel
from google.genai import types

from common import DATA, RESULTS, audio_part, gemini_call, load_json, save_json

ROOT = "/projects/sandbox/talklith/research/"
script = open(ROOT + "SCRIPT_GRAVACAO.md").read()
blocks = re.findall(r"^> (.+)$", script, flags=re.M)
REF = {"part2": blocks[0], "part6": blocks[2], "part7": blocks[3], "part8": blocks[4]}
NUM = {"200,000": "two hundred thousand", "$200,000": "two hundred thousand dollars", "24": "twenty four", "15": "fifteen", "2": "two", "4": "four"}
FILL = re.compile(r"^(u+h+m*|u+m+|e+r+m*|a+h+|h+m+)$")


def norm(t):
    t = t.lower().replace("e -commerce", "ecommerce").replace("e-commerce", "ecommerce").replace(" -", "-")
    t = re.sub(r"\*\(pause\)\*", " ", t)
    toks = []
    for w in re.findall(r"[\w$,'-]+", t):
        w = w.strip(",'-")
        w = NUM.get(w, w)
        for x in w.replace("-", " ").split():
            x = x.strip(",")
            if x and not FILL.match(x) and x != "part":
                toks.append(x)
    return toks


def wer(ref, hyp):
    r, h = norm(ref), norm(hyp)
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
            prev, d[j] = d[j], cur
    return d[len(h)] / max(1, len(r))


PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking."
out = load_json(RESULTS / "user_asr_wer.json", {})
configs = sys.argv[1:] or ["large-v3-turbo", "large-v3", "gemini-3.5-flash-lite"]
for cfg in configs:
    res = out.setdefault(cfg, {})
    model = None
    for p, ref in REF.items():
        if p in res:
            continue
        wav = str(DATA / "user_videos" / f"{p}_body.wav")
        t = time.time()
        if cfg.startswith("gemini"):
            r, _ = gemini_call(cfg, [audio_part(wav), "Transcribe this English audio verbatim, exactly as spoken, keeping 'um' and 'uh'. Return only the transcript."], types.GenerateContentConfig(temperature=0))
            hyp = r.text or ""
        else:
            model = model or WhisperModel(cfg, device="cpu", compute_type="int8", cpu_threads=8)
            segs, _ = model.transcribe(wav, language="en", initial_prompt=PROMPT, hotwords="Um, uh, umm, uhh, hmm.", condition_on_previous_text=False)
            hyp = " ".join(s.text.strip() for s in segs)
        res[p] = {"wer": round(wer(ref, hyp), 3), "seconds": round(time.time() - t, 1), "hyp": hyp}
        save_json(RESULTS / "user_asr_wer.json", out)
        print(cfg, p, res[p]["wer"], res[p]["seconds"], "s", flush=True)
for cfg, res in out.items():
    print(cfg, "mean WER", round(sum(v["wer"] for v in res.values()) / len(res), 3), "| s:", sum(v["seconds"] for v in res.values()))
