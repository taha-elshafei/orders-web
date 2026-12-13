/**
 * Catalog API client (T013) — the public browsing calls of
 * contracts/catalog-api.md. Anonymous by design: NO token parameter anywhere
 * (FR-003); lib/http still sends cookies, so a signed-in user keeps their
 * session while browsing.
 */
import { request } from '../../../lib/http.js';

export type PublicRestaurant = {
  id: string;
  name: string;
  cuisine: string;
  description: string;
  /** web-relative photo path served by the web app, or null for no photo */
  imageUrl: string | null;
};

export type RestaurantListResult = {
  restaurants: PublicRestaurant[];
  page: number;
  pageSize: number;
  total: number;
};

export type ListRestaurantsParams = {
  page?: number;
  pageSize?: number;
};

export type PublicMenuItem = {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  /** integer piastres — 5500 = EGP 55.00; the web layer formats EGP (R4). */
  pricePiastres: number;
  /** web-relative photo path served by the web app, or null for no photo */
  imageUrl: string | null;
  isAvailable: boolean;
};

export type MenuCategoryWithItems = {
  id: string;
  name: string;
  items: PublicMenuItem[];
};

export type RestaurantMenuResult = {
  restaurant: PublicRestaurant;
  categories: MenuCategoryWithItems[];
};

/** GET /api/restaurants/:id/menu → 200 { restaurant, categories }. */
export async function getRestaurantMenu(id: string): Promise<RestaurantMenuResult> {
  const result = await request<RestaurantMenuResult>(`/api/restaurants/${id}/menu`);
  return result.data;
}

export type DishDetailsResult = {
  dish: PublicMenuItem;
  /** Slim parent restaurant per contract (id, name, cuisine). */
  restaurant: Pick<PublicRestaurant, 'id' | 'name' | 'cuisine'>;
};

/** GET /api/dishes/:id → 200 { dish, restaurant }. */
export async function getDishDetails(id: string): Promise<DishDetailsResult> {
  const result = await request<DishDetailsResult>(`/api/dishes/${id}`);
  return result.data;
}

export type RestaurantSearchHit = PublicRestaurant & { matchedDishNames?: string[] };

export type SearchRestaurantsResult = {
  restaurants: RestaurantSearchHit[];
  page: number;
  pageSize: number;
  total: number;
};

/** GET /api/search?q= → 200 { restaurants, page, pageSize, total }. */
export async function searchRestaurants(
  term: string,
  params: ListRestaurantsParams = {},
): Promise<SearchRestaurantsResult> {
  const query = new URLSearchParams({ q: term });
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
  const result = await request<SearchRestaurantsResult>(`/api/search?${query.toString()}`);
  return result.data;
}

/** GET /api/restaurants → 200 { restaurants, page, pageSize, total }. */
export async function listRestaurants(
  params: ListRestaurantsParams = {},
): Promise<RestaurantListResult> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
  const qs = query.toString();
  const result = await request<RestaurantListResult>(`/api/restaurants${qs ? `?${qs}` : ''}`);
  return result.data;
}
