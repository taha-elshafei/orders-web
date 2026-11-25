// Component tests: checkout screen (T031 US3) — TDD: written FIRST, must FAIL.
// The cart-api and orders-api modules are stubbed at the module boundary
// (real-network behavior is the Playwright E2E's job). Covers the T031
// checklist: field validation, COD → confirmation navigation, card →
// provider redirect, blocked-cart states, and the double-submit guard
// firing exactly ONE request (FR-011).
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../lib/api-error.js';
import * as cartApi from '../api/cart-api.js';
import type { CartSummary } from '../api/cart-api.js';
import * as cartContext from '../cart-context.js';
import * as ordersApi from '../../orders/api/orders-api.js';
import type { Order, PlaceOrderResult } from '../../orders/api/orders-api.js';
import { CheckoutScreen } from './checkout-screen.js';

vi.mock('../api/cart-api.js', () => ({
  getCart: vi.fn(),
}));

vi.mock('../cart-context.js', () => ({
  useCart: vi.fn(),
}));

vi.mock('../../orders/api/orders-api.js', () => ({
  placeOrder: vi.fn(),
}));

const getCartMock = vi.mocked(cartApi.getCart);
const placeOrderMock = vi.mocked(ordersApi.placeOrder);
const useCartMock = vi.mocked(cartContext.useCart);

const RESTAURANT_ID = 'ffffffff-1111-4111-8111-111111111111';
const KOSHARY_ID = 'ffffffff-dddd-4ddd-8ddd-dddddddddddd';
const ADDRESS = '12 Talaat Harb St, Downtown, Cairo';
const PHONE = '+201234567890';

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
  ],
  totalPiastres: 11000,
};

const EMPTY_CART: CartSummary = { restaurant: null, lines: [], totalPiastres: 0 };

const ORDER: Order = {
  id: 'ffffffff-2222-4222-8222-222222222222',
  reference: 'ORD-K7Q2M4XZ',
  restaurant: { id: RESTAURANT_ID, name: 'El Shafei Kitchen' },
  status: 'placed',
  paymentMethod: 'cash_on_delivery',
  paymentState: 'pay_on_delivery',
  paymentReference: null,
  deliveryAddress: ADDRESS,
  deliveryPhone: PHONE,
  totalPiastres: 11000,
  placedAt: '2026-11-19T10:00:00.000Z',
  lines: [
    {
      dishId: KOSHARY_ID,
      dishName: 'Koshary Plate',
      unitPricePiastres: 5500,
      quantity: 2,
      lineTotalPiastres: 11000,
    },
  ],
};

function renderCheckout(): void {
  render(
    <MemoryRouter initialEntries={['/checkout']}>
      <Routes>
        <Route path="/checkout" element={<CheckoutScreen />} />
        <Route
          path="/orders/:id"
          element={<section data-testid="order-confirmation-stub">confirmation</section>}
        />
        <Route path="/cart" element={<section data-testid="cart-stub">cart</section>} />
        <Route path="/" element={<section data-testid="home-stub">home</section>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Fills both delivery fields with valid values. */
async function fillDelivery(): Promise<void> {
  await userEvent.type(screen.getByLabelText(/delivery address/i), ADDRESS);
  await userEvent.type(screen.getByLabelText(/phone/i), PHONE);
}

beforeEach(() => {
  vi.resetAllMocks();
  useCartMock.mockReturnValue({
    count: 2,
    refresh: vi.fn().mockResolvedValue(undefined),
    applyCart: vi.fn(),
    bump: vi.fn(),
    reset: vi.fn(),
  });
  getCartMock.mockResolvedValue(CART);
});

describe('checkout screen (T031, US3)', () => {
  it('renders the delivery fields, both payment choices, and the cart total', async () => {
    renderCheckout();

    expect(await screen.findByTestId('checkout-total')).toHaveTextContent('EGP 110.00');
    expect(screen.getByText('El Shafei Kitchen')).toBeInTheDocument();
    expect(screen.getByLabelText(/delivery address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/phone/i)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /cash on delivery/i })).toBeChecked();
    expect(screen.getByRole('radio', { name: /card/i })).not.toBeChecked();
  });

  it('blocks an invalid address client-side — no API call at all (FR-008)', async () => {
    renderCheckout();
    await screen.findByTestId('checkout-total');

    await userEvent.type(screen.getByLabelText(/delivery address/i), 'x');
    await userEvent.type(screen.getByLabelText(/phone/i), PHONE);
    await userEvent.click(screen.getByTestId('checkout-submit'));

    expect(await screen.findByText(/address must be at least 5 characters/i)).toBeInTheDocument();
    expect(placeOrderMock).not.toHaveBeenCalled();
  });

  it('place a COD order once and navigates to the confirmation (double-submit → ONE request, FR-011)', async () => {
    let resolvePlace: ((result: PlaceOrderResult) => void) | undefined;
    placeOrderMock.mockImplementation(
      () =>
        new Promise<PlaceOrderResult>((resolve) => {
          resolvePlace = resolve;
        }),
    );
    renderCheckout();
    await screen.findByTestId('checkout-total');
    await fillDelivery();

    const submit = screen.getByTestId('checkout-submit');
    await userEvent.click(submit);
    // While in flight the button is disabled AND the submit lock holds:
    // a second click must NOT fire a second request.
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(placeOrderMock).toHaveBeenCalledTimes(1);

    expect(placeOrderMock).toHaveBeenCalledWith(
      { deliveryAddress: ADDRESS, deliveryPhone: PHONE, paymentMethod: 'cash_on_delivery' },
      expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      ),
    );

    resolvePlace?.({ kind: 'order', order: ORDER });
    expect(await screen.findByTestId('order-confirmation-stub')).toBeInTheDocument();
  });

  it('redirects to the provider checkout URL for a card order (FR-015)', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign },
      writable: true,
    });
    const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_123';
    placeOrderMock.mockResolvedValue({
      kind: 'checkout',
      checkout: { sessionId: 'cs_test_123', checkoutUrl },
    });
    renderCheckout();
    await screen.findByTestId('checkout-total');
    await fillDelivery();
    await userEvent.click(screen.getByRole('radio', { name: /card/i }));
    await userEvent.click(screen.getByTestId('checkout-submit'));

    await waitFor(() => expect(assign).toHaveBeenCalledWith(checkoutUrl));
    // A card order creates NO local confirmation yet — no navigation.
    expect(screen.queryByTestId('order-confirmation-stub')).not.toBeInTheDocument();
  });

  it('shows the friendly empty-cart state when there is nothing to order', async () => {
    getCartMock.mockResolvedValue(EMPTY_CART);
    renderCheckout();

    expect(await screen.findByTestId('checkout-empty')).toHaveTextContent(/cart is empty/i);
    expect(screen.getByRole('link', { name: /browse restaurants/i })).toHaveAttribute('href', '/');
  });

  it('names the unavailable line from DISH_UNAVAILABLE details and links back to the cart (FR-007)', async () => {
    placeOrderMock.mockRejectedValue(
      new ApiError('DISH_UNAVAILABLE', 'That dish is currently unavailable.', [
        { field: 'dishId', message: 'Koshary Plate is currently unavailable.' },
      ]),
    );
    renderCheckout();
    await screen.findByTestId('checkout-total');
    await fillDelivery();
    await userEvent.click(screen.getByTestId('checkout-submit'));

    const blocked = await screen.findByTestId('checkout-blocked');
    expect(blocked).toHaveTextContent('Koshary Plate');
    expect(within(blocked).getByRole('link', { name: /back to cart/i })).toHaveAttribute(
      'href',
      '/cart',
    );
  });

  it('shows the restaurant-deactivated state when the restaurant closed', async () => {
    placeOrderMock.mockRejectedValue(
      new ApiError('RESTAURANT_DEACTIVATED', 'This restaurant is no longer taking orders.'),
    );
    renderCheckout();
    await screen.findByTestId('checkout-total');
    await fillDelivery();
    await userEvent.click(screen.getByTestId('checkout-submit'));

    expect(await screen.findByTestId('checkout-blocked')).toHaveTextContent(
      /no longer taking orders/i,
    );
  });

  it('shows a friendly provider-error banner and allows a retry (cart preserved)', async () => {
    placeOrderMock.mockRejectedValue(
      new ApiError('PAYMENT_PROVIDER_ERROR', 'Payment provider is unavailable. Please try again.'),
    );
    renderCheckout();
    await screen.findByTestId('checkout-total');
    await fillDelivery();
    await userEvent.click(screen.getByTestId('checkout-submit'));

    expect(await screen.findByTestId('checkout-error')).toHaveTextContent(/try again/i);
    expect(screen.getByTestId('checkout-submit')).toBeEnabled(); // retry is allowed
  });

  it('maps server VALIDATION_ERROR details onto the matching fields (FR-015)', async () => {
    placeOrderMock.mockRejectedValue(
      new ApiError('VALIDATION_ERROR', 'Please check the highlighted fields.', [
        { field: 'deliveryPhone', message: 'deliveryPhone must contain only digits.' },
      ]),
    );
    renderCheckout();
    await screen.findByTestId('checkout-total');
    await fillDelivery();
    await userEvent.click(screen.getByTestId('checkout-submit'));

    expect(
      await screen.findByText(/deliveryPhone must contain only digits/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('order-confirmation-stub')).not.toBeInTheDocument();
  });
});
