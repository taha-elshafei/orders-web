// Component tests: order details screen (T035 US4) — TDD: written FIRST, must
// FAIL. The orders-api module is stubbed at the boundary. From the story +
// contract: the full order (snapshot lines, delivery details, payment method,
// status) renders for the owner; a foreign/unknown id is the SAME friendly
// not-found state (no existence leak); and an order arriving in router state
// (fresh checkout landing) renders WITHOUT a redundant fetch.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as ordersApi from '../api/orders-api.js';
import type { Order } from '../api/orders-api.js';
import { OrderDetailsScreen } from './order-details-screen.js';

vi.mock('../api/orders-api.js', () => ({
  getOrder: vi.fn(),
}));

const getOrderMock = vi.mocked(ordersApi.getOrder);

const ORDER_ID = 'eeeeeeee-5555-4555-8555-555555555555';
const RESTAURANT_ID = 'eeeeeeee-1111-4111-8111-111111111111';
const DISH_ID = 'eeeeeeee-dddd-4ddd-8ddd-dddddddddddd';
const ADDRESS = '12 Talaat Harb St, Downtown, Cairo';
const PHONE = '+201234567890';

const ORDER: Order = {
  id: ORDER_ID,
  reference: 'ORD-K7Q2M4XZ',
  restaurant: { id: RESTAURANT_ID, name: 'El Shafei Kitchen' },
  status: 'placed',
  paymentMethod: 'card',
  paymentState: 'paid',
  paymentReference: 'cs_test_123',
  deliveryAddress: ADDRESS,
  deliveryPhone: PHONE,
  totalPiastres: 11000,
  placedAt: '2026-11-19T10:00:00.000Z',
  lines: [
    {
      dishId: DISH_ID,
      dishName: 'Koshary Plate',
      unitPricePiastres: 5500,
      quantity: 2,
      lineTotalPiastres: 11000,
    },
  ],
};

function renderDetails(orderInState?: Order): void {
  render(
    <MemoryRouter
      initialEntries={[
        orderInState === undefined
          ? `/orders/${ORDER_ID}`
          : { pathname: `/orders/${ORDER_ID}`, state: { order: orderInState } },
      ]}
    >
      <Routes>
        <Route path="/orders/:id" element={<OrderDetailsScreen />} />
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('order details screen (T035, US4)', () => {
  it('fetches and renders the full order: snapshot lines, delivery and payment (SC-004)', async () => {
    getOrderMock.mockResolvedValue(ORDER);
    renderDetails();

    expect(await screen.findByTestId('order-reference')).toHaveTextContent('ORD-K7Q2M4XZ');
    expect(getOrderMock).toHaveBeenCalledWith(ORDER_ID);
    expect(screen.getByTestId('order-restaurant')).toHaveTextContent('El Shafei Kitchen');
    expect(screen.getByTestId('order-status')).toHaveTextContent(/placed/i);
    expect(screen.getByTestId('order-total')).toHaveTextContent('EGP 110.00');

    // Snapshot line: the placement-time name, unit price and quantity.
    const line = screen.getByText('Koshary Plate').closest('li');
    expect(line).toHaveTextContent('EGP 55.00');
    expect(line).toHaveTextContent('EGP 110.00');

    // Delivery + payment details are part of the receipt.
    expect(screen.getByTestId('order-delivery')).toHaveTextContent(ADDRESS);
    expect(screen.getByText(PHONE)).toBeInTheDocument();
    expect(screen.getByTestId('order-payment')).toHaveTextContent(/card/i);
  });

  it('renders an order arriving in router state WITHOUT calling getOrder (fresh checkout landing)', async () => {
    renderDetails(ORDER);

    expect(await screen.findByTestId('order-reference')).toHaveTextContent('ORD-K7Q2M4XZ');
    expect(getOrderMock).not.toHaveBeenCalled();
  });

  it('shows the SAME friendly not-found state for an unknown or foreign order id (no leak)', async () => {
    getOrderMock.mockRejectedValue(
      new ApiError('ORDER_NOT_FOUND', 'Order not found.'),
    );
    renderDetails();

    expect(await screen.findByTestId('order-not-found')).toHaveTextContent(/not found/i);
    expect(screen.getByRole('link', { name: /browse restaurants/i })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('shows an error state with a working retry for a transient failure', async () => {
    getOrderMock.mockRejectedValueOnce(new Error('network down'));
    renderDetails();

    expect(await screen.findByTestId('order-error')).toBeInTheDocument();

    getOrderMock.mockResolvedValueOnce(ORDER);
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByTestId('order-reference')).toHaveTextContent('ORD-K7Q2M4XZ');
  });
});
