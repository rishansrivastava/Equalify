import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { getSupabaseClient, isSupabaseConfigured, getSupabaseConfigStatus, getSupabaseConfigError } from './supabase-client.js';

export const ANDROID_OAUTH_REDIRECT = 'com.equalify.app://auth-callback';

const authState = {
  initialized: false,
  loading: false,
  oauthPending: false,
  explicitLogout: false,
  hadSession: false,
  session: null,
  user: null,
  profile: null,
  error: '',
  sessionExpired: false,
  localBypass: false,
  listeners: new Set(),
};

function notifyAuthListeners() {
  const snap = getAuthSnapshot();
  authState.listeners.forEach(fn => {
    try { fn(snap); } catch {}
  });
}

export function subscribeAuth(fn) {
  authState.listeners.add(fn);
  return () => authState.listeners.delete(fn);
}

export function getAuthSnapshot() {
  return {
    configured: isSupabaseConfigured(),
    configError: getSupabaseConfigError(),
    initialized: authState.initialized,
    loading: authState.loading,
    oauthPending: authState.oauthPending,
    session: authState.session,
    user: authState.user,
    profile: authState.profile,
    error: authState.error,
    sessionExpired: authState.sessionExpired,
    localBypass: authState.localBypass,
  };
}

export function getWebOAuthRedirectUrl() {
  return window.location.origin + window.location.pathname;
}

function scrubOAuthUrlParams() {
  try {
    const url = new URL(window.location.href);
    const sensitiveParams = ['code', 'state', 'error', 'error_description', 'error_code'];
    let changed = false;
    sensitiveParams.forEach(k => {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        changed = true;
      }
    });
    if (changed) {
      window.history.replaceState({}, document.title, url.pathname + (url.search || '') + (url.hash || ''));
    }
  } catch {
    // Ignore history replace errors
  }
}

async function ensureUserProfileAndPrefs(supabase, user) {
  if (!supabase || !user) return null;
  const meta = user.user_metadata || {};
  const fallbackName = meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : 'Equalify User');
  const cleanHandle = '@' + String(user.email ? user.email.split('@')[0] : fallbackName)
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '') + '.equalify';

  const { data: existingProfile, error: readErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (readErr) {
    console.warn('Equalify Auth: unable to read profile');
  }

  let profile = existingProfile;
  if (!profile) {
    const { data: inserted, error: insertErr } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        email: user.email || null,
        full_name: fallbackName,
        handle: cleanHandle,
        avatar_url: meta.avatar_url || null,
      }, { onConflict: 'id' })
      .select('*')
      .single();

    if (!insertErr && inserted) profile = inserted;
  }

  await supabase
    .from('user_preferences')
    .upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true });

  authState.profile = profile || {
    id: user.id,
    email: user.email || '',
    full_name: fallbackName,
    handle: cleanHandle,
    upi_id: '',
    phone: '',
  };
  return authState.profile;
}

async function handleOAuthCallbackUrl(rawUrl) {
  if (!rawUrl || !rawUrl.startsWith(ANDROID_OAUTH_REDIRECT)) return false;
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  authState.loading = true;
  authState.error = '';
  notifyAuthListeners();

  try {
    const parsed = new URL(rawUrl);
    const errCode = parsed.searchParams.get('error');
    const errDesc = parsed.searchParams.get('error_description');
    const code = parsed.searchParams.get('code');

    // Never log raw URL, tokens, or PKCE authorization code
    if (errCode) {
      authState.error = errCode === 'access_denied'
        ? 'Google sign-in was cancelled.'
        : (errDesc || 'Google authentication could not be completed.');
      authState.oauthPending = false;
      authState.loading = false;
      notifyAuthListeners();
      return true;
    }

    if (!code) {
      authState.error = 'Missing authorization code from Google redirect.';
      authState.oauthPending = false;
      authState.loading = false;
      notifyAuthListeners();
      return true;
    }

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      authState.error = error.message || 'Unable to verify Google session.';
    } else if (data?.session) {
      authState.session = data.session;
      authState.user = data.session.user;
      authState.hadSession = true;
      authState.sessionExpired = false;
      await ensureUserProfileAndPrefs(supabase, data.session.user);
    }
  } catch {
    authState.error = 'Authentication callback failed. Please try again.';
  } finally {
    authState.oauthPending = false;
    authState.loading = false;
    try { await Browser.close(); } catch {}
    notifyAuthListeners();
  }
  return true;
}

function wireNativeDeepLinks() {
  if (!Capacitor.isNativePlatform()) return;

  App.addListener('appUrlOpen', ({ url }) => {
    handleOAuthCallbackUrl(url);
  });

  Browser.addListener('browserFinished', () => {
    if (!authState.oauthPending) return;
    setTimeout(() => {
      if (authState.oauthPending && !authState.session) {
        authState.oauthPending = false;
        authState.loading = false;
        authState.error = 'Google sign-in was closed before completion.';
        notifyAuthListeners();
      }
    }, 500);
  });
}

export async function signInWithGoogle() {
  authState.error = '';
  authState.sessionExpired = false;

  if (!isSupabaseConfigured()) {
    const cfg = getSupabaseConfigStatus();
    authState.error = cfg.configError || 'Supabase credentials are missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.';
    notifyAuthListeners();
    return { ok: false, reason: 'unconfigured', cfg };
  }

  const supabase = getSupabaseClient();
  authState.loading = true;
  authState.oauthPending = true;
  notifyAuthListeners();

  try {
    const isNative = Capacitor.isNativePlatform();
    const redirectTo = isNative ? ANDROID_OAUTH_REDIRECT : getWebOAuthRedirectUrl();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: isNative,
        queryParams: {
          prompt: 'select_account',
          access_type: 'offline',
        },
      },
    });

    if (error) {
      authState.error = error.message || 'Unable to start Google sign-in.';
      authState.loading = false;
      authState.oauthPending = false;
      notifyAuthListeners();
      return { ok: false, error };
    }

    if (isNative && data?.url) {
      await Browser.open({ url: data.url, windowName: '_self' });
    }
    return { ok: true };
  } catch (err) {
    authState.error = err?.message || 'Google sign-in failed to initialize.';
    authState.loading = false;
    authState.oauthPending = false;
    notifyAuthListeners();
    return { ok: false, error: err };
  }
}

export async function signOutAccount() {
  const supabase = getSupabaseClient();
  authState.explicitLogout = true;
  authState.loading = true;
  notifyAuthListeners();
  try {
    if (supabase) {
      await supabase.auth.signOut();
    }
  } finally {
    authState.session = null;
    authState.user = null;
    authState.profile = null;
    authState.hadSession = false;
    authState.sessionExpired = false;
    authState.localBypass = false;
    authState.loading = false;
    notifyAuthListeners();
  }
}

export function enterOfflineLocalBypass() {
  authState.localBypass = true;
  authState.error = '';
  notifyAuthListeners();
}

export async function initAuth() {
  if (authState.initialized) return getAuthSnapshot();
  authState.initialized = true;

  if (!Capacitor.isNativePlatform()) {
    try {
      const url = new URL(window.location.href);
      const errParam = url.searchParams.get('error');
      const errDesc = url.searchParams.get('error_description');
      if (errParam) {
        authState.error = errParam === 'access_denied'
          ? 'Google sign-in was cancelled.'
          : (errDesc || 'Google authentication failed.');
      }
    } catch {}
  }

  if (!isSupabaseConfigured()) {
    authState.loading = false;
    notifyAuthListeners();
    return getAuthSnapshot();
  }

  wireNativeDeepLinks();
  const supabase = getSupabaseClient();
  authState.loading = true;
  notifyAuthListeners();

  try {
    // Handle cold-start deep link on Android if opened via OAuth callback
    if (Capacitor.isNativePlatform()) {
      const launchUrl = await App.getLaunchUrl();
      if (launchUrl?.url && launchUrl.url.startsWith(ANDROID_OAUTH_REDIRECT)) {
        await handleOAuthCallbackUrl(launchUrl.url);
      }
    }

    // Register auth state listener BEFORE getSession() so no PKCE event is missed.
    // Defer DB/REST calls outside onAuthStateChange via setTimeout(0) to avoid supabase-js v2 auth lock deadlock.
    supabase.auth.onAuthStateChange((event, session) => {
      if (!Capacitor.isNativePlatform()) scrubOAuthUrlParams();

      if (session) {
        authState.session = session;
        authState.user = session.user;
        authState.hadSession = true;
        authState.sessionExpired = false;
        authState.error = '';
      } else {
        const wasSignedIn = authState.hadSession && !authState.explicitLogout;
        authState.session = null;
        authState.user = null;
        authState.profile = null;
        authState.hadSession = false;
        if (wasSignedIn && event === 'SIGNED_OUT') {
          authState.sessionExpired = true;
          authState.error = 'Your session expired. Sign in with Google to resume cloud sync.';
        }
        authState.explicitLogout = false;
      }

      authState.loading = false;
      setTimeout(async () => {
        if (session?.user) {
          await ensureUserProfileAndPrefs(supabase, session.user);
        }
        notifyAuthListeners();
      }, 0);
    });

    const { data, error } = await supabase.auth.getSession();
    if (!Capacitor.isNativePlatform()) scrubOAuthUrlParams();

    if (error) {
      authState.error = 'Could not restore session. Please sign in again.';
    } else if (data?.session) {
      authState.session = data.session;
      authState.user = data.session.user;
      authState.hadSession = true;
      await ensureUserProfileAndPrefs(supabase, data.session.user);
    }
  } finally {
    authState.loading = false;
    notifyAuthListeners();
  }

  return getAuthSnapshot();
}
