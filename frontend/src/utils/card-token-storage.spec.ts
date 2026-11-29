import {
  CARD_TOKEN_STORAGE_KEY,
  clearCardToken,
  loadValidCardToken,
  saveCardToken,
} from './card-token-storage';

describe('sessionStorage opaque card token helper (ADR-028)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('saves and loads a valid unexpired opaque cardToken', () => {
    saveCardToken('tok_sandbox_abc123', 1_000, 60_000);
    expect(loadValidCardToken(30_000)).toBe('tok_sandbox_abc123');
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toContain('tok_sandbox_abc123');
  });

  it('returns null and purges storage when cardToken has expired or is malformed', () => {
    saveCardToken('tok_expired_1', 1_000, 5_000);
    expect(loadValidCardToken(6_000)).toBeNull();
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();

    window.sessionStorage.setItem(CARD_TOKEN_STORAGE_KEY, '{invalid-json');
    expect(loadValidCardToken()).toBeNull();
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();

    window.sessionStorage.setItem(
      CARD_TOKEN_STORAGE_KEY,
      JSON.stringify({ version: 2, cardToken: 'tok_valid_1', expiresAt: Date.now() + 10_000 }),
    );
    expect(loadValidCardToken()).toBeNull();

    // Rejects non-tok_ values (including accidental raw card numbers) on both save and load
    saveCardToken('4242424242424242');
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();

    window.sessionStorage.setItem(
      CARD_TOKEN_STORAGE_KEY,
      JSON.stringify({ version: 1, cardToken: '4242424242424242', expiresAt: Date.now() + 10_000 }),
    );
    expect(loadValidCardToken()).toBeNull();
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('ignores blank tokens, missing storage, and storage exceptions safely', () => {
    saveCardToken('   ');
    expect(window.sessionStorage.getItem(CARD_TOKEN_STORAGE_KEY)).toBeNull();

    const noStorage = null as unknown as Storage;
    expect(() => saveCardToken('tok_valid_1', 1000, 5000, noStorage)).not.toThrow();
    expect(loadValidCardToken(1000, noStorage)).toBeNull();
    expect(() => clearCardToken(noStorage)).not.toThrow();

    const brokenStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;

    expect(() => saveCardToken('tok_valid_1', 1000, 5000, brokenStorage)).not.toThrow();
    expect(loadValidCardToken(1000, brokenStorage)).toBeNull();
    expect(() => clearCardToken(brokenStorage)).not.toThrow();
  });

  it('handles blocked window.sessionStorage getter gracefully', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });

    try {
      expect(loadValidCardToken()).toBeNull();
      expect(() => saveCardToken('tok_blocked')).not.toThrow();
      expect(() => clearCardToken()).not.toThrow();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'sessionStorage', originalDescriptor);
      }
    }
  });
});
