#!/usr/bin/env bash
set -euo pipefail
echo "== Runtime =="
node --version
npm --version
echo
echo "== Ollama service =="
curl -fsS http://127.0.0.1:11434/api/tags
echo
echo
echo "== Installed models =="
ollama list
echo
echo "== BRAIN-OS local provider tests =="
npm run test:brain-os-local-provider
echo
echo "Setup verification complete. Run npm run brain-os:chat to start the chat."
