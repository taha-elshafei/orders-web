/**
 * Restaurant menu screen (T021) — US2: one restaurant's menu as a REAL menu
 * — warm banner, course headers with rules, dotted price leaders, prices
 * formatted EGP from integer piastres, unavailable items visible but marked
 * (FR-004/FR-005). Public — no guard (FR-003). Unknown/deactivated
 * restaurant → the friendly not-found state (FR-008). Each item links to
 * its dish-details page (US4 entry point, quickstart step 4).
 */
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../../lib/api-error.js';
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
          <ClocheArt className="w-32" />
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

function MenuItemRow({ item, restaurantId }: { item: PublicMenuItem; restaurantId: string }): JSX.Element {
  return (
    <li className="menu-item" data-testid={`menu-item-${item.id}`}>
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
      </div>
      <p className="menu-item-desc">{item.description}</p>
    </li>
  );
}
