/**
 * Restaurant menu screen (T021) — US2: one restaurant's menu as a REAL menu
 * — warm banner, course headers with rules, dotted price leaders, prices
 * formatted EGP from integer piastres, unavailable items visible but marked
 * (FR-004/FR-005). Public — no guard (FR-003). Unknown/deactivated
 * restaurant → the friendly not-found state (FR-008). Each item links to
 * its dish-details page (US4 entry point, quickstart step 4). US1 (T017):
 * available items carry a quick "Add" (quantity 1) that refreshes the badge;
 * unavailable items offer NO add (FR-007); a signed-out visitor is
 * redirected to sign-in (FR-001).
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { useSession } from '../../auth/session/session-context.js';
import { useCart } from '../../cart/cart-context.js';
import { addLine } from '../../cart/api/cart-api.js';
import { ReplaceCartPrompt } from '../../cart/replace-cart-prompt.js';
import { getRestaurantMenu } from '../api/catalog-api.js';
import type { PublicMenuItem } from '../api/catalog-api.js';
import { ClocheArt } from '../catalog-art.js';
import { formatPrice } from '../format-price.js';

type MenuState =
  | { kind: 'loading' }
  | {
      kind: 'loaded';
      restaurantName: string;
      restaurantId: string;
      restaurantCuisine: string;
      restaurantImageUrl: string | null;
      categories: NonNullable<Awaited<ReturnType<typeof getRestaurantMenu>>>['categories'];
    }
  | { kind: 'not-found' }
  | { kind: 'error' };

export function RestaurantMenuScreen(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<MenuState>({ kind: 'loading' });

  const load = useCallback((): void => {
    if (typeof id !== 'string' || id.length === 0) {
      setState({ kind: 'not-found' });
      return;
    }
    setState({ kind: 'loading' });
    getRestaurantMenu(id)
      .then((result) => {
        setState({
          kind: 'loaded',
          restaurantName: result.restaurant.name,
          restaurantId: result.restaurant.id,
          restaurantCuisine: result.restaurant.cuisine,
          restaurantImageUrl: result.restaurant.imageUrl,
          categories: result.categories,
        });
      })
      .catch((error: unknown) => {
        setState(
          error instanceof ApiError && error.code === 'RESTAURANT_NOT_FOUND'
            ? { kind: 'not-found' }
            : { kind: 'error' },
        );
      });
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (state.kind === 'not-found') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="menu-not-found" role="alert">
          <p>Restaurant not found. It may have closed or never existed.</p>
          <Link to="/">Browse other restaurants</Link>
        </div>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="catalog-screen">
        <div className="catalog-state" data-testid="menu-error" role="alert">
          <p>Cannot reach the menu. Check your connection and try again.</p>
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
        <p className="catalog-state" data-testid="menu-loading" role="status">
          Loading menu…
        </p>
      </section>
    );
  }

  return (
    <section className="catalog-screen" data-testid="restaurant-menu">
      <Link to="/" className="catalog-backlink">
        ← All restaurants
      </Link>
      <header className="menu-hero">
        <p className="menu-hero-kicker">Today's menu</p>
        <h1 data-testid="menu-restaurant-name">{state.restaurantName}</h1>
        <span className="menu-hero-chip">{state.restaurantCuisine}</span>
        <span className="menu-hero-art" aria-hidden="true">
          {state.restaurantImageUrl ? (
            <img
              className="menu-hero-photo"
              src={state.restaurantImageUrl}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : (
            <ClocheArt className="w-32" />
          )}
        </span>
      </header>

      {state.categories.length === 0 ? (
        <div className="catalog-state" data-testid="menu-empty">
          <p>This menu is empty for now — check back soon.</p>
        </div>
      ) : (
        state.categories.map((category) => (
          <div key={category.id} className="menu-category" data-testid={`menu-category-${category.name}`}>
            <h2>{category.name}</h2>
            <ul className="menu-items">
              {category.items.map((item) => (
                <MenuItemRow key={item.id} item={item} restaurantId={state.restaurantId} />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

type MenuAddFeedback =
  | { kind: 'added' }
  | { kind: 'error'; message: string }
  /** CART_RESTAURANT_CONFLICT — the keep-or-replace decision (T021, FR-003). */
  | { kind: 'conflict'; message: string }
  | null;

function MenuItemRow({ item, restaurantId }: { item: PublicMenuItem; restaurantId: string }): JSX.Element {
  const navigate = useNavigate();
  const session = useSession();
  const cart = useCart();
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<MenuAddFeedback>(null);

  /** US1 quick add (quantity 1): signed-out → sign-in redirect (FR-001);
   *  success refreshes the badge; a cross-restaurant conflict opens the
   *  keep-or-replace prompt (T021); other refusals surface inline. */
  const handleAdd = (): void => {
    void attemptAdd(false);
  };

  /** The prompt's "start a new basket" decision — the SAME add, retried
   *  with replaceRestaurant: true (the server then swaps atomically, D4). */
  const handleReplace = (): void => {
    void attemptAdd(true);
  };

  const attemptAdd = (replaceRestaurant: boolean): void => {
    if (!item.isAvailable || adding) return;
    if (session.status !== 'signed-in') {
      void navigate('/login');
      return;
    }
    setAdding(true);
    setFeedback(null);
    // Optimistic badge: the POST returns the authoritative cart, but the badge
    // moves immediately so the tap feels instant (reverted on any refusal).
    cart.bump(1);
    addLine({ dishId: item.id, quantity: 1, replaceRestaurant })
      .then((updated) => {
        cart.applyCart(updated);
        setFeedback({ kind: 'added' });
      })
      .catch((error: unknown) => {
        cart.bump(-1);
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

  return (
    <li className="menu-item" data-testid={`menu-item-${item.id}`}>
      <div className="menu-item-row">
        {item.imageUrl && (
          <img
            className="menu-item-thumb"
            src={item.imageUrl}
            alt=""
            loading="lazy"
            decoding="async"
          />
        )}
        <div className="menu-item-copy">
          <div className="menu-item-line">
            <Link
              to={`/restaurants/${restaurantId}/dishes/${item.id}`}
              className="menu-item-name"
            >
              {item.name}
            </Link>
            {!item.isAvailable && (
              <span className="menu-item-unavailable">Unavailable</span>
            )}
            <span className="menu-item-leader" aria-hidden="true" />
            <span className="menu-item-price">{formatPrice(item.pricePiastres)}</span>
            {item.isAvailable && (
              <button
                type="button"
                className="menu-item-add"
                data-testid={`menu-item-add-${item.id}`}
                aria-label={`Add ${item.name} to cart`}
                disabled={adding}
                onClick={handleAdd}
              >
                {adding ? 'Adding…' : 'Add'}
              </button>
            )}
          </div>
          <p className="menu-item-desc">{item.description}</p>
          {feedback?.kind === 'added' && (
            <p
              className="add-feedback"
              data-kind="added"
              data-testid="menu-item-added"
              role="status"
            >
              Added to cart.
            </p>
          )}
          {feedback?.kind === 'error' && (
            <p
              className="add-feedback"
              data-kind="error"
              data-testid="menu-item-error"
              role="alert"
            >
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
      </div>
    </li>
  );
}
