/**
 * Restaurants list screen (T014 + T027) — the PUBLIC home (US1/US3): a warm
 * hero, a floating search driving `?q=` URL state (research R6 — search is a
 * view of the list, not a destination), and cuisine-illustrated cards.
 * Dish-name matches surface their restaurant with matchedDishNames chips
 * (FR-007). Signed-out AND signed-in users land here; no RequireSignedIn
 * (FR-003).
 */
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { Link, useSearchParams } from 'react-router';
import { listRestaurants, searchRestaurants } from '../api/catalog-api.js';
import type { RestaurantSearchHit } from '../api/catalog-api.js';
import { CuisineArt, HeroGarnish, cuisineArtTone } from '../catalog-art.js';

type ListState =
  | { kind: 'loading' }
  | { kind: 'loaded'; restaurants: RestaurantSearchHit[]; total: number; searching: boolean }
  | { kind: 'error' };

export function RestaurantsListScreen(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const [state, setState] = useState<ListState>({ kind: 'loading' });
  // The input mirrors the URL's q — the URL is the source of truth (R6).
  const [term, setTerm] = useState(searchParams.get('q') ?? '');

  const q = searchParams.get('q') ?? '';

  const load = useCallback((searchTerm: string | undefined): void => {
    setState({ kind: 'loading' });
    const searching = searchTerm !== undefined && searchTerm.length > 0;
    const call = searching ? searchRestaurants(searchTerm) : listRestaurants();
    call
      .then((result) => {
        setState({
          kind: 'loaded',
          restaurants: result.restaurants,
          total: result.total,
          searching,
        });
      })
      .catch(() => {
        setState({ kind: 'error' });
      });
  }, []);

  useEffect(() => {
    setTerm(q);
    load(q.length > 0 ? q : undefined);
  }, [q, load]);

  const submitSearch = (event: FormEvent): void => {
    event.preventDefault();
    const trimmed = term.trim();
    setSearchParams(trimmed.length > 0 ? { q: trimmed } : {});
  };

  return (
    <section className="catalog-screen" data-testid="restaurants-list">
      <header className="catalog-hero">
        <span className="catalog-hero-kicker">Fresh from local kitchens</span>
        <h1>
          Hungry? Pick <em>your kitchen</em>.
        </h1>
        <p className="catalog-hero-sub">
          Every open kitchen on Orders, one tap away — browse the menus or search
          a craving.
        </p>
        <span className="catalog-hero-art">
          <HeroGarnish className="w-80" />
        </span>
      </header>

      <form className="catalog-search" role="search" onSubmit={submitSearch}>
        <input
          type="search"
          aria-label="Search restaurants or dishes"
          placeholder="Search restaurants or dishes…"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
        <button type="submit">Search</button>
      </form>

      {state.kind === 'loading' && (
        <p className="catalog-state" data-testid="catalog-loading" role="status">
          Loading restaurants…
        </p>
      )}

      {state.kind === 'error' && (
        <div className="catalog-state" data-testid="catalog-error" role="alert">
          <p>Cannot reach the kitchen list. Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => load(q.length > 0 ? q : undefined)}
          >
            Try again
          </button>
        </div>
      )}

      {state.kind === 'loaded' && state.restaurants.length === 0 && (
        <div className="catalog-state" data-testid={state.searching ? 'search-no-results' : 'catalog-empty'}>
          {state.searching ? (
            <p>
              No restaurants or dishes matched. Try a shorter term, or a different
              dish name.
            </p>
          ) : (
            <p>No kitchens are open yet. Check back soon — the ovens are warming up.</p>
          )}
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
                <span
                  className={`catalog-card-art ${
                    restaurant.imageUrl ? 'catalog-card-photo' : cuisineArtTone(restaurant.cuisine)
                  }`}
                >
                  {restaurant.imageUrl ? (
                    <img src={restaurant.imageUrl} alt="" loading="lazy" decoding="async" />
                  ) : (
                    <CuisineArt cuisine={restaurant.cuisine} />
                  )}
                  <span className="catalog-cuisine">{restaurant.cuisine}</span>
                </span>
                <span className="catalog-card-body">
                  <h2>{restaurant.name}</h2>
                  <p>{restaurant.description}</p>
                  {restaurant.matchedDishNames !== undefined &&
                    restaurant.matchedDishNames.length > 0 && (
                      <span className="catalog-dish-hits">
                        Matched dishes:{' '}
                        {restaurant.matchedDishNames.map((dishName) => (
                          <span key={dishName} className="catalog-dish-chip">
                            {dishName}
                          </span>
                        ))}
                      </span>
                    )}
                  <span className="catalog-card-cta">View menu →</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
