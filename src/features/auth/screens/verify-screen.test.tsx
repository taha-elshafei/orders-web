// Component tests: verify screen (T023) — TDD: written FIRST (constitution
// IV). Three outcomes + resend per FR-005; the token is read from `?token=`
// and a missing/empty one shows the invalid state WITHOUT any request.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as authApi from '../api/auth-api.js';
import { SessionProvider } from '../session/session-context.js';
import { VerifyScreen } from './verify-screen.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(),
}));

const mockedVerify = vi.mocked(authApi.verifyEmail);
const mockedResend = vi.mocked(authApi.resendVerification);

function renderVerify(search = '?token=tok-abc'): void {
  render(
    <MemoryRouter initialEntries={[`/verify${search}`]}>
      <SessionProvider>
        <Routes>
          <Route path="/verify" element={<VerifyScreen />} />
          <Route path="/login" element={<section data-testid="login-stub">login</section>} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.refresh).mockRejectedValue(new Error('no session'));
});

describe('verify screen (FR-005 — exactly three outcomes)', () => {
  it('consumes ?token= on mount and shows success with a go-to-sign-in action', async () => {
    mockedVerify.mockResolvedValue({ verified: true });
    renderVerify();

    expect(mockedVerify).toHaveBeenCalledWith('tok-abc');

    const success = await screen.findByTestId('verify-success');
    expect(success).toHaveTextContent(/verified/i);
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
  });

  it('shows "link already used" with a resend option on TOKEN_ALREADY_USED', async () => {
    mockedVerify.mockRejectedValue(
      new ApiError('TOKEN_ALREADY_USED', 'This link was already used.'),
    );
    renderVerify();

    expect(await screen.findByTestId('verify-already-used')).toHaveTextContent(
      /already used/i,
    );
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Resend verification email' }),
    ).toBeInTheDocument();
  });

  it('shows "expired or invalid" with a resend option on TOKEN_INVALID_OR_EXPIRED', async () => {
    mockedVerify.mockRejectedValue(
      new ApiError('TOKEN_INVALID_OR_EXPIRED', 'This link is invalid or has expired.'),
    );
    renderVerify();

    expect(await screen.findByTestId('verify-invalid')).toHaveTextContent(
      /invalid or has expired/i,
    );
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('shows the invalid state for a missing ?token= WITHOUT a request', async () => {
    renderVerify('');

    expect(await screen.findByTestId('verify-invalid')).toBeInTheDocument();
    expect(mockedVerify).not.toHaveBeenCalled();
  });

  it('shows the invalid state for an EMPTY ?token= WITHOUT a request', async () => {
    renderVerify('?token=');

    expect(await screen.findByTestId('verify-invalid')).toBeInTheDocument();
    expect(mockedVerify).not.toHaveBeenCalled();
  });

  it('resend returns the neutral always-sent confirmation (FR-006)', async () => {
    mockedVerify.mockRejectedValue(
      new ApiError('TOKEN_ALREADY_USED', 'This link was already used.'),
    );
    mockedResend.mockResolvedValue({ sent: true });
    renderVerify();

    await screen.findByTestId('verify-already-used');

    const userEv = userEvent.setup();
    await userEv.type(screen.getByLabelText('Email'), 'unverified@user.test');
    await userEv.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(mockedResend).toHaveBeenCalledWith('unverified@user.test');
    expect(await screen.findByTestId('resend-confirmation')).toHaveTextContent(
      'If that email address can be verified, a new link has been sent.',
    );
  });

  it('shows a generic retry banner when the verify call fails unexpectedly (FR-010)', async () => {
    mockedVerify.mockRejectedValue(new ApiError('UNKNOWN', 'Something went wrong. Please try again.'));
    renderVerify();

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
  });

  it('shows a verifying state while the call is in flight', async () => {
    mockedVerify.mockImplementation(
      () => new Promise<{ verified: true }>(() => undefined), // never resolves
    );
    renderVerify();

    expect(await screen.findByTestId('verify-loading')).toBeInTheDocument();
    await waitFor(() => expect(mockedVerify).toHaveBeenCalledWith('tok-abc'));
  });
});
