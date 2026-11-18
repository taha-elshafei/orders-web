/**
 * Cart API client (T015) — the cart endpoints of
 * contracts/ordering-api.md. EVERY cart call is authenticated (FR-001):
 * the in-memory access token from the auth module rides along as a Bearer
 * header; lib/http still sends cookies for the refresh flow. The client
 * NEVER sends prices or totals — only ids and quantities (constitution V).
 */
import { request } from '../../../lib/http.js';
import { getAccessToken } from '../../auth/api/auth-api.js';

/** The cart's single restaurant (all lines share one — research D4). */
export type CartRestaurant = { id: string; name: string; cuisine: string };

/** Cart line as exposed — unit price is ALWAYS the current menu price (FR-006). */
export type CartLine = {
  dishId: string;
  name: string;
  /** integer piastres — 5500 = EGP 55.00 (R4 formats display). */
  unitPricePiastres: number;
  quantity: number;
  lineTotalPiastres: number;
};

/** GET /api/cart body — an empty cart is a valid state, never a 404. */
export type CartSummary = {
  restaurant: CartRestaurant | null;
  lines: CartLine[];
  totalPiastres: number;
};

export type AddLineInput = {
  dishId: string;
  /** 1–99 — the server validates and rejects out-of-range (never coerces). */
  quantity: number;
  /** FR-003: explicit customer decision to swap the cart's restaurant. */
  replaceRestaurant?: boolean;
};

function authed(): { token?: string } {
  const token = getAccessToken();
  return token ? { token } : {};
}

/** GET /api/cart → 200 { cart }. */
export async function getCart(): Promise<CartSummary> {
  const result = await request<{ cart: CartSummary }>('/api/cart', authed());
  return result.data.cart;
}

/** POST /api/cart/lines → 200 { cart } | 404 DISH_NOT_FOUND | 409 DISH_UNAVAILABLE / CART_RESTAURANT_CONFLICT. */
export async function addLine(input: AddLineInput): Promise<CartSummary> {
  const result = await request<{ cart: CartSummary }>('/api/cart/lines', {
    method: 'POST',
    body: { replaceRestaurant: false, ...input },
    ...authed(),
  });
  return result.data.cart;
}

/** PATCH /api/cart/lines/:dishId → 200 { cart } | 404 CART_LINE_NOT_FOUND. */
export async function setQuantity(dishId: string, quantity: number): Promise<CartSummary> {
  const result = await request<{ cart: CartSummary }>(`/api/cart/lines/${dishId}`, {
    method: 'PATCH',
    body: { quantity },
    ...authed(),
  });
  return result.data.cart;
}

/** DELETE /api/cart/lines/:dishId → 200 { cart } | 404 CART_LINE_NOT_FOUND. */
export async function removeLine(dishId: string): Promise<CartSummary> {
  const result = await request<{ cart: CartSummary }>(`/api/cart/lines/${dishId}`, {
    method: 'DELETE',
    ...authed(),
  });
  return result.data.cart;
}

/** DELETE /api/cart → 200 { cart: empty summary } — the "start over" escape. */
export async function clearCart(): Promise<CartSummary> {
  const result = await request<{ cart: CartSummary }>('/api/cart', {
    method: 'DELETE',
    ...authed(),
  });
  return result.data.cart;
}
