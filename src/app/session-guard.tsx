/**
 * Route guards (T012) — FR-009: redirects, never error screens. While the
 * session is loading NOTHING redirects (no premature bounce on boot).
 */
import { Navigate, Outlet } from 'react-router';
import type { JSX, ReactNode } from 'react';
import { useSession } from '../features/auth/session/session-context.js';

/** Wraps signed-in-only routes; signed-out visitors go to /login. */
export function RequireSignedIn({ children }: { children: ReactNode }): JSX.Element {
  const session = useSession();
  if (session.status === 'loading') return <Loading />;
  if (session.status !== 'signed-in') return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** Wraps the auth screens; a signed-in user has no business on them. */
export function RequireSignedOut({ children }: { children: ReactNode }): JSX.Element {
  const session = useSession();
  if (session.status === 'loading') return <Loading />;
  if (session.status === 'signed-in') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Loading(): JSX.Element {
  return (
    <p data-testid="session-loading" role="status">
      Loading…
    </p>
  );
}

/** Layout route — minimal chrome around every screen (app-shell.tsx role). */
export function AppShell(): JSX.Element {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4">
          <strong className="text-lg font-bold text-primary">Orders</strong>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
