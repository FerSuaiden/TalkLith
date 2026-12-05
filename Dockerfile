FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates python3 python3-venv && rm -rf /var/lib/apt/lists/*
# Audio analysis (worker): faster-whisper + Silero VAD + Praat in an isolated venv. The Whisper model (~1.6 GB) is
# downloaded on the first analysis into TALKLITH_MODEL_DIR, which lives on the persistent .data volume.
COPY analysis/python/requirements.txt /tmp/analysis-requirements.txt
RUN python3 -m venv /opt/analysis && /opt/analysis/bin/pip install --no-cache-dir -r /tmp/analysis-requirements.txt
ENV TALKLITH_PYTHON=/opt/analysis/bin/python TALKLITH_MODEL_DIR=/app/.data/models HF_HOME=/app/.data/hf
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate
COPY . .
RUN node scripts/assets.mjs && npm run build
ENV NODE_ENV=production
RUN mkdir -p .data/recordings && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"]
