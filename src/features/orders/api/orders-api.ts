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

/** US4 (T034): the list's lighter shape — an order WITHOUT its lines. */
export type OrderSummary = Omit<Order, 'lines'>;

/** GET /api/orders body — own orders only, most recent first (FR-013). */
export type OrderHistory = {
  orders: OrderSummary[];
  page: number;
  pageSize: number;
  total: number;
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
 *
 * SINGLE-FLIGHT per session: React StrictMode mounts the return screen's
 * effect twice in dev, and a refresh can overlap the original confirm. Two
 * concurrent confirms of the SAME session race into the unique index on
 * payment_reference (the server now recovers, but there is no reason to send
 * the losing request at all). Concurrent callers share ONE promise; any
 * failure clears the entry so a real retry still works.
 */
const confirmInFlight = new Map<string, Promise<Order>>();

export function confirmPayment(sessionId: string): Promise<Order> {
  const existing = confirmInFlight.get(sessionId);
  if (existing !== undefined) return existing;

  const pending = request<{ order: Order }>('/api/orders/payment-confirm', {
    method: 'POST',
    body: { sessionId },
    ...authed(),
  })
    .then((result) => result.data.order)
    .finally(() => {
      confirmInFlight.delete(sessionId);
    });

  confirmInFlight.set(sessionId, pending);
  return pending;
}

/**
 * GET /api/orders → the caller's own order history, most recent first.
 * Paging values are clamped by the server (catalog convention); the UI only
 * uses the echoed context to know when to offer "load more".
 */
export async function listOrders(page = 1, pageSize = 20): Promise<OrderHistory> {
  const result = await request<OrderHistory>(`/api/orders?page=${page}&pageSize=${pageSize}`, {
    ...authed(),
  });
  return result.data;
}

/**
 * GET /api/orders/:id → one of the caller's orders with its snapshot lines.
 * A foreign id is the SAME 404 ORDER_NOT_FOUND as an unknown one (no leak).
 */
export async function getOrder(orderId: string): Promise<Order> {
  const result = await request<{ order: Order }>(`/api/orders/${orderId}`, {
    ...authed(),
  });
  return result.data.order;
}
