"""Exp 1c: filler-prompted Whisper on realistic 3-minute answers. Checks for repetition loops and compares a
loop-safe configuration (hotwords on every window, no conditioning on previous text) plus a loop post-filter."""
import sys
import time

import pandas as pd
from faster_whisper import WhisperModel

from common import CLIPS, DATA, FILLER_RE, RESULTS, cut, load_json, save_json

PROMPT = "Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking."
df = pd.read_csv(DATA / "PodcastFillers.csv")
df = df[df.episode_split_subset == "test"]
picks = [("CEO Interview 2017_Pat Finn", 600), ("Spaces Podcast_Evolution of Architecture I", 900),
         ("Food as medicine_Integrative Medicine", 700), ("The Booktopia Books Podcast_John Birmingham on How to Be a Writer", 500),
         ("Break The Cycle_Episode 7 Patriarchy", 800), ("Design Story_025 Moira Cullen Design is Soft Power", 600)]
clips = []
for i, (ep, s) in enumerate(picks):
    g = df[(df.podcast_filename == ep) & df.label_consolidated_vocab.isin(["Uh", "Um"])]
    n = int(((g.event_start_inepisode >= s) & (g.event_end_inepisode <= s + 180)).sum())
    p = CLIPS / f"long{i}.wav"
    if not p.exists():
        cut(DATA / "podcastfillers" / "data" / "test" / f"{ep}.mp3", p, s, 180)
    clips.append({"id": f"long{i}", "episode": ep, "gt": n, "path": str(p)})


def is_f(w):
    return bool(FILLER_RE.fullmatch(w.strip(" ,.?!-").lower() or "-"))


def loop_filter(words):
    """Drop runs of >=4 consecutive filler tokens packed into <1.5 s (Whisper repetition loop signature)."""
    out, i = [], 0
    while i < len(words):
        j = i
        while j < len(words) and is_f(words[j]["w"]):
            j += 1
        run = words[i:j]
        if len(run) >= 4 and (run[-1]["t1"] - run[0]["t0"]) < 1.5 * len(run) / 4:
            i = j
            continue
        if run:
            out += run
            i = j
        else:
            out.append(words[i])
            i += 1
    return out


model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=8)
CONFIGS = {
    "prompt+condition": dict(initial_prompt=PROMPT, condition_on_previous_text=True),
    "hotwords_every_window": dict(hotwords="Um, uh, umm, uhh, hmm.", initial_prompt=PROMPT, condition_on_previous_text=False),
}
out = load_json(RESULTS / "exp1c.json", {})
for name in sys.argv[1:] or CONFIGS:
    res = out.setdefault(name, {})
    for c in clips:
        if c["id"] in res:
            continue
        t = time.time()
        segs, _ = model.transcribe(c["path"], language="en", word_timestamps=True, **CONFIGS[name])
        words = [{"w": x.word, "t0": x.start, "t1": x.end} for s in segs for x in s.words]
        raw = sum(is_f(w["w"]) for w in words)
        filt = sum(is_f(w["w"]) for w in loop_filter(words))
        res[c["id"]] = {"gt": c["gt"], "raw": raw, "filtered": filt, "n_words": len(words), "seconds": round(time.time() - t, 1)}
        save_json(RESULTS / "exp1c.json", out)
        print(name, c["id"], res[c["id"]], flush=True)
