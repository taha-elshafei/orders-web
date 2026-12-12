// Component tests: verify screen — the 6-digit code flow. The email comes
// pre-filled from `?email=`; submitting posts {email, code} and maps the three
// outcomes (verified / already used / invalid) plus the resend action.
import { render, screen } from '@testing-library/react';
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

function renderVerify(search = '?email=pending%40user.test'): void {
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

async function submitCode(code: string): Promise<void> {
  const userEv = userEvent.setup();
  await userEv.type(screen.getByLabelText('6-digit code'), code);
  await userEv.click(screen.getByRole('button', { name: 'Verify email' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.refresh).mockRejectedValue(new Error('no session'));
});

describe('verify screen (6-digit code)', () => {
  it('pre-fills the email and verifies with the typed code', async () => {
    mockedVerify.mockResolvedValue({ verified: true });
    renderVerify();

    expect(screen.getByLabelText('Email')).toHaveValue('pending@user.test');
    await submitCode('123456');

    expect(mockedVerify).toHaveBeenCalledWith({
      email: 'pending@user.test',
      code: '123456',
    });
    const success = await screen.findByTestId('verify-success');
    expect(success).toHaveTextContent(/verified/i);
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('blocks a short code before the wire', async () => {
    renderVerify();

    await submitCode('123');

    expect(mockedVerify).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/6-digit code/i);
  });

  it('shows "already verified" on TOKEN_ALREADY_USED', async () => {
    mockedVerify.mockRejectedValue(
      new ApiError('TOKEN_ALREADY_USED', 'This email is already verified.'),
    );
    renderVerify();

    await submitCode('123456');

    expect(await screen.findByTestId('verify-already-used')).toHaveTextContent(
      /already verified/i,
    );
  });

  it('shows "invalid or expired" and keeps the form on TOKEN_INVALID_OR_EXPIRED', async () => {
    mockedVerify.mockRejectedValue(
      new ApiError('TOKEN_INVALID_OR_EXPIRED', 'Invalid or expired.'),
    );
    renderVerify();

    await submitCode('123456');

    expect(await screen.findByTestId('verify-invalid')).toHaveTextContent(
      /invalid or has expired/i,
    );
    expect(screen.getByLabelText('6-digit code')).toBeInTheDocument();
  });

  it('resend answers with the neutral always-sent confirmation', async () => {
    mockedResend.mockResolvedValue({ sent: true });
    renderVerify();

    const userEv = userEvent.setup();
    await userEv.click(screen.getByRole('button', { name: 'Send a new code' }));

    expect(mockedResend).toHaveBeenCalledWith('pending@user.test');
    expect(await screen.findByTestId('resend-confirmation')).toHaveTextContent(
      'If that email address can be verified, a new code has been sent.',
    );
  });

  it('shows a generic retry banner when the call fails unexpectedly', async () => {
    mockedVerify.mockRejectedValue(
      new ApiError('UNKNOWN', 'Something went wrong. Please try again.'),
    );
    renderVerify();

    await submitCode('123456');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
  });
});
