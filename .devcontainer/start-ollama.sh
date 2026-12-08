#!/usr/bin/env bash
set -euo pipefail

if ! command -v ollama >/dev/null 2>&1; then
  echo "Ollama is not installed. Run: bash .devcontainer/setup-ollama.sh"
  exit 1
fi

if ! curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  nohup ollama serve > "${HOME}/.ollama-serve.log" 2>&1 &
fi

for attempt in $(seq 1 45); do
  if curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
    echo "Local Ollama service is ready."
    exit 0
  fi
  sleep 2
done

echo "Ollama did not become ready. See ~/.ollama-serve.log"
exit 1
