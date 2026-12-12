// Component tests: forgot screen — now the entry to the 6-digit reset CODE
// flow. FR-007: the request is always answered the same way, so the screen
// simply moves on to the code form and never reveals whether an account exists.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as authApi from '../api/auth-api.js';
import { SessionProvider } from '../session/session-context.js';
import { ForgotScreen } from './forgot-screen.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
  forgotPassword: vi.fn(),
}));

const mockedForgot = vi.mocked(authApi.forgotPassword);

function CodeStub(): JSX.Element {
  const location = useLocation();
  return <section data-testid="reset-stub">{location.search}</section>;
}

function renderForgot(): void {
  render(
    <MemoryRouter initialEntries={['/forgot']}>
      <SessionProvider>
        <Routes>
          <Route path="/forgot" element={<ForgotScreen />} />
          <Route path="/reset" element={<CodeStub />} />
          <Route path="/login" element={<section data-testid="login-stub">login</section>} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
}

async function submitEmail(email: string): Promise<void> {
  const userEv = userEvent.setup();
  await userEv.type(screen.getByLabelText('Email'), email);
  await userEv.click(screen.getByRole('button', { name: 'Send reset code' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.refresh).mockRejectedValue(new Error('no session'));
});

describe('forgot screen (FR-007)', () => {
  it('renders an email field and a Send reset code button', () => {
    renderForgot();

    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send reset code' })).toBeInTheDocument();
  });

  it('moves to the code screen with the email, for any address (neutral)', async () => {
    mockedForgot.mockResolvedValue({ sent: true });
    renderForgot();

    await submitEmail('registered@user.test');

    expect(mockedForgot).toHaveBeenCalledWith('registered@user.test');
    const stub = await screen.findByTestId('reset-stub');
    expect(stub).toHaveTextContent('email=registered%40user.test');
  });

  it('blocks a malformed email locally WITHOUT a request (contract mirror)', async () => {
    renderForgot();

    const userEv = userEvent.setup();
    await userEv.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEv.click(screen.getByRole('button', { name: 'Send reset code' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(mockedForgot).not.toHaveBeenCalled();
  });

  it('renders server VALIDATION_ERROR details verbatim on the field (FR-015)', async () => {
    mockedForgot.mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 'The submitted data is invalid.', [
        { field: 'email', message: 'Email must be at most 255 characters.' },
      ]),
    );
    renderForgot();

    // Locally-valid (short) email the server rejects for a server-side limit.
    await submitEmail(`${'e'.repeat(250)}@user.test`);

    expect(
      await screen.findByText('Email must be at most 255 characters.'),
    ).toBeInTheDocument();
  });

  it('shows a generic retry banner for unexpected failures (FR-010/FR-013)', async () => {
    mockedForgot.mockRejectedValue(
      new ApiError('UNKNOWN', 'Something went wrong. Please try again.'),
    );
    renderForgot();

    await submitEmail('a@b.com');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    expect(screen.getByRole('button', { name: 'Send reset code' })).toBeEnabled();
  });
});
