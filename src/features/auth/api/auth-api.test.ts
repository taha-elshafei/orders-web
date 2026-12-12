// Unit tests: auth API client (T010) — TDD: written FIRST. `request` from
// lib/http is stubbed at the module boundary (Principle V: real-network
// behavior is verified by Playwright E2E).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../../../lib/http.js';
import type { HttpResult } from '../../../lib/http.js';
import {
  clearAccessToken,
  forgotPassword,
  getAccessToken,
  login,
  logout,
  me,
  refresh,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
  type PublicUser,
} from './auth-api.js';

vi.mock('../../../lib/http.js', () => ({ request: vi.fn() }));

const mockedRequest = vi.mocked(request);

function ok(data: unknown, status = 200) {
  return { status, data, correlationId: null };
}

const user: PublicUser = {
  id: '3f1c9e2a-0000-4000-8000-000000000001',
  name: 'Abdullah',
  email: 'a@b.com',
  role: 'customer',
  emailVerified: true,
};

beforeEach(() => {
  mockedRequest.mockReset();
  clearAccessToken();
});

describe('auth-api', () => {
  it('register → POST /api/auth/register with the body', async () => {
    mockedRequest.mockResolvedValue(ok({ user }));
    const result = await register({ name: 'Abdullah', email: 'a@b.com', password: 'pw123456' });

    expect(mockedRequest).toHaveBeenCalledWith('/api/auth/register', {
      method: 'POST',
      body: { name: 'Abdullah', email: 'a@b.com', password: 'pw123456' },
    });
    expect(result.user.email).toBe('a@b.com');
  });

  it('login stores the access token in memory and returns the user only', async () => {
    mockedRequest.mockResolvedValue(
      ok({ user, accessToken: 'access-1', refreshToken: 'should-be-ignored' }),
    );

    const result = await login({ email: 'a@b.com', password: 'pw123456' });

    expect(result.user.id).toBe(user.id);
    expect(getAccessToken()).toBe('access-1');
    expect(Object.keys(result)).not.toContain('refreshToken');
  });

  it('refresh sends an EMPTY body (cookie-only) and stores the new token', async () => {
    mockedRequest.mockResolvedValue(ok({ accessToken: 'access-2', refreshToken: 'x' }));

    await refresh();

    expect(mockedRequest).toHaveBeenCalledWith('/api/auth/refresh', { method: 'POST' });
    expect(getAccessToken()).toBe('access-2');
  });

  it('refresh is SINGLE-FLIGHT: concurrent callers share ONE request (StrictMode boot)', async () => {
    let resolveRequest: ((value: HttpResult<unknown>) => void) | undefined;
    mockedRequest.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const first = refresh();
    const second = refresh();
    expect(second).toBe(first); // the very same promise
    expect(mockedRequest).toHaveBeenCalledTimes(1);

    resolveRequest?.(ok({ accessToken: 'access-3' }));
    await Promise.all([first, second]);

    expect(mockedRequest).toHaveBeenCalledTimes(1); // replay would revoke the family
    expect(getAccessToken()).toBe('access-3');

    // After settling, the next refresh is a NEW request (no stale promise).
    mockedRequest.mockResolvedValue(ok({ accessToken: 'access-4' }));
    await refresh();
    expect(mockedRequest).toHaveBeenCalledTimes(2);
    expect(getAccessToken()).toBe('access-4');
  });

  it('me sends the bearer token', async () => {
    mockedRequest.mockResolvedValue(ok({ accessToken: 'tok-me' }));
    await refresh();
    mockedRequest.mockResolvedValue(ok({ user }));
    await me();
    expect(mockedRequest).toHaveBeenLastCalledWith('/api/users/me', { token: 'tok-me' });
  });

  it('logout sends the bearer token and clears the in-memory token', async () => {
    mockedRequest.mockResolvedValue(ok({ accessToken: 'tok-out' }));
    await refresh();
    mockedRequest.mockResolvedValue(ok(null, 204));
    await logout();
    expect(mockedRequest).toHaveBeenLastCalledWith('/api/auth/logout', {
      method: 'POST',
      token: 'tok-out',
    });
    expect(getAccessToken()).toBeNull();
  });

  it('verify / resend / forgot / reset hit their exact endpoints', async () => {
    mockedRequest.mockResolvedValue(ok({ verified: true }));
    await verifyEmail({ email: 'a@b.com', code: '123456' });
    expect(mockedRequest).toHaveBeenLastCalledWith('/api/auth/verify-email', {
      method: 'POST',
      body: { email: 'a@b.com', code: '123456' },
    });

    mockedRequest.mockResolvedValue(ok({ sent: true }, 202));
    await resendVerification('a@b.com');
    expect(mockedRequest).toHaveBeenLastCalledWith('/api/auth/resend-verification', {
      method: 'POST',
      body: { email: 'a@b.com' },
    });

    await forgotPassword('a@b.com');
    expect(mockedRequest).toHaveBeenLastCalledWith('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'a@b.com' },
    });

    mockedRequest.mockResolvedValue(ok({ reset: true }));
    await resetPassword({ email: 'a@b.com', code: '654321', password: 'new-pass-9' });
    expect(mockedRequest).toHaveBeenLastCalledWith('/api/auth/reset-password', {
      method: 'POST',
      body: { email: 'a@b.com', code: '654321', password: 'new-pass-9' },
    });
  });
});
