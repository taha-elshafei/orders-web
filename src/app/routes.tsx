/**
 * Route table (T012) — pure <Routes> so tests can mount it inside any Router.
 * Screens land in Phases 3–7; placeholders keep the table real meanwhile.
 * Unknown paths go home.
 */
import { Navigate, Route, Routes } from 'react-router';
import type { JSX } from 'react';
import { ForgotScreen } from '../features/auth/screens/forgot-screen.js';
import { LoginScreen } from '../features/auth/screens/login-screen.js';
import { RegisterScreen } from '../features/auth/screens/register-screen.js';
import { ResetScreen } from '../features/auth/screens/reset-screen.js';
import { VerifyScreen } from '../features/auth/screens/verify-screen.js';
import { RestaurantsListScreen } from '../features/catalog/screens/restaurants-list-screen.js';
import { RestaurantMenuScreen } from '../features/catalog/screens/restaurant-menu-screen.js';
import { DishDetailsScreen } from '../features/catalog/screens/dish-details-screen.js';
import { CartScreen } from '../features/cart/screens/cart-screen.js';
import { CheckoutScreen } from '../features/cart/screens/checkout-screen.js';
import { OrdersListScreen } from '../features/orders/screens/orders-list-screen.js';
import { OrderDetailsScreen } from '../features/orders/screens/order-details-screen.js';
import { CheckoutReturnScreen } from '../features/orders/screens/checkout-return-screen.js';
import { AppShell, RequireSignedIn, RequireSignedOut } from './session-guard.js';

export function AppRoutes(): JSX.Element {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route
          path="/login"
          element={
            <RequireSignedOut>
              <LoginScreen />
            </RequireSignedOut>
          }
        />
        <Route
          path="/register"
          element={
            <RequireSignedOut>
              <RegisterScreen />
            </RequireSignedOut>
          }
        />
        <Route
          path="/verify"
          element={<VerifyScreen />}
        />
        <Route
          path="/forgot"
          element={
            <RequireSignedOut>
              <ForgotScreen />
            </RequireSignedOut>
          }
        />
        <Route
          path="/reset"
          element={<ResetScreen />}
        />
        <Route path="/" element={<RestaurantsListScreen />} />
        <Route path="/restaurants/:id" element={<RestaurantMenuScreen />} />
        <Route path="/restaurants/:id/dishes/:itemId" element={<DishDetailsScreen />} />
        {/* US2: the cart is signed-in-only (FR-001) — signed-out visitors are
            redirected to /login, never an error screen. */}
        <Route
          path="/cart"
          element={
            <RequireSignedIn>
              <CartScreen />
            </RequireSignedIn>
          }
        />
        {/* US3: checkout, the provider return handler, and the confirmation
            are all signed-in-only (FR-001) — redirects, never error screens. */}
        <Route
          path="/checkout"
          element={
            <RequireSignedIn>
              <CheckoutScreen />
            </RequireSignedIn>
          }
        />
        <Route
          path="/checkout/return"
          element={
            <RequireSignedIn>
              <CheckoutReturnScreen />
            </RequireSignedIn>
          }
        />
        {/* US4: the customer's private order history + one order's receipt.
            Both are signed-in-only (FR-013) — redirects, never error screens. */}
        <Route
          path="/orders"
          element={
            <RequireSignedIn>
              <OrdersListScreen />
            </RequireSignedIn>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <RequireSignedIn>
              <OrderDetailsScreen />
            </RequireSignedIn>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
