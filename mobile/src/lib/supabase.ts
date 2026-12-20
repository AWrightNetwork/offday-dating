// The same Supabase project, rules and functions as the website. Only the session storage differs.
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { secureSessionStorage } from './secureSession';
import { timedFetch } from './perf';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).');

// The session is encrypted at rest: the key in the phone's keystore, the data in app storage (secureSession.ts).
export const supabase = createClient(url, key, {
  auth: { storage: secureSessionStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  ...(timedFetch ? { global: { fetch: timedFetch } } : {}),   // test build only: times each request (lib/perf)
});

// Refresh the session only while the app is open.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? 'https://app.offdaydating.com';
