"""Exp 2: build ~50 s single-speaker clips from LibriSpeech test-clean (6 F, 6 M) and create controlled variants.

Variants that SHOULD change delivery metrics (sensitivity):
  pitch_x0.5 / pitch_x0.25 / pitch_x0: F0 excursions around the speaker median compressed in semitones (PSOLA)
  tempo_0.8 / tempo_1.25: duration scaled (0.8 = faster speech, 1.25 = slower), pitch preserved
  pauses_mid: 0.9 s silences inserted inside sentences (between words) 6 times
Variants that should NOT change delivery metrics (robustness):
  gain_-15dB, noise_snr20, noise_snr10 (pink-ish noise), phone (300-3400 Hz band-pass + 8 kHz), opus16k (low bitrate codec)
"""
import random
from pathlib import Path

import numpy as np
import parselmouth
import soundfile as sf
from parselmouth.praat import call

from common import CLIPS, DATA, RESULTS, ffmpeg, save_json

random.seed(3)
np.random.seed(3)
LS = DATA / "LibriSpeech"
SR = 16000
OUT = CLIPS / "exp2"
OUT.mkdir(parents=True, exist_ok=True)

spk = {}
for line in (LS / "SPEAKERS.TXT").read_text().splitlines():
    if line.startswith(";"):
        continue
    parts = [p.strip() for p in line.split("|")]
    if len(parts) >= 3 and parts[2] == "test-clean":
        spk[parts[0]] = parts[1]
F = sorted([s for s, g in spk.items() if g == "F"])[:6]
M = sorted([s for s, g in spk.items() if g == "M"])[:6]


def build(speaker):
    files = sorted((LS / "test-clean" / speaker).rglob("*.flac"))
    trans = {}
    for t in (LS / "test-clean" / speaker).rglob("*.trans.txt"):
        for line in t.read_text().splitlines():
            k, v = line.split(" ", 1)
            trans[k] = v
    chunks, text, total = [], [], 0.0
    for f in files:
        y, sr = sf.read(f)
        assert sr == SR
        chunks += [y, np.zeros(int(0.35 * SR))]
        text.append(trans[f.stem])
        total += len(y) / SR + 0.35
        if total >= 50:
            break
    return np.concatenate(chunks), " ".join(text)


def compress_pitch(snd, k):
    manip = call(snd, "To Manipulation", 0.01, 60, 450)
    tier = call(manip, "Extract pitch tier")
    pitch = snd.to_pitch(time_step=0.01, pitch_floor=60, pitch_ceiling=450)
    f0 = pitch.selected_array["frequency"]
    med = float(np.median(f0[f0 > 0]))
    # f_new = med * (f/med)^k  ==> semitone excursions scaled by k
    call(tier, "Formula", f"{med} * (self / {med}) ^ {k}")
    call([tier, manip], "Replace pitch tier")
    return call(manip, "Get resynthesis (overlap-add)")


def tempo(snd, factor):
    return call(snd, "Lengthen (overlap-add)", 60, 450, factor)


def insert_pauses(y, n=6, dur=0.9):
    # insert inside speech: choose low-energy points (word gaps) that are NOT the 0.35 s sentence gaps
    frame = int(0.02 * SR)
    e = np.array([np.sqrt(np.mean(y[i:i + frame] ** 2) + 1e-12) for i in range(0, len(y) - frame, frame)])
    thr = np.percentile(e, 30)
    cands = [i * frame for i in range(5, len(e) - 5) if e[i] < thr and e[i - 5] > thr and e[i + 5] > thr]
    random.shuffle(cands)
    pts = sorted(cands[:n])
    out, last = [], 0
    for p in pts:
        out += [y[last:p], np.zeros(int(dur * SR))]
        last = p
    out.append(y[last:])
    return np.concatenate(out)


def pink_noise(n):
    w = np.fft.rfft(np.random.randn(n))
    f = np.arange(len(w)) + 1
    return np.fft.irfft(w / np.sqrt(f), n)


def add_noise(y, snr):
    n = pink_noise(len(y))
    ps, pn = np.mean(y ** 2), np.mean(n ** 2)
    return y + n * np.sqrt(ps / (pn * 10 ** (snr / 10)))


meta = []
for s in F + M:
    base = OUT / f"ls{s}_orig.wav"
    y, text = build(s)
    y = y / (np.abs(y).max() + 1e-9) * 0.5
    sf.write(base, y, SR)
    snd = parselmouth.Sound(str(base))
    variants = {"orig": base}
    for k in (0.5, 0.25, 0.0):
        p = OUT / f"ls{s}_pitch_x{k}.wav"
        compress_pitch(snd, k).save(str(p), "WAV")
        variants[f"pitch_x{k}"] = p
    for fct in (0.8, 1.25):
        p = OUT / f"ls{s}_tempo_{fct}.wav"
        tempo(snd, fct).save(str(p), "WAV")
        variants[f"tempo_{fct}"] = p
    p = OUT / f"ls{s}_pauses_mid.wav"
    sf.write(p, insert_pauses(y), SR)
    variants["pauses_mid"] = p
    p = OUT / f"ls{s}_gain_-15dB.wav"
    sf.write(p, y * 10 ** (-15 / 20), SR)
    variants["gain_-15dB"] = p
    for snr in (20, 10):
        p = OUT / f"ls{s}_noise_snr{snr}.wav"
        z = add_noise(y, snr)
        sf.write(p, z / np.abs(z).max() * 0.5, SR)
        variants[f"noise_snr{snr}"] = p
    p = OUT / f"ls{s}_phone.wav"
    ffmpeg("-i", str(base), "-af", "highpass=f=300,lowpass=f=3400", "-ar", "8000", "-ac", "1", str(OUT / "tmp8k.wav"))
    ffmpeg("-i", str(OUT / "tmp8k.wav"), "-ar", str(SR), str(p))
    variants["phone"] = p
    p = OUT / f"ls{s}_opus16k.wav"
    ffmpeg("-i", str(base), "-c:a", "libopus", "-b:a", "16k", str(OUT / "tmp.opus"))
    ffmpeg("-i", str(OUT / "tmp.opus"), "-ar", str(SR), "-ac", "1", str(p))
    variants["opus16k"] = p
    meta.append({"speaker": s, "sex": spk[s], "text": text, "variants": {k: str(v) for k, v in variants.items()}})
    print(s, spk[s], round(len(y) / SR, 1), "s", flush=True)
save_json(RESULTS / "exp2_clips.json", meta)
