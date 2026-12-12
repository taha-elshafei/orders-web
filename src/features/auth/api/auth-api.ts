/**
 * Auth API client (T010) — the 8 endpoint calls of
 * contracts/api-client.md plus boot `me()`. The access token lives ONLY in
 * this module's memory (constitution III): never exported to storage, never
 * rendered, never logged. The refresh token is invisible to the client —
 * the API-managed httpOnly cookie carries it.
 */
import { request } from '../../../lib/http.js';

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  emailVerified: boolean;
};

let accessToken: string | null = null;

/** The in-memory access token — for authenticated calls only. */
export function getAccessToken(): string | null {
  return accessToken;
}

export function clearAccessToken(): void {
  accessToken = null;
}

function storeAccessToken(token: unknown): void {
  accessToken = typeof token === 'string' && token.length > 0 ? token : null;
}

export type RegisterInput = { name: string; email: string; password: string };
export type Credentials = { email: string; password: string };

/** POST /api/auth/register → 201 { user }. */
export async function register(input: RegisterInput): Promise<{ user: PublicUser }> {
  const result = await request<{ user: PublicUser }>('/api/auth/register', {
    method: 'POST',
    body: input,
  });
  return { user: result.data.user };
}

/** POST /api/auth/verify-email → 200 { verified: true } (emailed 6-digit code). */
export async function verifyEmail(input: { email: string; code: string }): Promise<{ verified: true }> {
  const result = await request<{ verified: true }>('/api/auth/verify-email', {
    method: 'POST',
    body: input,
  });
  return { verified: result.data.verified };
}

/** POST /api/auth/resend-verification → always 202 { sent: true }. */
export async function resendVerification(email: string): Promise<{ sent: true }> {
  await request<{ sent: true }>('/api/auth/resend-verification', {
    method: 'POST',
    body: { email },
  });
  return { sent: true };
}

/**
 * POST /api/auth/login → 200 { user, accessToken, refreshToken }.
 * Stores the access token in memory; IGNORES the body's refreshToken — the
 * API already set the httpOnly cookie (contract: cookie is the only transport
 * the client relies on).
 */
export async function login(input: Credentials): Promise<{ user: PublicUser }> {
  const result = await request<{
    user: PublicUser;
    accessToken: string;
    refreshToken?: string;
  }>('/api/auth/login', { method: 'POST', body: input });
  storeAccessToken(result.data.accessToken);
  return { user: result.data.user };
}

/**
 * POST /api/auth/refresh → 200 { accessToken, refreshToken }. Sends an EMPTY
 * body: browsers authenticate via the cookie alone (cookie-only transport).
 *
 * SINGLE-FLIGHT: refresh tokens rotate and a replay revokes the whole session
 * family (server-side theft detection). React StrictMode mounts effects twice
 * in dev — and two tabs can boot together — so concurrent callers MUST share
 * ONE request instead of presenting the same cookie twice (which the API
 * would rightly treat as a replay).
 */
let refreshInFlight: Promise<void> | null = null;

export function refresh(): Promise<void> {
  if (refreshInFlight !== null) return refreshInFlight;
  refreshInFlight = request<{ accessToken: string; refreshToken?: string }>(
    '/api/auth/refresh',
    { method: 'POST' },
  )
    .then((result) => {
      storeAccessToken(result.data.accessToken);
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

/** GET /api/users/me → 200 { user } — restores who is signed in after boot. */
export async function me(): Promise<{ user: PublicUser }> {
  const result = await request<{ user: PublicUser }>('/api/users/me', { token: accessToken ?? undefined });
  return { user: result.data.user };
}

/** POST /api/auth/logout → 204 — ends the CURRENT session (device-only). */
export async function logout(): Promise<void> {
  await request<null>('/api/auth/logout', { method: 'POST', token: accessToken ?? undefined });
  clearAccessToken();
}

/** POST /api/auth/forgot-password → always 202 { sent: true } (no leak). */
export async function forgotPassword(email: string): Promise<{ sent: true }> {
  await request<{ sent: true }>('/api/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
  return { sent: true };
}

/** POST /api/auth/reset-password → 200 { reset: true }; revokes all sessions. */
export async function resetPassword(input: {
  email: string;
  code: string;
  password: string;
}): Promise<{ reset: true }> {
  const result = await request<{ reset: true }>('/api/auth/reset-password', {
    method: 'POST',
    body: input,
  });
  return { reset: result.data.reset };
}
