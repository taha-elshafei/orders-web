/**
 * Typed fetch wrapper (T008) — the single HTTP choke point per
 * contracts/api-client.md: base URL from VITE_API_URL, `credentials: 'include'`
 * on EVERY call (httpOnly cookie flow), 10s timeout, JSON in/out,
 * x-correlation-id capture, and the session-expiry hook (R9) fired ONLY for
 * token-carrying (authenticated) calls.
 */
import { networkError, parseApiError } from './api-error.js';

const RAW_API_BASE: unknown = import.meta.env.VITE_API_URL;
const LOCAL_API_BASE = 'http://localhost:3000';
/**
 * Live API origin for production builds. Vite inlines this at build time, so
 * the deployed bundle always talks to the live Render API regardless of what
 * the host's build environment still carries from an earlier deployment.
 */
const PROD_API_BASE = 'https://orders-ffyg.onrender.com';
const API_BASE: string = import.meta.env.DEV
  ? typeof RAW_API_BASE === 'string' && RAW_API_BASE.length > 0
    ? RAW_API_BASE
    : LOCAL_API_BASE
  : PROD_API_BASE;

const DEFAULT_TIMEOUT_MS = 10_000;

/** Codes that mean the session is unusable — mapped globally by R9. */
export const SESSION_EXPIRED_CODES = [
  'SESSION_EXPIRED',
  'AUTH_TOKEN_EXPIRED',
  'AUTH_TOKEN_INVALID',
  'AUTH_TOKEN_REQUIRED',
] as const;

type SessionExpiredHook = () => void;
let onSessionExpired: SessionExpiredHook | null = null;

/** Registers the global session-expiry handler (wired by the session context). */
export function setSessionExpiredHandler(hook: SessionExpiredHook | null): void {
  onSessionExpired = hook;
}

export type HttpResult<T> = {
  status: number;
  data: T;
  correlationId: string | null;
};

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON-serializable body — sent as application/json. */
  body?: unknown;
  /** Access token for authenticated calls; enables the R9 hook for them. */
  token?: string;
  timeoutMs?: number;
  /** Extra request headers (e.g. Idempotency-Key) — merged last. */
  headers?: Record<string, string>;
};

function buildHeaders(options: RequestOptions): Record<string, string> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.token !== undefined && options.token.length > 0) {
    headers.authorization = `Bearer ${options.token}`;
  }
  return { ...headers, ...options.headers };
}

export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<HttpResult<T>> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers: buildHeaders(options),
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'include',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error: unknown) {
    throw networkError(error);
  }

  const correlationId = response.headers.get('x-correlation-id');

  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null; // non-JSON error page → generic api error
    }
    const apiError = parseApiError(response.status, body, correlationId);
    // R9: the global handler fires ONLY for authenticated calls — a failed
    // anonymous call (boot refresh, login) is a normal screen state, not a
    // session end.
    if (
      onSessionExpired !== null &&
      options.token !== undefined &&
      (SESSION_EXPIRED_CODES as readonly string[]).includes(apiError.code)
    ) {
      onSessionExpired();
    }
    throw apiError;
  }

  if (response.status === 204) {
    return { status: 204, data: null as T, correlationId };
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data: data as T, correlationId };
}
