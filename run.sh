#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON_BIN="${PYTHON_BIN:-$ROOT_DIR/backend/venv/bin/python}"
if [[ ! -x "$PYTHON_BIN" ]]; then
  PYTHON_BIN="${PYTHON:-python3}"
fi

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    printf 'Required command not found: %s\n' "$1" >&2
    exit 1
  fi
}

require_command "$PYTHON_BIN"
if ! "$PYTHON_BIN" -c 'import fastapi, uvicorn' >/dev/null 2>&1; then
  printf 'Backend dependencies are missing. Install them with:\n  %s -m pip install -r %s/backend/requirements.txt\n' \
    "$PYTHON_BIN" "$ROOT_DIR" >&2
  exit 1
fi

MODE="${1:-dev}"
case "$MODE" in
  dev)
    require_command npm
    if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
      printf 'Frontend dependencies are missing. Install them with:\n  npm --prefix %s/frontend ci\n' \
        "$ROOT_DIR" >&2
      exit 1
    fi

    "$PYTHON_BIN" -m uvicorn app.main:app \
      --app-dir "$ROOT_DIR/backend" \
      --host "${API_HOST:-127.0.0.1}" \
      --port "${API_PORT:-8000}" &
    api_pid=$!
    npm --prefix "$ROOT_DIR/frontend" run dev -- \
      --host "${FRONTEND_HOST:-127.0.0.1}" \
      --port "${FRONTEND_PORT:-5173}" &
    frontend_pid=$!

    set +e
    wait -n "$api_pid" "$frontend_pid"
    status=$?
    kill "$api_pid" "$frontend_pid" 2>/dev/null
    wait "$api_pid" "$frontend_pid" 2>/dev/null
    set -e
    exit "$status"
    ;;
  start)
    require_command npm
    npm --prefix "$ROOT_DIR/frontend" run build
    cd "$ROOT_DIR/backend"
    exec "$PYTHON_BIN" -m uvicorn app.main:app \
      --host "${HOST:-0.0.0.0}" \
      --port "${PORT:-8000}"
    ;;
  *)
    printf 'Usage: %s [dev|start]\n' "$0" >&2
    exit 2
    ;;
esac
