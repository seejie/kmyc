#!/usr/bin/env bash
# Start the API and the Vite dev server together.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

if [[ ! -d "$BACKEND/.venv" ]]; then
  python3 -m venv "$BACKEND/.venv"
  "$BACKEND/.venv/bin/pip" install -r "$BACKEND/requirements.txt"
fi

if [[ ! -d "$FRONTEND/node_modules" ]]; then
  (cd "$FRONTEND" && npm install)
fi

if [[ ! -f "$FRONTEND/public/geo/land.geojson" ]]; then
  echo "缺少矢量底图。请先运行：python3 scripts/prepare_map_data.py" >&2
  exit 1
fi

if ! find "$FRONTEND/public/tiles/terrarium" -name '*.png' -print -quit 2>/dev/null | grep -q .; then
  echo "提示：还没有地形瓦片，三维沙盘会缺少起伏。运行 python3 scripts/prepare_map_data.py" >&2
fi

"$BACKEND/.venv/bin/uvicorn" app.main:app --app-dir "$BACKEND" --host 127.0.0.1 --port 8000 &
BACK_PID=$!
cleanup() {
  kill "$BACK_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

cd "$FRONTEND"
exec npm run dev -- --host 127.0.0.1
