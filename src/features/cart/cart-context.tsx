/**
 * Cart context (T016, research D9) — the app's second cross-screen state:
 * the header badge. Deliberately tiny — `{ count, refresh, reset }` beside
 * the session context, no new state library (D9). `refresh` re-reads the
 * cart from the API and is called by every screen after a mutating cart
 * call; `reset` clears the badge locally (sign-out) without an API call.
 */
import { createContext, useCallback, useContext, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import * as cartApi from './api/cart-api.js';

export type CartValue = {
  /** Total item quantity across all lines (the badge number; 0 = no badge). */
  count: number;
  /** Re-reads the cart from the API — call after every mutating cart call. */
  refresh: () => Promise<void>;
  /** Clears the badge locally (sign-out); no API round-trip. */
  reset: () => void;
};

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }): JSX.Element {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const cart = await cartApi.getCart();
      // The badge counts ITEMS, not lines: two Koshary plates → 2 (spec US1).
      setCount(cart.lines.reduce((total, line) => total + line.quantity, 0));
    } catch {
      // The badge is chrome, not a screen: a failed refresh (offline, session
      // just ended) keeps the previous count; the screen that triggered the
      // refresh already surfaces the real error (constitution VI).
    }
  }, []);

  const reset = useCallback((): void => {
    setCount(0);
  }, []);

  const value: CartValue = { count, refresh, reset };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

/** useCart — throws when used outside a CartProvider. */
export function useCart(): CartValue {
  const value = useContext(CartContext);
  if (value === null) throw new Error('useCart must be used within a CartProvider');
  return value;
}
