#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"

trap 'kill 0' EXIT

echo "Starting CLEARED backend on http://127.0.0.1:8000 ..."
(cd "$ROOT/backend" && .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --reload) &

echo "Starting CLEARED frontend on http://127.0.0.1:5173 ..."
(cd "$ROOT/frontend" && bun run dev) &

wait
