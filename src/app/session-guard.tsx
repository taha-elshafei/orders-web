/**
 * Route guards (T012) — FR-009: redirects, never error screens. While the
 * session is loading NOTHING redirects (no premature bounce on boot).
 */
import { Link, Navigate, Outlet, useNavigate } from 'react-router';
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

/** Layout route — minimal chrome around every screen (app-shell.tsx role).
 *  The header carries the session controls so PUBLIC screens (the catalog
 *  home, FR-003) keep the session visible for signed-in users. */
export function AppShell(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  const handleSignOut = (): void => {
    // signOut never rejects (context); return to /login so the one-shot
    // "You have signed out." notice is shown there (same UX as before the
    // public-home change).
    void session.signOut().then(() => navigate('/login'));
  };
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4">
          <Link to="/" className="text-lg font-bold text-primary">
            <strong>Orders</strong>
          </Link>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {session.status === 'signed-in' ? (
              <>
                <span className="text-muted" data-testid="header-user-name">
                  {session.user?.name}
                </span>
                <button
                  type="button"
                  className="header-signout"
                  data-testid="header-signout"
                  onClick={handleSignOut}
                >
                  Sign out
                </button>
              </>
            ) : session.status === 'loading' ? null : (
              <Link to="/login" className="font-medium text-primary hover:underline">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
