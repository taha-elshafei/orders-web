/**
 * Typed API error (T007) — mirrors the Orders API's uniform envelope
 * `{ error: { code, message, details } }` and classifies failures into the
 * three UI kinds from data-model.md. Every failure the UI renders comes from
 * here — raw technical errors never reach a screen (constitution VI).
 */
export type ErrorDetail = { field: string; message: string };
export type ApiErrorKind = 'api' | 'network' | 'rate-limited';

export class ApiError extends Error {
  readonly code: string;
  readonly kind: ApiErrorKind;
  readonly details: ErrorDetail[];
  readonly correlationId: string | null;

  constructor(
    code: string,
    message: string,
    details: ErrorDetail[] = [],
    correlationId: string | null = null,
    kind: ApiErrorKind | undefined = undefined,
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    // AUTH_RATE_LIMITED is the only server code with its own screen behavior
    // (FR-012); 'network' is produced exclusively by networkError().
    this.kind =
      kind ?? (code === 'AUTH_RATE_LIMITED' ? 'rate-limited' : 'api');
    this.details = details;
    this.correlationId = correlationId;
  }
}

type ErrorEnvelope = {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
};

/** Reads detail rows defensively — the server controls their shape. */
function readDetails(raw: unknown): ErrorDetail[] {
  if (!Array.isArray(raw)) return [];
  const details: ErrorDetail[] = [];
  for (const item of raw) {
    if (typeof item === 'object' && item !== null) {
      const record = item as Record<string, unknown>;
      if (typeof record.field === 'string' && typeof record.message === 'string') {
        details.push({ field: record.field, message: record.message });
      }
    }
  }
  return details;
}

/**
 * Builds the ApiError for a non-2xx response. A well-formed envelope is used
 * verbatim; anything else (proxies, HTML error pages) becomes the generic
 * api error so screens always have a message + a next action (FR-010).
 */
export function parseApiError(
  status: number,
  body: unknown,
  correlationId: string | null,
): ApiError {
  void status; // kept in the signature for future status-based refinement
  const envelope = (typeof body === 'object' && body !== null ? body : {}) as ErrorEnvelope;
  const inner = envelope.error;
  const code = typeof inner?.code === 'string' && inner.code.length > 0 ? inner.code : 'UNKNOWN';
  const message =
    typeof inner?.message === 'string' && inner.message.length > 0
      ? inner.message
      : 'Something went wrong. Please try again.';
  return new ApiError(code, message, readDetails(inner?.details), correlationId);
}

/** Network failure (unreachable / timeout) — FR-013 retry state. */
export function networkError(cause?: unknown): ApiError {
  void cause;
  return new ApiError(
    'NETWORK',
    'Cannot reach the server. Check your connection and try again.',
    [],
    null,
    'network',
  );
}
