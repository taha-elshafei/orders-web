// Component tests: restaurants list screen (T015) — TDD: written FIRST.
// The catalog-api module is stubbed at the module boundary; real-network
// behavior is the Playwright E2E's job. States come from the US1 story:
// loading, cards, empty, error+retry.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalogApi from '../api/catalog-api.js';
import type { PublicRestaurant, RestaurantListResult } from '../api/catalog-api.js';
import { RestaurantsListScreen } from './restaurants-list-screen.js';

vi.mock('../api/catalog-api.js', () => ({
  listRestaurants: vi.fn(),
}));

const mocked = vi.mocked(catalogApi.listRestaurants);

const restaurants: PublicRestaurant[] = [
  {
    id: 'eeeeeeee-1111-4111-8111-111111111111',
    name: 'El Shafei Kitchen',
    cuisine: 'Egyptian',
    description: 'Homestyle Egyptian plates from local kitchens.',
  },
  {
    id: 'eeeeeeee-2222-4222-8222-222222222222',
    name: 'Trattoria Cairo',
    cuisine: 'Italian',
    description: 'Classic pasta and pizza, Cairo style.',
  },
];

function listResult(overrides: Partial<RestaurantListResult> = {}): RestaurantListResult {
  return { restaurants, page: 1, pageSize: 20, total: 2, ...overrides };
}

function renderList(): void {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<RestaurantsListScreen />} />
        <Route
          path="/restaurants/:id"
          element={<section data-testid="menu-stub">menu</section>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('restaurants list screen (public home)', () => {
  it('renders a card per restaurant with name, cuisine, and description', async () => {
    mocked.mockResolvedValue(listResult());
    renderList();

    const shafei = await screen.findByTestId('restaurant-card-eeeeeeee-1111-4111-8111-111111111111');
    expect(shafei).toHaveTextContent('El Shafei Kitchen');
    expect(shafei).toHaveTextContent('Egyptian');
    expect(shafei).toHaveTextContent('Homestyle Egyptian plates from local kitchens.');

    expect(screen.getByTestId('restaurant-card-eeeeeeee-2222-4222-8222-222222222222')).toHaveTextContent(
      'Trattoria Cairo',
    );
  });

  it('navigates to the restaurant menu on card click', async () => {
    mocked.mockResolvedValue(listResult());
    renderList();

    await userEvent.click(
      await screen.findByTestId('restaurant-card-eeeeeeee-1111-4111-8111-111111111111'),
    );

    await waitFor(() => expect(screen.getByTestId('menu-stub')).toBeInTheDocument());
  });

  it('shows the empty state when the catalog is empty (browse-able, not an error)', async () => {
    mocked.mockResolvedValue({ restaurants: [], page: 1, pageSize: 20, total: 0 });
    renderList();

    expect(await screen.findByTestId('catalog-empty')).toBeInTheDocument();
    expect(screen.queryByTestId(/restaurant-card-/)).not.toBeInTheDocument();
  });

  it('shows the loading state while the request is in flight', () => {
    mocked.mockImplementation(
      () => new Promise<RestaurantListResult>(() => undefined), // never settles
    );
    renderList();

    expect(screen.getByTestId('catalog-loading')).toBeInTheDocument();
  });

  it('shows the error state with a working retry after a failure', async () => {
    mocked.mockRejectedValueOnce(new Error('network down'));
    renderList();

    expect(await screen.findByTestId('catalog-error')).toBeInTheDocument();

    mocked.mockResolvedValueOnce(listResult());
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByTestId('restaurant-card-eeeeeeee-1111-4111-8111-111111111111'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('catalog-error')).not.toBeInTheDocument();
  });
});
