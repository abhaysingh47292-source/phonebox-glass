#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-8765}"
NODE_BIN="$(command -v node || true)"

if [ -z "$NODE_BIN" ]; then
  echo "Error: Node.js is required. Install Node.js 20+ and retry." >&2
  exit 1
fi

if [ ! -d "$APP_DIR/node_modules" ]; then
  (cd "$APP_DIR" && npm install --no-audit --no-fund)
fi

if ! curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
  nohup "$NODE_BIN" "$APP_DIR/src/server/index.mjs" >/tmp/phonebox-glass.log 2>&1 &
  sleep 1
fi

if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://127.0.0.1:${PORT}/studio" >/dev/null 2>&1 &
fi
echo "PhoneBox Glass running at http://127.0.0.1:${PORT}/studio"
