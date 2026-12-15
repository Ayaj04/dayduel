import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { parseAuthLink, type AuthLinkPath } from '../lib/authLinks';
import { messageOf } from '../lib/validation';
import { useSession } from './useSession';

export function useAuthLink(path: AuthLinkPath) {
  const { authUrl } = useSession();
  const nativeUrl = Platform.OS === 'web' ? null : authUrl;
  const [state, setState] = useState({
    ready: false,
    error: null as string | null,
    userId: null as string | null,
  });
  const request = useRef<{ url: string; promise: Promise<string> } | null>(null);
  useEffect(() => {
    let active = true;
    let revision = 0;
    const accept = async (url: string | null) => {
      const current = ++revision;
      try {
        if (!url) throw new Error('Open the link from your email, or request a new one.');
        const credentials = parseAuthLink(url, path);
        if (!credentials) throw new Error('Open the link from your email, or request a new one.');
        setState({ ready: false, error: null, userId: null });
        // Initial URL and native URL events can deliver the same one-use code.
        if (request.current?.url !== url) {
          request.current = {
            url,
            promise: (async () => {
              const { data, error } =
                'code' in credentials
                  ? await supabase.auth.exchangeCodeForSession(credentials.code)
                  : await supabase.auth.setSession(credentials);
              if (error) throw error;
              if (!data.session) throw new Error('This email link is invalid or has expired.');
              if (path === 'reset-password') {
                // A deep link is only an invitation to authenticate. Verify the
                // resulting session with Auth before allowing a password update.
                const { data: verified, error: verificationError } = await supabase.auth.getUser();
                if (verificationError || verified.user?.id !== data.session.user.id)
                  throw verificationError ?? new Error('This reset session could not be verified.');
              }
              return data.session.user.id;
            })(),
          };
        }
        const userId = await request.current.promise;
        if (active && revision === current) {
          if (Platform.OS === 'web') {
            // Remove credentials from browser history once they have been consumed.
            window.history.replaceState(window.history.state, '', window.location.pathname);
          }
          setState({ ready: true, error: null, userId });
        }
      } catch (error) {
        if (active && revision === current)
          setState({ ready: false, error: messageOf(error), userId: null });
      }
    };
    void accept(Platform.OS === 'web' ? window.location.href : nativeUrl);
    return () => {
      active = false;
    };
  }, [path, nativeUrl]);
  return state;
}
