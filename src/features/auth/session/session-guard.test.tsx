// Component tests: signed-in/signed-out route guards (T012) — TDD: written
// FIRST. Uses the REAL SessionProvider driven through the stubbed auth-api,
// inside a MemoryRouter with the real AppRoutes route table.
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../app/routes.js';
import * as authApi from '../api/auth-api.js';
import { SessionProvider } from './session-context.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
}));

const mockedRefresh = vi.mocked(authApi.refresh);
const mockedMe = vi.mocked(authApi.me);

beforeEach(() => {
  vi.resetAllMocks();
});

function renderAt(path: string): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <AppRoutes />
      </SessionProvider>
    </MemoryRouter>,
  );
}

describe('RequireSignedIn / RequireSignedOut (FR-009)', () => {
  it('redirects a signed-out user from a protected route to /login', async () => {
    mockedRefresh.mockRejectedValue(new Error('no session'));

    renderAt('/');

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('home-name')).not.toBeInTheDocument();
  });

  it('redirects a signed-in user away from /login to /', async () => {
    mockedRefresh.mockResolvedValue(undefined);
    mockedMe.mockResolvedValue({
      user: {
        id: '3f1c9e2a-0000-4000-8000-000000000001',
        name: 'Abdullah',
        email: 'a@b.com',
        role: 'customer',
        emailVerified: true,
      },
    });

    renderAt('/login');

    await waitFor(() =>
      expect(screen.getByTestId('home-name')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('does not redirect while the session is still loading', async () => {
    mockedRefresh.mockImplementation(
      () => new Promise<void>(() => undefined), // never resolves
    );

    renderAt('/');

    // Give the router a tick — no redirect may happen during loading.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('home-name')).not.toBeInTheDocument();
  });
});
