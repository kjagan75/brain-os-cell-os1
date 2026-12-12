#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
PROJECT_ROOT="$REPO_ROOT/brain-os-v1/chess-e2e3"
DATA_DIR="$HOME/.local/share/brain-os"
CONFIG_DIR="$HOME/.config/brain-os"
KEY_FILE="$CONFIG_DIR/chess-api-key"
PID_FILE="$DATA_DIR/chess-api.pid"
LOG_FILE="$DATA_DIR/chess-api.log"
DB_FILE="$DATA_DIR/brain-os-krk-memory.sqlite"

print_forwarded_url() {
  if [[ -n "${CODESPACE_NAME:-}" ]]; then
    echo "Codespaces API URL: https://${CODESPACE_NAME}-3000.app.github.dev"
  else
    echo "Codespaces API URL: unavailable (CODESPACE_NAME is not set in this environment)."
  fi
}

mkdir -p "$DATA_DIR" "$CONFIG_DIR"
chmod 700 "$CONFIG_DIR" "$DATA_DIR"

if [[ ! -s "$KEY_FILE" ]]; then
  node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))" > "$KEY_FILE"
  chmod 600 "$KEY_FILE"
fi
API_KEY="$(cat "$KEY_FILE")"
if [[ "${#API_KEY}" -lt 24 ]]; then
  echo "Stored BRAIN-OS API key is invalid; refusing to start." >&2
  exit 1
fi

if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ "$OLD_PID" =~ ^[0-9]+$ ]] && kill -0 "$OLD_PID" 2>/dev/null; then
    if curl --silent --fail http://127.0.0.1:3000/health >/dev/null; then
      echo "BRAIN-OS Chess API is already running on port 3000."
      print_forwarded_url
      echo "API key (keep private): $API_KEY"
      exit 0
    fi
  fi
  rm -f "$PID_FILE"
fi

if [[ ! -f "$PROJECT_ROOT/src/api.mjs" ]]; then
  echo "Cannot find BRAIN-OS Chess API at $PROJECT_ROOT/src/api.mjs" >&2
  exit 1
fi

cd "$PROJECT_ROOT"
nohup env PORT=3000 BRAIN_OS_API_KEY="$API_KEY" BRAIN_OS_DB="$DB_FILE" \
  node src/api.mjs >> "$LOG_FILE" 2>&1 < /dev/null &
echo "$!" > "$PID_FILE"

for _ in $(seq 1 20); do
  if curl --silent --fail http://127.0.0.1:3000/health >/dev/null; then
    echo "BRAIN-OS Chess API started successfully."
    echo "Local health: http://localhost:3000/health"
    echo "Forwarded port: 3000 (private)"
    print_forwarded_url
    echo "API key (enter this in the mobile chess page; keep private): $API_KEY"
    exit 0
  fi
  sleep 1
done

echo "BRAIN-OS Chess API did not become healthy. Recent log output:" >&2
tail -n 40 "$LOG_FILE" >&2 || true
exit 1
