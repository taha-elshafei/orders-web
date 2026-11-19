// Component tests: orders list screen (T035 US4) — TDD: written FIRST, must
// FAIL. The orders-api module is stubbed at the boundary. From the story:
// most-recent-first summaries with ORD- reference, restaurant, total,
// payment state and status; a friendly empty state that invites browsing;
// and a load-more path for paged history (FR-013).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as ordersApi from '../api/orders-api.js';
import type { OrderHistory, OrderSummary } from '../api/orders-api.js';
import { OrdersListScreen } from './orders-list-screen.js';

vi.mock('../api/orders-api.js', () => ({
  listOrders: vi.fn(),
}));

const listOrdersMock = vi.mocked(ordersApi.listOrders);

const RESTAURANT_ID = 'eeeeeeee-1111-4111-8111-111111111111';

function summary(overrides: Partial<OrderSummary>): OrderSummary {
  return {
    id: 'eeeeeeee-2222-4222-8222-222222222222',
    reference: 'ORD-K7Q2M4XZ',
    restaurant: { id: RESTAURANT_ID, name: 'El Shafei Kitchen' },
    status: 'placed',
    paymentMethod: 'cash_on_delivery',
    paymentState: 'pay_on_delivery',
    paymentReference: null,
    deliveryAddress: '12 Talaat Harb St, Downtown, Cairo',
    deliveryPhone: '+201234567890',
    totalPiastres: 11000,
    placedAt: '2026-11-19T10:00:00.000Z',
    ...overrides,
  };
}

const NEWER = summary({
  id: 'eeeeeeee-2222-4222-8222-222222222222',
  reference: 'ORD-NEWER123',
  totalPiastres: 13000,
});
const OLDER = summary({
  id: 'eeeeeeee-3333-4333-8333-333333333333',
  reference: 'ORD-OLDER456',
  totalPiastres: 5500,
  placedAt: '2026-11-01T10:00:00.000Z',
});

const HISTORY: OrderHistory = { orders: [NEWER, OLDER], page: 1, pageSize: 20, total: 2 };

function renderList(): void {
  render(
    <MemoryRouter initialEntries={['/orders']}>
      <Routes>
        <Route path="/orders" element={<OrdersListScreen />} />
        <Route path="/orders/:id" element={<section data-testid="order-details-stub">details</section>} />
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  listOrdersMock.mockResolvedValue(HISTORY);
});

describe('orders list screen (T035, US4)', () => {
  it('renders the caller\u2019s summaries in order with reference, restaurant, total, payment state and status', async () => {
    renderList();

    const rows = await screen.findAllByTestId(/^orders-row-/);
    expect(rows).toHaveLength(2);
    // Most recent first (the server's order is rendered as-is).
    expect(rows[0]).toHaveTextContent('ORD-NEWER123');
    expect(rows[1]).toHaveTextContent('ORD-OLDER456');
    expect(rows[0]).toHaveTextContent('El Shafei Kitchen');
    expect(rows[0]).toHaveTextContent('EGP 130.00');
    expect(rows[0]).toHaveTextContent(/cash on delivery/i);
    expect(rows[0]).toHaveTextContent(/placed/i);
    // Each row opens its order's details page.
    expect(screen.getByRole('link', { name: /ORD-NEWER123/i })).toHaveAttribute(
      'href',
      `/orders/${NEWER.id}`,
    );
  });

  it('shows the friendly empty state with a browse path when there are no orders (spec scenario 3)', async () => {
    listOrdersMock.mockResolvedValue({ orders: [], page: 1, pageSize: 20, total: 0 });
    renderList();

    expect(await screen.findByTestId('orders-empty')).toHaveTextContent(/no orders/i);
    expect(screen.getByRole('link', { name: /browse restaurants/i })).toHaveAttribute('href', '/');
  });

  it('shows an error state with a working retry', async () => {
    listOrdersMock.mockRejectedValueOnce(new Error('network down'));
    renderList();

    expect(await screen.findByTestId('orders-error')).toBeInTheDocument();

    listOrdersMock.mockResolvedValueOnce(HISTORY);
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => expect(screen.getAllByTestId(/^orders-row-/)).toHaveLength(2));
  });

  it('loads the next page and appends it when more orders exist', async () => {
    listOrdersMock.mockResolvedValueOnce({ ...HISTORY, total: 3 });
    renderList();
    await screen.findAllByTestId(/^orders-row-/);

    const third = summary({ id: 'eeeeeeee-4444-4444-8444-444444444444', reference: 'ORD-THIRD789' });
    listOrdersMock.mockResolvedValueOnce({
      orders: [third],
      page: 2,
      pageSize: 20,
      total: 3,
    });
    await userEvent.click(screen.getByTestId('orders-load-more'));

    await waitFor(() => expect(listOrdersMock).toHaveBeenLastCalledWith(2, 20));
    expect(await screen.findByText('ORD-THIRD789')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^orders-row-/)).toHaveLength(3);
  });
});
