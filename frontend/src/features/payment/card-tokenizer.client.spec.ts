import { tokenizeCardDirect } from './card-tokenizer.client';
import { ApiError, EphemeralCardInput } from './payment.types';

const SAMPLE_CARD: EphemeralCardInput = {
  number: '4242424242424242',
  expMonth: '12',
  expYear: '29',
  cvc: '123',
  cardHolder: 'LAURA GOMEZ',
  installments: 1,
  cardBrand: 'VISA',
  cardLastFour: '4242',
};

function makeJsonResponse(body: unknown, status = 201): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

describe('card-tokenizer.client', () => {
  it('tokenizes card directly with Payment Gateway public key and normalizes response', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      makeJsonResponse({
        status: 'CREATED',
        data: { id: 'tok_test_abc123', brand: 'VISA', last_four: '4242' },
      }),
    );

    const result = await tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: fetchMock });
    expect(result).toEqual({
      cardToken: 'tok_test_abc123',
      brand: 'VISA',
      lastFour: '4242',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://sandbox-gateway.test/v1/tokens/cards',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer pub_test_mock_key',
        }),
      }),
    );
  });

  it('normalizes MASTERCARD brand and falls back cleanly when brand/last_four omitted', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        makeJsonResponse({ data: { id: 'tok_mc_1', brand: 'MASTERCARD', last_four: '5100' } }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse({ data: { id: 'tok_fb_2', brand: 'OTHER', last_four: 'bad' } }),
      );

    const mc = await tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: fetchMock });
    expect(mc.brand).toBe('MASTERCARD');
    expect(mc.lastFour).toBe('5100');

    const fallback = await tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: fetchMock });
    expect(fallback.brand).toBe('VISA');
    expect(fallback.lastFour).toBe('4242');
  });

  it('fails fast when gateway configuration is missing', async () => {
    await expect(
      tokenizeCardDirect(SAMPLE_CARD, { gatewayBaseUrl: '', publicKey: '' }),
    ).rejects.toMatchObject({
      code: 'GATEWAY_CONFIG_MISSING',
    });
  });

  it('throws ApiError on gateway validation errors, reason errors, network failures, and missing token ID', async () => {
    const fieldErr = jest
      .fn()
      .mockResolvedValue(
        makeJsonResponse(
          { error: { messages: { number: ['Card number is invalid'], exp_year: ['Expired'] } } },
          422,
        ),
      );
    await expect(tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: fieldErr })).rejects.toThrow(
      'Card number is invalid. Expired',
    );

    const reasonErr = jest
      .fn()
      .mockResolvedValue(makeJsonResponse({ error: { reason: 'Unauthorized public key' } }, 401));
    await expect(tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: reasonErr })).rejects.toThrow(
      'Unauthorized public key',
    );

    const nonJsonErr = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.reject(new Error('invalid')),
    } as unknown as Response);
    await expect(tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: nonJsonErr })).rejects.toThrow(
      'No se pudo tokenizar la tarjeta (código 500).',
    );

    const emptyId = jest.fn().mockResolvedValue(makeJsonResponse({ data: {} }, 200));
    await expect(tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: emptyId })).rejects.toMatchObject({
      code: 'INVALID_TOKEN_RESPONSE',
    });

    const netErr = jest.fn().mockRejectedValue(new Error('offline'));
    await expect(tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: netErr })).rejects.toBeInstanceOf(
      ApiError,
    );

    const blankMessagesErr = jest
      .fn()
      .mockResolvedValue(makeJsonResponse({ error: { messages: { number: ['   '] } } }, 422));
    await expect(tokenizeCardDirect(SAMPLE_CARD, { fetchImpl: blankMessagesErr })).rejects.toThrow(
      'No se pudo tokenizar la tarjeta (código 422).',
    );
  });

  it('falls back to card brand when gateway omits brand and uses global fetch by default', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        makeJsonResponse({ data: { id: 'tok_default_1' } }, 201),
      ) as unknown as typeof fetch;

    try {
      const result = await tokenizeCardDirect(SAMPLE_CARD);
      expect(result).toEqual({
        cardToken: 'tok_default_1',
        brand: 'VISA',
        lastFour: '4242',
      });
    } finally {
      global.fetch = originalFetch;
    }
  });
});
