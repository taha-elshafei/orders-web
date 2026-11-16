/**
 * Restaurants list screen (T014) — the PUBLIC home (US1): every active
 * restaurant as a card. Signed-out AND signed-in users land here; no
 * RequireSignedIn wrapper (FR-003). The AppShell header carries the session
 * controls, so signed-in users keep their session UI while browsing.
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link } from 'react-router';
import { listRestaurants } from '../api/catalog-api.js';
import type { PublicRestaurant } from '../api/catalog-api.js';

type ListState =
  | { kind: 'loading' }
  | { kind: 'loaded'; restaurants: PublicRestaurant[]; total: number }
  | { kind: 'error' };

export function RestaurantsListScreen(): JSX.Element {
  const [state, setState] = useState<ListState>({ kind: 'loading' });

  const load = useCallback((): void => {
    setState({ kind: 'loading' });
    listRestaurants()
      .then((result) => {
        setState({ kind: 'loaded', restaurants: result.restaurants, total: result.total });
      })
      .catch(() => {
        setState({ kind: 'error' });
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="catalog-screen" data-testid="restaurants-list">
      <div className="catalog-head">
        <h1>Hungry? Pick your kitchen.</h1>
        <p>Every open kitchen on Orders, one tap away.</p>
      </div>

      {state.kind === 'loading' && (
        <p className="catalog-state" data-testid="catalog-loading" role="status">
          Loading restaurants…
        </p>
      )}

      {state.kind === 'error' && (
        <div className="catalog-state" data-testid="catalog-error" role="alert">
          <p>Cannot reach the kitchen list. Check your connection and try again.</p>
          <button type="button" onClick={load}>
            Try again
          </button>
        </div>
      )}

      {state.kind === 'loaded' && state.restaurants.length === 0 && (
        <div className="catalog-state" data-testid="catalog-empty">
          <p>
            No kitchens are open yet. Check back soon — the ovens are warming up.
          </p>
        </div>
      )}

      {state.kind === 'loaded' && state.restaurants.length > 0 && (
        <ul className="catalog-grid">
          {state.restaurants.map((restaurant) => (
            <li key={restaurant.id}>
              <Link
                className="catalog-card"
                data-testid={`restaurant-card-${restaurant.id}`}
                to={`/restaurants/${restaurant.id}`}
              >
                <span className="catalog-cuisine">{restaurant.cuisine}</span>
                <h2>{restaurant.name}</h2>
                <p>{restaurant.description}</p>
                <span className="catalog-card-cta">View menu →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
