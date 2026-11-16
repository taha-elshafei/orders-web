// Component tests: session context (T011) — TDD: written FIRST. The auth-api
// module is stubbed at the module boundary (constitution V).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicUser } from '../api/auth-api.js';
import * as authApi from '../api/auth-api.js';
import { SessionProvider, useSession } from './session-context.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
}));

const mockedRefresh = vi.mocked(authApi.refresh);
const mockedMe = vi.mocked(authApi.me);
const mockedLogout = vi.mocked(authApi.logout);

const user: PublicUser = {
  id: '3f1c9e2a-0000-4000-8000-000000000001',
  name: 'Abdullah',
  email: 'a@b.com',
  role: 'customer',
  emailVerified: true,
};

function Probe(): JSX.Element {
  const session = useSession();
  return (
    <div>
      <p>status={session.status}</p>
      <p>name={session.user?.name ?? 'none'}</p>
      <p>notice={session.notice?.kind ?? '-'}</p>
      <button type="button" onClick={() => void session.signOut()}>
        signout
      </button>
    </div>
  );
}

function renderProbe(): void {
  // MemoryRouter: sessionEnded() now WALKS the user to /login (public home
  // has no auto-redirect), so the provider needs a Router context.
  render(
    <MemoryRouter>
      <SessionProvider>
        <Probe />
      </SessionProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  // The was-signed-in tab flag must never leak between tests.
  sessionStorage.clear();
});

describe('SessionProvider bootstrap', () => {
  it('signs the user in when the boot refresh + me succeed', async () => {
    mockedRefresh.mockResolvedValue(undefined);
    mockedMe.mockResolvedValue({ user });

    renderProbe();

    await waitFor(() => expect(screen.getByText('status=signed-in')).toBeInTheDocument());
    expect(screen.getByText('name=Abdullah')).toBeInTheDocument();
    expect(screen.getByText('notice=-')).toBeInTheDocument();
  });

  it('ends signed-out WITHOUT a notice when boot refresh fails (normal state)', async () => {
    mockedRefresh.mockRejectedValue(new Error('no session'));

    renderProbe();

    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(screen.getByText('name=none')).toBeInTheDocument();
    expect(screen.getByText('notice=-')).toBeInTheDocument();
  });

  it('never leaves the app stuck in loading', async () => {
    mockedRefresh.mockRejectedValue(new Error('boom'));

    renderProbe();

    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
  });
});

describe('signOut (FR-003)', () => {
  it('calls logout, clears the session, and sets an info notice', async () => {
    const userEv = userEvent.setup();
    mockedRefresh.mockResolvedValue(undefined);
    mockedMe.mockResolvedValue({ user });
    mockedLogout.mockResolvedValue(undefined);

    renderProbe();
    await waitFor(() => expect(screen.getByText('status=signed-in')).toBeInTheDocument());

    await userEv.click(screen.getByRole('button', { name: 'signout' }));

    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(mockedLogout).toHaveBeenCalledTimes(1);
    expect(screen.getByText('notice=info')).toBeInTheDocument();
  });

  it('still signs out locally when the logout call fails (user always gets out)', async () => {
    const userEv = userEvent.setup();
    mockedRefresh.mockResolvedValue(undefined);
    mockedMe.mockResolvedValue({ user });
    mockedLogout.mockRejectedValue(new Error('network down'));

    renderProbe();
    await waitFor(() => expect(screen.getByText('status=signed-in')).toBeInTheDocument());

    await userEv.click(screen.getByRole('button', { name: 'signout' }));

    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(mockedLogout).toHaveBeenCalledTimes(1);
  });
});

describe('boot with a previously signed-in tab (FR-014 via reset revocation)', () => {
  it('shows the session-ended notice when a tab that WAS signed in boots into a dead session', async () => {
    // First mount: a successful boot marks the tab as signed-in.
    mockedRefresh.mockResolvedValue(undefined);
    mockedMe.mockResolvedValue({ user });
    renderProbe();
    await waitFor(() => expect(screen.getByText('status=signed-in')).toBeInTheDocument());
    cleanup();

    // The session is revoked server-side; the SAME tab reloads.
    mockedRefresh.mockRejectedValue(new Error('session revoked'));
    renderProbe();

    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(screen.getByText('notice=session-ended')).toBeInTheDocument();
  });

  it('does NOT show the notice on a tab that was never signed in (normal boot)', async () => {
    mockedRefresh.mockRejectedValue(new Error('no session'));
    renderProbe();

    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(screen.getByText('notice=-')).toBeInTheDocument();
  });

  it('clears the tab flag on an EXPLICIT sign-out — a later reload boots cleanly (no notice)', async () => {
    mockedRefresh.mockResolvedValue(undefined);
    mockedMe.mockResolvedValue({ user });
    mockedLogout.mockResolvedValue(undefined);
    renderProbe();
    await waitFor(() => expect(screen.getByText('status=signed-in')).toBeInTheDocument());

    // The user signs out themselves (the flag's lifetime ends with it).
    await userEvent.click(screen.getByRole('button', { name: 'signout' }));
    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(screen.getByText('notice=info')).toBeInTheDocument();
    cleanup();

    // The reload must NOT resurrect the "session ended" message.
    mockedRefresh.mockRejectedValue(new Error('no session'));
    renderProbe();
    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(screen.getByText('notice=-')).toBeInTheDocument();
  });
});

describe('sessionEnded (FR-014)', () => {
  it('clears the session and sets the session-ended notice', async () => {
    mockedRefresh.mockResolvedValue(undefined);
    mockedMe.mockResolvedValue({ user });

    function ProbeWithEnd(): JSX.Element {
      const session = useSession();
      return (
        <div>
          <p>status={session.status}</p>
          <p>notice={session.notice?.kind ?? '-'}</p>
          <button type="button" onClick={() => session.sessionEnded()}>
            end
          </button>
        </div>
      );
    }

    render(
      <MemoryRouter>
        <SessionProvider>
          <ProbeWithEnd />
        </SessionProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('status=signed-in')).toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: 'end' }));

    await waitFor(() => expect(screen.getByText('status=signed-out')).toBeInTheDocument());
    expect(screen.getByText('notice=session-ended')).toBeInTheDocument();
  });
});
