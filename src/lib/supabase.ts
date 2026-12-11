import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/db';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const key =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  '';
export const isConfigured = /^https:\/\/.+/.test(url) && key.length > 20;
// A dormant client keeps imports safe before setup. The setup gate prevents requests.
export const supabase = createClient<Database>(
  isConfigured ? url : 'https://unconfigured.supabase.co',
  key || 'unconfigured-anon-key',
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);
if (Platform.OS !== 'web' && isConfigured) {
  if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
