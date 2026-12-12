/**
 * Register screen (T021) — US2. Client checks MIRROR the API's field rules
 * (research R5, FR-001): advisory-blocking guidance BEFORE submission, with
 * the server still the source of truth (constitution I) — its VALIDATION_ERROR
 * details render verbatim (FR-015). Success shows "check your inbox"; the
 * account exists but is NOT signed in until the email is verified (US3).
 */
import { useState } from 'react';
import type { JSX } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { fieldErrorsFromApi, useMiniForm, type FieldErrors } from '../../../lib/form.js';
import * as authApi from '../api/auth-api.js';
import { passwordRuleViolations } from './password-rules.js';
import { AuthLayout } from './auth-layout.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistration(values: {
  name: string;
  email: string;
  password: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (values.name.trim().length === 0) errors.name = ['Name is required.'];
  if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = ['Enter a valid email address.'];
  }
  const passwordRules = passwordRuleViolations(values.password);
  if (passwordRules.length > 0) errors.password = passwordRules;
  return errors;
}

type Banner = { message: string; correlationId: string | null; duplicateEmail?: boolean };

export function RegisterScreen(): JSX.Element {
  const form = useMiniForm({ name: '', email: '', password: '' });
  const [banner, setBanner] = useState<Banner | null>(null);
  const navigate = useNavigate();

  async function handleSubmit(): Promise<void> {
    setBanner(null);
    form.clearFieldErrors();

    // FR-001: mirror guidance runs first; violations never reach the wire.
    const guidance = validateRegistration(form.values);
    if (Object.keys(guidance).length > 0) {
      form.setFieldErrors(guidance);
      return;
    }

    try {
      await authApi.register({
        name: form.values.name.trim(),
        email: form.values.email.trim(),
        password: form.values.password,
      });
      // The API emails a 6-digit code; the next screen collects it.
      void navigate(`/verify?email=${encodeURIComponent(form.values.email.trim())}`);
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setBanner({
          message: error.message,
          correlationId: error.correlationId,
          duplicateEmail: error.code === 'AUTH_EMAIL_ALREADY_USED',
        });
        form.setFieldErrors(fieldErrorsFromApi(error));
      } else {
        setBanner({
          message: 'Something went wrong. Please try again.',
          correlationId: null,
        });
      }
    }
  }

  const nameErrorId = 'register-name-error';
  const emailErrorId = 'register-email-error';
  const passwordErrorId = 'register-password-error';

  return (
    <AuthLayout>
      <section className="auth-screen">
        <h1>Create account</h1>
        <p className="auth-subtitle">A few details and you're in.</p>
        {banner !== null && (
          <div>
            <p role="alert" data-testid="auth-banner" className="auth-banner">
              {banner.message}
            </p>
            {banner.duplicateEmail === true && (
              <p>
                <Link to="/login">Go to sign in</Link>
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
          <label htmlFor="register-name">Name</label>
          <input
            id="register-name"
            name="name"
            type="text"
            autoComplete="name"
            value={form.values.name}
            onChange={(event) => form.setValue('name', event.target.value)}
            aria-describedby={form.fieldErrors.name !== undefined ? nameErrorId : undefined}
          />
          {form.fieldErrors.name?.map((message) => (
            <p key={message} id={nameErrorId} role="alert" className="auth-field-error">
              {message}
            </p>
          ))}
        </div>
        <div className="auth-field">
          <label htmlFor="register-email">Email</label>
          <input
            id="register-email"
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
          <label htmlFor="register-password">Password</label>
          <input
            id="register-password"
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
          {form.status === 'submitting' ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
      </section>
    </AuthLayout>
  );
}
