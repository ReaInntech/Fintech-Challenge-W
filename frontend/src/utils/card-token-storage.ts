export const CARD_TOKEN_STORAGE_KEY = 'checkout_card_token_v1';
export const DEFAULT_CARD_TOKEN_TTL_MS = 15 * 60 * 1000;

interface PersistedCardTokenPayload {
  readonly version: 1;
  readonly cardToken: string;
  readonly expiresAt: number;
}

/**
 * Persists ONLY the opaque, single-use gateway card token (e.g. "tok_...") in tab-scoped
 * sessionStorage with a short expiration window (ADR-028).
 * Raw PAN, expiration date, and CVC are NEVER accepted or written to any browser storage.
 */
export function saveCardToken(
  cardToken: string,
  nowMs: number = Date.now(),
  ttlMs: number = DEFAULT_CARD_TOKEN_TTL_MS,
  storage: Storage | undefined = getSafeSessionStorage(),
): void {
  const trimmed = cardToken.trim();
  if (!storage || !trimmed) {
    return;
  }

  const payload: PersistedCardTokenPayload = {
    version: 1,
    cardToken: trimmed,
    expiresAt: nowMs + Math.max(1000, ttlMs),
  };

  try {
    storage.setItem(CARD_TOKEN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Gracefully ignore sessionStorage quota or private-browsing errors
  }
}

export function loadValidCardToken(
  nowMs: number = Date.now(),
  storage: Storage | undefined = getSafeSessionStorage(),
): string | null {
  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem(CARD_TOKEN_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedCardTokenPayload>;
    if (
      parsed.version !== 1 ||
      typeof parsed.cardToken !== 'string' ||
      !parsed.cardToken.trim() ||
      typeof parsed.expiresAt !== 'number' ||
      !Number.isFinite(parsed.expiresAt) ||
      nowMs >= parsed.expiresAt
    ) {
      clearCardToken(storage);
      return null;
    }

    return parsed.cardToken.trim();
  } catch {
    clearCardToken(storage);
    return null;
  }
}

export function clearCardToken(storage: Storage | undefined = getSafeSessionStorage()): void {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(CARD_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore sessionStorage removal errors
  }
}

function getSafeSessionStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : undefined;
  } catch {
    return undefined;
  }
}
