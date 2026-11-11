/**
 * Route table (T012) — pure <Routes> so tests can mount it inside any Router.
 * Screens land in Phases 3–7; placeholders keep the table real meanwhile.
 * Unknown paths go home.
 */
import { Navigate, Route, Routes } from 'react-router';
import type { JSX } from 'react';
import { HomeScreen } from '../features/auth/screens/home-screen.js';
import { ForgotScreen } from '../features/auth/screens/forgot-screen.js';
import { LoginScreen } from '../features/auth/screens/login-screen.js';
import { RegisterScreen } from '../features/auth/screens/register-screen.js';
import { ResetScreen } from '../features/auth/screens/reset-screen.js';
import { VerifyScreen } from '../features/auth/screens/verify-screen.js';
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
        <Route
          path="/"
          element={
            <RequireSignedIn>
              <HomeScreen />
            </RequireSignedIn>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
