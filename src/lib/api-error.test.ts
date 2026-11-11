// Unit tests: typed API error parsing (T007) — TDD: written FIRST.
import { describe, expect, it } from 'vitest';
import { ApiError, networkError, parseApiError } from './api-error.js';

const envelope = {
  error: {
    code: 'AUTH_INVALID_CREDENTIALS',
    message: 'Credentials not accepted.',
    details: [{ field: 'email', message: 'Enter a valid email address.' }],
  },
};

describe('parseApiError', () => {
  it('parses a well-formed envelope into a typed ApiError', () => {
    const err = parseApiError(401, envelope, 'corr-1234');

    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('AUTH_INVALID_CREDENTIALS');
    expect(err.message).toBe('Credentials not accepted.');
    expect(err.kind).toBe('api');
    expect(err.correlationId).toBe('corr-1234');
    expect(err.details).toEqual([
      { field: 'email', message: 'Enter a valid email address.' },
    ]);
  });

  it('classifies AUTH_RATE_LIMITED as the rate-limited kind (FR-012)', () => {
    const err = parseApiError(
      429,
      { error: { code: 'AUTH_RATE_LIMITED', message: 'Too many attempts.', details: [] } },
      null,
    );
    expect(err.kind).toBe('rate-limited');
    expect(err.code).toBe('AUTH_RATE_LIMITED');
  });

  it('falls back to a generic api error without an envelope (FR-010)', () => {
    const err = parseApiError(500, { hello: 'world' }, null);

    expect(err.kind).toBe('api');
    expect(err.code).toBe('UNKNOWN');
    expect(err.details).toEqual([]);
    expect(err.message.length).toBeGreaterThan(0);
  });

  it('networkError carries kind network, no correlation id (FR-013)', () => {
    const err = networkError();

    expect(err.kind).toBe('network');
    expect(err.correlationId).toBeNull();
    expect(err.code).toBe('NETWORK');
    expect(err.message.length).toBeGreaterThan(0);
  });
});
