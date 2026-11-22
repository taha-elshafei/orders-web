/**
 * Order details screen (T034 US4) — one of the customer's orders at
 * /orders/:id (signed-in only). A fresh checkout lands here with the order
 * in router state, so it renders instantly without a fetch; a direct visit
 * or refresh fetches it from the API instead (getOrder). A foreign or
 * unknown id is the SAME friendly not-found state — the API refuses to leak
 * existence (contract). The receipt shows the immutable placement-time
 * snapshots (SC-004) and reuses the confirmation layout.
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { formatPrice } from '../../catalog/format-price.js';
import { getOrder } from '../api/orders-api.js';
import type { Order } from '../api/orders-api.js';

type DetailsState =
  | { kind: 'loading' }
  | { kind: 'loaded'; order: Order }
  | { kind: 'not-found' }
  | { kind: 'error' };

type LocationState = { order?: Order } | null;

function paymentLabel(order: Order): string {
  if (order.paymentState === 'paid') return 'Paid by card';
  return order.paymentMethod === 'card' ? 'Card — payment pending' : 'Cash on delivery';
}

export function OrderDetailsScreen(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const routerOrder = (location.state as LocationState)?.order;
  const [state, setState] = useState<DetailsState>(() =>
    routerOrder === undefined ? { kind: 'loading' } : { kind: 'loaded', order: routerOrder },
  );

  const load = useCallback((): void => {
    if (id === undefined) {
      setState({ kind: 'not-found' });
      return;
    }
    setState({ kind: 'loading' });
    getOrder(id)
      .then((order) => setState({ kind: 'loaded', order }))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'ORDER_NOT_FOUND') {
          setState({ kind: 'not-found' });
          return;
        }
        setState({ kind: 'error' });
      });
  }, [id]);

  useEffect(() => {
    // Router-state orders are already the server's truth — no refetch.
    if (routerOrder === undefined) load();
  }, [routerOrder, load]);

  if (state.kind === 'loading') {
    return (
      <section className="catalog-screen">
        <p className="catalog-state" data-testid="order-loading" role="status">
          Loading your order…
        </p>
      </section>
    );
  }

  if (state.kind === 'not-found') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="order-not-found">
          <p>Order not found.</p>
          <p>It may belong to another account, or the link may be incomplete.</p>
          <Link to="/">Browse restaurants</Link>
        </div>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="order-error" role="alert">
          <p>Cannot load this order. Check your connection and try again.</p>
          <button type="button" onClick={load}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  const { order } = state;

  return (
    <section className="catalog-screen" data-testid="order-details">
      <Link to="/orders" className="catalog-backlink">
        ← All orders
      </Link>
      <header className="cart-hero">
        <p className="cart-hero-kicker">Order placed</p>
        <h1 data-testid="order-reference">{order.reference}</h1>
        <p className="order-status" data-testid="order-status">
          Status: {order.status}
        </p>
      </header>

      <p className="order-restaurant" data-testid="order-restaurant">
        {order.restaurant.name}
      </p>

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
        <dd data-testid="order-payment">{paymentLabel(order)}</dd>
      </dl>

      <Link to="/" className="order-cta">
        Keep browsing
      </Link>
    </section>
  );
}
