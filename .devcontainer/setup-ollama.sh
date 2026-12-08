#!/usr/bin/env bash
set -euo pipefail

MODEL="${OLLAMA_MODEL:-qwen3:4b}"

if ! command -v ollama >/dev/null 2>&1; then
  echo "Installing Ollama prerequisites..."
  sudo apt-get update
  sudo apt-get install -y --no-install-recommends curl zstd
  echo "Installing Ollama in this Codespace..."
  curl -fsSL https://ollama.com/install.sh | sh
fi

bash .devcontainer/start-ollama.sh

if ! ollama list | awk 'NR>1 {print $1}' | grep -Fxq "$MODEL"; then
  echo "Downloading ${MODEL}. This is a one-time download for this Codespace..."
  ollama pull "$MODEL"
else
  echo "${MODEL} is already downloaded."
fi

mkdir -p .brain-os
echo
echo "BRAIN-OS local model setup complete."
echo "Model: $MODEL"
echo "Ollama: http://127.0.0.1:11434"
echo "Shared BRAIN-OS database: ${BRAIN_OS_DB_PATH:-.brain-os/brain-os.sqlite}"
