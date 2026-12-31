import { createClient } from '@supabase/supabase-js';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(rawSupabaseUrl && rawSupabaseAnonKey);

const FALLBACK_URL = 'https://unconfigured.supabase.invalid';
const FALLBACK_ANON_KEY = 'unconfigured-anon-key';

if (!isSupabaseConfigured && import.meta.env.DEV && import.meta.env.MODE !== 'test' && typeof console !== 'undefined') {
  console.warn(
    '[Y-Hub] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env to connect Supabase.'
  );
}

export const supabase = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawSupabaseAnonKey)
  : createClient(FALLBACK_URL, FALLBACK_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
