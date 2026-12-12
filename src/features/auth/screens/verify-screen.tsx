/**
 * Verify screen — the second half of registration. The API emails a 6-digit
 * code (no links); this screen collects the email (pre-filled from
 * `?email=`) plus the code, and reports verified / already-used / invalid.
 * Failure states offer a resend with a neutral confirmation.
 */
import { useState } from 'react';
import type { JSX } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { fieldErrorsFromApi, useMiniForm } from '../../../lib/form.js';
import * as authApi from '../api/auth-api.js';
import { AuthLayout } from './auth-layout.js';

const RESEND_CONFIRMATION =
  'If that email address can be verified, a new code has been sent.';

type Outcome = 'form' | 'success' | 'already-used' | 'invalid';
type Banner = { message: string; correlationId: string | null };

export function VerifyScreen(): JSX.Element {
  const [searchParams] = useSearchParams();
  const form = useMiniForm({
    email: searchParams.get('email') ?? '',
    code: '',
  });
  const [outcome, setOutcome] = useState<Outcome>('form');
  const [banner, setBanner] = useState<Banner | null>(null);
  const [resendSent, setResendSent] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);

  async function handleSubmit(): Promise<void> {
    setBanner(null);
    form.clearFieldErrors();

    if (!/^[0-9]{6}$/.test(form.values.code.trim())) {
      form.setFieldErrors({ code: ['Enter the 6-digit code from the email.'] });
      return;
    }

    try {
      await authApi.verifyEmail({
        email: form.values.email.trim(),
        code: form.values.code.trim(),
      });
      setOutcome('success');
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'TOKEN_ALREADY_USED') {
        setOutcome('already-used');
      } else if (error instanceof ApiError && error.code === 'TOKEN_INVALID_OR_EXPIRED') {
        setOutcome('invalid');
      } else if (error instanceof ApiError) {
        setBanner({ message: error.message, correlationId: error.correlationId });
        form.setFieldErrors(fieldErrorsFromApi(error));
      } else {
        setBanner({
          message: 'Something went wrong. Please try again.',
          correlationId: null,
        });
      }
    }
  }

  async function handleResend(): Promise<void> {
    if (form.values.email.trim().length === 0) return;
    setResendBusy(true);
    try {
      await authApi.resendVerification(form.values.email.trim());
      setResendSent(true);
      setOutcome('form');
    } catch (error: unknown) {
      setBanner({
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

  if (outcome === 'success') {
    return (
      <AuthLayout>
        <section className="auth-screen">
          <h1>Email verified</h1>
          <p data-testid="verify-success" role="status" className="auth-notice">
            Your email is verified. Your account is ready — sign in to continue.
          </p>
          <p>
            <Link to="/login">Go to sign in</Link>
          </p>
        </section>
      </AuthLayout>
    );
  }

  if (outcome === 'already-used') {
    return (
      <AuthLayout>
        <section className="auth-screen">
          <h1>Email verification</h1>
          <p data-testid="verify-already-used" role="alert" className="auth-banner">
            This email is already verified. Sign in to continue.
          </p>
          <p>
            <Link to="/login">Go to sign in</Link>
          </p>
        </section>
      </AuthLayout>
    );
  }

  const emailErrorId = 'verify-email-error';
  const codeErrorId = 'verify-code-error';

  return (
    <AuthLayout>
      <section className="auth-screen">
        <h1>Enter your code</h1>
        <p className="auth-subtitle">
          We emailed a 6-digit code. Enter it below to confirm your email.
        </p>
        {outcome === 'invalid' && (
          <p data-testid="verify-invalid" role="alert" className="auth-banner">
            That code is invalid or has expired. Request a fresh one below.
          </p>
        )}
        {banner !== null && (
          <p role="alert" data-testid="auth-banner" className="auth-banner">
            {banner.message}
          </p>
        )}
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.submit(handleSubmit);
          }}
        >
          <div className="auth-field">
            <label htmlFor="verify-email">Email</label>
            <input
              id="verify-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.values.email}
              onChange={(event) => form.setValue('email', event.target.value)}
              aria-describedby={
                form.fieldErrors.email !== undefined ? emailErrorId : undefined
              }
            />
            {form.fieldErrors.email?.map((message) => (
              <p key={message} id={emailErrorId} role="alert" className="auth-field-error">
                {message}
              </p>
            ))}
          </div>
          <div className="auth-field">
            <label htmlFor="verify-code">6-digit code</label>
            <input
              id="verify-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={form.values.code}
              onChange={(event) =>
                form.setValue('code', event.target.value.replace(/[^0-9]/g, ''))
              }
              aria-describedby={form.fieldErrors.code !== undefined ? codeErrorId : undefined}
            />
            {form.fieldErrors.code?.map((message) => (
              <p key={message} id={codeErrorId} role="alert" className="auth-field-error">
                {message}
              </p>
            ))}
          </div>
          <button type="submit" disabled={form.status === 'submitting'}>
            {form.status === 'submitting' ? 'Verifying…' : 'Verify email'}
          </button>
        </form>
        {resendSent ? (
          <p role="status" data-testid="resend-confirmation" className="auth-notice">
            {RESEND_CONFIRMATION}
          </p>
        ) : (
          <p>
            Didn&apos;t get a code?{' '}
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resendBusy}
            >
              {resendBusy ? 'Sending…' : 'Send a new code'}
            </button>
          </p>
        )}
        <p>
          <Link to="/login">Go to sign in</Link>
        </p>
      </section>
    </AuthLayout>
  );
}
