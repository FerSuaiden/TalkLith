# Source this file from the research folder: activates the venv and exports variables from .env.
cd "$(dirname "${BASH_SOURCE[0]}")"
. .venv/bin/activate
set -a
[ -f .env ] && . ./.env
set +a
export PATH="$(python -c 'import imageio_ffmpeg,os;print(os.path.dirname(imageio_ffmpeg.get_ffmpeg_exe()))' 2>/dev/null):$PATH"
FF="$(python -c 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())' 2>/dev/null)"; [ -n "$FF" ] && ln -sf "$FF" .venv/bin/ffmpeg
mkdir -p "${HF_HOME:-.cache/hf}" "${MPLCONFIGDIR:-.cache/mpl}"
