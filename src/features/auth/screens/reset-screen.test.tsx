// Component tests: reset screen (T027) — TDD: written FIRST. Same one-time
// token discipline as the verify screen: a missing/empty `?token=` shows the
// invalid state WITHOUT a request; the password mirror rules quote the exact
// violated rule; the three link outcomes match data-model.md.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as authApi from '../api/auth-api.js';
import { SessionProvider } from '../session/session-context.js';
import { ResetScreen } from './reset-screen.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
  resetPassword: vi.fn(),
}));

const mockedReset = vi.mocked(authApi.resetPassword);

function renderReset(search = '?token=tok-abc'): void {
  render(
    <MemoryRouter initialEntries={[`/reset${search}`]}>
      <SessionProvider>
        <Routes>
          <Route path="/reset" element={<ResetScreen />} />
          <Route path="/login" element={<section data-testid="login-stub">login</section>} />
          <Route path="/forgot" element={<section data-testid="forgot-stub">forgot</section>} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
}

async function fillAndSubmit(password: string): Promise<void> {
  const userEv = userEvent.setup();
  if (password.length > 0) await userEv.type(screen.getByLabelText('New password'), password);
  await userEv.click(screen.getByRole('button', { name: 'Set new password' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.refresh).mockRejectedValue(new Error('no session'));
});

describe('reset screen (FR-008)', () => {
  it('shows success and invites to sign in with the NEW password', async () => {
    mockedReset.mockResolvedValue({ reset: true });
    renderReset();

    await fillAndSubmit('new-pass-99');

    expect(mockedReset).toHaveBeenCalledWith({ token: 'tok-abc', password: 'new-pass-99' });
    const success = await screen.findByTestId('reset-success');
    expect(success).toHaveTextContent(/sign in with your new password/i);
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
  });

  it('shows the invalid state for a missing ?token= WITHOUT a request', async () => {
    renderReset('');

    expect(await screen.findByTestId('reset-invalid')).toBeInTheDocument();
    expect(mockedReset).not.toHaveBeenCalled();
  });

  it('shows the invalid state for an EMPTY ?token= WITHOUT a request', async () => {
    renderReset('?token=');

    expect(await screen.findByTestId('reset-invalid')).toBeInTheDocument();
    expect(mockedReset).not.toHaveBeenCalled();
  });

  it('blocks locally-invalid passwords WITHOUT a request (mirror rules)', async () => {
    renderReset();

    await fillAndSubmit('shxrt');

    expect(
      await screen.findByText('Password must be at least 8 characters long.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Password must contain at least one digit.')).toBeInTheDocument();
    expect(mockedReset).not.toHaveBeenCalled();
  });

  it('shows "link already used" with a request-new action on TOKEN_ALREADY_USED', async () => {
    mockedReset.mockRejectedValue(new ApiError('TOKEN_ALREADY_USED', 'This link was already used.'));
    renderReset();

    await fillAndSubmit('new-pass-99');

    expect(await screen.findByTestId('reset-already-used')).toHaveTextContent(/already used/i);
    expect(screen.getByRole('link', { name: 'Request a new reset link' })).toHaveAttribute(
      'href',
      '/forgot',
    );
  });

  it('shows "expired or invalid" with a request-new action on TOKEN_INVALID_OR_EXPIRED', async () => {
    mockedReset.mockRejectedValue(
      new ApiError('TOKEN_INVALID_OR_EXPIRED', 'This link is invalid or has expired.'),
    );
    renderReset();

    await fillAndSubmit('new-pass-99');

    expect(await screen.findByTestId('reset-invalid')).toHaveTextContent(/invalid or has expired/i);
    expect(screen.getByRole('link', { name: 'Request a new reset link' })).toHaveAttribute(
      'href',
      '/forgot',
    );
  });

  it('shows a generic retry banner for unexpected failures (FR-010)', async () => {
    mockedReset.mockRejectedValue(
      new ApiError('UNKNOWN', 'Something went wrong. Please try again.'),
    );
    renderReset();

    await fillAndSubmit('new-pass-99');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Set new password' })).toBeEnabled(),
    );
  });

  it('shows a resetting state while the call is in flight (FR-011)', async () => {
    mockedReset.mockImplementation(() => new Promise<{ reset: true }>(() => undefined));
    renderReset();

    const userEv = userEvent.setup();
    await userEv.type(screen.getByLabelText('New password'), 'new-pass-99');
    const button = screen.getByRole('button', { name: 'Set new password' });
    await userEv.click(button);

    expect(button).toBeDisabled();
    await waitFor(() => expect(mockedReset).toHaveBeenCalledTimes(1));
  });
});
