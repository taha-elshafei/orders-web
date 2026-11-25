// Component tests: cart screen (T019 US2) — TDD: written FIRST, must FAIL.
// The cart-api module is stubbed at the module boundary; real-network
// behavior is the Playwright E2E's job. From US2's story + contract: lines
// with unit price / qty stepper / line total, restaurant header, EGP order
// total, friendly empty state with a browse path, and the replace-or-keep
// prompt for a cross-restaurant conflict (FR-003).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import * as cartApi from '../api/cart-api.js';
import type { CartSummary } from '../api/cart-api.js';
import * as cartContext from '../cart-context.js';
import { CartScreen } from './cart-screen.js';
import { ReplaceCartPrompt } from '../replace-cart-prompt.js';

vi.mock('../api/cart-api.js', () => ({
  getCart: vi.fn(),
  setQuantity: vi.fn(),
  removeLine: vi.fn(),
}));

vi.mock('../cart-context.js', () => ({
  useCart: vi.fn(),
}));

const getCartMock = vi.mocked(cartApi.getCart);
const setQuantityMock = vi.mocked(cartApi.setQuantity);
const removeLineMock = vi.mocked(cartApi.removeLine);
const useCartMock = vi.mocked(cartContext.useCart);

const RESTAURANT_ID = 'eeeeeeee-1111-4111-8111-111111111111';
const KOSHARY_ID = 'eeeeeeee-dddd-4ddd-8ddd-dddddddddddd';
const SOUP_ID = 'eeeeeeee-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const CART: CartSummary = {
  restaurant: { id: RESTAURANT_ID, name: 'El Shafei Kitchen', cuisine: 'Egyptian' },
  lines: [
    {
      dishId: KOSHARY_ID,
      name: 'Koshary Plate',
      unitPricePiastres: 5500,
      quantity: 2,
      lineTotalPiastres: 11000,
    },
    {
      dishId: SOUP_ID,
      name: 'Lentil Soup',
      unitPricePiastres: 2000,
      quantity: 1,
      lineTotalPiastres: 2000,
    },
  ],
  totalPiastres: 13000,
};

const EMPTY_CART: CartSummary = { restaurant: null, lines: [], totalPiastres: 0 };

function renderCart(): void {
  render(
    <MemoryRouter initialEntries={['/cart']}>
      <Routes>
        <Route path="/cart" element={<CartScreen />} />
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
        <Route path="/login" element={<section data-testid="login-stub">login</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

const refreshMock = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  refreshMock.mockResolvedValue(undefined);
  useCartMock.mockReturnValue({
    count: 3,
    refresh: refreshMock,
    applyCart: vi.fn(),
    bump: vi.fn(),
    reset: vi.fn(),
  });
  getCartMock.mockResolvedValue(CART);
});

describe('cart screen', () => {
  it('renders the restaurant, each line with unit price / quantity / line total, and the EGP order total', async () => {
    renderCart();

    expect(await screen.findByTestId('cart-restaurant-name')).toHaveTextContent(
      'El Shafei Kitchen',
    );
    const koshary = screen.getByTestId(`cart-line-${KOSHARY_ID}`);
    expect(koshary).toHaveTextContent('Koshary Plate');
    expect(koshary).toHaveTextContent('EGP 55.00'); // unit price
    expect(koshary).toHaveTextContent('EGP 110.00'); // line total (2 × 5500)
    expect(screen.getByTestId('cart-total')).toHaveTextContent('EGP 130.00');
  });

  it('shows the loading state while the cart request is in flight', () => {
    getCartMock.mockImplementation(() => new Promise<CartSummary>(() => undefined));
    renderCart();

    expect(screen.getByTestId('cart-loading')).toBeInTheDocument();
  });

  it('shows the error state with a working retry after a failure', async () => {
    getCartMock.mockRejectedValueOnce(new Error('network down'));
    renderCart();

    expect(await screen.findByTestId('cart-error')).toBeInTheDocument();

    getCartMock.mockResolvedValueOnce(CART);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(screen.getByTestId('cart-restaurant-name')).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('cart-error')).not.toBeInTheDocument();
  });

  it('shows the friendly empty state with a browse path when the cart has no lines (FR-004)', async () => {
    getCartMock.mockResolvedValue(EMPTY_CART);
    renderCart();

    expect(await screen.findByTestId('cart-empty')).toHaveTextContent(/empty/i);
    const link = screen.getByRole('link', { name: /browse restaurants/i });
    expect(link).toHaveAttribute('href', '/');
  });

  it('increases a quantity with + (absolute set) and recomputes totals from the response', async () => {
    const updated: CartSummary = {
      ...CART,
      lines: [
        { ...CART.lines[0]!, quantity: 3, lineTotalPiastres: 16500 },
        CART.lines[1]!,
      ],
      totalPiastres: 18500,
    };
    setQuantityMock.mockResolvedValue(updated);
    renderCart();

    await userEvent.click(await screen.findByTestId(`cart-qty-plus-${KOSHARY_ID}`));

    await waitFor(() =>
      expect(setQuantityMock).toHaveBeenCalledWith(KOSHARY_ID, 3), // 2 + 1, absolute
    );
    expect(await screen.findByTestId('cart-total')).toHaveTextContent('EGP 185.00');
    expect(refreshMock).toHaveBeenCalled(); // the header badge follows (T016)
  });

  it('decreases a quantity with − and clamps at the 1–99 limits', async () => {
    setQuantityMock.mockResolvedValue(CART);
    renderCart();

    await screen.findByTestId(`cart-line-${KOSHARY_ID}`);

    // Soup sits at quantity 1 — its − is disabled (clamped, never silent).
    expect(screen.getByTestId(`cart-qty-minus-${SOUP_ID}`)).toBeDisabled();
    // Koshary at 2 − 1 = 1.
    await userEvent.click(screen.getByTestId(`cart-qty-minus-${KOSHARY_ID}`));
    await waitFor(() => expect(setQuantityMock).toHaveBeenCalledWith(KOSHARY_ID, 1));
  });

  it('disables + at the 99 ceiling (clamp, FR-005)', async () => {
    const maxed: CartSummary = {
      ...CART,
      lines: [{ ...CART.lines[0]!, quantity: 99, lineTotalPiastres: 544500 }],
    };
    getCartMock.mockResolvedValue(maxed);
    renderCart();

    expect(await screen.findByTestId(`cart-qty-plus-${KOSHARY_ID}`)).toBeDisabled();
    expect(setQuantityMock).not.toHaveBeenCalled();
  });

  it('removes a line and falls back to the empty state when the cart empties', async () => {
    removeLineMock.mockResolvedValue(EMPTY_CART);
    renderCart();

    await userEvent.click(await screen.findByTestId(`cart-line-remove-${KOSHARY_ID}`));

    await waitFor(() => expect(removeLineMock).toHaveBeenCalledWith(KOSHARY_ID));
    expect(await screen.findByTestId('cart-empty')).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalled(); // badge refresh after every mutation
    expect(screen.queryByTestId(`cart-line-${SOUP_ID}`)).not.toBeInTheDocument();
  });
});

describe('replace-or-keep prompt (US2, FR-003)', () => {
  const MESSAGE = 'Cart currently holds dishes from El Shafei Kitchen.';

  function renderPrompt(overrides: { onReplace?: () => void; onKeep?: () => void; busy?: boolean } = {}): {
    onReplace: Mock;
    onKeep: Mock;
  } {
    const onReplace = vi.fn(overrides.onReplace);
    const onKeep = vi.fn(overrides.onKeep);
    render(
      <ReplaceCartPrompt
        message={MESSAGE}
        onReplace={onReplace}
        onKeep={onKeep}
        busy={overrides.busy}
      />,
    );
    return { onReplace, onKeep };
  }

  it('names the current restaurant and offers both decisions', () => {
    renderPrompt();

    const prompt = screen.getByTestId('replace-cart-prompt');
    expect(prompt).toHaveTextContent(/another restaurant|new basket/i);
    expect(prompt).toHaveTextContent('El Shafei Kitchen'); // the cart's restaurant, named
    expect(screen.getByTestId('replace-cart-confirm')).toBeEnabled();
    expect(screen.getByTestId('replace-cart-keep')).toBeEnabled();
  });

  it('replace confirms the decision (the add flow retries with replaceRestaurant: true)', async () => {
    const { onReplace } = renderPrompt();

    await userEvent.click(screen.getByTestId('replace-cart-confirm'));

    expect(onReplace).toHaveBeenCalledOnce();
  });

  it('keep declines without any mutation', async () => {
    const { onKeep } = renderPrompt();

    await userEvent.click(screen.getByTestId('replace-cart-keep'));

    expect(onKeep).toHaveBeenCalledOnce();
  });

  it('busy disables both actions while the replace retries', () => {
    renderPrompt({ busy: true });

    expect(screen.getByTestId('replace-cart-confirm')).toBeDisabled();
    expect(screen.getByTestId('replace-cart-keep')).toBeDisabled();
  });
});
