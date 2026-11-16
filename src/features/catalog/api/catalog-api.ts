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
