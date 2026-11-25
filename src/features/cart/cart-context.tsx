/**
 * Cart context (T016, research D9) — the app's second cross-screen state:
 * the header badge. Deliberately tiny — `{ count, refresh, applyCart, bump,
 * reset }` beside the session context, no new state library (D9).
 *
 * Every mutating cart endpoint already returns the full cart, so screens apply
 * that response directly (`applyCart`) instead of paying a second GET; `bump`
 * lets a screen move the badge optimistically while the mutation is in flight.
 * `refresh` remains for flows with no cart in hand (sign-in bootstrap).
 */
import { createContext, useCallback, useContext, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import * as cartApi from './api/cart-api.js';
import type { CartSummary } from './api/cart-api.js';

export type CartValue = {
  /** Total item quantity across all lines (the badge number; 0 = no badge). */
  count: number;
  /** Re-reads the cart from the API — for flows that have no cart in hand. */
  refresh: () => Promise<void>;
  /** Applies a cart returned by a mutating call — no extra round trip. */
  applyCart: (cart: CartSummary) => void;
  /** Optimistic badge nudge while a mutation is in flight (never below 0). */
  bump: (delta: number) => void;
  /** Clears the badge locally (sign-out); no API round-trip. */
  reset: () => void;
};

const CartContext = createContext<CartValue | null>(null);

/** The badge counts ITEMS, not lines: two Koshary plates → 2 (spec US1). */
function itemCount(cart: CartSummary): number {
  return cart.lines.reduce((total, line) => total + line.quantity, 0);
}

export function CartProvider({ children }: { children: ReactNode }): JSX.Element {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const cart = await cartApi.getCart();
      setCount(itemCount(cart));
    } catch {
      // The badge is chrome, not a screen: a failed refresh (offline, session
      // just ended) keeps the previous count; the screen that triggered the
      // refresh already surfaces the real error (constitution VI).
    }
  }, []);

  const applyCart = useCallback((cart: CartSummary): void => {
    setCount(itemCount(cart));
  }, []);

  const bump = useCallback((delta: number): void => {
    setCount((current) => Math.max(0, current + delta));
  }, []);

  const reset = useCallback((): void => {
    setCount(0);
  }, []);

  const value: CartValue = { count, refresh, applyCart, bump, reset };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

/** useCart — throws when used outside a CartProvider. */
export function useCart(): CartValue {
  const value = useContext(CartContext);
  if (value === null) throw new Error('useCart must be used within a CartProvider');
  return value;
}
