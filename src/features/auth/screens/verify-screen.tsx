/**
 * Verify screen (T025) — US3. Reads `?token=` (URLSearchParams — the token is
 * never stored or logged) and reports EXACTLY one of three outcomes (FR-005):
 * verified / already used / expired-invalid. Failure states offer the resend
 * action with a neutral always-sent confirmation (FR-006); a missing or empty
 * token shows the invalid outcome WITHOUT any request (spec edge case).
 */
import { useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import * as authApi from '../api/auth-api.js';
import './verify-screen.css';

type Outcome =
  | { state: 'verifying' }
  | { state: 'success' }
  | { state: 'already-used' }
  | { state: 'invalid' }
  | { state: 'failed'; message: string; correlationId: string | null };

const RESEND_CONFIRMATION =
  'If that email address can be verified, a new link has been sent.';

export function VerifyScreen(): JSX.Element {
  const [searchParams] = useSearchParams();
  const [outcome, setOutcome] = useState<Outcome>({ state: 'verifying' });
  const [resendEmail, setResendEmail] = useState('');
  const [resendSent, setResendSent] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  // The effect consumes the token from the URL exactly once per mount.
  const token = searchParams.get('token') ?? '';
  const consumedRef = useRef(false);

  useEffect(() => {
    if (consumedRef.current) return;
    consumedRef.current = true;
    const run = async (): Promise<void> => {
      if (token.length === 0) {
        setOutcome({ state: 'invalid' }); // no request for an absent token
        return;
      }
      try {
        await authApi.verifyEmail(token);
        setOutcome({ state: 'success' });
      } catch (error: unknown) {
        if (error instanceof ApiError && error.code === 'TOKEN_ALREADY_USED') {
          setOutcome({ state: 'already-used' });
        } else if (error instanceof ApiError && error.code === 'TOKEN_INVALID_OR_EXPIRED') {
          setOutcome({ state: 'invalid' });
        } else {
          setOutcome({
            state: 'failed',
            message:
              error instanceof ApiError
                ? error.message
                : 'Something went wrong. Please try again.',
            correlationId: error instanceof ApiError ? error.correlationId : null,
          });
        }
      }
    };
    void run();
  }, [token]);

  async function handleResend(): Promise<void> {
    if (resendEmail.trim().length === 0) return;
    setResendBusy(true);
    try {
      await authApi.resendVerification(resendEmail.trim());
      setResendSent(true);
    } catch (error: unknown) {
      // The resend call itself can still fail (rate limit, network) — surfaced.
      setOutcome({
        state: 'failed',
        message:
          error instanceof ApiError
            ? error.message
            : 'Something went wrong. Please try again.',
        correlationId: error instanceof ApiError ? error.correlationId : null,
      });
    } finally {
      setResendBusy(false);
    }
  }

  const failureStates = outcome.state === 'already-used' || outcome.state === 'invalid';

  return (
    <section className="auth-screen">
      <h1>Email verification</h1>
      {outcome.state === 'verifying' && (
        <p data-testid="verify-loading" role="status" className="auth-notice">
          Verifying your email…
        </p>
      )}
      {outcome.state === 'success' && (
        <p data-testid="verify-success" role="status" className="auth-notice">
          Your email is verified. Your account is ready.
        </p>
      )}
      {outcome.state === 'already-used' && (
        <p data-testid="verify-already-used" role="alert" className="auth-banner">
          This link was already used. Request a fresh one below.
        </p>
      )}
      {outcome.state === 'invalid' && (
        <p data-testid="verify-invalid" role="alert" className="auth-banner">
          This link is invalid or has expired. Request a fresh one below.
        </p>
      )}
      {outcome.state === 'failed' && (
        <div>
          <p role="alert" data-testid="auth-banner" className="auth-banner">
            {outcome.message}
          </p>
          {outcome.correlationId !== null && (
            <p className="auth-correlation">
              Reference: <code data-testid="correlation-id">{outcome.correlationId}</code>
            </p>
          )}
        </div>
      )}
      {failureStates && !resendSent && (
        <form
          className="verify-resend"
          onSubmit={(event) => {
            event.preventDefault();
            void handleResend();
          }}
        >
          <div className="auth-field">
            <label htmlFor="verify-resend-email">Email</label>
            <input
              id="verify-resend-email"
              name="email"
              type="email"
              autoComplete="email"
              value={resendEmail}
              onChange={(event) => setResendEmail(event.target.value)}
            />
          </div>
          <button type="submit" disabled={resendBusy}>
            Resend verification email
          </button>
        </form>
      )}
      {resendSent && (
        <p role="status" data-testid="resend-confirmation" className="auth-notice">
          {RESEND_CONFIRMATION}
        </p>
      )}
      <p>
        <Link to="/login">Go to sign in</Link>
      </p>
    </section>
  );
}
