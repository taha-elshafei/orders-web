/**
 * Cart screen (T020) — US2: the review-and-adjust moment at /cart (signed-in
 * only — the route guard handles that, FR-001). One line per dish with its
 * unit price, a clamped 1–99 quantity stepper, line total, the restaurant
 * header, and the EGP order total — every mutation goes through the API and
 * renders the SERVER's response (the priced truth, FR-006), then refreshes
 * the header badge (T016). An emptied cart is a friendly state with a browse
 * path, never an error (FR-004).
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getCart, removeLine, setQuantity } from '../api/cart-api.js';
import type { CartSummary } from '../api/cart-api.js';
import { useCart } from '../cart-context.js';
import { formatPrice } from '../../catalog/format-price.js';

type CartState =
  | { kind: 'loading' }
  | { kind: 'loaded'; cart: CartSummary }
  | { kind: 'error' };

/** The stepper's hard limits — mirrors the API's zod + DB CHECK range. */
const MIN_QUANTITY = 1;
const MAX_QUANTITY = 99;

export function CartScreen(): JSX.Element {
  const cartBadge = useCart();
  const [searchParams] = useSearchParams();
  // Stripe's cancel_url lands here (?payment=cancelled) — the cart is intact,
  // so a friendly banner beats a silent return (T030, FR-006 card leg).
  const paymentCancelled = searchParams.get('payment') === 'cancelled';
  const [state, setState] = useState<CartState>({ kind: 'loading' });
  const [busyLine, setBusyLine] = useState<string | null>(null);

  const load = useCallback((): void => {
    setState({ kind: 'loading' });
    getCart()
      .then((cart) => setState({ kind: 'loaded', cart }))
      .catch(() => setState({ kind: 'error' }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Absolute quantity set (FR-005): the server response is the new truth. */
  const changeQuantity = (dishId: string, quantity: number): void => {
    if (state.kind !== 'loaded' || busyLine !== null) return;
    const clamped = Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, quantity));
    if (clamped === state.cart.lines.find((line) => line.dishId === dishId)?.quantity) return;
    setBusyLine(dishId);
    setQuantity(dishId, clamped)
      .then((cart) => {
        setState({ kind: 'loaded', cart });
        void cartBadge.refresh();
      })
      .catch(() => setState({ kind: 'error' }))
      .finally(() => setBusyLine(null));
  };

  const removeOne = (dishId: string): void => {
    if (state.kind !== 'loaded' || busyLine !== null) return;
    setBusyLine(dishId);
    removeLine(dishId)
      .then((cart) => {
        setState({ kind: 'loaded', cart });
        void cartBadge.refresh();
      })
      .catch(() => setState({ kind: 'error' }))
      .finally(() => setBusyLine(null));
  };

  if (state.kind === 'error') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="cart-error" role="alert">
          <p>Cannot reach your cart. Check your connection and try again.</p>
          <button type="button" onClick={load}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (state.kind === 'loading') {
    return (
      <section className="catalog-screen">
        <p className="catalog-state" data-testid="cart-loading" role="status">
          Loading your cart…
        </p>
      </section>
    );
  }

  const { cart } = state;

  if (cart.lines.length === 0) {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="cart-empty">
          <p>Your cart is empty — nothing ordered yet.</p>
          <Link to="/">Browse restaurants</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="catalog-screen" data-testid="cart-screen">
      {paymentCancelled && (
        <div className="catalog-state" data-testid="cart-payment-cancelled" role="status">
          <p>Payment cancelled — your cart is untouched. Check out again whenever you are ready.</p>
        </div>
      )}
      <Link to="/" className="catalog-backlink">
        ← Keep browsing
      </Link>
      <header className="cart-hero">
        <p className="cart-hero-kicker">Your basket</p>
        <h1 data-testid="cart-restaurant-name">{cart.restaurant?.name}</h1>
        {cart.restaurant && <span className="menu-hero-chip">{cart.restaurant.cuisine}</span>}
      </header>

      <ul className="cart-lines">
        {cart.lines.map((line) => (
          <li key={line.dishId} className="cart-line" data-testid={`cart-line-${line.dishId}`}>
            <div className="cart-line-line">
              <span className="cart-line-name">{line.name}</span>
              <span className="menu-item-leader" aria-hidden="true" />
              <span className="cart-line-unit">{formatPrice(line.unitPricePiastres)} each</span>
            </div>
            <div className="cart-line-controls">
              <div className="add-qty" aria-label={`Quantity of ${line.name}`}>
                <button
                  type="button"
                  data-testid={`cart-qty-minus-${line.dishId}`}
                  aria-label={`Decrease ${line.name} quantity`}
                  disabled={busyLine === line.dishId || line.quantity <= MIN_QUANTITY}
                  onClick={() => changeQuantity(line.dishId, line.quantity - 1)}
                >
                  −
                </button>
                <span className="cart-qty-value" data-testid={`cart-qty-${line.dishId}`}>
                  {line.quantity}
                </span>
                <button
                  type="button"
                  data-testid={`cart-qty-plus-${line.dishId}`}
                  aria-label={`Increase ${line.name} quantity`}
                  disabled={busyLine === line.dishId || line.quantity >= MAX_QUANTITY}
                  onClick={() => changeQuantity(line.dishId, line.quantity + 1)}
                >
                  +
                </button>
              </div>
              <span className="cart-line-total" data-testid={`cart-line-total-${line.dishId}`}>
                {formatPrice(line.lineTotalPiastres)}
              </span>
              <button
                type="button"
                className="cart-line-remove"
                data-testid={`cart-line-remove-${line.dishId}`}
                aria-label={`Remove ${line.name} from cart`}
                disabled={busyLine === line.dishId}
                onClick={() => removeOne(line.dishId)}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>

      <footer className="cart-total-row">
        <span>Total</span>
        <span className="cart-total" data-testid="cart-total">
          {formatPrice(cart.totalPiastres)}
        </span>
      </footer>
      <Link to="/checkout" className="cart-checkout" data-testid="cart-checkout">
        Checkout
      </Link>
    </section>
  );
}
