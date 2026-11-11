/**
 * Home screen (T018 + T032) — US1's proof: a personalized signed-in landing
 * that shows WHO is signed in (from the session context), with the US5
 * sign-out control (FR-003: device-only session end). No other feature
 * exists yet (YAGNI).
 */
import type { JSX } from 'react';
import { useSession } from '../session/session-context.js';
import './home-screen.css';

export function HomeScreen(): JSX.Element {
  const session = useSession();
  const name = session.user?.name ?? '';

  return (
    <section className="home-screen">
      <h1 data-testid="home-name">Welcome back, {name}</h1>
      <p data-testid="home-user-email">{session.user?.email}</p>
      <button
        type="button"
        onClick={() => void session.signOut()}
        disabled={session.status !== 'signed-in'}
      >
        Sign out
      </button>
    </section>
  );
}
