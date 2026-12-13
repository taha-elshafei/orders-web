// Component tests: restaurant menu screen (T022) — TDD: written FIRST.
// The catalog-api module is stubbed at the module boundary; real-network
// behavior is the Playwright E2E's job. States: grouped menu, unavailable
// badge, empty menu, not-found, error+retry (from US2's story + contracts).
// T018 additions: per-item add-to-cart (US1) — available items offer a quick
// add, unavailable items do not, signed-out → sign-in redirect.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as catalogApi from '../api/catalog-api.js';
import type { RestaurantMenuResult } from '../api/catalog-api.js';
import type { CartSummary } from '../../cart/api/cart-api.js';
import * as cartApi from '../../cart/api/cart-api.js';
import * as cartContext from '../../cart/cart-context.js';
import * as sessionContext from '../../auth/session/session-context.js';
import type { SessionValue } from '../../auth/session/session-context.js';
import { RestaurantMenuScreen } from './restaurant-menu-screen.js';

vi.mock('../api/catalog-api.js', () => ({
  getRestaurantMenu: vi.fn(),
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

const mocked = vi.mocked(catalogApi.getRestaurantMenu);
const addLineMock = vi.mocked(cartApi.addLine);
const useSessionMock = vi.mocked(sessionContext.useSession);
const useCartMock = vi.mocked(cartContext.useCart);

const RESTAURANT_ID = 'eeeeeeee-1111-4111-8111-111111111111';

const menu: RestaurantMenuResult = {
  restaurant: {
    id: RESTAURANT_ID,
    name: 'El Shafei Kitchen',
    cuisine: 'Egyptian',
    description: 'Homestyle Egyptian plates from local kitchens.',
    imageUrl: '/images/restaurants/el-shafei-kitchen.jpg',
  },
  categories: [
    {
      id: 'eeeeeeee-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Starters',
      items: [
        {
          id: 'eeeeeeee-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          categoryId: 'eeeeeeee-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          name: 'Lentil Soup',
          description: 'Warm red lentil soup with cumin.',
          pricePiastres: 2000,
          imageUrl: '/images/dishes/lentil-soup.jpg',
          isAvailable: true,
        },
      ],
    },
    {
      id: 'eeeeeeee-cccc-4ccc-8ccc-cccccccccccc',
      name: 'Main Dishes',
      items: [
        {
          id: 'eeeeeeee-dddd-4ddd-8ddd-dddddddddddd',
          categoryId: 'eeeeeeee-cccc-4ccc-8ccc-cccccccccccc',
          name: 'Koshary Plate',
          description: 'Rice, lentils, pasta, crispy onions.',
          pricePiastres: 5500,
          imageUrl: null,
          isAvailable: false, // visible but marked unavailable
        },
      ],
    },
  ],
};

function renderMenu(id = RESTAURANT_ID): void {
  render(
    <MemoryRouter initialEntries={[`/restaurants/${id}`]}>
      <Routes>
        <Route path="/restaurants/:id" element={<RestaurantMenuScreen />} />
        <Route path="/login" element={<section data-testid="login-stub">login</section>} />
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

const refreshMock = vi.fn();
const applyCartMock = vi.fn();
const bumpMock = vi.fn();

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

describe('restaurant menu screen', () => {
  it('renders the restaurant header and the menu grouped by category', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();

    expect(await screen.findByTestId('menu-restaurant-name')).toHaveTextContent(
      'El Shafei Kitchen',
    );
    expect(screen.getByTestId('menu-category-Starters')).toBeInTheDocument();
    expect(screen.getByTestId('menu-category-Main Dishes')).toBeInTheDocument();
  });

  it('shows the restaurant photo and each dish thumbnail', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();

    const header = await screen.findByTestId('restaurant-menu');
    expect(header.querySelector('.menu-hero-photo')).toHaveAttribute(
      'src',
      '/images/restaurants/el-shafei-kitchen.jpg',
    );

    const soup = screen.getByTestId('menu-item-eeeeeeee-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    expect(soup.querySelector('img.menu-item-thumb')).toHaveAttribute(
      'src',
      '/images/dishes/lentil-soup.jpg',
    );

    const koshary = screen.getByTestId('menu-item-eeeeeeee-dddd-4ddd-8ddd-dddddddddddd');
    expect(koshary.querySelector('img.menu-item-thumb')).toBeNull();
  });

  it('shows each item with its description and EGP-formatted price', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();

    const koshary = await screen.findByTestId(
      'menu-item-eeeeeeee-dddd-4ddd-8ddd-dddddddddddd',
    );
    expect(koshary).toHaveTextContent('Koshary Plate');
    expect(koshary).toHaveTextContent('EGP 55.00'); // 5500 piastres → EGP format
    expect(screen.getByTestId('menu-item-eeeeeeee-bbbb-4bbb-8bbb-bbbbbbbbbbbb')).toHaveTextContent(
      'EGP 20.00',
    );
  });

  it('marks unavailable items visibly (FR-005)', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();

    const koshary = await screen.findByTestId(
      'menu-item-eeeeeeee-dddd-4ddd-8ddd-dddddddddddd',
    );
    expect(koshary).toHaveTextContent('Unavailable');
    expect(screen.getByTestId('menu-item-eeeeeeee-bbbb-4bbb-8bbb-bbbbbbbbbbbb')).not.toHaveTextContent(
      'Unavailable',
    );
  });

  it('shows the friendly not-found state on RESTAURANT_NOT_FOUND (FR-008)', async () => {
    mocked.mockRejectedValue(
      new ApiError('RESTAURANT_NOT_FOUND', 'Restaurant not found.'),
    );
    renderMenu('eeeeeeee-9999-4999-8999-999999999999');

    expect(await screen.findByTestId('menu-not-found')).toHaveTextContent(
      /restaurant not found/i,
    );
    expect(screen.queryByTestId('menu-restaurant-name')).not.toBeInTheDocument();
  });

  it('shows the "menu is empty" state for a restaurant with no items (not an error)', async () => {
    mocked.mockResolvedValue({
      restaurant: menu.restaurant,
      categories: [],
    });
    renderMenu();

    expect(await screen.findByTestId('menu-empty')).toBeInTheDocument();
  });

  it('shows the loading state while the request is in flight', () => {
    mocked.mockImplementation(
      () => new Promise<RestaurantMenuResult>(() => undefined),
    );
    renderMenu();

    expect(screen.getByTestId('menu-loading')).toBeInTheDocument();
  });

  it('links each item to its dish-details page (US4 entry point)', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();

    const link = await screen.findByRole('link', { name: 'Koshary Plate' });
    expect(link).toHaveAttribute(
      'href',
      `/restaurants/${RESTAURANT_ID}/dishes/eeeeeeee-dddd-4ddd-8ddd-dddddddddddd`,
    );
  });

  it('shows the error state with a working retry after a failure', async () => {
    mocked.mockRejectedValueOnce(new Error('network down'));
    renderMenu();

    expect(await screen.findByTestId('menu-error')).toBeInTheDocument();

    mocked.mockResolvedValueOnce(menu);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(screen.getByTestId('menu-restaurant-name')).toBeInTheDocument(),
    );
    expect(screen.queryByTestId('menu-error')).not.toBeInTheDocument();
  });
});

describe('restaurant menu — add to cart (T018, US1)', () => {
  const LENTIL_ID = 'eeeeeeee-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const KOSHARY_ID = 'eeeeeeee-dddd-4ddd-8ddd-dddddddddddd';

  it('offers a quick add for available items (quantity 1) and refreshes the badge (FR-002)', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();

    await userEvent.click(await screen.findByTestId(`menu-item-add-${LENTIL_ID}`));

    await waitFor(() =>
      expect(addLineMock).toHaveBeenCalledWith({
        dishId: LENTIL_ID,
        quantity: 1,
        replaceRestaurant: false,
      }),
    );
    expect(applyCartMock).toHaveBeenCalledWith(EMPTY_CART); // the POST's cart, no second GET
    expect(refreshMock).not.toHaveBeenCalled();
    expect(bumpMock).toHaveBeenCalledWith(1); // optimistic badge nudge
    expect(await screen.findByTestId('menu-item-added')).toHaveTextContent(/added to cart/i);
  });

  it('offers NO add control for unavailable items (FR-007)', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();

    await screen.findByTestId(`menu-item-${KOSHARY_ID}`);
    expect(screen.queryByTestId(`menu-item-add-${KOSHARY_ID}`)).not.toBeInTheDocument();
  });

  it('redirects a signed-out visitor to sign-in when they attempt to add (FR-001)', async () => {
    stubSession('signed-out');
    mocked.mockResolvedValue(menu);
    renderMenu();

    await userEvent.click(await screen.findByTestId(`menu-item-add-${LENTIL_ID}`));

    expect(await screen.findByTestId('login-stub')).toBeInTheDocument();
    expect(addLineMock).not.toHaveBeenCalled();
  });

  it('surfaces a non-conflict server error inline when the add is refused', async () => {
    mocked.mockResolvedValue(menu);
    addLineMock.mockRejectedValue(
      new ApiError('DISH_UNAVAILABLE', 'That dish is sold out right now.'),
    );
    renderMenu();

    await userEvent.click(await screen.findByTestId(`menu-item-add-${LENTIL_ID}`));

    expect(await screen.findByTestId('menu-item-error')).toHaveTextContent(
      /sold out/i,
    );
    expect(refreshMock).not.toHaveBeenCalled();
    expect(applyCartMock).not.toHaveBeenCalled();
    expect(bumpMock).toHaveBeenNthCalledWith(1, 1); // optimistic…
    expect(bumpMock).toHaveBeenNthCalledWith(2, -1); // …rolled back on refusal
  });

  it('offers replace-or-keep when the cart holds another restaurant\u2019s dishes (FR-003, T021)', async () => {
    mocked.mockResolvedValue(menu);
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
    renderMenu();

    await userEvent.click(await screen.findByTestId(`menu-item-add-${LENTIL_ID}`));

    const prompt = await screen.findByTestId('replace-cart-prompt');
    expect(prompt).toHaveTextContent('El Shafei Kitchen'); // names the cart's restaurant
    expect(addLineMock).toHaveBeenCalledOnce(); // the refusal — nothing more
    expect(refreshMock).not.toHaveBeenCalled(); // the cart is UNCHANGED
  });

  it('replace confirms: the add retries with replaceRestaurant: true and the badge refreshes', async () => {
    mocked.mockResolvedValue(menu);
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
    renderMenu();

    await userEvent.click(await screen.findByTestId(`menu-item-add-${LENTIL_ID}`));
    await userEvent.click(await screen.findByTestId('replace-cart-confirm'));

    await waitFor(() =>
      expect(addLineMock).toHaveBeenLastCalledWith({
        dishId: LENTIL_ID,
        quantity: 1,
        replaceRestaurant: true,
      }),
    );
    expect(applyCartMock).toHaveBeenCalledWith(EMPTY_CART);
    expect(refreshMock).not.toHaveBeenCalled();
    expect(await screen.findByTestId('menu-item-added')).toHaveTextContent(/added to cart/i);
    expect(screen.queryByTestId('replace-cart-prompt')).not.toBeInTheDocument();
  });

  it('keep declines: no retry, no mutation, the prompt just dismisses', async () => {
    mocked.mockResolvedValue(menu);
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
    renderMenu();

    await userEvent.click(await screen.findByTestId(`menu-item-add-${LENTIL_ID}`));
    await userEvent.click(await screen.findByTestId('replace-cart-keep'));

    expect(screen.queryByTestId('replace-cart-prompt')).not.toBeInTheDocument();
    expect(addLineMock).toHaveBeenCalledOnce(); // the refused add only — NO retry
    expect(refreshMock).not.toHaveBeenCalled(); // the cart is untouched
  });
});
