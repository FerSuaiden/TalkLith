"""Audio helper and native decoder checks. Run npm run analysis:setup first; no model download needed."""
import os
import sys
import tempfile
import unittest
import wave

sys.path.insert(0, os.path.dirname(__file__))
from talklith_audio import is_filler, loop_filter  # noqa: E402


def w(text, t0, t1):
    return {"w": text, "t0": t0, "t1": t1, "p": 0.9, "filler": is_filler(text)}


class Helpers(unittest.TestCase):
    def test_installed_audio_decoder_accepts_a_real_wav(self):
        from faster_whisper.audio import decode_audio

        with tempfile.TemporaryDirectory() as directory:
            source = os.path.join(directory, "sample.wav")
            with wave.open(source, "wb") as wav:
                wav.setnchannels(1)
                wav.setsampwidth(2)
                wav.setframerate(16000)
                wav.writeframes(b"\x00\x00" * 1600)
            audio = decode_audio(source, sampling_rate=16000)
            self.assertEqual(len(audio), 1600)

    def test_fillers(self):
        for f in ["um", "Umm,", "uh.", "uhh", "erm", "hmm"]:
            self.assertTrue(is_filler(f), f)
        for f in ["like", "so", "umbrella", "huh", "you"]:
            self.assertFalse(is_filler(f), f)

    def test_loop_filter_drops_whisper_repetition_bursts_only(self):
        burst = [w("uh,", 89.0 + i * 0.01, 89.01 + i * 0.01) for i in range(40)]
        natural = [w("I", 1.0, 1.2), w("um,", 1.5, 1.9), w("think", 2.4, 2.7), w("um,", 3.0, 3.4), w("um,", 3.9, 4.3)]
        out = loop_filter(natural + burst)
        self.assertEqual([x["w"] for x in out], ["I", "um,", "think", "um,", "um,"])


if __name__ == "__main__":
    unittest.main()
