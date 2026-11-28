#!/usr/bin/env bash
set -euo pipefail

# Stops the local Docker PostgreSQL database stack.
# Pass --clean-volumes to also remove local PostgreSQL data volumes.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CLEAN_VOLUMES=false

for arg in "$@"; do
  case "$arg" in
    --clean-volumes)
      CLEAN_VOLUMES=true
      ;;
    -h|--help)
      echo "Usage: ./scripts/stop-local.sh [--clean-volumes]"
      exit 0
      ;;
    *)
      echo "Error: Unknown option '$arg'" >&2
      exit 1
      ;;
  esac
done

cd "$ROOT_DIR"

if [[ "$CLEAN_VOLUMES" == true ]]; then
  echo "[local-dev] Stopping Docker Compose stack and removing database volumes..."
  docker compose down -v
else
  echo "[local-dev] Stopping Docker Compose PostgreSQL container..."
  docker compose down
fi

echo "[local-dev] Done."
