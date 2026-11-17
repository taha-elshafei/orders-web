/**
 * Dish details screen (T033) — US4: one dish's plate moment — art medallion,
 * display title, big price, and the parent restaurant it comes from (FR-005),
 * reached from the menu (quickstart step 4). Public — no guard (FR-003).
 * Unknown dish / deactivated restaurant → the friendly not-found state
 * (FR-008).
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
import { getDishDetails } from '../api/catalog-api.js';
import { CuisineArt, cuisineArtTone } from '../catalog-art.js';
import { formatPrice } from '../format-price.js';

type DishState =
  | { kind: 'loading' }
  | { kind: 'loaded'; dish: NonNullable<Awaited<ReturnType<typeof getDishDetails>>>['dish']; restaurant: NonNullable<Awaited<ReturnType<typeof getDishDetails>>>['restaurant'] }
  | { kind: 'not-found' }
  | { kind: 'error' };

export function DishDetailsScreen(): JSX.Element {
  const { itemId } = useParams<{ itemId: string }>();
  const [state, setState] = useState<DishState>({ kind: 'loading' });

  const load = useCallback((): void => {
    if (typeof itemId !== 'string' || itemId.length === 0) {
      setState({ kind: 'not-found' });
      return;
    }
    setState({ kind: 'loading' });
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
          <span className={`dish-hero-art ${cuisineArtTone(restaurant.cuisine)}`} aria-hidden="true">
            <CuisineArt cuisine={restaurant.cuisine} />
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
        </div>
      </div>
    </section>
  );
}
