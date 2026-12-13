/**
 * Login screen (T016) — US1. Server-source-of-truth validation (constitution
 * I): no client-side policy, the API's error codes drive every state per
 * data-model.md. Success signs in via the session context and lands on '/'.
 */
import { useState } from 'react';
import type { JSX } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { fieldErrorsFromApi, useMiniForm } from '../../../lib/form.js';
import * as authApi from '../api/auth-api.js';
import { AuthLayout } from './auth-layout.js';
import { PasswordInput } from './password-input.js';
import { useSession } from '../session/session-context.js';

type Banner = { message: string; correlationId: string | null };

export function LoginScreen(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  const form = useMiniForm({ email: '', password: '' });
  const [banner, setBanner] = useState<Banner | null>(null);

  async function handleSubmit(): Promise<void> {
    setBanner(null);
    form.clearFieldErrors();
    try {
      const { user: signedIn } = await authApi.login({
        email: form.values.email,
        password: form.values.password,
      });
      session.signIn(signedIn);
      void navigate('/', { replace: true });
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

  const emailErrorId = 'login-email-error';
  const passwordErrorId = 'login-password-error';

  return (
    <AuthLayout>
      <section className="auth-screen">
        <h1>Welcome back</h1>
        <p className="auth-subtitle">Sign in to keep your orders moving.</p>
        {session.notice !== null && (
          <p role="status" data-testid="session-notice" className="auth-notice">
            {session.notice.message}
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
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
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
            <label htmlFor="login-password">Password</label>
            <PasswordInput
              id="login-password"
              name="password"
              autoComplete="current-password"
              value={form.values.password}
              onChange={(value) => form.setValue('password', value)}
              describedBy={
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
            {form.status === 'submitting' ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p>
          <Link to="/forgot">Forgot your password?</Link>
        </p>
        <p>
          New to Orders? <Link to="/register">Create an account</Link>
        </p>
      </section>
    </AuthLayout>
  );
}
