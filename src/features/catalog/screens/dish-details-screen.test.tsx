// Component tests: dish details screen (T034) — TDD: written FIRST.
// The catalog-api module is stubbed at the module boundary; real-network
// behavior is the Playwright E2E's job. States: full details, unavailable
// marking, not-found, error+retry (from US4's story + the contract).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as catalogApi from '../api/catalog-api.js';
import type { DishDetailsResult } from '../api/catalog-api.js';
import { DishDetailsScreen } from './dish-details-screen.js';

vi.mock('../api/catalog-api.js', () => ({
  getDishDetails: vi.fn(),
}));

const mocked = vi.mocked(catalogApi.getDishDetails);

const RESTAURANT_ID = 'eeeeeeee-1111-4111-8111-111111111111';
const DISH_ID = 'eeeeeeee-dddd-4ddd-8ddd-dddddddddddd';

const dish: DishDetailsResult = {
  dish: {
    id: DISH_ID,
    categoryId: 'eeeeeeee-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Koshary Plate',
    description: 'Rice, lentils, pasta, crispy onions.',
    pricePiastres: 5500,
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
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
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
