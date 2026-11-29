#!/usr/bin/env bash
set -euo pipefail

# Starts all local development environments for this monorepo:
#   1. PostgreSQL 16 (Docker Compose)
#   2. Prisma client generation, migrations, and optional seed
#   3. Backend NestJS API (watch mode on http://localhost:3000)
#   4. Frontend Vite SPA (dev server on http://localhost:5173)
#   5. Optional Storybook UI catalog (--with-storybook on http://localhost:6006)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WITH_STORYBOOK=false
SKIP_SEED=false
PIDS=()

usage() {
  cat <<'EOF'
Usage: ./scripts/dev-local.sh [options]

Options:
  --with-storybook   Also launch Storybook on http://localhost:6006
  --skip-seed        Skip running Prisma database seed
  -h, --help         Show this help message

Press Ctrl+C to stop the Backend, Frontend, and Storybook processes.
Run ./scripts/stop-local.sh to also stop the Docker PostgreSQL container.
EOF
}

for arg in "$@"; do
  case "$arg" in
    --with-storybook)
      WITH_STORYBOOK=true
      ;;
    --skip-seed)
      SKIP_SEED=true
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: Unknown option '$arg'" >&2
      usage
      exit 1
      ;;
  esac
done

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: Required command '$1' is not installed or not in PATH." >&2
    exit 1
  fi
}

kill_tree() {
  local pid="$1"
  local signal="${2:-TERM}"
  local child
  if command -v pgrep >/dev/null 2>&1; then
    while IFS= read -r child; do
      [[ -n "$child" ]] && kill_tree "$child" "$signal"
    done < <(pgrep -P "$pid" 2>/dev/null || true)
  fi
  if kill -0 "$pid" 2>/dev/null; then
    kill "-$signal" "$pid" 2>/dev/null || true
  fi
}

check_port_free() {
  local port="$1"
  local service_name="$2"
  if command -v lsof >/dev/null 2>&1; then
    local existing_pids
    existing_pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
    if [[ -n "$existing_pids" ]]; then
      echo "Error: Port $port ($service_name) is already in use by PID(s): $existing_pids" >&2
      echo "Free it with: kill -9 $existing_pids" >&2
      exit 1
    fi
  elif command -v ss >/dev/null 2>&1; then
    if ss -ltn "( sport = :$port )" 2>/dev/null | grep -q ":$port"; then
      echo "Error: Port $port ($service_name) is already in use." >&2
      echo "Inspect with: ss -ltnp '( sport = :$port )'" >&2
      exit 1
    fi
  else
    echo "[local-dev] Warning: Neither 'lsof' nor 'ss' is installed; skipping port $port ($service_name) availability check." >&2
  fi
}

cleanup() {
  local exit_code=$?
  trap - INT TERM EXIT
  if [[ ${#PIDS[@]} -gt 0 ]]; then
    echo ""
    echo "[local-dev] Shutting down local services..."
    for pid in "${PIDS[@]}"; do
      kill_tree "$pid" TERM
    done
    sleep 1
    for pid in "${PIDS[@]}"; do
      kill_tree "$pid" KILL
    done
    wait 2>/dev/null || true
  fi
  exit "$exit_code"
}

trap cleanup INT TERM EXIT

echo "[local-dev] Checking prerequisites..."
require_cmd docker
require_cmd node
require_cmd npm

if [[ ! -f "$ROOT_DIR/backend/.env" ]]; then
  echo "Error: Missing backend/.env. Copy backend/.env.example to backend/.env and configure Sandbox keys." >&2
  exit 1
fi

if [[ ! -f "$ROOT_DIR/frontend/.env" ]]; then
  echo "Error: Missing frontend/.env. Copy frontend/.env.example to frontend/.env and configure public settings." >&2
  exit 1
fi

check_port_free 3000 "Backend API"
check_port_free 5173 "Frontend SPA"
if [[ "$WITH_STORYBOOK" == true ]]; then
  check_port_free 6006 "Storybook"
fi

echo "[local-dev] Starting PostgreSQL 16 via Docker Compose..."
(cd "$ROOT_DIR" && docker compose up -d postgres)

echo "[local-dev] Waiting for PostgreSQL container to become healthy..."
for attempt in $(seq 1 30); do
  status="$(docker inspect --format='{{.State.Health.Status}}' checkout-postgres 2>/dev/null || echo "starting")"
  if [[ "$status" == "healthy" ]]; then
    echo "[local-dev] PostgreSQL is healthy."
    break
  fi
  if [[ "$attempt" -eq 30 ]]; then
    echo "Error: PostgreSQL did not become healthy within 60 seconds (status: $status)." >&2
    exit 1
  fi
  sleep 2
done

if [[ ! -d "$ROOT_DIR/backend/node_modules" ]]; then
  echo "[local-dev] Installing backend dependencies..."
  (cd "$ROOT_DIR/backend" && npm ci)
fi

if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
  echo "[local-dev] Installing frontend dependencies..."
  (cd "$ROOT_DIR/frontend" && npm ci)
fi

echo "[local-dev] Running Prisma generate and pending migrations..."
(cd "$ROOT_DIR/backend" && npx prisma generate && npx prisma migrate deploy)

if [[ "$SKIP_SEED" == false ]]; then
  echo "[local-dev] Seeding catalog products (idempotent)..."
  (cd "$ROOT_DIR/backend" && npm run prisma:seed)
fi

start_service() {
  local name="$1"
  local dir="$2"
  shift 2
  (
    cd "$dir"
    "$@" 2>&1 | sed -u "s/^/[$name] /"
  ) &
  PIDS+=("$!")
}

echo ""
echo "============================================================"
echo " Local environments starting:"
echo "   - PostgreSQL : 127.0.0.1:${POSTGRES_PORT:-5433}"
echo "   - Backend    : http://localhost:3000/api"
echo "   - Swagger    : http://localhost:3000/api/docs"
echo "   - Frontend   : http://localhost:5173"
if [[ "$WITH_STORYBOOK" == true ]]; then
  echo "   - Storybook  : http://localhost:6006"
fi
echo " Press Ctrl+C to stop app servers."
echo "============================================================"
echo ""

start_service "backend" "$ROOT_DIR/backend" npm run start:dev
start_service "frontend" "$ROOT_DIR/frontend" npm run dev

if [[ "$WITH_STORYBOOK" == true ]]; then
  start_service "storybook" "$ROOT_DIR/frontend" npm run storybook -- --no-open
fi

wait
