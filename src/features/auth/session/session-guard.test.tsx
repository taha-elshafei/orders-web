// Component tests: route guards (T012) — TDD-first heritage from the auth
// feature, updated for 001-catalog-browsing: "/" is now the PUBLIC catalog
// home (FR-003 — anonymous browsing), so the signed-out case asserts public
// browsing instead of a redirect. The RequireSignedOut redirect (signed-in
// users never see /login) still lands on "/" with the session visible in the
// header. Uses the REAL SessionProvider driven through stubbed API modules,
// inside a MemoryRouter with the real AppRoutes route table.
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../app/routes.js';
import * as authApi from '../api/auth-api.js';
import * as catalogApi from '../../catalog/api/catalog-api.js';
import * as cartApi from '../../cart/api/cart-api.js';
import type { CartSummary } from '../../cart/api/cart-api.js';
import { SessionProvider } from './session-context.js';
import { CartProvider } from '../../cart/cart-context.js';

vi.mock('../api/auth-api.js', () => ({
  refresh: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  clearAccessToken: vi.fn(),
}));

vi.mock('../../catalog/api/catalog-api.js', () => ({
  listRestaurants: vi.fn(),
}));

// T016/T017: AppRoutes now renders inside CartProvider (the header badge);
// its API calls are stubbed like the auth ones above.
vi.mock('../../cart/api/cart-api.js', () => ({
  getCart: vi.fn(),
}));

const mockedRefresh = vi.mocked(authApi.refresh);
const mockedMe = vi.mocked(authApi.me);
const mockedListRestaurants = vi.mocked(catalogApi.listRestaurants);
const mockedGetCart = vi.mocked(cartApi.getCart);

const EMPTY_CART: CartSummary = { restaurant: null, lines: [], totalPiastres: 0 };

beforeEach(() => {
  vi.resetAllMocks();
  mockedListRestaurants.mockResolvedValue({
    restaurants: [],
    page: 1,
    pageSize: 20,
    total: 0,
  });
  mockedGetCart.mockResolvedValue(EMPTY_CART);
});

function renderAt(path: string): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <SessionProvider>
        <CartProvider>
          <AppRoutes />
        </CartProvider>
      </SessionProvider>
    </MemoryRouter>,
  );
}

describe('route guards (FR-009 + public home)', () => {
  it('lets a signed-out user browse the PUBLIC home without a redirect (FR-003)', async () => {
    mockedRefresh.mockRejectedValue(new Error('no session'));

    renderAt('/');

    // The catalog home renders (no bounce to /login).
    await waitFor(() =>
      expect(screen.getByTestId('restaurants-list')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    // The header offers sign-in instead of session controls.
    expect(screen.queryByTestId('header-user-name')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('redirects a signed-in user away from /login to the public home, session visible', async () => {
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
      expect(screen.getByTestId('header-user-name')).toHaveTextContent('Abdullah'),
    );
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.getByTestId('header-signout')).toBeInTheDocument();
  });

  it('does not redirect while the session is still loading', async () => {
    mockedRefresh.mockImplementation(
      () => new Promise<void>(() => undefined), // never resolves
    );

    renderAt('/');

    // Give the router a tick — no redirect may happen during loading.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('header-user-name')).not.toBeInTheDocument();
  });

  it('redirects a signed-out visitor from /cart to /login (US2, FR-001)', async () => {
    mockedRefresh.mockRejectedValue(new Error('no session'));

    renderAt('/cart');

    // Never an error screen — the cart is signed-in-only, so sign-in it is.
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByTestId('cart-screen')).not.toBeInTheDocument();
  });
});
