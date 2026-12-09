import { createClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';

const RAW_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/^['"]|['"]$/g, '');
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim().replace(/^['"]|['"]$/g, '');

function normalizeSupabaseUrl(raw) {
  if (!raw || raw.includes('your-project-ref')) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    // Supabase client expects the project root origin (never /rest/v1 or /auth/v1)
    return parsed.origin;
  } catch {
    return '';
  }
}

function isForbiddenSecretKey(key) {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  if (key.startsWith('eyJ') && key.split('.').length === 3) {
    try {
      const b64 = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(b64));
      return payload?.role === 'service_role';
    } catch {
      return false;
    }
  }
  return false;
}

const SUPABASE_URL = normalizeSupabaseUrl(RAW_URL);
const HAS_FORBIDDEN_SECRET = isForbiddenSecretKey(SUPABASE_ANON_KEY);

export function getSupabaseConfigError() {
  if (!RAW_URL || RAW_URL.includes('your-project-ref')) {
    return 'VITE_SUPABASE_URL is missing in .env.local.';
  }
  if (!SUPABASE_URL) {
    return 'VITE_SUPABASE_URL must be a valid HTTPS Supabase project URL.';
  }
  if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.includes('your-supabase')) {
    return 'VITE_SUPABASE_ANON_KEY is missing in .env.local.';
  }
  if (HAS_FORBIDDEN_SECRET) {
    return 'Refused to initialize Supabase client with a secret or service_role key. Use the public publishable/anon key instead.';
  }
  if (SUPABASE_ANON_KEY.length <= 16) {
    return 'VITE_SUPABASE_ANON_KEY appears malformed.';
  }
  return '';
}

export function isSupabaseConfigured() {
  return getSupabaseConfigError() === '';
}

export function getSupabaseConfigStatus() {
  let rawPathname = '';
  try { rawPathname = RAW_URL ? new URL(RAW_URL).pathname : ''; } catch {}
  return {
    configured: isSupabaseConfigured(),
    configError: getSupabaseConfigError(),
    hasUrl: Boolean(SUPABASE_URL),
    hadExtraUrlPath: Boolean(rawPathname && rawPathname !== '/'),
    hasPublishableKey: Boolean(SUPABASE_ANON_KEY && !HAS_FORBIDDEN_SECRET && SUPABASE_ANON_KEY.length > 16),
    usesForbiddenSecret: HAS_FORBIDDEN_SECRET,
    isNative: Capacitor.isNativePlatform(),
    androidRedirectUri: 'com.equalify.app://auth-callback',
  };
}

let _client = null;

export function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (!_client) {
    _client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: !Capacitor.isNativePlatform(),
        persistSession: true,
        autoRefreshToken: true,
        storageKey: 'equalify_supabase_auth',
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return _client;
}
