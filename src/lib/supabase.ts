import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import './sessionStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
/** The project's address; calendar subscription links point at its Edge Function. */
export const SUPABASE_URL = url ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Whether this build talks to the Supabase backend. The offline demo (the claude.ai page,
 * built with EXPO_PUBLIC_BACKEND=local) keeps the example data in the browser instead.
 */
export const BACKEND = !!url && !!key && process.env.EXPO_PUBLIC_BACKEND !== 'local';

export const supabase = BACKEND
  ? createClient(url!, key!, {
      // On the web, a password-reset link signs in from the address it opens (see auth.tsx).
      auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web' },
    })
  : null;

// On phones, refresh the sign-in only while the app is open.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Where people open the web version; used in invite links. */
export const APP_URL = process.env.EXPO_PUBLIC_APP_URL ?? '';
