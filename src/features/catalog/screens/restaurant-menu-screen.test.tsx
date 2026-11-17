// Component tests: restaurant menu screen (T022) — TDD: written FIRST.
// The catalog-api module is stubbed at the module boundary; real-network
// behavior is the Playwright E2E's job. States: grouped menu, unavailable
// badge, empty menu, not-found, error+retry (from US2's story + contracts).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as catalogApi from '../api/catalog-api.js';
import type { RestaurantMenuResult } from '../api/catalog-api.js';
import { RestaurantMenuScreen } from './restaurant-menu-screen.js';

vi.mock('../api/catalog-api.js', () => ({
  getRestaurantMenu: vi.fn(),
}));

const mocked = vi.mocked(catalogApi.getRestaurantMenu);

const RESTAURANT_ID = 'eeeeeeee-1111-4111-8111-111111111111';

const menu: RestaurantMenuResult = {
  restaurant: {
    id: RESTAURANT_ID,
    name: 'El Shafei Kitchen',
    cuisine: 'Egyptian',
    description: 'Homestyle Egyptian plates from local kitchens.',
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
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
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
