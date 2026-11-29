#!/usr/bin/env bash
set -euo pipefail

# End-to-end AWS deployment orchestrator:
#   1. Validates AWS CLI credentials and infra/.env configuration
#   2. Prepares the production NestJS + Prisma Lambda bundle
#   3. Deploys DatabaseStack, BackendStack, and FrontendStack via AWS CDK
#   4. Runs Prisma migrations and idempotent product seed against AWS RDS (TLS enforced)
#   5. Updates BackendStack CORS_ALLOWED_ORIGINS to the exact CloudFront HTTPS URL
#   6. Builds Frontend SPA against the live API Gateway URL, uploads to S3, and invalidates CloudFront

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
INFRA_DIR="$ROOT_DIR/infra"
OUTPUTS_FILE="$INFRA_DIR/.staging/cdk-outputs.json"

export PATH="$HOME/.local/bin:$PATH"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: Required command '$1' is not installed or not in PATH." >&2
    exit 1
  fi
}

require_cmd aws
require_cmd node
require_cmd npm

if [[ -f "$INFRA_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$INFRA_DIR/.env"
  set +a
fi

echo "[deploy-aws] Verifying AWS credentials (profile: ${AWS_PROFILE:-default}, region: ${AWS_REGION:-us-east-2})..."
aws sts get-caller-identity >/dev/null

for var in PAYMENT_GATEWAY_BASE_URL PAYMENT_GATEWAY_PUBLIC_KEY PAYMENT_GATEWAY_PRIVATE_KEY PAYMENT_GATEWAY_EVENTS_SECRET PAYMENT_GATEWAY_INTEGRITY_SECRET; do
  val="${!var:-}"
  if [[ -z "$val" || "$val" == *"replace_me"* || "$val" == *"placeholder"* ]]; then
    echo "Error: Environment variable $var must be set to a real Sandbox value in infra/.env before deploying." >&2
    exit 1
  fi
done

mkdir -p "$INFRA_DIR/.staging"

echo "[deploy-aws] Step 1/6: Preparing Lambda production bundle..."
"$ROOT_DIR/scripts/prepare-lambda-bundle.sh"

echo "[deploy-aws] Step 2/6: Deploying CDK stacks (DatabaseStack, BackendStack, FrontendStack)..."
(
  cd "$INFRA_DIR"
  if [[ ! -d node_modules ]]; then
    npm ci
  fi
  npx cdk deploy --all --require-approval never --outputs-file "$OUTPUTS_FILE"
)

read_output() {
  local stack_name="$1"
  local key="$2"
  node -e "
    const data = require(process.argv[1]);
    const val = data[process.argv[2]]?.[process.argv[3]];
    if (!val) process.exit(1);
    process.stdout.write(val);
  " "$OUTPUTS_FILE" "$stack_name" "$key"
}

ENV_NAME="${ENVIRONMENT_NAME:-prod}"
DB_STACK="CheckoutDatabaseStack-${ENV_NAME}"
BE_STACK="CheckoutBackendStack-${ENV_NAME}"
FE_STACK="CheckoutFrontendStack-${ENV_NAME}"

DB_ENDPOINT="$(read_output "$DB_STACK" "DbEndpoint")"
DB_PORT="$(read_output "$DB_STACK" "DbPort")"
DB_NAME="$(read_output "$DB_STACK" "DbName")"
DB_SECRET_ARN="$(read_output "$DB_STACK" "DbSecretArn")"
API_BASE_URL="$(read_output "$BE_STACK" "ApiBaseUrl")"
SWAGGER_URL="$(read_output "$BE_STACK" "SwaggerDocsUrl")"
FE_BUCKET="$(read_output "$FE_STACK" "FrontendBucketName")"
CF_DIST_ID="$(read_output "$FE_STACK" "CloudFrontDistributionId")"
FE_URL="$(read_output "$FE_STACK" "FrontendUrl")"

echo "[deploy-aws] Step 3/6: Resolving RDS credentials and applying Prisma migrations + seed..."
SECRET_JSON="$(aws secretsmanager get-secret-value --secret-id "$DB_SECRET_ARN" --query SecretString --output text)"
DB_USER="$(node -e 'console.log(JSON.parse(process.argv[1]).username)' "$SECRET_JSON")"
DB_PASS="$(node -e 'console.log(encodeURIComponent(JSON.parse(process.argv[1]).password))' "$SECRET_JSON")"
LIVE_DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@${DB_ENDPOINT}:${DB_PORT}/${DB_NAME}?schema=public&sslmode=require"

(
  cd "$ROOT_DIR/backend"
  DATABASE_URL="$LIVE_DATABASE_URL" npx prisma migrate deploy
  DATABASE_URL="$LIVE_DATABASE_URL" npm run prisma:seed
)

echo "[deploy-aws] Step 4/6: Locking BackendStack CORS_ALLOWED_ORIGINS to exact CloudFront URL ($FE_URL)..."
(
  cd "$INFRA_DIR"
  CORS_ALLOWED_ORIGINS="$FE_URL" npx cdk deploy "$BE_STACK" --require-approval never
)

echo "[deploy-aws] Step 5/6: Building Frontend SPA against live API Gateway URL..."
(
  cd "$ROOT_DIR/frontend"
  if [[ ! -d node_modules ]]; then
    npm ci
  fi
  VITE_API_BASE_URL="$API_BASE_URL" \
  VITE_PAYMENT_GATEWAY_BASE_URL="$PAYMENT_GATEWAY_BASE_URL" \
  VITE_PAYMENT_GATEWAY_PUBLIC_KEY="$PAYMENT_GATEWAY_PUBLIC_KEY" \
  npm run build
)

echo "[deploy-aws] Step 6/6: Syncing Frontend bundle to S3 and invalidating CloudFront..."
aws s3 sync "$ROOT_DIR/frontend/dist" "s3://${FE_BUCKET}" --delete
aws cloudfront create-invalidation --distribution-id "$CF_DIST_ID" --paths "/*" >/dev/null

echo ""
echo "============================================================"
echo " AWS Deployment Complete!"
echo "   - Frontend (CloudFront HTTPS) : $FE_URL"
echo "   - Backend API (HTTPS)         : $API_BASE_URL"
echo "   - Public Swagger Docs         : $SWAGGER_URL"
echo "============================================================"
