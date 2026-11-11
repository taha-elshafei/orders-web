/**
 * Route table (T012) — pure <Routes> so tests can mount it inside any Router.
 * Screens land in Phases 3–7; placeholders keep the table real meanwhile.
 * Unknown paths go home.
 */
import { Navigate, Route, Routes } from 'react-router';
import type { JSX } from 'react';
import { AppShell, RequireSignedIn, RequireSignedOut } from './session-guard.js';

function LoginPlaceholder(): JSX.Element {
  return <section data-testid="placeholder-login">login (T016)</section>;
}

function RegisterPlaceholder(): JSX.Element {
  return <section data-testid="placeholder-register">register (T021)</section>;
}

function VerifyPlaceholder(): JSX.Element {
  return <section data-testid="placeholder-verify">verify (T025)</section>;
}

function ForgotPlaceholder(): JSX.Element {
  return <section data-testid="placeholder-forgot">forgot (T029)</section>;
}

function ResetPlaceholder(): JSX.Element {
  return <section data-testid="placeholder-reset">reset (T030)</section>;
}

function HomePlaceholder(): JSX.Element {
  return <section data-testid="placeholder-home">home (T018)</section>;
}

export function AppRoutes(): JSX.Element {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route
          path="/login"
          element={
            <RequireSignedOut>
              <LoginPlaceholder />
            </RequireSignedOut>
          }
        />
        <Route
          path="/register"
          element={
            <RequireSignedOut>
              <RegisterPlaceholder />
            </RequireSignedOut>
          }
        />
        <Route
          path="/verify"
          element={
            <RequireSignedOut>
              <VerifyPlaceholder />
            </RequireSignedOut>
          }
        />
        <Route
          path="/forgot"
          element={
            <RequireSignedOut>
              <ForgotPlaceholder />
            </RequireSignedOut>
          }
        />
        <Route
          path="/reset"
          element={
            <RequireSignedOut>
              <ResetPlaceholder />
            </RequireSignedOut>
          }
        />
        <Route
          path="/"
          element={
            <RequireSignedIn>
              <HomePlaceholder />
            </RequireSignedIn>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
