/**
 * Session context (T011) — the app's ONLY cross-screen state (data-model.md):
 * status + user + one-shot notice. Boot performs a silent cookie-only
 * refresh, then `me()` to restore who is signed in. `sessionEnded()` is the
 * R9 choke-point target; `signOut()` (FR-003) always gets the user out, even
 * when the logout call itself fails.
 */
import { setSessionExpiredHandler } from '../../../lib/http.js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { JSX, ReactNode } from 'react';
import { useNavigate } from 'react-router';
import * as authApi from '../api/auth-api.js';
import type { PublicUser } from '../api/auth-api.js';

export type SessionStatus = 'loading' | 'signed-out' | 'signed-in';
export type SessionNotice = {
  kind: 'info' | 'session-ended';
  message: string;
};

export type SessionValue = {
  status: SessionStatus;
  user: PublicUser | null;
  notice: SessionNotice | null;
  /** Called by a successful login screen — stores the signed-in user. */
  signIn: (user: PublicUser) => void;
  /** FR-003: device-only sign-out; never leaves the user stuck signed in. */
  signOut: () => Promise<void>;
  /** FR-014/R9: server revoked or expired the session mid-use. */
  sessionEnded: () => void;
  /** Clears the one-shot notice (screens show it once). */
  dismissNotice: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Marks a tab that HAS signed in during its lifetime (a boolean in
 * sessionStorage — never a token, SC-005). It survives in-tab reloads but
 * dies with the browser, so a first-time visitor never sees the
 * "session ended" notice while a revoked session's tab does (FR-014).
 */
const WAS_SIGNED_IN_KEY = 'orders.wasSignedIn';

function markTabSignedIn(): void {
  try {
    sessionStorage.setItem(WAS_SIGNED_IN_KEY, '1');
  } catch {
    // Storage unavailable (private mode) — the notice path is skipped, the
    // user is still returned to sign-in safely.
  }
}

function consumeTabSignedInFlag(): boolean {
  try {
    const wasSignedIn = sessionStorage.getItem(WAS_SIGNED_IN_KEY) === '1';
    sessionStorage.removeItem(WAS_SIGNED_IN_KEY);
    return wasSignedIn;
  } catch {
    return false;
  }
}

/** An EXPLICIT sign-out also ends the tab's was-signed-in lifetime: a later
 * reload must boot cleanly, not resurrect the "session ended" message. */
function forgetTabSignedIn(): void {
  try {
    sessionStorage.removeItem(WAS_SIGNED_IN_KEY);
  } catch {
    // Storage unavailable — nothing to forget.
  }
}

export const SIGN_OUT_NOTICE: SessionNotice = {
  kind: 'info',
  message: 'You have signed out.',
};

export const SESSION_ENDED_NOTICE: SessionNotice = {
  kind: 'session-ended',
  message: 'Your session has ended. Please sign in again.',
};

export function SessionProvider({ children }: { children: ReactNode }): JSX.Element {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [notice, setNotice] = useState<SessionNotice | null>(null);

  const signIn = useCallback((signedIn: PublicUser): void => {
    markTabSignedIn();
    setUser(signedIn);
    setStatus('signed-in');
  }, []);

  // The home is now PUBLIC (001-catalog-browsing), so nothing redirects
  // automatically; the session-ended path WALKS the user to /login with the
  // one-shot notice (FR-014 — never a dead screen, never signed-in UI).
  const navigate = useNavigate();

  const sessionEnded = useCallback((): void => {
    authApi.clearAccessToken();
    setUser(null);
    setStatus('signed-out');
    setNotice(SESSION_ENDED_NOTICE);
    void navigate('/login', { replace: true });
  }, [navigate]);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } catch (error: unknown) {
      // The user MUST get out even if the call failed (FR-003); the server
      // session expires on its own. Surfaced, not silent (constitution VI).
      console.warn('logout call failed — local session cleared anyway', error);
    }
    forgetTabSignedIn();
    authApi.clearAccessToken();
    setUser(null);
    setStatus('signed-out');
    setNotice(SIGN_OUT_NOTICE);
  }, []);

  const dismissNotice = useCallback((): void => {
    setNotice(null);
  }, []);

  // Wire the global R9 handler to the LATEST sessionEnded (ref avoids
  // re-subscribing on every render), then bootstrap the session once.
  const sessionEndedRef = useRef(sessionEnded);
  sessionEndedRef.current = sessionEnded;

  useEffect(() => {
    setSessionExpiredHandler(() => sessionEndedRef.current());
    let cancelled = false;
    const bootstrap = async (): Promise<void> => {
      try {
        await authApi.refresh();
        const { user: restored } = await authApi.me();
        if (!cancelled) signIn(restored);
      } catch {
        if (cancelled) return;
        // A tab that WAS signed in and now boots into a dead session gets the
        // "session ended" path (FR-014 — e.g. sessions revoked by a password
        // reset elsewhere). A first-time visitor gets the normal signed-out
        // boot with NO notice (the T011 contract — indistinguishable states).
        if (consumeTabSignedInFlag()) {
          sessionEndedRef.current();
        } else {
          setStatus('signed-out');
        }
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
      setSessionExpiredHandler(null);
    };
  }, [signIn]);

  const value: SessionValue = { status, user, notice, signIn, signOut, sessionEnded, dismissNotice };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** useSession — throws when used outside a SessionProvider. */
export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error('useSession must be used within a SessionProvider');
  return value;
}
