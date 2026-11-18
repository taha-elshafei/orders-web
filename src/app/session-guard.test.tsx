// Component tests: AppShell header cart badge (T018, US1) — the header is
// the badge's only home (research D9): the CartProvider count renders as a
// number linking to /cart for signed-in users; signed-out visitors see no
// cart at all. The session context is stubbed at the module boundary; the
// REAL CartProvider runs with a stubbed cart-api so the badge wiring
// (refresh on signed-in, count = summed quantities) is exercised for real.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sessionContext from '../features/auth/session/session-context.js';
import type { SessionValue } from '../features/auth/session/session-context.js';
import * as cartApi from '../features/cart/api/cart-api.js';
import type { CartSummary } from '../features/cart/api/cart-api.js';
import { CartProvider } from '../features/cart/cart-context.js';
import { AppShell } from './session-guard.js';

vi.mock('../features/auth/session/session-context.js', () => ({
  useSession: vi.fn(),
}));

vi.mock('../features/cart/api/cart-api.js', () => ({
  getCart: vi.fn(),
}));

const useSessionMock = vi.mocked(sessionContext.useSession);
const getCartMock = vi.mocked(cartApi.getCart);

function stubSession(status: SessionValue['status']): void {
  useSessionMock.mockReturnValue({
    status,
    user:
      status === 'signed-in'
        ? { id: 'u1', name: 'Amira', email: 'a@x.dev', role: 'customer', emailVerified: true }
        : null,
    notice: null,
    signIn: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
    sessionEnded: vi.fn(),
    dismissNotice: vi.fn(),
  });
}

function cartWithCount(quantity: number): CartSummary {
  return {
    restaurant: null,
    lines:
      quantity === 0
        ? []
        : [
            {
              dishId: 'd1',
              name: 'Koshary Plate',
              unitPricePiastres: 5500,
              quantity,
              lineTotalPiastres: 5500 * quantity,
            },
          ],
    totalPiastres: 5500 * quantity,
  };
}

function renderShell(): void {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<CartProvider><AppShell /></CartProvider>} />
        <Route path="/cart" element={<section data-testid="cart-stub">cart</section>} />
        <Route path="/login" element={<section data-testid="login-stub">login</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  stubSession('signed-in');
  getCartMock.mockResolvedValue(cartWithCount(0));
});

describe('AppShell header cart badge (T018, US1)', () => {
  it('refreshes the cart on boot and renders the summed count linking to /cart', async () => {
    getCartMock.mockResolvedValue(cartWithCount(2));
    renderShell();

    const link = await screen.findByTestId('cart-badge-link');
    expect(link).toHaveAttribute('href', '/cart');
    expect(await screen.findByTestId('cart-badge-count')).toHaveTextContent('2');
    expect(getCartMock).toHaveBeenCalled(); // badge reflects the persisted cart
  });

  it('shows no badge number for an empty cart (the link itself remains)', async () => {
    getCartMock.mockResolvedValue(cartWithCount(0));
    renderShell();

    expect(await screen.findByTestId('cart-badge-link')).toBeInTheDocument();
    expect(screen.queryByTestId('cart-badge-count')).not.toBeInTheDocument();
  });

  it('shows no cart link for a signed-out visitor', async () => {
    stubSession('signed-out');
    renderShell();

    await waitFor(() => expect(screen.queryByTestId('cart-badge-link')).not.toBeInTheDocument());
    expect(getCartMock).not.toHaveBeenCalled(); // cart API is signed-in only (FR-001)
  });

  it('navigates to /cart when the badge is clicked', async () => {
    getCartMock.mockResolvedValue(cartWithCount(1));
    renderShell();

    await userEvent.click(await screen.findByTestId('cart-badge-link'));
    expect(await screen.findByTestId('cart-stub')).toBeInTheDocument();
  });
});
