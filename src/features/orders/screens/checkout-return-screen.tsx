/**
 * Stripe return handler (T030 US3) — the success_url lands here as
 * /checkout/return?session_id=cs_test_… (signed-in only). The screen asks
 * the API to confirm the session SERVER-SIDE (retrieve-on-return, D1) and
 * then renders the confirmation: the API is the only source of truth, so a
 * forged URL can never produce an order. Unpaid/unknown sessions and
 * provider outages are friendly panels with a path back to the intact cart.
 */
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { useCart } from '../../cart/cart-context.js';
import { confirmPayment } from '../api/orders-api.js';
import type { Order } from '../api/orders-api.js';

type State =
  | { kind: 'confirming' }
  | { kind: 'confirmed'; order: Order }
  | { kind: 'failed'; code: string; message: string };

const FRIENDLY: Record<string, { title: string; body: string }> = {
  PAYMENT_NOT_COMPLETED: {
    title: 'Payment not completed',
    body: 'Your payment was not completed. Your cart is untouched — you can check out again.',
  },
  PAYMENT_SESSION_NOT_FOUND: {
    title: 'Payment session not found',
    body: 'We could not find that payment session. Your cart is untouched — you can check out again.',
  },
  PAYMENT_PROVIDER_ERROR: {
    title: 'Payment confirmation unavailable',
    body: 'We could not reach the payment provider. Your cart is safe — please try again in a moment.',
  },
};

export function CheckoutReturnScreen(): JSX.Element {
  const [params] = useSearchParams();
  const sessionId = params.get('session_id');
  const { refresh: refreshCart } = useCart();
  const [state, setState] = useState<State>({ kind: 'confirming' });

  useEffect(() => {
    if (sessionId === null || sessionId.length === 0) {
      setState({
        kind: 'failed',
        code: 'PAYMENT_SESSION_NOT_FOUND',
        message: 'Missing payment session.',
      });
      return;
    }
    let cancelled = false;
    confirmPayment(sessionId)
      .then((order) => {
        if (cancelled) return;
        // The confirm cleared the server cart in the same transaction; the
        // badge booted from the pre-confirm cart, so re-read it now (COD's
        // checkout does the same after placement).
        void refreshCart();
        setState({ kind: 'confirmed', order });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const apiError =
          error instanceof ApiError
            ? error
            : new ApiError('UNKNOWN', 'Something went wrong. Please try again.');
        setState({ kind: 'failed', code: apiError.code, message: apiError.message });
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, refreshCart]);

  if (state.kind === 'confirmed') {
    // The confirmation renders at its stable URL; replace() so Back never
    // re-runs the confirm request.
    return <Navigate to={`/orders/${state.order.id}`} state={{ order: state.order }} replace />;
  }

  if (state.kind === 'confirming') {
    return (
      <section className="catalog-screen">
        <p className="catalog-state" data-testid="payment-confirming" role="status">
          Confirming your payment…
        </p>
      </section>
    );
  }

  const friendly = FRIENDLY[state.code];
  return (
    <section className="catalog-screen">
      <div className="catalog-state" data-testid="payment-failed" role="alert">
        <p>{friendly?.title ?? 'Payment confirmation failed'}</p>
        <p>{friendly?.body ?? state.message}</p>
        <Link to="/cart">Back to cart</Link>
      </div>
    </section>
  );
}
