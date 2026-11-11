/**
 * Reset screen (T030) — US4's second half (FR-008): consumes the emailed
 * one-time link (`?token=` — never stored or logged), guides the new password
 * with the SAME mirror rules as registration, and reports the three link
 * outcomes: success / already used / expired-invalid. A missing or empty
 * token shows the invalid state WITHOUT a request.
 */
import { useState } from 'react';
import type { JSX } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { fieldErrorsFromApi, useMiniForm } from '../../../lib/form.js';
import * as authApi from '../api/auth-api.js';
import { passwordRuleViolations } from './password-rules.js';
import './reset-screen.css';

type Banner = { message: string; correlationId: string | null };

export function ResetScreen(): JSX.Element {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const form = useMiniForm({ password: '' });
  const [outcome, setOutcome] = useState<
    'form' | 'success' | 'already-used' | 'invalid' | 'failed'
  >(token.length === 0 ? 'invalid' : 'form');
  const [banner, setBanner] = useState<Banner | null>(null);

  async function handleSubmit(): Promise<void> {
    setBanner(null);
    form.clearFieldErrors();

    if (token.length === 0) {
      setOutcome('invalid'); // no request for an absent token
      return;
    }

    // Mirror guidance: the exact violated rule, before the wire (FR-001).
    const violations = passwordRuleViolations(form.values.password);
    if (violations.length > 0) {
      form.setFieldErrors({ password: violations });
      return;
    }

    try {
      await authApi.resetPassword({ token, password: form.values.password });
      setOutcome('success');
    } catch (error: unknown) {
      if (error instanceof ApiError && error.code === 'TOKEN_ALREADY_USED') {
        setOutcome('already-used');
      } else if (error instanceof ApiError && error.code === 'TOKEN_INVALID_OR_EXPIRED') {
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
      <section className="auth-screen">
        <h1>Reset your password</h1>
        <p data-testid="reset-invalid" role="alert" className="auth-banner">
          This link is invalid or has expired. Request a fresh one from the
          sign-in screen.
        </p>
        <p>
          <Link to="/forgot">Request a new reset link</Link>
        </p>
      </section>
    );
  }

  if (outcome === 'already-used') {
    return (
      <section className="auth-screen">
        <h1>Reset your password</h1>
        <p data-testid="reset-already-used" role="alert" className="auth-banner">
          This link was already used. Request a fresh one from the sign-in
          screen.
        </p>
        <p>
          <Link to="/forgot">Request a new reset link</Link>
        </p>
      </section>
    );
  }

  if (outcome === 'success') {
    return (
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
    );
  }

  const passwordErrorId = 'reset-password-error';

  return (
    <section className="auth-screen">
      <h1>Set a new password</h1>
      {outcome === 'failed' && banner !== null && (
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
        <Link to="/forgot">Request a new reset link</Link>
      </p>
    </section>
  );
}
