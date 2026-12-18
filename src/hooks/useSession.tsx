import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { supabase, isConfigured } from '../lib/supabase';
import { queryClient } from '../lib/query';
import { useTimerStore } from '../store/timerStore';
import { cancelReminders } from '../lib/notifications';
import { clearDaySync } from './useDayCloser';
import { clearPersonalSnapshots } from '../lib/personalCache';
type AuthState = { session: Session | null; loading: boolean; error: string | null };
const SessionContext = createContext<AuthState & { retry: () => void; authUrl: string | null }>({
  session: null,
  loading: true,
  error: null,
  retry: () => {},
  authUrl: null,
});
export function SessionProvider({ children }: PropsWithChildren) {
  // Listen before navigation so a warm native deep link is not missed while
  // its callback screen is still mounting.
  const authUrl = Linking.useURL();
  const previousUser = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<AuthState>({
    session: null,
    loading: isConfigured,
    error: null,
  });
  useEffect(() => {
    if (!isConfigured) return;
    let active = true,
      initialized = false;
    const acceptSession = (session: Session | null, error: string | null = null) => {
      if (!active) return;
      const userId = session?.user.id ?? null;
      if (!userId || (previousUser.current && previousUser.current !== userId)) {
        if (previousUser.current) clearDaySync(previousUser.current);
        if (previousUser.current) void clearPersonalSnapshots(previousUser.current);
        // Clear account-owned state on sign-out AND direct account changes.
        void queryClient.cancelQueries();
        queryClient.clear();
        useTimerStore.getState().clear();
        void cancelReminders().catch(() => {});
      }
      previousUser.current = userId;
      setState({ session, loading: false, error });
    };
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      initialized = true;
      acceptSession(session);
    });
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (active && !initialized)
          acceptSession(error ? null : data.session, error?.message ?? null);
      })
      .catch((error) => {
        if (active && !initialized) acceptSession(null, String(error));
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [attempt]);
  const retry = () => {
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setAttempt((value) => value + 1);
  };
  return (
    <SessionContext.Provider value={{ ...state, retry, authUrl }}>
      {children}
    </SessionContext.Provider>
  );
}
export const useSession = () => useContext(SessionContext);
export const useUserId = () => useSession().session?.user.id ?? '';
