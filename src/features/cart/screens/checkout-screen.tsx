/**
 * Checkout screen (T029 US3) — the review-and-pay moment at /checkout
 * (signed-in only; the route guard handles that). Shows the priced cart,
 * takes the delivery address + phone (FR-008), offers the payment method
 * (FR-009), and places the order: COD → confirmation screen; card → the
 * provider's hosted page (FR-015). Blocked carts (empty / unavailable /
 * deactivated) and provider failures are FRIENDLY states with a next
 * action, never raw errors (constitution VI). The Idempotency-Key is
 * generated ONCE per checkout mount and reused on retries (FR-011, D7).
 */
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { fieldErrorsFromApi, useMiniForm } from '../../../lib/form.js';
import { getCart } from '../api/cart-api.js';
import type { CartSummary } from '../api/cart-api.js';
import { useCart } from '../cart-context.js';
import { formatPrice } from '../../catalog/format-price.js';
import { placeOrder } from '../../orders/api/orders-api.js';
import type { PaymentMethod } from '../../orders/api/orders-api.js';

type CartState =
  | { kind: 'loading' }
  | { kind: 'loaded'; cart: CartSummary }
  | { kind: 'error' };

/** Client-side mirrors of the server's zod contract (FR-008). */
const MIN_ADDRESS_LENGTH = 5;
const ADDRESS_MAX = 500;
const MIN_PHONE_LENGTH = 7;
const PHONE_PATTERN = /^[+0-9][0-9 +()-]*$/;

type ClientErrors = { deliveryAddress?: string; deliveryPhone?: string };

function validateDelivery(values: {
  deliveryAddress: string;
  deliveryPhone: string;
}): ClientErrors {
  const errors: ClientErrors = {};
  const address = values.deliveryAddress.trim();
  if (address.length < MIN_ADDRESS_LENGTH || address.length > ADDRESS_MAX) {
    errors.deliveryAddress = `Address must be at least ${MIN_ADDRESS_LENGTH} characters.`;
  }
  const phone = values.deliveryPhone.trim();
  if (phone.length < MIN_PHONE_LENGTH || !PHONE_PATTERN.test(phone)) {
    errors.deliveryPhone = 'Enter a valid phone number (digits, spaces, + - ( )).';
  }
  return errors;
}

export function CheckoutScreen(): JSX.Element {
  const navigate = useNavigate();
  const cartBadge = useCart();
  const form = useMiniForm({ deliveryAddress: '', deliveryPhone: '' });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash_on_delivery');
  const [cartState, setCartState] = useState<CartState>({ kind: 'loading' });
  const [checkoutError, setCheckoutError] = useState<ApiError | null>(null);
  const [clientErrors, setClientErrors] = useState<ClientErrors>({});
  // One key per checkout mount; retries of the SAME attempt reuse it (D7).
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const loadCart = useCallback((): void => {
    setCartState({ kind: 'loading' });
    getCart()
      .then((cart) => setCartState({ kind: 'loaded', cart }))
      .catch(() => setCartState({ kind: 'error' }));
  }, []);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const errors = validateDelivery(form.values);
    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      return;
    }
    setClientErrors({});
    setCheckoutError(null);
    void form.submit(async () => {
      try {
        const result = await placeOrder(
          {
            deliveryAddress: form.values.deliveryAddress.trim(),
            deliveryPhone: form.values.deliveryPhone.trim(),
            paymentMethod,
          },
          idempotencyKey,
        );
        if (result.kind === 'checkout') {
          // FR-015: hand the customer to the provider's hosted page.
          window.location.assign(result.checkout.checkoutUrl);
          return;
        }
        // The cart is emptied server-side in the same transaction (FR-012).
        void cartBadge.refresh();
        void navigate(`/orders/${result.order.id}`, { state: { order: result.order } });
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.code === 'VALIDATION_ERROR') {
            form.setFieldErrors(fieldErrorsFromApi(error));
            return;
          }
          setCheckoutError(error);
          return;
        }
        setCheckoutError(
          new ApiError('UNKNOWN', 'Something went wrong. Please try again.'),
        );
      }
    });
  };

  if (cartState.kind === 'error') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="checkout-load-error" role="alert">
          <p>Cannot load your cart. Check your connection and try again.</p>
          <button type="button" onClick={loadCart}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (cartState.kind === 'loading') {
    return (
      <section className="catalog-screen">
        <p className="catalog-state" data-testid="checkout-loading" role="status">
          Preparing your checkout…
        </p>
      </section>
    );
  }

  const { cart } = cartState;

  // Friendly blocked states — a next action, never a raw error (FR-004/007).
  if (cart.lines.length === 0 || checkoutError?.code === 'EMPTY_CART') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="checkout-empty">
          <p>Your cart is empty — nothing to check out yet.</p>
          <Link to="/">Browse restaurants</Link>
        </div>
      </section>
    );
  }

  const blocked =
    checkoutError !== null &&
    (checkoutError.code === 'DISH_UNAVAILABLE' || checkoutError.code === 'RESTAURANT_DEACTIVATED');

  const addressError = clientErrors.deliveryAddress ?? form.fieldErrors.deliveryAddress?.[0];
  const phoneError = clientErrors.deliveryPhone ?? form.fieldErrors.deliveryPhone?.[0];
  const submitting = form.status === 'submitting';

  return (
    <section className="catalog-screen" data-testid="checkout-screen">
      <Link to="/cart" className="catalog-backlink">
        ← Back to cart
      </Link>
      <header className="cart-hero">
        <p className="cart-hero-kicker">Checkout</p>
        <h1>{cart.restaurant?.name}</h1>
      </header>

      <ul className="cart-lines">
        {cart.lines.map((line) => (
          <li key={line.dishId} className="cart-line">
            <div className="cart-line-line">
              <span className="cart-line-name">{line.name}</span>
              <span className="menu-item-leader" aria-hidden="true" />
              <span className="cart-line-unit">
                {line.quantity} × {formatPrice(line.unitPricePiastres)}
              </span>
            </div>
            <span className="cart-line-total">{formatPrice(line.lineTotalPiastres)}</span>
          </li>
        ))}
      </ul>
      <footer className="cart-total-row">
        <span>Total</span>
        <span className="cart-total" data-testid="checkout-total">
          {formatPrice(cart.totalPiastres)}
        </span>
      </footer>

      {blocked && (
        <div className="catalog-state" data-testid="checkout-blocked" role="alert">
          <p>
            {checkoutError.code === 'DISH_UNAVAILABLE'
              ? checkoutError.message
              : 'This restaurant is no longer taking orders.'}
          </p>
          {checkoutError.details.length > 0 && (
            <ul>
              {checkoutError.details.map((detail) => (
                <li key={`${detail.field}:${detail.message}`}>{detail.message}</li>
              ))}
            </ul>
          )}
          <Link to="/cart">Back to cart</Link>
        </div>
      )}

      {checkoutError !== null && !blocked && checkoutError.code !== 'EMPTY_CART' && (
        <div className="catalog-state" data-testid="checkout-error" role="alert">
          <p>{checkoutError.message}</p>
          <p>Your cart is safe — you can try again.</p>
        </div>
      )}

      <form className="catalog-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="checkout-address">Delivery address</label>
        <input
          id="checkout-address"
          name="deliveryAddress"
          value={form.values.deliveryAddress}
          onChange={(event) => form.setValue('deliveryAddress', event.target.value)}
          autoComplete="street-address"
          aria-invalid={addressError !== undefined}
        />
        {addressError !== undefined && (
          <p className="form-field-error" role="alert">
            {addressError}
          </p>
        )}

        <label htmlFor="checkout-phone">Phone number</label>
        <input
          id="checkout-phone"
          name="deliveryPhone"
          value={form.values.deliveryPhone}
          onChange={(event) => form.setValue('deliveryPhone', event.target.value)}
          autoComplete="tel"
          aria-invalid={phoneError !== undefined}
        />
        {phoneError !== undefined && (
          <p className="form-field-error" role="alert">
            {phoneError}
          </p>
        )}

        <fieldset className="checkout-payment">
          <legend>Payment method</legend>
          <label>
            <input
              type="radio"
              name="paymentMethod"
              value="cash_on_delivery"
              checked={paymentMethod === 'cash_on_delivery'}
              onChange={() => setPaymentMethod('cash_on_delivery')}
            />{' '}
            Cash on delivery
          </label>
          <label>
            <input
              type="radio"
              name="paymentMethod"
              value="card"
              checked={paymentMethod === 'card'}
              onChange={() => setPaymentMethod('card')}
            />{' '}
            Pay by card
          </label>
        </fieldset>

        <button type="submit" data-testid="checkout-submit" disabled={submitting}>
          {submitting ? 'Placing your order…' : 'Place order'}
        </button>
      </form>
    </section>
  );
}
