// Unit tests: orders API client — the Stripe return is confirmed through a
// SINGLE-FLIGHT so React StrictMode's doubled effect (and a refresh landing on
// the same return URL) can't send two confirms for the same session. `request`
// from lib/http is stubbed at the module boundary; real-network behavior
// belongs to Playwright E2E.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../../../lib/http.js';
import type { HttpResult } from '../../../lib/http.js';
import { confirmPayment, type Order } from './orders-api.js';

vi.mock('../../../lib/http.js', () => ({ request: vi.fn() }));

const mockedRequest = vi.mocked(request);

function ok(data: { order: Order }): HttpResult<{ order: Order }> {
  return { status: 201, data, correlationId: null };
}

const order: Order = {
  id: '9a0d7c4e-0000-4000-8000-000000000001',
  reference: 'ORD-TEST01',
  restaurant: { id: '11111111-1111-4111-8111-111111111111', name: 'Cairo Grill' },
  status: 'placed',
  paymentMethod: 'card',
  paymentState: 'paid',
  paymentReference: 'pi_test_1',
  deliveryAddress: '12 Talaat Harb St, Cairo',
  deliveryPhone: '+201234567890',
  totalPiastres: 5500,
  placedAt: '2026-11-22T00:00:00.000Z',
  lines: [],
};

beforeEach(() => {
  mockedRequest.mockReset();
});

describe('confirmPayment', () => {
  it('POSTs the session id and returns the order', async () => {
    mockedRequest.mockResolvedValue(ok({ order }));

    const result = await confirmPayment('cs_test_1');

    expect(mockedRequest).toHaveBeenCalledWith('/api/orders/payment-confirm', {
      method: 'POST',
      body: { sessionId: 'cs_test_1' },
    });
    expect(result.id).toBe(order.id);
  });

  it('is SINGLE-FLIGHT per session: concurrent callers share ONE request (StrictMode return)', async () => {
    let resolveRequest: ((value: HttpResult<{ order: Order }>) => void) | undefined;
    mockedRequest.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const first = confirmPayment('cs_test_race');
    const second = confirmPayment('cs_test_race');
    expect(second).toBe(first); // the very same promise
    expect(mockedRequest).toHaveBeenCalledTimes(1);

    resolveRequest?.(ok({ order }));
    await Promise.all([first, second]);

    expect(mockedRequest).toHaveBeenCalledTimes(1);
    expect((await first).id).toBe(order.id);

    // After settling, the next confirm is a NEW request (no stale promise).
    mockedRequest.mockResolvedValue(ok({ order }));
    await confirmPayment('cs_test_race');
    expect(mockedRequest).toHaveBeenCalledTimes(2);
  });

  it('keeps DIFFERENT sessions independent', async () => {
    mockedRequest.mockResolvedValue(ok({ order }));

    await Promise.all([confirmPayment('cs_a'), confirmPayment('cs_b')]);

    expect(mockedRequest).toHaveBeenCalledTimes(2);
  });

  it('clears the in-flight entry on failure so a retry reaches the server', async () => {
    mockedRequest.mockRejectedValueOnce(new Error('network down'));
    await expect(confirmPayment('cs_test_retry')).rejects.toThrow('network down');

    mockedRequest.mockResolvedValueOnce(ok({ order }));
    const retried = await confirmPayment('cs_test_retry');

    expect(retried.id).toBe(order.id);
    expect(mockedRequest).toHaveBeenCalledTimes(2);
  });
});
