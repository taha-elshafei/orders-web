// Unit tests: fetch wrapper (T008) — TDD: written FIRST. fetch is stubbed at
// the network boundary; real-network behavior is covered by Playwright E2E.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error.js';
import { request, setSessionExpiredHandler } from './http.js';


function jsonResponse(status: number, body: unknown, correlationId?: string): Response {
  const headers: Record<string, string> = {};
  if (correlationId !== undefined) headers['x-correlation-id'] = correlationId;
  return status === 204
    ? new Response(null, { status, headers })
    : Response.json(body, { status, headers });
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  setSessionExpiredHandler(null);
});

describe('request', () => {
  it('sends credentials:include + JSON body to the configured API base', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }, 'corr-1'));

    await request('/api/auth/login', { method: 'POST', body: { email: 'a@b.com' } });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:3000/api/auth/login');
    expect(init.credentials).toBe('include');
    expect(init.method).toBe('POST');
    expect(init.body as string).toBe(JSON.stringify({ email: 'a@b.com' }));
  });
  it('attaches the bearer token when provided', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { user: {} }));

    await request('/api/users/me', { token: 'tok-1' });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok-1');
  });

  it('returns parsed data + correlation id on success', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { pong: true }, 'corr-9'));

    const result = await request<{ pong: boolean }>('/api/health');

    expect(result.status).toBe(200);
    expect(result.data).toEqual({ pong: true });
    expect(result.correlationId).toBe('corr-9');
  });

  it('resolves 204 with no body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(204, null));

    const result = await request('/api/auth/logout', { method: 'POST', token: 'tok' });

    expect(result.status).toBe(204);
    expect(result.data).toBeNull();
  });

  it('throws a typed ApiError carrying the server code + correlation id', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(401, {
        error: { code: 'AUTH_INVALID_CREDENTIALS', message: 'No.', details: [] },
      }, 'corr-5'),
    );

    const err = await request('/api/auth/login', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );

    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('AUTH_INVALID_CREDENTIALS');
    expect((err as ApiError).kind).toBe('api');
    expect((err as ApiError).correlationId).toBe('corr-5');
  });

  it('maps a rejected fetch to the network kind (FR-013)', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const err = await request('/api/health').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).kind).toBe('network');
  });

  it('fires the session-expired hook ONLY for token-carrying calls', async () => {
    const hook = vi.fn();
    setSessionExpiredHandler(hook);

    // Authenticated call → hook fires.
    fetchMock.mockResolvedValue(
      jsonResponse(401, { error: { code: 'SESSION_EXPIRED', message: 'Ended.', details: [] } }),
    );
    await request('/api/users/me', { token: 'tok' }).catch(() => undefined);
    expect(hook).toHaveBeenCalledTimes(1);

    // Anonymous call (login) → hook must NOT fire (boot refresh is normal).
    hook.mockClear();
    await request('/api/auth/login', { method: 'POST', body: {} }).catch(() => undefined);
    expect(hook).not.toHaveBeenCalled();
  });
});
