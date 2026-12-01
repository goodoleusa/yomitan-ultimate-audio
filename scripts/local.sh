#!/usr/bin/env bash
# Run the audio server on this computer: no Cloudflare or AWS account. D1 and R2 are emulated on disk by
# `wrangler dev`; recorded audio is read from data/*_files over localhost; TTS comes from the VOICEVOX engine.
#   bash scripts/local.sh            set up (first time) and run on http://127.0.0.1:8787
# Then in Yomitan: Settings > Audio > Configure audio playback sources > Add > Custom URL (JSON):
#   http://127.0.0.1:8787/audio/list?term={term}&reading={reading}&apiKey=<your key from .dev.vars>
# Sutra trainer: http://127.0.0.1:8787/sutra?apiKey=<your key>
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8787}"; AUDIO_PORT="${AUDIO_PORT:-8788}"

[ -d node_modules ] || npm install
[ -f wrangler.toml ] || cp wrangler.toml.example wrangler.toml
if [ ! -f .dev.vars ]; then
  key="$(node -e 'console.log(require("crypto").randomBytes(12).toString("hex"))')"
  printf 'API_KEYS="%s"\nAWS_ACCESS_KEY_ID=""\nAWS_SECRET_ACCESS_KEY=""\n' "$key" > .dev.vars
  echo "wrote .dev.vars with a new API key (kept out of git)"
fi

if [ ! -f .wrangler/.local-db-ready ]; then
  if [ -f data/entry_and_pitch_db.sql ]; then
    echo "importing the audio + pitch database (once; takes a while)"
    npx wrangler d1 execute yomitan-audio-db --local --file=data/entry_and_pitch_db.sql
  else
    echo "no data/entry_and_pitch_db.sql yet: creating empty tables (TTS and the sutra trainer still work)"
    npx wrangler d1 execute yomitan-audio-db --local --file=scripts/schema-minimal.sql
  fi
  mkdir -p .wrangler && touch .wrangler/.local-db-ready
fi

if curl -fsS "http://127.0.0.1:50021/version" >/dev/null 2>&1; then
  echo "VOICEVOX engine: up"
else
  echo "VOICEVOX engine: NOT running. Start the VOICEVOX app (https://voicevox.hiroshiba.jp/) or its engine; TTS stays off until then."
fi

python3 -m http.server "$AUDIO_PORT" --bind 127.0.0.1 --directory data >/dev/null 2>&1 &
trap 'kill $! 2>/dev/null || true' EXIT
echo "audio files served from data/ on 127.0.0.1:$AUDIO_PORT"
npx wrangler dev --local --port "$PORT" --var "LOCAL_AUDIO_BASE_URL:http://127.0.0.1:$AUDIO_PORT"
