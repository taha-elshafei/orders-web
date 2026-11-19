/**
 * Orders API client (T030 US3) — the checkout endpoints of
 * contracts/ordering-api.md. Every call is authenticated (FR-001): the
 * in-memory access token rides as a Bearer header. Money is NEVER sent by
 * the client — the server recomputes totals from CURRENT prices (D5).
 * `placeOrder` sends the per-checkout Idempotency-Key so a retry/double-tap
 * can never create a duplicate (FR-011, D7).
 */
import { request } from '../../../lib/http.js';
import { getAccessToken } from '../../auth/api/auth-api.js';

export type PaymentMethod = 'cash_on_delivery' | 'card';

/** Order line as exposed — immutable placement-time snapshot (SC-004). */
export type OrderLine = {
  dishId: string;
  dishName: string;
  unitPricePiastres: number;
  quantity: number;
  lineTotalPiastres: number;
};

/** Order as exposed by the API (contracts/ordering-api.md). */
export type Order = {
  id: string;
  reference: string;
  restaurant: { id: string; name: string };
  status: string;
  paymentMethod: PaymentMethod;
  paymentState: 'pay_on_delivery' | 'paid';
  paymentReference: string | null;
  deliveryAddress: string;
  deliveryPhone: string;
  totalPiastres: number;
  /** ISO timestamp. */
  placedAt: string;
  lines: OrderLine[];
};

export type CheckoutInput = {
  deliveryAddress: string;
  deliveryPhone: string;
  paymentMethod: PaymentMethod;
};

/** COD/CONFIRMED → an order exists now; card → a hosted session to visit. */
export type PlaceOrderResult =
  | { kind: 'order'; order: Order }
  | { kind: 'checkout'; checkout: { sessionId: string; checkoutUrl: string } };

function authed(): { token?: string } {
  const token = getAccessToken();
  return token ? { token } : {};
}

/**
 * POST /api/orders → 201 order | 202 checkout session | 400/409/502.
 * The Idempotency-Key is generated ONCE per checkout by the screen and
 * reused across retries (D7).
 */
export async function placeOrder(
  input: CheckoutInput,
  idempotencyKey: string,
): Promise<PlaceOrderResult> {
  const result = await request<
    { order: Order } | { checkout: { sessionId: string; checkoutUrl: string } }
  >('/api/orders', {
    method: 'POST',
    body: input,
    headers: { 'Idempotency-Key': idempotencyKey },
    ...authed(),
  });
  if ('checkout' in result.data) {
    return { kind: 'checkout', checkout: result.data.checkout };
  }
  return { kind: 'order', order: result.data.order };
}

/**
 * POST /api/orders/payment-confirm → 201 order | 200 replay | 402/404/502.
 * The server re-fetches the Stripe session — the client only relays the id
 * from the return URL and can never forge a paid state (D1).
 */
export async function confirmPayment(sessionId: string): Promise<Order> {
  const result = await request<{ order: Order }>('/api/orders/payment-confirm', {
    method: 'POST',
    body: { sessionId },
    ...authed(),
  });
  return result.data.order;
}
