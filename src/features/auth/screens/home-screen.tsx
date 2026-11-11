/**
 * Home screen (T018) — US1's proof: a personalized signed-in landing that
 * shows WHO is signed in (from the session context). Sign-out lands here in
 * Phase 7 (T032); no other feature exists yet (YAGNI).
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
    </section>
  );
}
