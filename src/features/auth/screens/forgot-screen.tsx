/**
 * Forgot screen (T029) — US4's entry (FR-007). The request is ALWAYS
 * answered with the same neutral confirmation: the app never reveals whether
 * the email has an account. Reachable from the login screen's link.
 */
import { useState } from 'react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { fieldErrorsFromApi, useMiniForm } from '../../../lib/form.js';
import * as authApi from '../api/auth-api.js';
import { AuthLayout } from './auth-layout.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NEUTRAL_CONFIRMATION =
  'If that email address has an account, a reset link has been sent. Check your inbox.';

type Banner = { message: string; correlationId: string | null };

export function ForgotScreen(): JSX.Element {
  const form = useMiniForm({ email: '' });
  const [banner, setBanner] = useState<Banner | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(): Promise<void> {
    setBanner(null);
    form.clearFieldErrors();

    // Contract mirror: a well-formed email shape is required before the wire.
    if (!EMAIL_PATTERN.test(form.values.email.trim())) {
      form.setFieldErrors({ email: ['Enter a valid email address.'] });
      return;
    }

    try {
      await authApi.forgotPassword(form.values.email.trim());
      setSent(true); // 202 always — never leaks existence (FR-007)
    } catch (error: unknown) {
      if (error instanceof ApiError) {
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

  if (sent) {
    return (
      <AuthLayout>
        <section className="auth-screen">
          <h1>Check your inbox</h1>
          <p data-testid="forgot-confirmation" role="status" className="auth-notice">
            {NEUTRAL_CONFIRMATION}
          </p>
          <p>
            <Link to="/login">Back to sign in</Link>
          </p>
        </section>
      </AuthLayout>
    );
  }

  const emailErrorId = 'forgot-email-error';

  return (
    <AuthLayout>
      <section className="auth-screen">
        <h1>Forgot your password?</h1>
        <p className="auth-subtitle">Enter your email and we'll send a reset link.</p>
        {banner !== null && (
          <div>
            <p role="alert" data-testid="auth-banner" className="auth-banner">
              {banner.message}
            </p>
            {banner.correlationId !== null && (
              <p className="auth-correlation">
                Reference: <code data-testid="correlation-id">{banner.correlationId}</code>
              </p>
            )}
          </div>
        )}
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.submit(handleSubmit);
          }}
        >
          <div className="auth-field">
            <label htmlFor="forgot-email">Email</label>
            <input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.values.email}
              onChange={(event) => form.setValue('email', event.target.value)}
              aria-describedby={form.fieldErrors.email !== undefined ? emailErrorId : undefined}
            />
            {form.fieldErrors.email?.map((message) => (
              <p key={message} id={emailErrorId} role="alert" className="auth-field-error">
                {message}
              </p>
            ))}
          </div>
          <button type="submit" disabled={form.status === 'submitting'}>
            {form.status === 'submitting' ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
        <p>
          <Link to="/login">Back to sign in</Link>
        </p>
      </section>
    </AuthLayout>
  );
}
