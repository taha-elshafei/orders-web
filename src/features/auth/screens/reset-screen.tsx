/**
 * Reset screen — US4's second half. The API emails a 6-digit reset code (no
 * links); this screen collects the email (pre-filled from `?email=`) plus the
 * code and the new password, with the SAME mirror password rules as
 * registration. Reports success / invalid code / failure.
 */
import { useState } from 'react';
import type { JSX } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { fieldErrorsFromApi, useMiniForm } from '../../../lib/form.js';
import * as authApi from '../api/auth-api.js';
import { passwordRuleViolations } from './password-rules.js';
import { AuthLayout } from './auth-layout.js';

type Banner = { message: string; correlationId: string | null };

export function ResetScreen(): JSX.Element {
  const [searchParams] = useSearchParams();
  const form = useMiniForm({
    email: searchParams.get('email') ?? '',
    code: '',
    password: '',
  });
  const [outcome, setOutcome] = useState<'form' | 'success' | 'invalid' | 'failed'>('form');
  const [banner, setBanner] = useState<Banner | null>(null);

  async function handleSubmit(): Promise<void> {
    setBanner(null);
    form.clearFieldErrors();

    if (!/^[0-9]{6}$/.test(form.values.code.trim())) {
      form.setFieldErrors({ code: ['Enter the 6-digit code from the email.'] });
      return;
    }

    // Mirror guidance: the exact violated rule, before the wire (FR-001).
    const violations = passwordRuleViolations(form.values.password);
    if (violations.length > 0) {
      form.setFieldErrors({ password: violations });
      return;
    }

    try {
      await authApi.resetPassword({
        email: form.values.email.trim(),
        code: form.values.code.trim(),
        password: form.values.password,
      });
      setOutcome('success');
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'TOKEN_INVALID_OR_EXPIRED') {
        setOutcome('invalid');
      } else if (error instanceof ApiError) {
        setOutcome('failed');
        setBanner({ message: error.message, correlationId: error.correlationId });
        form.setFieldErrors(fieldErrorsFromApi(error));
      } else {
        setOutcome('failed');
        setBanner({
          message: 'Something went wrong. Please try again.',
          correlationId: null,
        });
      }
    }
  }

  if (outcome === 'invalid') {
    return (
      <AuthLayout>
        <section className="auth-screen">
          <h1>Reset your password</h1>
          <p data-testid="reset-invalid" role="alert" className="auth-banner">
            That code is invalid or has expired. Request a fresh one from the
            sign-in screen.
          </p>
          <p>
            <Link to="/forgot">Request a new code</Link>
          </p>
        </section>
      </AuthLayout>
    );
  }

  if (outcome === 'success') {
    return (
      <AuthLayout>
        <section className="auth-screen">
          <h1>Password updated</h1>
          <p data-testid="reset-success" role="status" className="auth-notice">
            Your password has been updated. Sign in with your new password —
            your previous sign-ins on other devices were also signed out.
          </p>
          <p>
            <Link to="/login">Go to sign in</Link>
          </p>
        </section>
      </AuthLayout>
    );
  }

  const emailErrorId = 'reset-email-error';
  const codeErrorId = 'reset-code-error';
  const passwordErrorId = 'reset-password-error';

  return (
    <AuthLayout>
      <section className="auth-screen">
        <h1>Set a new password</h1>
        <p className="auth-subtitle">
          Enter the 6-digit code we emailed you, then choose a new password.
        </p>
        {outcome === 'failed' && banner !== null && (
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
            <label htmlFor="reset-email">Email</label>
            <input
              id="reset-email"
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
          <div className="auth-field">
            <label htmlFor="reset-code">6-digit code</label>
            <input
              id="reset-code"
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
          <div className="auth-field">
            <label htmlFor="reset-password">New password</label>
            <input
              id="reset-password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={form.values.password}
              onChange={(event) => form.setValue('password', event.target.value)}
              aria-describedby={
                form.fieldErrors.password !== undefined ? passwordErrorId : undefined
              }
            />
            {form.fieldErrors.password?.map((message) => (
              <p key={message} id={passwordErrorId} role="alert" className="auth-field-error">
                {message}
              </p>
            ))}
          </div>
          <button type="submit" disabled={form.status === 'submitting'}>
            {form.status === 'submitting' ? 'Setting…' : 'Set new password'}
          </button>
        </form>
        <p>
          <Link to="/forgot">Request a new code</Link>
        </p>
      </section>
    </AuthLayout>
  );
}
