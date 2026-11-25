// Component tests: cart context badge (T016) — applyCart avoids a second GET
// after a mutation, and bump moves the badge optimistically.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as cartApi from './api/cart-api.js';
import type { CartSummary } from './api/cart-api.js';
import { CartProvider, useCart } from './cart-context.js';

vi.mock('./api/cart-api.js', () => ({ getCart: vi.fn() }));

const getCartMock = vi.mocked(cartApi.getCart);

const CART: CartSummary = {
  restaurant: { id: 'r1', name: 'El Shafei Kitchen', cuisine: 'Egyptian' },
  lines: [
    {
      dishId: 'd1',
      name: 'Koshary Plate',
      unitPricePiastres: 5500,
      quantity: 2,
      lineTotalPiastres: 11000,
    },
    {
      dishId: 'd2',
      name: 'Lentil Soup',
      unitPricePiastres: 2000,
      quantity: 1,
      lineTotalPiastres: 2000,
    },
  ],
  totalPiastres: 13000,
};

function Probe(): JSX.Element {
  const cart = useCart();
  return (
    <div>
      <span data-testid="count">{cart.count}</span>
      <button type="button" onClick={() => cart.bump(1)}>
        bump-up
      </button>
      <button type="button" onClick={() => cart.bump(-1)}>
        bump-down
      </button>
      <button type="button" onClick={() => cart.applyCart(CART)}>
        apply
      </button>
      <button type="button" onClick={() => void cart.refresh()}>
        refresh
      </button>
    </div>
  );
}

function renderProbe(): void {
  render(
    <CartProvider>
      <Probe />
    </CartProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('CartProvider', () => {
  it('counts ITEMS (not lines) when a mutation returns the cart', async () => {
    renderProbe();
    await userEvent.click(screen.getByText('apply'));
    expect(screen.getByTestId('count')).toHaveTextContent('3'); // 2 + 1
    expect(getCartMock).not.toHaveBeenCalled(); // no extra round trip
  });

  it('bumps optimistically and never goes below zero', async () => {
    renderProbe();
    await userEvent.click(screen.getByText('bump-up'));
    expect(screen.getByTestId('count')).toHaveTextContent('1');
    await userEvent.click(screen.getByText('bump-down'));
    await userEvent.click(screen.getByText('bump-down'));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });

  it('refresh still reads the cart (sign-in bootstrap)', async () => {
    getCartMock.mockResolvedValue(CART);
    renderProbe();
    await userEvent.click(screen.getByText('refresh'));
    await waitFor(() => expect(screen.getByTestId('count')).toHaveTextContent('3'));
  });

  it('keeps the previous count when refresh fails (badge is chrome)', async () => {
    getCartMock.mockRejectedValue(new Error('offline'));
    renderProbe();
    await userEvent.click(screen.getByText('bump-up'));
    await userEvent.click(screen.getByText('refresh'));
    expect(screen.getByTestId('count')).toHaveTextContent('1');
  });
});
