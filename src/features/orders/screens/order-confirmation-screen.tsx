/**
 * Order confirmation screen (T030 US3) — renders the freshly placed order at
 * /orders/:id. The order rides in router state from the checkout (COD) or
 * the return handler (card) — no extra fetch exists in US3 (the history
 * read lands with US4). A direct visit/refresh without state still shows a
 * friendly confirmation panel instead of a raw error.
 */
import type { JSX } from 'react';
import { Link, useLocation } from 'react-router';
import { formatPrice } from '../../catalog/format-price.js';
import type { Order } from '../api/orders-api.js';

type ConfirmationState = { order?: Order } | null;

export function OrderConfirmationScreen(): JSX.Element {
  const location = useLocation();
  const state = location.state as ConfirmationState;
  const order = state?.order;

  if (order === undefined) {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="order-confirmation">
          <p>Your order is confirmed.</p>
          <Link to="/">Browse restaurants</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="catalog-screen" data-testid="order-confirmation">
      <header className="cart-hero">
        <p className="cart-hero-kicker">Order placed</p>
        <h1 data-testid="order-reference">{order.reference}</h1>
        <p data-testid="order-status">Status: {order.status}</p>
      </header>

      <p data-testid="order-restaurant">{order.restaurant.name}</p>

      <ul className="cart-lines">
        {order.lines.map((line) => (
          <li key={line.dishId} className="cart-line">
            <div className="cart-line-line">
              <span className="cart-line-name">{line.dishName}</span>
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
        <span className="cart-total" data-testid="order-total">
          {formatPrice(order.totalPiastres)}
        </span>
      </footer>

      <dl className="order-delivery">
        <dt>Delivering to</dt>
        <dd data-testid="order-delivery">{order.deliveryAddress}</dd>
        <dt>Phone</dt>
        <dd>{order.deliveryPhone}</dd>
        <dt>Payment</dt>
        <dd data-testid="order-payment">
          {order.paymentMethod === 'card' ? 'Paid by card' : 'Cash on delivery'}
        </dd>
      </dl>

      <Link to="/">Keep browsing</Link>
    </section>
  );
}
