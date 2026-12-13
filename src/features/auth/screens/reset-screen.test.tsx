// Component tests: reset screen — 6-digit code + new password. The email is
// pre-filled from `?email=`; the password mirror rules quote the exact
// violated rule; invalid/expired codes offer a fresh-code path.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

function renderReset(search = '?email=reset%40user.test'): void {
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

async function typeCode(code: string): Promise<void> {
  const userEv = userEvent.setup();
  const boxes = screen.getAllByLabelText(/^Digit \d$/);
  for (let index = 0; index < code.length && index < boxes.length; index += 1) {
    await userEv.type(boxes[index]!, code[index]!);
  }
}

async function fillAndSubmit(code: string, password: string): Promise<void> {
  const userEv = userEvent.setup();
  if (code.length > 0) await typeCode(code);
  if (password.length > 0) {
    await userEv.type(screen.getByLabelText('New password'), password);
  }
  await userEv.click(screen.getByRole('button', { name: 'Set new password' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.refresh).mockRejectedValue(new Error('no session'));
});

describe('reset screen (6-digit code)', () => {
  it('pre-fills the email and resets with the code + new password', async () => {
    mockedReset.mockResolvedValue({ reset: true });
    renderReset();

    expect(screen.getByLabelText('Email')).toHaveValue('reset@user.test');
    await fillAndSubmit('123456', 'new-pass-99');

    expect(mockedReset).toHaveBeenCalledWith({
      email: 'reset@user.test',
      code: '123456',
      password: 'new-pass-99',
    });
    const success = await screen.findByTestId('reset-success');
    expect(success).toHaveTextContent(/sign in with your new password/i);
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('blocks a short code before the wire', async () => {
    renderReset();

    await fillAndSubmit('12', 'new-pass-99');

    expect(mockedReset).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/6-digit code/i);
  });

  it('blocks locally-invalid passwords WITHOUT a request (mirror rules)', async () => {
    renderReset();

    await fillAndSubmit('123456', 'shxrt');

    expect(
      await screen.findByText('Password must be at least 8 characters long.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Password must contain at least one digit.')).toBeInTheDocument();
    expect(mockedReset).not.toHaveBeenCalled();
  });

  it('shows "invalid or expired" with a fresh-code link on TOKEN_INVALID_OR_EXPIRED', async () => {
    mockedReset.mockRejectedValue(
      new ApiError('TOKEN_INVALID_OR_EXPIRED', 'This code is invalid or has expired.'),
    );
    renderReset();

    await fillAndSubmit('123456', 'new-pass-99');

    expect(await screen.findByTestId('reset-invalid')).toHaveTextContent(
      /invalid or has expired/i,
    );
    expect(screen.getByRole('link', { name: 'Request a new code' })).toHaveAttribute(
      'href',
      '/forgot',
    );
  });

  it('shows a generic retry banner for unexpected failures (FR-010)', async () => {
    mockedReset.mockRejectedValue(
      new ApiError('UNKNOWN', 'Something went wrong. Please try again.'),
    );
    renderReset();

    await fillAndSubmit('123456', 'new-pass-99');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Set new password' })).toBeEnabled(),
    );
  });

  it('distributes a pasted 6-digit code across the boxes', async () => {
    mockedReset.mockResolvedValue({ reset: true });
    renderReset();

    const boxes = screen.getAllByLabelText(/^Digit \d$/);
    fireEvent.paste(boxes[0]!, {
      clipboardData: { getData: () => '654321' },
    });

    expect(boxes.map((box) => (box as HTMLInputElement).value).join('')).toBe('654321');

    const userEv = userEvent.setup();
    await userEv.type(screen.getByLabelText('New password'), 'new-pass-99');
    await userEv.click(screen.getByRole('button', { name: 'Set new password' }));

    expect(mockedReset).toHaveBeenCalledWith({
      email: 'reset@user.test',
      code: '654321',
      password: 'new-pass-99',
    });
  });

  it('shows a resetting state while the call is in flight (FR-011)', async () => {
    mockedReset.mockImplementation(() => new Promise<{ reset: true }>(() => undefined));
    renderReset();

    await typeCode('123456');
    const userEv = userEvent.setup();
    await userEv.type(screen.getByLabelText('New password'), 'new-pass-99');
    const button = screen.getByRole('button', { name: 'Set new password' });
    await userEv.click(button);

    expect(button).toBeDisabled();
    await waitFor(() => expect(mockedReset).toHaveBeenCalledTimes(1));
  });
});
