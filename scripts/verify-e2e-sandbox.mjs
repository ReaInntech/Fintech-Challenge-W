#!/usr/bin/env node
/**
 * End-to-End Sandbox Payment Gateway & Checkout API Verification Runner (Node 22 ESM).
 *
 * Usage:
 *   node scripts/verify-e2e-sandbox.mjs --api-base https://<api-id>.execute-api.<region>.amazonaws.com/api --confirm-live
 *   node scripts/verify-e2e-sandbox.mjs --api-base http://localhost:3000/api
 *
 * Reads PAYMENT_GATEWAY_BASE_URL and PAYMENT_GATEWAY_PUBLIC_KEY from environment variables
 * or local gitignored backend/.env (never prints or logs secret values).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFallback(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) {
    return map;
  }
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const idx = line.indexOf('=');
    if (idx > 0) {
      map[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  return map;
}

function parseApiBaseArg(argv) {
  const flagIndex = argv.indexOf('--api-base');
  if (flagIndex !== -1 && argv[flagIndex + 1]) {
    return argv[flagIndex + 1].replace(/\/+$/, '');
  }
  return (process.env.API_BASE_URL ?? 'http://localhost:3000/api').replace(/\/+$/, '');
}

function isLocalTarget(apiBase) {
  try {
    const { hostname } = new URL(apiBase);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

const fileEnv = loadEnvFallback(path.join(ROOT_DIR, 'backend/.env'));
const API_BASE = parseApiBaseArg(process.argv.slice(2));
const CONFIRM_LIVE = process.argv.includes('--confirm-live');

if (!isLocalTarget(API_BASE) && !CONFIRM_LIVE) {
  console.error(
    `Error: Target API (${API_BASE}) is non-local and this runner creates Sandbox transactions and decrements inventory. Re-run with --confirm-live to proceed.`,
  );
  process.exit(1);
}
const GW_BASE = (process.env.PAYMENT_GATEWAY_BASE_URL ?? fileEnv.PAYMENT_GATEWAY_BASE_URL ?? '').replace(
  /\/+$/,
  '',
);
const GW_PUBLIC_KEY = (
  process.env.PAYMENT_GATEWAY_PUBLIC_KEY ??
  fileEnv.PAYMENT_GATEWAY_PUBLIC_KEY ??
  ''
).trim();

if (!GW_BASE || !GW_PUBLIC_KEY || GW_PUBLIC_KEY.includes('replace_me')) {
  console.error(
    'Error: PAYMENT_GATEWAY_BASE_URL and PAYMENT_GATEWAY_PUBLIC_KEY must be set in env or local backend/.env.',
  );
  process.exit(1);
}

async function tokenizeSandboxCard(cardNumber, cardHolder) {
  const res = await fetch(`${GW_BASE}/tokens/cards`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GW_PUBLIC_KEY}`,
    },
    body: JSON.stringify({
      number: cardNumber,
      cvc: '123',
      exp_month: '12',
      exp_year: '29',
      card_holder: cardHolder,
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 201, `Expected 201 from gateway tokenizer, got ${res.status}`);
  assert.ok(body.data?.id?.startsWith('tok_'), 'Expected gateway card token starting with tok_');
  return {
    cardToken: body.data.id,
    brand: 'VISA',
    lastFour: body.data.last_four ?? cardNumber.slice(-4),
  };
}

async function createPendingTransaction(productId) {
  const res = await fetch(`${API_BASE}/transactions`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId,
      quantity: 1,
      customer: {
        fullName: 'E2E Sandbox Tester',
        email: 'e2e.tester@example.com',
        phone: '+573001234567',
      },
      shippingAddress: {
        address: 'Calle 100 # 15-20 Apto 402',
        city: 'Bogota',
        region: 'Cundinamarca',
        postalCode: '110111',
      },
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 201, `Expected 201 creating PENDING transaction, got ${res.status}`);
  assert.equal(body.status, 'PENDING');
  return body;
}

async function run() {
  console.log(`\n[E2E] Target API: ${API_BASE}`);

  // 1. Health + OWASP Security Headers
  const healthRes = await fetch(`${API_BASE}/health`);
  const healthBody = await healthRes.json();
  assert.equal(healthRes.status, 200);
  assert.equal(healthBody.status, 'ok');
  assert.equal(healthBody.database, 'up');
  assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('referrer-policy'), 'no-referrer');
  assert.ok(healthRes.headers.get('strict-transport-security')?.includes('max-age='));
  assert.ok(healthRes.headers.get('content-security-policy'));
  console.log('  [PASS] 1/6 GET /health -> 200 OK + database=up + OWASP headers verified');

  // 2. Public Swagger Docs
  const docsJsonRes = await fetch(`${API_BASE}/docs-json`);
  const docsJson = await docsJsonRes.json();
  assert.equal(docsJsonRes.status, 200);
  assert.ok(Object.keys(docsJson.paths ?? {}).length >= 10);
  console.log(
    `  [PASS] 2/6 GET /docs-json -> 200 OK (${Object.keys(docsJson.paths).length} documented endpoints)`,
  );

  // 3. Products + Live Merchant Acceptance Config
  const productsRes = await fetch(`${API_BASE}/products`);
  const productsData = await productsRes.json();
  assert.equal(productsRes.status, 200);
  assert.ok(productsData.items.length >= 4);
  const targetProduct = productsData.items.find((item) => item.stock >= 2);
  assert.ok(targetProduct, 'Expected at least one product with stock >= 2 for E2E verification');

  const configRes = await fetch(`${API_BASE}/transactions/config`);
  const configData = await configRes.json();
  assert.equal(configRes.status, 200);
  assert.ok(configData.acceptanceToken, 'Expected live presigned acceptanceToken');
  console.log(
    `  [PASS] 3/6 GET /products (${productsData.items.length} items) & /transactions/config (live acceptanceToken)`,
  );

  // 4. Real Sandbox APPROVED flow + atomic stock decrement + Delivery creation
  const stockBeforeApproved = targetProduct.stock;
  const approvedCard = await tokenizeSandboxCard('4242424242424242', 'APPROVED');
  const approvedTx = await createPendingTransaction(targetProduct.id);
  const approvedPayRes = await fetch(`${API_BASE}/transactions/${approvedTx.id}/pay`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cardToken: approvedCard.cardToken,
      acceptanceToken: configData.acceptanceToken,
      acceptPersonalAuthToken: configData.personalDataAuthToken ?? undefined,
      installments: 1,
      cardBrand: approvedCard.brand,
      cardLastFour: approvedCard.lastFour,
    }),
  });
  const approvedOutcome = await approvedPayRes.json();
  assert.equal(approvedPayRes.status, 200);
  assert.equal(approvedOutcome.transaction.status, 'APPROVED');
  assert.ok(approvedOutcome.transaction.gatewayTransactionId);
  assert.ok(approvedOutcome.delivery?.trackingCode);

  const productAfterApproved = await (await fetch(`${API_BASE}/products/${targetProduct.id}`)).json();
  assert.equal(productAfterApproved.stock, stockBeforeApproved - 1);
  console.log(
    `  [PASS] 4/6 APPROVED flow -> ref=${approvedOutcome.transaction.reference}, gatewayId=${approvedOutcome.transaction.gatewayTransactionId}, delivery=${approvedOutcome.delivery.trackingCode}, stock ${stockBeforeApproved} -> ${productAfterApproved.stock}`,
  );

  // 5. Real Sandbox DECLINED flow (fresh acceptanceToken + Sandbox declined card) + unchanged stock
  const freshConfigData = await (await fetch(`${API_BASE}/transactions/config`)).json();
  const stockBeforeDeclined = productAfterApproved.stock;
  const declinedCard = await tokenizeSandboxCard('4111111111111111', 'DECLINED');
  const declinedTx = await createPendingTransaction(targetProduct.id);
  const declinedPayRes = await fetch(`${API_BASE}/transactions/${declinedTx.id}/pay`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cardToken: declinedCard.cardToken,
      acceptanceToken: freshConfigData.acceptanceToken,
      acceptPersonalAuthToken: freshConfigData.personalDataAuthToken ?? undefined,
      installments: 1,
      cardBrand: declinedCard.brand,
      cardLastFour: declinedCard.lastFour,
    }),
  });
  const declinedOutcome = await declinedPayRes.json();
  assert.equal(declinedPayRes.status, 200, `Expected 200 on DECLINED pay, got ${declinedPayRes.status}: ${JSON.stringify(declinedOutcome)}`);
  assert.equal(declinedOutcome.transaction.status, 'DECLINED');
  assert.equal(declinedOutcome.delivery, null);

  const productAfterDeclined = await (await fetch(`${API_BASE}/products/${targetProduct.id}`)).json();
  assert.equal(productAfterDeclined.stock, stockBeforeDeclined);
  console.log(
    `  [PASS] 5/6 DECLINED flow -> ref=${declinedOutcome.transaction.reference}, gatewayId=${declinedOutcome.transaction.gatewayTransactionId}, delivery=null, stock unchanged (${productAfterDeclined.stock})`,
  );

  // 6. State-transition / Idempotency guard (paying an already-settled tx -> 409 Conflict)
  // Fetch a fresh acceptanceToken first so 409 is guaranteed to come from the Backend
  // state-transition guard rather than a consumed acceptance token.
  const duplicateConfigRes = await fetch(`${API_BASE}/transactions/config`);
  const duplicateConfigData = await duplicateConfigRes.json();
  assert.equal(duplicateConfigRes.status, 200);
  assert.ok(duplicateConfigData.acceptanceToken, 'Expected fresh acceptanceToken for duplicate check');

  const duplicatePayRes = await fetch(`${API_BASE}/transactions/${approvedTx.id}/pay`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cardToken: approvedCard.cardToken,
      acceptanceToken: duplicateConfigData.acceptanceToken,
      acceptPersonalAuthToken: duplicateConfigData.personalDataAuthToken ?? undefined,
      installments: 1,
      cardBrand: approvedCard.brand,
      cardLastFour: approvedCard.lastFour,
    }),
  });
  const duplicatePayBody = await duplicatePayRes.json();
  assert.equal(duplicatePayRes.status, 409);
  assert.equal(duplicatePayBody.code, 'INVALID_STATE_TRANSITION');
  const productAfterDuplicate = await (await fetch(`${API_BASE}/products/${targetProduct.id}`)).json();
  assert.equal(productAfterDuplicate.stock, stockBeforeDeclined);
  console.log(
    '  [PASS] 6/6 Duplicate payment guard -> 409 Conflict (INVALID_STATE_TRANSITION) with fresh token, stock untouched\n',
  );
  console.log('[E2E] ALL 6 LIVE SANDBOX CHECKS PASSED!');
}

run().catch((error) => {
  console.error('\n[E2E] FAILED:', error);
  process.exit(1);
});

