#!/usr/bin/env bash
# Rebuild talklith-research.zip and talklith-completo.zip from tracked files only:
# no secrets (.env), no datasets, no user videos/images, no node_modules/.next.
set -euo pipefail
R=/projects/sandbox/talklith/research
APP=/projects/sandbox/talklith/src/Talklith
PY=$R/.venv/bin/python
S=/projects/sandbox/talklith/devtools/zipstage
rm -rf "$S" && mkdir -p "$S/talklith-research/scripts" "$S/talklith-research/results" "$S/talklith-research/data"
T=$S/talklith-research
cp "$R"/README.md "$R"/REPORT.md "$R"/ROTEIRO_GRAVACAO.md "$R"/ROTEIRO_CURTO.md "$R"/SCRIPT_GRAVACAO.md \
   "$R"/avaliacao_template.csv "$R"/requirements.txt "$R"/.env.example "$R"/.gitignore "$T"/
cp "$R"/scripts/*.py "$R"/scripts/*.mts "$R"/scripts/build_zips.sh "$T"/scripts/
cp "$R"/results/*.json "$T"/results/ 2>/dev/null; true
cp "$R"/data/exp5_answers.json "$R"/data/script_answer_key.json "$T"/data/
cat > "$T"/env.sh <<'EOF'
# Source this file from the research folder: activates the venv and exports variables from .env.
cd "$(dirname "${BASH_SOURCE[0]}")"
. .venv/bin/activate
set -a
[ -f .env ] && . ./.env
set +a
export PATH="$(python -c 'import imageio_ffmpeg,os;print(os.path.dirname(imageio_ffmpeg.get_ffmpeg_exe()))' 2>/dev/null):$PATH"
FF="$(python -c 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())' 2>/dev/null)"; [ -n "$FF" ] && ln -sf "$FF" .venv/bin/ffmpeg
mkdir -p "${HF_HOME:-.cache/hf}" "${MPLCONFIGDIR:-.cache/mpl}"
EOF
# keep the research folder committed inside the app repository
rm -rf "$APP/research" && cp -a "$T" "$APP/research"
git -C "$APP" add -A research
git -C "$APP" -c user.name="Kiro" -c user.email="kiro@local" commit -q -m "Research: experiments, validation reports and scripts" || true
# combined: a clean clone of the app repository (tracked files + history)
git clone -q "$APP" "$S/combined/Talklith"
git -C "$S/combined/Talklith" remote remove origin
KEY=$(grep -oP '(?<=GEMINI_API_KEY=).+' "$R/.env")
if grep -rlF "$KEY" "$S"; then echo "SECRET FOUND, aborting"; exit 1; fi
rm -f /projects/sandbox/talklith-research.zip /projects/sandbox/talklith-completo.zip
"$PY" -c "
import shutil
shutil.make_archive('/projects/sandbox/talklith-research','zip','$S','talklith-research')
shutil.make_archive('/projects/sandbox/talklith-completo','zip','$S/combined','Talklith')"
rm -rf "$S"
ls -la /projects/sandbox/talklith-research.zip /projects/sandbox/talklith-completo.zip
