/**
 * Dish details screen (T033) — US4: one dish's plate moment — art medallion,
 * display title, big price, and the parent restaurant it comes from (FR-005),
 * reached from the menu (quickstart step 4). Public — no guard (FR-003).
 * Unknown dish / deactivated restaurant → the friendly not-found state
 * (FR-008). US1 (T017): a quantity stepper + "Add to cart" for AVAILABLE
 * dishes — a signed-out visitor is redirected to sign-in on add (FR-001),
 * never an error screen; every successful add refreshes the badge (D9).
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { useSession } from '../../auth/session/session-context.js';
import { useCart } from '../../cart/cart-context.js';
import { addLine } from '../../cart/api/cart-api.js';
import { ReplaceCartPrompt } from '../../cart/replace-cart-prompt.js';
import { getDishDetails } from '../api/catalog-api.js';
import { CuisineArt, cuisineArtTone } from '../catalog-art.js';
import { formatPrice } from '../format-price.js';

type DishState =
  | { kind: 'loading' }
  | { kind: 'loaded'; dish: NonNullable<Awaited<ReturnType<typeof getDishDetails>>>['dish']; restaurant: NonNullable<Awaited<ReturnType<typeof getDishDetails>>>['restaurant'] }
  | { kind: 'not-found' }
  | { kind: 'error' };

type AddFeedback =
  | { kind: 'added' }
  | { kind: 'error'; message: string }
  /** CART_RESTAURANT_CONFLICT — the keep-or-replace decision (T021, FR-003). */
  | { kind: 'conflict'; message: string }
  | null;

export function DishDetailsScreen(): JSX.Element {
  const { itemId } = useParams<{ itemId: string }>();
  const navigate = useNavigate();
  const session = useSession();
  const cart = useCart();
  const [state, setState] = useState<DishState>({ kind: 'loading' });
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<AddFeedback>(null);

  const load = useCallback((): void => {
    if (typeof itemId !== 'string' || itemId.length === 0) {
      setState({ kind: 'not-found' });
      return;
    }
    setState({ kind: 'loading' });
    setQuantity(1); // a fresh dish starts a fresh choice
    setFeedback(null);
    getDishDetails(itemId)
      .then((result) => {
        setState({ kind: 'loaded', dish: result.dish, restaurant: result.restaurant });
      })
      .catch((error: unknown) => {
        setState(
          error instanceof ApiError && error.code === 'DISH_NOT_FOUND'
            ? { kind: 'not-found' }
            : { kind: 'error' },
        );
      });
  }, [itemId]);

  useEffect(() => {
    load();
  }, [load]);

  /** US1 add flow (FR-001/002/007): signed-out → sign-in redirect (never an
   *  error screen); out-of-range quantities are refused locally without an
   *  API call (never silently coerced — FR-008's spirit); a success refreshes
   *  the badge; a cross-restaurant conflict opens the keep-or-replace prompt
   *  (T021); any other refusal surfaces its friendly message. */
  const handleAdd = (): void => {
    void attemptAdd(false);
  };

  /** The prompt's "start a new basket" decision — the SAME add, retried
   *  with replaceRestaurant: true (the server then swaps atomically, D4). */
  const handleReplace = (): void => {
    void attemptAdd(true);
  };

  const attemptAdd = (replaceRestaurant: boolean): void => {
    if (state.kind !== 'loaded' || !state.dish.isAvailable || adding) return;
    if (session.status !== 'signed-in') {
      void navigate('/login');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      setFeedback({ kind: 'error', message: 'Quantity must be between 1 and 99.' });
      return;
    }
    setAdding(true);
    setFeedback(null);
    // Optimistic badge (see restaurant-menu-screen): the POST's cart is applied
    // on success, and a refusal rolls the badge back.
    cart.bump(quantity);
    addLine({ dishId: state.dish.id, quantity, replaceRestaurant })
      .then((updated) => {
        cart.applyCart(updated);
        setFeedback({ kind: 'added' });
      })
      .catch((error: unknown) => {
        cart.bump(-quantity);
        if (
          error instanceof ApiError &&
          error.code === 'CART_RESTAURANT_CONFLICT'
        ) {
          // The server names the cart's current restaurant in its details —
          // show that verbatim in the decision prompt; nothing was mutated.
          setFeedback({
            kind: 'conflict',
            message: error.details[0]?.message ?? error.message,
          });
          return;
        }
        setFeedback({
          kind: 'error',
          message:
            error instanceof ApiError
              ? error.message
              : 'Cannot add to the cart right now. Please try again.',
        });
      })
      .finally(() => setAdding(false));
  };

  if (state.kind === 'not-found') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="dish-not-found" role="alert">
          <p>Dish not found. It may have been removed or never existed.</p>
          <Link to="/">Browse other restaurants</Link>
        </div>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="dish-error" role="alert">
          <p>Cannot reach the dish details. Check your connection and try again.</p>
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
        <p className="catalog-state" data-testid="dish-loading" role="status">
          Loading dish…
        </p>
      </section>
    );
  }

  const { dish, restaurant } = state;
  return (
    <section className="catalog-screen" data-testid="dish-details">
      <Link
        to={`/restaurants/${restaurant.id}`}
        className="catalog-backlink"
        data-testid="dish-restaurant-link"
      >
        ← {restaurant.name} menu
      </Link>

      <div className="dish-card">
        <div className="dish-hero">
          <span
            className={`dish-hero-art ${dish.imageUrl ? 'has-photo' : cuisineArtTone(restaurant.cuisine)}`}
            aria-hidden="true"
          >
            {dish.imageUrl ? (
              <img
                className="dish-hero-img"
                src={dish.imageUrl}
                alt=""
                loading="lazy"
                decoding="async"
              />
            ) : (
              <CuisineArt cuisine={restaurant.cuisine} />
            )}
          </span>
          <div>
            <div className="dish-title">
              <h1 data-testid="dish-name">{dish.name}</h1>
              {!dish.isAvailable && (
                <span className="menu-item-unavailable" data-testid="dish-unavailable">
                  Unavailable
                </span>
              )}
            </div>
            <p className="dish-servedby">
              Served by <strong data-testid="dish-restaurant-name">{restaurant.name}</strong> ·{' '}
              {restaurant.cuisine}
            </p>
          </div>
        </div>
        <div className="dish-body">
          <p className="dish-description" data-testid="dish-description">
            {dish.description}
          </p>
          <p className="dish-price" data-testid="dish-price">
            {formatPrice(dish.pricePiastres)}
          </p>
          {dish.isAvailable && (
            <div className="dish-add">
              <div className="add-qty">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                >
                  −
                </button>
                <input
                  data-testid="add-quantity"
                  aria-label="Quantity"
                  type="number"
                  min={1}
                  max={99}
                  value={quantity}
                  onChange={(event) => setQuantity(Number(event.target.value))}
                />
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                >
                  +
                </button>
              </div>
              <button
                type="button"
                className="add-btn"
                data-testid="add-to-cart"
                disabled={adding}
                onClick={handleAdd}
              >
                {adding ? 'Adding…' : 'Add to cart'}
              </button>
              {feedback?.kind === 'added' && (
                <p className="add-feedback" data-kind="added" data-testid="add-feedback" role="status">
                  Added to cart.
                </p>
              )}
              {feedback?.kind === 'error' && (
                <p className="add-feedback" data-kind="error" data-testid="add-feedback" role="alert">
                  {feedback.message}
                </p>
              )}
              {feedback?.kind === 'conflict' && (
                <ReplaceCartPrompt
                  message={feedback.message}
                  onReplace={handleReplace}
                  onKeep={() => setFeedback(null)}
                  busy={adding}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
