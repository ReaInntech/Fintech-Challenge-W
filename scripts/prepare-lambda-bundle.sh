#!/usr/bin/env bash
set -euo pipefail

# Builds a clean, production-only AWS Lambda bundle for the NestJS + Prisma backend
# under infra/.staging/backend-lambda/ targeting Node.js 22 on x86_64 Linux (rhel-openssl-3.0.x).

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
STAGE_DIR="$ROOT_DIR/infra/.staging/backend-lambda"

echo "[lambda-bundle] Building NestJS backend..."
(
  cd "$BACKEND_DIR"
  if [[ ! -d node_modules ]]; then
    npm ci
  fi
  npx prisma generate
  npm run build
)

echo "[lambda-bundle] Preparing clean staging directory: $STAGE_DIR"
rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR"

cp -R "$BACKEND_DIR/dist" "$STAGE_DIR/dist"
cp -R "$BACKEND_DIR/prisma" "$STAGE_DIR/prisma"
cp "$BACKEND_DIR/package.json" "$STAGE_DIR/package.json"
cp "$BACKEND_DIR/package-lock.json" "$STAGE_DIR/package-lock.json"

echo "[lambda-bundle] Installing production dependencies and Prisma Linux engine..."
(
  cd "$STAGE_DIR"
  npm ci --omit=dev --ignore-scripts
  # Generate Prisma client using the backend dev prisma CLI targeting rhel-openssl-3.0.x
  "$BACKEND_DIR/node_modules/.bin/prisma" generate --schema="$STAGE_DIR/prisma/schema.prisma"
)

# Remove non-Linux macOS/Windows query engines from the Lambda zip to reduce package size
find "$STAGE_DIR/node_modules/.prisma" -type f \( -name "*darwin*" -o -name "*.dll.node" \) -delete 2>/dev/null || true

echo "[lambda-bundle] Staging complete: $(du -sh "$STAGE_DIR" | awk '{print $1}')"
