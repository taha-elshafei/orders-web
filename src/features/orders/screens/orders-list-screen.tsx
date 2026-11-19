/**
 * Orders list screen (T034 US4) — the customer's private order history at
 * /orders (signed-in only; the route guard handles that, FR-013). Renders
 * the server's order AS-IS (most recent first) as light summaries: ORD-
 * reference, restaurant, total, payment state and status — each row opens
 * its details page. No orders is a friendly state that invites browsing,
 * never an error (spec scenario 3). Paged history grows with "Load more"
 * until the echoed `total` is reached.
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import { formatPrice } from '../../catalog/format-price.js';
import { listOrders } from '../api/orders-api.js';
import type { OrderSummary } from '../api/orders-api.js';
const PAGE_SIZE = 20;

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; orders: OrderSummary[]; page: number; total: number }
  | { kind: 'error' };

/** Human words for the stored snapshots — never raw enum values in the UI. */
function paymentLabel(order: OrderSummary): string {
  if (order.paymentState === 'paid') return 'Paid by card';
  return order.paymentMethod === 'card' ? 'Card — payment pending' : 'Cash on delivery';
}

/** "2026-11-19" — a quiet, locale-free receipt date. */
function placedOn(placedAt: string): string {
  return placedAt.slice(0, 10);
}

export function OrdersListScreen(): JSX.Element {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback((): void => {
    setState({ kind: 'loading' });
    listOrders(1, PAGE_SIZE)
      .then((history) =>
        setState({
          kind: 'loaded',
          orders: history.orders,
          page: history.page,
          total: history.total,
        }),
      )
      .catch(() => setState({ kind: 'error' }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loadMore = useCallback((): void => {
    if (state.kind !== 'loaded' || loadingMore) return;
    setLoadingMore(true);
    listOrders(state.page + 1, PAGE_SIZE)
      .then((history) => {
        setState((current) =>
          current.kind === 'loaded'
            ? {
                kind: 'loaded',
                orders: [...current.orders, ...history.orders],
                page: history.page,
                total: history.total,
              }
            : current,
        );
      })
      .catch(() => {
        // Keep what is already on screen; the row-level retry is the reload.
      })
      .finally(() => setLoadingMore(false));
  }, [state, loadingMore]);

  if (state.kind === 'loading') {
    return (
      <section className="catalog-screen">
        <p className="catalog-state" data-testid="orders-loading" role="status">
          Loading your orders…
        </p>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="orders-error" role="alert">
          <p>Cannot load your orders. Check your connection and try again.</p>
          <button type="button" onClick={load}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (state.orders.length === 0) {
    return (
      <section className="catalog-screen">
        <header className="cart-hero">
          <p className="cart-hero-kicker">History</p>
          <h1>Your orders</h1>
        </header>
        <div className="catalog-state" data-testid="orders-empty">
          <p>You have no orders yet.</p>
          <Link to="/">Browse restaurants</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="catalog-screen" data-testid="orders-screen">
      <header className="cart-hero">
        <p className="cart-hero-kicker">History</p>
        <h1>Your orders</h1>
        <p>{state.total} order{state.total === 1 ? '' : 's'}</p>
      </header>

      <ul className="orders-list">
        {state.orders.map((order) => (
          <li key={order.id} className="orders-row" data-testid={`orders-row-${order.id}`}>
            <Link to={`/orders/${order.id}`} className="orders-row-reference">
              {order.reference}
            </Link>
            <p className="orders-row-restaurant">{order.restaurant.name}</p>
            <p className="orders-row-meta">
              <span className="orders-row-total">{formatPrice(order.totalPiastres)}</span>
              {' · '}
              <span>{paymentLabel(order)}</span>
              {' · '}
              <span className="orders-row-status">{order.status}</span>
            </p>
            <p className="orders-row-date">{placedOn(order.placedAt)}</p>
          </li>
        ))}
      </ul>

      {state.orders.length < state.total && (
        <button
          type="button"
          className="orders-load-more"
          data-testid="orders-load-more"
          onClick={loadMore}
          disabled={loadingMore}
        >
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      )}
    </section>
  );
}
