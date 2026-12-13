// Component tests: register screen (T019) — TDD: written FIRST (constitution
// IV). Client checks MIRROR the API's field rules (research R5) and are
// advisory-blocking: local violations show guidance WITHOUT a network call;
// the server stays the source of truth (constitution I).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as authApi from '../api/auth-api.js';
import { SessionProvider } from '../session/session-context.js';
import { RegisterScreen, validateRegistration } from './register-screen.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
  register: vi.fn(),
}));

const mockedRegister = vi.mocked(authApi.register);

function renderRegister(initialPath = '/register'): void {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <SessionProvider>
        <Routes>
          <Route path="/register" element={<RegisterScreen />} />
          <Route path="/login" element={<section data-testid="login-stub">login</section>} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
}

async function fillAndSubmit(name: string, email: string, password: string): Promise<void> {
  const userEv = userEvent.setup();
  if (name.length > 0) await userEv.type(screen.getByLabelText('Name'), name);
  if (email.length > 0) await userEv.type(screen.getByLabelText('Email'), email);
  if (password.length > 0) await userEv.type(screen.getByLabelText('Password'), password);
  await userEv.click(screen.getByRole('button', { name: 'Create account' }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.refresh).mockRejectedValue(new Error('no session'));
});

describe('validateRegistration (the contract mirror)', () => {
  it('accepts a fully valid submission', () => {
    expect(validateRegistration({ name: 'Abdullah', email: 'a@b.com', password: 'passw0rd9' })).toEqual({});
  });

  it('quotes the SPECIFIC violated password rule — short (FR-001)', () => {
    const errors = validateRegistration({ name: 'X', email: 'a@b.com', password: 'sh0rt' });
    expect(errors.password).toEqual(['Password must be at least 8 characters long.']);
  });

  it('quotes the SPECIFIC violated password rule — missing digit', () => {
    const errors = validateRegistration({ name: 'X', email: 'a@b.com', password: 'onlyletters' });
    expect(errors.password).toEqual(['Password must contain at least one digit.']);
  });

  it('quotes the SPECIFIC violated password rule — missing letter', () => {
    const errors = validateRegistration({ name: 'X', email: 'a@b.com', password: '12345678' });
    expect(errors.password).toEqual(['Password must contain at least one letter.']);
  });

  it('requires a name and a well-formed email', () => {
    const errors = validateRegistration({ name: '', email: 'not-an-email', password: 'passw0rd9' });
    expect(errors.name).toEqual(['Name is required.']);
    expect(errors.email).toEqual(['Enter a valid email address.']);
  });
});

describe('register screen', () => {
  it('renders name, email, password fields and a Create account button', () => {
    renderRegister();

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
  });

  it('BLOCKS submission on local rule violations without a network call', async () => {
    renderRegister();

    await fillAndSubmit('', 'not-an-email', 'sh0rt');

    expect(await screen.findByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters long.')).toBeInTheDocument();
    expect(mockedRegister).not.toHaveBeenCalled();
  });

  it('lands on the sign-in screen after success (no verification step)', async () => {
    mockedRegister.mockResolvedValue({
      user: {
        id: '3f1c9e2a-0000-4000-8000-000000000002',
        name: 'New User',
        email: 'fresh@user.test',
        role: 'customer',
        emailVerified: false,
      },
    });
    renderRegister();

    await fillAndSubmit('New User', 'fresh@user.test', 'passw0rd9');

    const stub = await screen.findByTestId('login-stub');
    expect(stub).toBeInTheDocument();
    expect(mockedRegister).toHaveBeenCalledTimes(1);
  });

  it('can reveal and hide the password with the eye toggle', async () => {
    renderRegister();
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');

    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('locks submission while in flight — one request only (FR-011)', async () => {
    let resolveRegister: (value: {
      user: {
        id: string;
        name: string;
        email: string;
        role: 'customer' | 'admin';
        emailVerified: boolean;
      };
    }) => void = () => undefined;
    mockedRegister.mockImplementation(
      () =>
        new Promise<{ user: {
          id: string;
          name: string;
          email: string;
          role: 'customer' | 'admin';
          emailVerified: boolean;
        } }>((resolve) => {
          resolveRegister = resolve;
        }),
    );
    renderRegister();

    const userEv = userEvent.setup();
    await userEv.type(screen.getByLabelText('Name'), 'New User');
    await userEv.type(screen.getByLabelText('Email'), 'fresh@user.test');
    await userEv.type(screen.getByLabelText('Password'), 'passw0rd9');
    const button = screen.getByRole('button', { name: 'Create account' });
    await userEv.click(button);

    expect(button).toBeDisabled();
    expect(mockedRegister).toHaveBeenCalledTimes(1);
    await userEv.click(button);
    expect(mockedRegister).toHaveBeenCalledTimes(1);

    resolveRegister({
      user: {
        id: '3f1c9e2a-0000-4000-8000-000000000002',
        name: 'New User',
        email: 'fresh@user.test',
        role: 'customer',
        emailVerified: false,
      },
    });
    await waitFor(() => expect(screen.getByTestId('login-stub')).toBeInTheDocument());
  });

  it('shows the duplicate-email banner with a go-to-sign-in action', async () => {
    mockedRegister.mockRejectedValue(
      new ApiError('AUTH_EMAIL_ALREADY_USED', 'This email is already in use.'),
    );
    renderRegister();

    await fillAndSubmit('New User', 'taken@user.test', 'passw0rd9');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'This email is already in use.',
    );
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
  });

  it('renders server VALIDATION_ERROR details verbatim on the fields (FR-015)', async () => {
    mockedRegister.mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 'The submitted data is invalid.', [
        { field: 'name', message: 'Name must be at most 120 characters.' },
        { field: 'email', message: 'Email must be at most 255 characters.' },
      ]),
    );
    renderRegister();

    // Locally-valid values the SERVER rejects (length limits live server-side):
    // the verbatim server rows are what render (constitution I).
    const longName = 'N'.repeat(121);
    const longEmail = `${'e'.repeat(250)}@user.test`;
    await fillAndSubmit(longName, longEmail, 'passw0rd9');

    expect(await screen.findByText('Name must be at most 120 characters.')).toBeInTheDocument();
    expect(screen.getByText('Email must be at most 255 characters.')).toBeInTheDocument();
  });

  it('shows a generic banner for unexpected failures (FR-010)', async () => {
    mockedRegister.mockRejectedValue(new ApiError('UNKNOWN', 'Something went wrong. Please try again.'));
    renderRegister();

    await fillAndSubmit('New User', 'fresh@user.test', 'passw0rd9');

    expect(await screen.findByTestId('auth-banner')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    // The form is usable again (retry possible).
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
  });
});
