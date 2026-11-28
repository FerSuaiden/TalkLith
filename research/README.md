# Talklith research

Experiments and a prototype for the next version of the Talklith analysis: filler detection, voice and pause metrics, content coaching for interviews, and eye contact.

- `REPORT.md`: results of every experiment and the product proposal (in Portuguese).
- `ROTEIRO_GRAVACAO.md` and `avaliacao_template.csv`: recording protocol and rating sheet for validation with real people.
- `scripts/analyze.py`: prototype of the proposed analysis (one recording -> one JSON report).
- `results/`: raw results of the experiments.

## Setup

Requires Python 3.11 and about 3 GB for models. ffmpeg comes from the `imageio-ffmpeg` package.

```bash
python3.11 -m venv .venv
cp .env.example .env        # add your GEMINI_API_KEY
. ./env.sh                  # activates the venv and loads .env
pip install -r requirements.txt
```

On headless Linux, MediaPipe (used only in `exp7_gaze.py`) needs `libEGL.so.1` and `libGL.so.1`. On Debian/Ubuntu, install them with `apt-get install libegl1 libgl1`.

## Prototype

```bash
cd scripts
python analyze.py recording.mp4 "Tell me about a time you had a conflict with a coworker."
python analyze.py recording.wav "Tell me about yourself." --no-content   # delivery only, no Gemini calls
```

## Reproducing the experiments

The datasets are not included. Download them into `data/` before you run the experiments:

| Data | Source | License | Used by |
|---|---|---|---|
| `data/PodcastFillers.csv` | https://zenodo.org/records/7121457 | annotations: non-commercial | exp1* |
| `data/podcastfillers/data/test/*.mp3` | Hugging Face `ylacombe/podcast_fillers` (test split) | CC (see metadata) | exp1* |
| `data/LibriSpeech/` | https://www.openslr.org/resources/12/test-clean.tar.gz | CC BY 4.0 | exp2–exp6 |
| synthetic gaze images | Hugging Face `goatman/metahuman-gaze-prediction` (downloaded by the script) | Apache-2.0 | exp7 |
| `data/exp5_answers.json` | written for this study (included) | n/a | exp5 |

Run order, from `scripts/`:

```bash
python exp1_prepare.py && python exp1_whisper.py && python exp1_gemini.py gemini-3.5-flash-lite && python exp1_analyze.py
python exp1c_long.py
python exp2_prepare.py && python exp2_metrics.py
python exp3_gemini_hears.py gemini-3.5-flash-lite && python exp3_analyze.py
python exp4_pause_placement.py
python exp5_content.py gemini-3.5-flash-lite r1 && python exp5_content.py gemini-3.5-flash-lite r2 && python exp5_analyze.py
python exp5b_claim_guard.py
python exp6_reliability.py
python exp7_gaze.py
```

`exp4b_llm_boundary.py` is a failed attempt, kept for reference. Its results were discarded, as `REPORT.md` explains.

The PodcastFillers annotations and the CrisperWhisper weights are for non-commercial use. They serve for internal evaluation only and must not ship in the product.
