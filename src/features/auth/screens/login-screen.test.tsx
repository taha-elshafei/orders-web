// Component tests: login screen (T014) — TDD: written FIRST (constitution IV).
// Error-code → UI behavior comes from data-model.md; the auth-api module is
// stubbed at the module boundary (constitution V — real-network behavior is
// the Playwright E2E's job).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, networkError } from '../../../lib/api-error.js';
import * as authApi from '../api/auth-api.js';
import type { PublicUser } from '../api/auth-api.js';
import { useSession } from '../session/session-context.js';
import { SessionProvider } from '../session/session-context.js';
import { LoginScreen } from './login-screen.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
  login: vi.fn(),
}));

const mockedLogin = vi.mocked(authApi.login);

const user: PublicUser = {
  id: '3f1c9e2a-0000-4000-8000-000000000001',
  name: 'Abdullah',
  email: 'a@b.com',
  role: 'customer',
  emailVerified: true,
};

/** Route that injects a session notice then lands on /login (data-model:
 * the one-shot notice banner lives on the sign-in screen). */
function NoticeTrigger(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => {
        session.sessionEnded();
        void navigate('/login');
      }}
    >
      trigger-notice
    </button>
  );
}

function renderLogin(initialPath = '/login'): void {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/" element={<section data-testid="home-stub">home</section>} />
          <Route path="/notice-start" element={<NoticeTrigger />} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
}

async function fillAndSubmit(email: string, password: string): Promise<void> {
  const userEv = userEvent.setup();
  await userEv.type(screen.getByLabelText('Email'), email);
  await userEv.type(screen.getByLabelText('Password'), password);
  await userEv.click(screen.getByRole('button', { name: 'Sign in' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  // Boot: no live session → the provider settles signed-out.
  vi.mocked(authApi.refresh).mockRejectedValue(new Error('no session'));
});

describe('login screen', () => {
  it('renders an email field, a password field, and a Sign in button', () => {
    renderLogin();

    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows the NEUTRAL failure banner for a wrong password — no email hint', async () => {
    mockedLogin.mockRejectedValue(
      new ApiError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password.'),
    );
    renderLogin();

    await fillAndSubmit('known@user.test', 'wrong-pass-1');

    const banner = await screen.findByTestId('auth-banner');
    expect(banner).toHaveTextContent('Invalid email or password.');
    expect(banner.textContent).not.toContain('known@user.test');
  });

  it('disables the button while submitting and fires only ONE request (FR-011)', async () => {
    let resolveLogin: (value: { user: PublicUser }) => void = () => undefined;
    mockedLogin.mockImplementation(
      () =>
        new Promise<{ user: PublicUser }>((resolve) => {
          resolveLogin = resolve;
        }),
    );
    renderLogin();

    const userEv = userEvent.setup();
    await userEv.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEv.type(screen.getByLabelText('Password'), 'whatever-1');
    const button = screen.getByRole('button', { name: 'Sign in' });
    await userEv.click(button);

    expect(button).toBeDisabled();
    expect(mockedLogin).toHaveBeenCalledTimes(1);

    // A second click during flight cannot re-submit.
    await userEv.click(button);
    expect(mockedLogin).toHaveBeenCalledTimes(1);

    resolveLogin({ user });
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('shows the rate-limited message on AUTH_RATE_LIMITED (FR-012)', async () => {
    mockedLogin.mockRejectedValue(
      new ApiError('AUTH_RATE_LIMITED', 'Too many attempts. Please try again later.'),
    );
    renderLogin();

    await fillAndSubmit('a@b.com', 'whatever-1');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Too many attempts. Please try again later.',
    );
  });

  it('keeps an unverified-account error visible without a resend action', async () => {
    mockedLogin.mockRejectedValue(
      new ApiError('AUTH_EMAIL_NOT_VERIFIED', 'Please verify your email before signing in.'),
    );
    renderLogin();

    await fillAndSubmit('unverified@user.test', 'whatever-1');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Please verify your email before signing in.',
    );
    expect(screen.queryByTestId('resend-confirmation')).not.toBeInTheDocument();
    expect(screen.queryByText('Resend verification email')).not.toBeInTheDocument();
  });

  it('can reveal and hide the password with the eye toggle', async () => {
    renderLogin();
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');

    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('shows the disabled-account message on AUTH_ACCOUNT_DISABLED', async () => {
    mockedLogin.mockRejectedValue(
      new ApiError('AUTH_ACCOUNT_DISABLED', 'This account is disabled.'),
    );
    renderLogin();

    await fillAndSubmit('disabled@user.test', 'whatever-1');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'This account is disabled.',
    );
  });

  it('renders server field errors verbatim on their fields (FR-015)', async () => {
    mockedLogin.mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 'The submitted data is invalid.', [
        { field: 'email', message: 'Enter a valid email address.' },
        { field: 'password', message: 'Password must contain at least one digit.' },
      ]),
    );
    renderLogin();

    await fillAndSubmit('not-an-email', 'short');

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password must contain at least one digit.')).toBeInTheDocument();
  });

  it('shows the network retry state and keeps the form usable (FR-013)', async () => {
    mockedLogin.mockRejectedValue(networkError());
    renderLogin();

    await fillAndSubmit('a@b.com', 'whatever-1');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Cannot reach the server. Check your connection and try again.',
    );
    // Retry = the form is still interactive.
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('signs the user in and lands on the signed-in screen on success', async () => {
    mockedLogin.mockResolvedValue({ user });
    renderLogin();

    await fillAndSubmit('a@b.com', 'correct-pass-1');

    await waitFor(() => expect(screen.getByTestId('home-stub')).toBeInTheDocument());
  });

  it('displays the one-shot session notice on the sign-in screen', async () => {
    renderLogin('/notice-start');

    await userEvent.click(screen.getByRole('button', { name: 'trigger-notice' }));

    expect(await screen.findByTestId('session-notice')).toHaveTextContent(
      'Your session has ended. Please sign in again.',
    );
  });
});
