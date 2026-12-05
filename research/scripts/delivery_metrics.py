"""Candidate delivery metrics for Talklith (prototype). All metrics are relative to the speaker, never a universal norm."""
import re
import subprocess

import numpy as np
import parselmouth
from silero_vad import get_speech_timestamps, load_silero_vad

_vad = None


def vad_segments(path, min_silence_ms=250):
    global _vad
    if _vad is None:
        _vad = load_silero_vad(onnx=True)
    import soundfile as sf
    import torch

    y, sr = sf.read(str(path), dtype="float32")
    if y.ndim > 1:
        y = y.mean(axis=1)
    assert sr == 16000, sr
    wav = torch.from_numpy(y)
    ts = get_speech_timestamps(wav, _vad, sampling_rate=16000, return_seconds=True, min_silence_duration_ms=min_silence_ms)
    return [(t["start"], t["end"]) for t in ts], len(wav) / 16000


def pauses_from_segments(segs, min_pause=0.5):
    gaps = [b[0] - a[1] for a, b in zip(segs, segs[1:])]
    return [g for g in gaps if g >= min_pause]


def ffmpeg_lowenergy(path, db=-35, dur=0.5):
    """Current Talklith method: ffmpeg silencedetect."""
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(path), "-af", f"silencedetect=noise={db}dB:d={dur}", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    durs = [float(x) for x in re.findall(r"silence_duration: ([\d.]+)", p.stderr)]
    return durs


def pitch_stats(path):
    snd = parselmouth.Sound(str(path))
    p1 = snd.to_pitch(time_step=0.01, pitch_floor=60, pitch_ceiling=500)
    f = p1.selected_array["frequency"]
    f = f[f > 0]
    if len(f) < 50:
        return None
    q1, q3 = np.percentile(f, [25, 75])
    p2 = snd.to_pitch(time_step=0.01, pitch_floor=max(50, 0.75 * q1), pitch_ceiling=min(700, 1.5 * q3))
    f = p2.selected_array["frequency"]
    f = f[f > 0]
    st = 12 * np.log2(f / np.median(f))
    return {
        "f0_median_hz": float(np.median(f)),
        "f0_sd_st": float(np.std(st)),
        "f0_range_st": float(np.percentile(st, 90) - np.percentile(st, 10)),
        "voiced_frames": int(len(f)),
    }


def intensity_sd(path, segs):
    snd = parselmouth.Sound(str(path))
    it = snd.to_intensity(minimum_pitch=75, time_step=0.01)
    v = it.values[0]
    t = it.xs()
    mask = np.zeros_like(v, dtype=bool)
    for a, b in segs:
        mask |= (t >= a) & (t <= b)
    v = v[mask]
    return float(np.std(v)) if len(v) else None


def delivery(path, n_words=None):
    segs, total = vad_segments(path)
    speech = sum(b - a for a, b in segs)
    pauses = pauses_from_segments(segs, 0.5)
    low = ffmpeg_lowenergy(path)
    out = {
        "duration_s": total,
        "speech_s": speech,
        "vad_pauses_ge0.5s": len(pauses),
        "vad_pause_total_s": float(sum(pauses)),
        "ffmpeg_lowenergy_count": len(low),
        "ffmpeg_lowenergy_total_s": float(sum(low)),
        "intensity_sd_db": intensity_sd(path, segs),
    }
    ps = pitch_stats(path)
    if ps:
        out.update(ps)
    if n_words:
        out["wpm_total"] = n_words / total * 60
        out["wpm_articulation"] = n_words / speech * 60 if speech else None
    return out
