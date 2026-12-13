// Component tests: dish details screen (T034) — TDD: written FIRST.
// The catalog-api module is stubbed at the module boundary; real-network
// behavior is the Playwright E2E's job. States: full details, unavailable
// marking, not-found, error+retry (from US4's story + the contract).
// T018 additions: the add-to-cart flow (US1) — quantity + add refreshes the
// badge, unavailable dishes are NOT addable, signed-out → sign-in redirect.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as catalogApi from '../api/catalog-api.js';
import type { DishDetailsResult } from '../api/catalog-api.js';
import type { CartSummary } from '../../cart/api/cart-api.js';
import * as cartApi from '../../cart/api/cart-api.js';
import * as cartContext from '../../cart/cart-context.js';
import * as sessionContext from '../../auth/session/session-context.js';
import type { SessionValue } from '../../auth/session/session-context.js';
import { DishDetailsScreen } from './dish-details-screen.js';

vi.mock('../api/catalog-api.js', () => ({
  getDishDetails: vi.fn(),
}));

vi.mock('../../cart/api/cart-api.js', () => ({
  addLine: vi.fn(),
}));

vi.mock('../../auth/session/session-context.js', () => ({
  useSession: vi.fn(),
}));

vi.mock('../../cart/cart-context.js', () => ({
  useCart: vi.fn(),
}));

const mocked = vi.mocked(catalogApi.getDishDetails);
const addLineMock = vi.mocked(cartApi.addLine);
const useSessionMock = vi.mocked(sessionContext.useSession);
const useCartMock = vi.mocked(cartContext.useCart);

const RESTAURANT_ID = 'eeeeeeee-1111-4111-8111-111111111111';
const DISH_ID = 'eeeeeeee-dddd-4ddd-8ddd-dddddddddddd';

const dish: DishDetailsResult = {
  dish: {
    id: DISH_ID,
    categoryId: 'eeeeeeee-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Koshary Plate',
    description: 'Rice, lentils, pasta, crispy onions.',
    pricePiastres: 5500,
    imageUrl: '/images/dishes/koshary.jpg',
    isAvailable: false,
  },
  restaurant: { id: RESTAURANT_ID, name: 'El Shafei Kitchen', cuisine: 'Egyptian' },
};

function renderDish(itemId = DISH_ID): void {
  render(
    <MemoryRouter initialEntries={[`/restaurants/${RESTAURANT_ID}/dishes/${itemId}`]}>
      <Routes>
        <Route path="/restaurants/:id/dishes/:itemId" element={<DishDetailsScreen />} />
        <Route
          path="/restaurants/:id"
          element={<section data-testid="menu-stub">menu</section>}
        />
        <Route path="/login" element={<section data-testid="login-stub">login</section>} />
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

const refreshMock = vi.fn();
const applyCartMock = vi.fn();
const bumpMock = vi.fn();

function stubSession(status: SessionValue['status'], overrides: Partial<SessionValue> = {}): void {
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
    ...overrides,
  });
}

const EMPTY_CART: CartSummary = { restaurant: null, lines: [], totalPiastres: 0 };

beforeEach(() => {
  vi.resetAllMocks();
  // Screens read the session + cart badge contexts directly; default to a
  // signed-in customer with a clean badge — individual tests override.
  stubSession('signed-in');
  refreshMock.mockResolvedValue(undefined);
  useCartMock.mockReturnValue({
    count: 0,
    refresh: refreshMock,
    applyCart: applyCartMock,
    bump: bumpMock,
    reset: vi.fn(),
  });
  addLineMock.mockResolvedValue(EMPTY_CART);
});

describe('dish details screen', () => {
  it('renders the full dish details with its parent restaurant (FR-005, R7)', async () => {
    mocked.mockResolvedValue(dish);
    renderDish();

    expect(await screen.findByTestId('dish-name')).toHaveTextContent('Koshary Plate');
    expect(screen.getByTestId('dish-description')).toHaveTextContent(
      'Rice, lentils, pasta, crispy onions.',
    );
    expect(screen.getByTestId('dish-price')).toHaveTextContent('EGP 55.00'); // 5500 piastres
    expect(screen.getByTestId('dish-restaurant-name')).toHaveTextContent('El Shafei Kitchen');
    expect(screen.getByTestId('dish-details').querySelector('img.dish-hero-img')).toHaveAttribute(
      'src',
      '/images/dishes/koshary.jpg',
    );
  });

  it('marks an unavailable dish visibly (FR-005)', async () => {
    mocked.mockResolvedValue(dish);
    renderDish();

    expect(await screen.findByTestId('dish-unavailable')).toBeInTheDocument();
  });

  it('shows no unavailable badge for an available dish', async () => {
    mocked.mockResolvedValue({ ...dish, dish: { ...dish.dish, isAvailable: true } });
    renderDish();

    expect(await screen.findByTestId('dish-name')).toBeInTheDocument();
    expect(screen.queryByTestId('dish-unavailable')).not.toBeInTheDocument();
  });

  it('links back to the serving restaurant menu', async () => {
    mocked.mockResolvedValue(dish);
    renderDish();

    const link = await screen.findByTestId('dish-restaurant-link');
    expect(link).toHaveAttribute('href', `/restaurants/${RESTAURANT_ID}`);
  });

  it('shows the friendly not-found state on DISH_NOT_FOUND (FR-008)', async () => {
    mocked.mockRejectedValue(new ApiError('DISH_NOT_FOUND', 'Dish not found.'));
    renderDish('eeeeeeee-9999-4999-8999-999999999999');

    expect(await screen.findByTestId('dish-not-found')).toHaveTextContent(
      /dish not found/i,
    );
    expect(screen.queryByTestId('dish-name')).not.toBeInTheDocument();
  });

  it('shows the loading state while the request is in flight', () => {
    mocked.mockImplementation(
      () => new Promise<DishDetailsResult>(() => undefined),
    );
    renderDish();

    expect(screen.getByTestId('dish-loading')).toBeInTheDocument();
  });

  it('shows the error state with a working retry after a failure', async () => {
    mocked.mockRejectedValueOnce(new Error('network down'));
    renderDish();

    expect(await screen.findByTestId('dish-error')).toBeInTheDocument();

    mocked.mockResolvedValueOnce(dish);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(screen.getByTestId('dish-name')).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('dish-error')).not.toBeInTheDocument();
  });
});

describe('dish details — add to cart (T018, US1)', () => {
  const available: DishDetailsResult = {
    ...dish,
    dish: { ...dish.dish, isAvailable: true },
  };

  it('adds with the chosen quantity and refreshes the badge (FR-002)', async () => {
    mocked.mockResolvedValue(available);
    renderDish();

    await screen.findByTestId('dish-name');
    await userEvent.clear(screen.getByTestId('add-quantity'));
    await userEvent.type(screen.getByTestId('add-quantity'), '2');
    await userEvent.click(screen.getByTestId('add-to-cart'));

    await waitFor(() =>
      expect(addLineMock).toHaveBeenCalledWith({
        dishId: DISH_ID,
        quantity: 2,
        replaceRestaurant: false,
      }),
    );
    expect(applyCartMock).toHaveBeenCalledWith(EMPTY_CART); // the POST's cart, no second GET
    expect(refreshMock).not.toHaveBeenCalled();
    expect(bumpMock).toHaveBeenCalledWith(2); // optimistic badge nudge (quantity 2)
    expect(await screen.findByTestId('add-feedback')).toHaveTextContent(/added to cart/i);
  });

  it('offers NO add control for an unavailable dish (FR-007)', async () => {
    mocked.mockResolvedValue(dish); // isAvailable: false
    renderDish();

    await screen.findByTestId('dish-unavailable');
    expect(screen.queryByTestId('add-to-cart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('add-quantity')).not.toBeInTheDocument();
  });

  it('rejects an out-of-range quantity locally without an API call', async () => {
    mocked.mockResolvedValue(available);
    renderDish();

    await screen.findByTestId('dish-name');
    await userEvent.clear(screen.getByTestId('add-quantity'));
    await userEvent.type(screen.getByTestId('add-quantity'), '150');
    await userEvent.click(screen.getByTestId('add-to-cart'));

    expect(await screen.findByTestId('add-feedback')).toHaveTextContent(/between 1 and 99/i);
    expect(addLineMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('redirects a signed-out visitor to sign-in when they attempt to add (FR-001)', async () => {
    stubSession('signed-out');
    mocked.mockResolvedValue(available);
    renderDish();

    await screen.findByTestId('dish-name');
    await userEvent.click(screen.getByTestId('add-to-cart'));

    expect(await screen.findByTestId('login-stub')).toBeInTheDocument();
    expect(addLineMock).not.toHaveBeenCalled();
  });

  it('surfaces a non-conflict server error instead of refreshing the badge', async () => {
    mocked.mockResolvedValue(available);
    addLineMock.mockRejectedValue(
      new ApiError('DISH_UNAVAILABLE', 'That dish is sold out right now.'),
    );
    renderDish();

    await screen.findByTestId('dish-name');
    await userEvent.click(screen.getByTestId('add-to-cart'));

    expect(await screen.findByTestId('add-feedback')).toHaveTextContent(/sold out/i);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('offers replace-or-keep when the cart holds another restaurant\u2019s dishes (FR-003, T021)', async () => {
    mocked.mockResolvedValue(available);
    addLineMock.mockRejectedValue(
      new ApiError(
        'CART_RESTAURANT_CONFLICT',
        'Your cart has dishes from another restaurant.',
        [
          {
            field: 'dishId',
            message: 'Cart currently holds dishes from El Shafei Kitchen.',
          },
        ],
      ),
    );
    renderDish();

    await screen.findByTestId('dish-name');
    await userEvent.click(screen.getByTestId('add-to-cart'));

    const prompt = await screen.findByTestId('replace-cart-prompt');
    expect(prompt).toHaveTextContent('El Shafei Kitchen'); // names the cart's restaurant
    expect(addLineMock).toHaveBeenCalledOnce(); // the refusal — nothing more
    expect(refreshMock).not.toHaveBeenCalled(); // the cart is UNCHANGED
  });

  it('replace confirms: the add retries with replaceRestaurant: true and the badge refreshes', async () => {
    mocked.mockResolvedValue(available);
    addLineMock
      .mockRejectedValueOnce(
        new ApiError(
          'CART_RESTAURANT_CONFLICT',
          'Your cart has dishes from another restaurant.',
          [
            {
              field: 'dishId',
              message: 'Cart currently holds dishes from El Shafei Kitchen.',
            },
          ],
        ),
      )
      .mockResolvedValueOnce(EMPTY_CART);
    renderDish();

    await screen.findByTestId('dish-name');
    await userEvent.click(screen.getByTestId('add-to-cart'));
    await userEvent.click(await screen.findByTestId('replace-cart-confirm'));

    await waitFor(() =>
      expect(addLineMock).toHaveBeenLastCalledWith({
        dishId: DISH_ID,
        quantity: 1,
        replaceRestaurant: true,
      }),
    );
    expect(applyCartMock).toHaveBeenCalledWith(EMPTY_CART);
    expect(refreshMock).not.toHaveBeenCalled();
    expect(await screen.findByTestId('add-feedback')).toHaveTextContent(/added to cart/i);
    expect(screen.queryByTestId('replace-cart-prompt')).not.toBeInTheDocument();
  });

  it('keep declines: no retry, no mutation, the prompt just dismisses', async () => {
    mocked.mockResolvedValue(available);
    addLineMock.mockRejectedValueOnce(
      new ApiError(
        'CART_RESTAURANT_CONFLICT',
        'Your cart has dishes from another restaurant.',
        [
          {
            field: 'dishId',
            message: 'Cart currently holds dishes from El Shafei Kitchen.',
          },
        ],
      ),
    );
    renderDish();

    await screen.findByTestId('dish-name');
    await userEvent.click(screen.getByTestId('add-to-cart'));
    await userEvent.click(await screen.findByTestId('replace-cart-keep'));

    expect(screen.queryByTestId('replace-cart-prompt')).not.toBeInTheDocument();
    expect(addLineMock).toHaveBeenCalledOnce(); // the refused add only — NO retry
    expect(refreshMock).not.toHaveBeenCalled(); // the cart is untouched
  });
});
