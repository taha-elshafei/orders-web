/**
 * Route guards (T012) — FR-009: redirects, never error screens. While the
 * session is loading NOTHING redirects (no premature bounce on boot).
 * US1 (T017): the AppShell header carries the cart badge (research D9) —
 * count from the CartProvider, linking to /cart; it refreshes when a session
 * appears and clears on sign-out (the server cart belongs to the user).
 */
import { Link, Navigate, Outlet, useNavigate } from 'react-router';
import { useEffect } from 'react';
import type { JSX, ReactNode } from 'react';
import { useSession } from '../features/auth/session/session-context.js';
import { useCart } from '../features/cart/cart-context.js';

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
  const cart = useCart();
  const navigate = useNavigate();
  // The badge reflects the persisted cart: re-read it whenever a session
  // exists (boot restore, sign-in). `refresh` is stable (CartProvider).
  useEffect(() => {
    if (session.status === 'signed-in') void cart.refresh();
  }, [session.status, cart.refresh]);
  const handleSignOut = (): void => {
    // signOut never rejects (context); return to /login so the one-shot
    // "You have signed out." notice is shown there (same UX as before the
    // public-home change). The badge clears with the session — the server
    // cart belongs to the user, not the device.
    void session.signOut().then(() => {
      cart.reset();
      void navigate('/login');
    });
  };
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-primary">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary/10" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="size-4 fill-primary" focusable="false">
                <path d="M7 2v9a2 2 0 0 0 2 2v9h2V13a2 2 0 0 0 2-2V2h-2v7h-1V2H8v7H7V2zm10 0c-1.7 0-3 2-3 5v6h2v9h2V2z" />
              </svg>
            </span>
            <strong>Orders</strong>
          </Link>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {session.status === 'signed-in' ? (
              <>
                <Link to="/orders" className="header-link" data-testid="header-orders-link">
                  Orders
                </Link>
                <Link
                  to="/cart"
                  className="cart-link"
                  data-testid="cart-badge-link"
                  aria-label={`Cart, ${cart.count} item${cart.count === 1 ? '' : 's'}`}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M7 7V6a5 5 0 0 1 10 0v1h3.5a.5.5 0 0 1 .5.5V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5a.5.5 0 0 1 .5-.5H7zm2 0h6V6a3 3 0 0 0-6 0v1zM5 9v11h14V9H5z" />
                  </svg>
                  <span>Cart</span>
                  {cart.count > 0 && (
                    <span className="cart-badge-count" data-testid="cart-badge-count">
                      {cart.count}
                    </span>
                  )}
                </Link>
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
