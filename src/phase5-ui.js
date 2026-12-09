// Equalify Phase 5 UI Integration: Google Sign-In Screen, Migration Modal, Sync Badges & Logout
import {
  initAuth,
  subscribeAuth,
  getAuthSnapshot,
  signInWithGoogle,
  signOutAccount,
  enterOfflineLocalBypass,
} from './auth.js';
import {
  subscribeSync,
  getSyncSnapshot,
  getSyncDiagnostics,
  detectMigratableLocalData,
  runLocalToCloudMigration,
  pullCloudAndReconcile,
  flushSyncQueueSafe as flushSyncQueue,
  enqueueCloudOp,
  startRealtimeSync,
  stopRealtimeSync,
} from './cloud-sync.js';

let _migrationDismissedForUser = null;

function esc(str) {
  return window._EQ ? window._EQ.escHtml(str) : String(str ?? '');
}

// ---------------------------------------------------------------------------
// Header Sync & Offline Status Pill
// ---------------------------------------------------------------------------
function renderHeaderSyncPill() {
  const pill = document.getElementById('sync-status-pill');
  if (!pill) return;
  const auth = getAuthSnapshot();
  const sync = getSyncSnapshot();

  if (!sync.online) {
    pill.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert/10 text-alert text-[10px] font-bold cursor-pointer active:scale-95';
    pill.innerHTML = `<span class="material-symbols-outlined text-[12px]">cloud_off</span><span>Offline${sync.pendingCount ? ` · ${sync.pendingCount}` : ''}</span>`;
    return;
  }

  if (!auth.configured) {
    pill.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-low text-muted text-[10px] font-bold cursor-pointer active:scale-95';
    pill.innerHTML = `<span class="material-symbols-outlined text-[12px]">devices</span><span>Local</span>`;
    return;
  }

  if (!auth.session) {
    pill.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-navy/10 text-navy text-[10px] font-bold cursor-pointer active:scale-95';
    pill.innerHTML = `<span class="material-symbols-outlined text-[12px]">login</span><span>Sign In</span>`;
    return;
  }

  if (sync.status === 'syncing') {
    pill.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal/15 text-teal text-[10px] font-bold cursor-pointer';
    pill.innerHTML = `<span class="material-symbols-outlined text-[12px] animate-spin">sync</span><span>Syncing</span>`;
  } else if (sync.status === 'queued') {
    pill.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold cursor-pointer active:scale-95';
    pill.innerHTML = `<span class="material-symbols-outlined text-[12px]">cloud_upload</span><span>${sync.pendingCount} Queued</span>`;
  } else if (sync.status === 'error') {
    pill.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert/15 text-alert text-[10px] font-bold cursor-pointer active:scale-95';
    pill.innerHTML = `<span class="material-symbols-outlined text-[12px]">sync_problem</span><span>Retry Sync</span>`;
  } else {
    pill.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-positive/15 text-positive text-[10px] font-bold cursor-pointer active:scale-95';
    pill.innerHTML = `<span class="material-symbols-outlined text-[12px]">cloud_done</span><span>Synced</span>`;
  }
}

// ---------------------------------------------------------------------------
// Google Sign-In Screen (#auth-screen)
// ---------------------------------------------------------------------------
function renderAuthScreen() {
  const screen = document.getElementById('auth-screen');
  if (!screen) return;
  const auth = getAuthSnapshot();

  const shouldProtectLock = auth.configured && !auth.session && !auth.localBypass;
  if (!shouldProtectLock && !screen.dataset.manualOpen) {
    screen.classList.add('hidden');
    screen.classList.remove('flex');
    return;
  }

  const googleBtnDisabled = auth.loading ? 'disabled' : '';
  const statusBanner = auth.sessionExpired
    ? `<div class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2">
         <span class="material-symbols-outlined text-[18px] shrink-0 text-amber-600">schedule</span>
         <span>${esc(auth.error || 'Session expired. Please sign in with Google again.')}</span>
       </div>`
    : auth.error
      ? `<div class="p-3 rounded-2xl bg-alert/10 border border-alert/25 text-alert text-xs font-semibold flex items-start gap-2">
           <span class="material-symbols-outlined text-[18px] shrink-0">error</span>
           <span>${esc(auth.error)}</span>
         </div>`
      : '';

  const unconfiguredNotice = !auth.configured
    ? `<div class="p-3.5 rounded-2xl bg-surface-low border border-black/[0.06] text-left flex flex-col gap-1.5">
         <div class="flex items-center gap-1.5 text-navy text-xs font-extrabold">
           <span class="material-symbols-outlined text-[16px] text-teal">info</span>
           <span>Supabase Setup Required</span>
         </div>
         <p class="text-[11px] text-muted leading-relaxed">${esc(auth.configError || 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local')} Restart Vite after editing <code>.env.local</code>.</p>
       </div>`
    : '';

  screen.innerHTML = `
    <div class="w-full max-w-md mx-auto flex-1 flex flex-col justify-between p-6 pt-safe pb-8">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-navy flex items-center justify-center shadow-sm">
            <svg class="w-4 h-4" viewBox="0 0 16 16" fill="none"><rect x="2" y="4.5" width="12" height="2.5" rx="1.25" fill="#20B89A"/><rect x="2" y="9" width="12" height="2.5" rx="1.25" fill="#fff"/></svg>
          </div>
          <span class="text-xl font-extrabold tracking-tight text-navy">Equalify</span>
        </div>
        ${screen.dataset.manualOpen ? `
          <button type="button" onclick="closeAuthScreen()" class="w-9 h-9 rounded-full bg-surface-low flex items-center justify-center text-navy">
            <span class="material-symbols-outlined text-[19px]">close</span>
          </button>` : ''}
      </div>

      <div class="my-auto flex flex-col gap-5">
        <div class="rounded-3xl bg-navy text-white p-6 shadow-card flex flex-col gap-3">
          <span class="inline-flex self-start items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal/20 text-teal text-[11px] font-bold">
            <span class="material-symbols-outlined text-[14px]">verified_user</span>
            PKCE Secured · Cloud Sync
          </span>
          <h1 class="text-2xl font-extrabold leading-tight tracking-tight">Split expenses cleanly across devices</h1>
          <p class="text-xs text-white/75 leading-relaxed">Sign in with Google to synchronize groups, exact integer splits, multi-currency totals, and settlements across web and Android.</p>
        </div>

        ${statusBanner}
        ${unconfiguredNotice}

        <div class="flex flex-col gap-2.5">
          <button id="google-signin-btn" type="button" ${googleBtnDisabled} onclick="triggerGoogleSignIn()"
            class="w-full py-3.5 px-4 rounded-2xl bg-card border border-black/10 shadow-card-sm flex items-center justify-center gap-3 text-sm font-extrabold text-navy active:scale-[0.98] transition-transform disabled:opacity-60">
            ${auth.loading
              ? `<span class="material-symbols-outlined text-[20px] text-teal animate-spin">progress_activity</span><span>Connecting to Google...</span>`
              : `<svg class="w-5 h-5" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/><path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.08.72-2.46 1.15-4.23 1.15-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.03 21.15 7.21 24 12 24Z"/><path fill="#FBBC05" d="M5.02 14c-.25-.72-.39-1.49-.39-2.29s.14-1.57.39-2.29V6.28H1.01C.37 7.56 0 8.99 0 11.71s.37 4.15 1.01 5.43L5.02 14Z"/><path fill="#EA4335" d="M12 4.58c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.09 15.29 0 12 0 7.21 0 3.03 2.85 1.01 6.86l4.01 3.14C6 6.77 8.75 4.58 12 4.58Z"/></svg>
                 <span>Continue with Google</span>`}
          </button>

          ${(!auth.configured || (typeof navigator !== 'undefined' && navigator.onLine === false)) ? `
            <button type="button" onclick="continueOfflineLocal()"
              class="w-full py-3 rounded-2xl bg-surface-low text-xs font-bold text-navy active:scale-95">
              Continue in Local Device Mode
            </button>` : ''}
        </div>
      </div>

      <p class="text-center text-[11px] text-muted">Row Level Security enabled · Your financial records stay private to your circles</p>
    </div>`;

  screen.classList.remove('hidden');
  screen.classList.add('flex');
}

function openAuthScreen() {
  const screen = document.getElementById('auth-screen');
  if (!screen) return;
  screen.dataset.manualOpen = '1';
  renderAuthScreen();
}

function closeAuthScreen() {
  const screen = document.getElementById('auth-screen');
  if (!screen) return;
  delete screen.dataset.manualOpen;
  screen.classList.add('hidden');
  screen.classList.remove('flex');
}

function continueOfflineLocal() {
  enterOfflineLocalBypass();
  closeAuthScreen();
}

async function triggerGoogleSignIn() {
  const res = await signInWithGoogle();
  if (!res.ok && res.reason === 'unconfigured') {
    renderAuthScreen();
  }
}

function triggerLogoutConfirm() {
  if (typeof window.openConfirmDialog === 'function') {
    window.openConfirmDialog({
      title: 'Sign Out of Equalify?',
      message: 'Your synced cloud ledger stays safe, and any local device data under equalify_app_state remains preserved.',
      confirmLabel: 'Sign Out',
      dangerous: true,
      onConfirm: async () => {
        stopRealtimeSync();
        await signOutAccount();
        window.closeProfileSettings?.();
        window.showToast('Signed out');
      },
    });
  }
}

async function triggerManualSync() {
  if (!getAuthSnapshot().session) {
    openAuthScreen();
    return;
  }
  await flushSyncQueue();
  await pullCloudAndReconcile();
  const snap = getSyncSnapshot();
  if (snap.status === 'error' && snap.lastError) {
    window.showToast(`Sync failed: ${snap.lastError}`);
  } else {
    window.showToast('Cloud ledger synchronized');
  }
}

// ---------------------------------------------------------------------------
// First-Login Local Data Migration Prompt (#migration-modal)
// ---------------------------------------------------------------------------
function maybePromptMigration(userId) {
  if (!userId || _migrationDismissedForUser === userId) return;
  const detected = detectMigratableLocalData(userId);
  if (!detected.hasData) return;

  const modal = document.getElementById('migration-modal');
  if (!modal) return;
  const c = detected.counts;
  const curSummary = Object.entries(detected.totalsByCurrency || {})
    .map(([code, amt]) => `${code} ${(amt / 100).toFixed(2)}`)
    .join(' · ');

  modal.innerHTML = `
    <div class="w-full max-w-sm bg-card rounded-3xl shadow-2xl p-5 flex flex-col gap-4 border border-black/[0.06]" onclick="event.stopPropagation()">
      <div class="flex items-start gap-3">
        <div class="w-11 h-11 rounded-2xl bg-teal/15 text-teal flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[24px]">cloud_upload</span>
        </div>
        <div>
          <h3 class="text-base font-extrabold text-navy">Import Existing Device Ledger?</h3>
          <p class="text-xs text-muted mt-1 leading-relaxed">We found user-created records in this device's <code>equalify_app_state</code> (sample demo items are excluded automatically).</p>
        </div>
      </div>

      <div class="p-3.5 rounded-2xl bg-surface-low flex flex-col gap-1.5 text-xs">
        <div class="flex justify-between"><span class="text-muted">Added Friends</span><strong class="text-navy">${c.friends}</strong></div>
        <div class="flex justify-between"><span class="text-muted">Created Groups</span><strong class="text-navy">${c.groups}</strong></div>
        <div class="flex justify-between"><span class="text-muted">Recorded Expenses</span><strong class="text-navy">${c.expenses}</strong></div>
        <div class="flex justify-between"><span class="text-muted">Settlements</span><strong class="text-navy">${c.settlements}</strong></div>
        ${curSummary ? `<div class="pt-1.5 mt-1 border-t border-black/[0.06] text-[11px] font-bold text-teal">Totals: ${esc(curSummary)}</div>` : ''}
      </div>

      <div id="mig-status-msg" class="hidden text-xs font-semibold text-teal text-center"></div>

      <div class="flex flex-col gap-2">
        <button id="mig-import-btn" type="button" onclick="handleMigrationChoice('import')"
          class="w-full py-3 rounded-2xl bg-navy text-white text-xs font-extrabold active:scale-95 transition-transform">
          Import Local Data to Cloud
        </button>
        <button id="mig-skip-btn" type="button" onclick="handleMigrationChoice('skip')"
          class="w-full py-2.5 rounded-2xl bg-surface-low text-navy text-xs font-bold active:scale-95">
          Keep Cloud Data Only (Don't Import)
        </button>
      </div>
    </div>`;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

async function handleMigrationChoice(mode) {
  const msgEl = document.getElementById('mig-status-msg');
  const impBtn = document.getElementById('mig-import-btn');
  const skipBtn = document.getElementById('mig-skip-btn');
  if (impBtn) impBtn.disabled = true;
  if (skipBtn) skipBtn.disabled = true;
  if (msgEl) {
    msgEl.textContent = mode === 'import' ? 'Migrating & verifying balances...' : 'Completing setup...';
    msgEl.classList.remove('hidden');
  }

  const res = await runLocalToCloudMigration(mode);
  const auth = getAuthSnapshot();
  if (res.ok) {
    _migrationDismissedForUser = auth.user?.id || null;
    const modal = document.getElementById('migration-modal');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
    window.showToast(mode === 'import' ? 'Local ledger migrated & verified!' : 'Cloud ledger ready');
  } else {
    if (msgEl) {
      msgEl.className = 'text-xs font-semibold text-alert text-center';
      msgEl.textContent = res.error || 'Migration failed';
    }
    if (impBtn) impBtn.disabled = false;
    if (skipBtn) skipBtn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Profile & Settings Cloud Sync Card Renderer (injected into phase3.js Settings)
// ---------------------------------------------------------------------------
window.renderProfileCloudCardHTML = function renderProfileCloudCardHTML() {
  const auth = getAuthSnapshot();
  const sync = getSyncSnapshot();

  if (!auth.configured) {
    return `
      <section class="flex flex-col gap-2">
        <h3 class="text-[11px] font-bold uppercase tracking-wider text-muted px-1">Cloud Sync &amp; Account</h3>
        <div class="rounded-2xl bg-card p-4 shadow-card-sm border border-black/[0.04] flex flex-col gap-2.5">
          <div class="flex items-center justify-between">
            <span class="text-sm font-bold text-navy">Supabase Cloud Sync</span>
            <span class="px-2 py-0.5 rounded-full bg-surface-low text-muted text-[10px] font-bold">Not Configured</span>
          </div>
          <p class="text-[11px] text-muted leading-relaxed">Configure <code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env.local</code> to enable Google OAuth and cross-device sync.</p>
          <button type="button" onclick="openAuthScreen()" class="py-2.5 rounded-xl bg-navy text-white text-xs font-extrabold active:scale-95">Open Sign-In Setup</button>
        </div>
      </section>`;
  }

  if (!auth.session) {
    return `
      <section class="flex flex-col gap-2">
        <h3 class="text-[11px] font-bold uppercase tracking-wider text-muted px-1">Cloud Sync &amp; Account</h3>
        <div class="rounded-2xl bg-card p-4 shadow-card-sm border border-black/[0.04] flex flex-col gap-2.5">
          <span class="text-sm font-bold text-navy">Sign in with Google to Sync</span>
          <button type="button" onclick="openAuthScreen()" class="py-2.5 rounded-xl bg-navy text-white text-xs font-extrabold active:scale-95">Continue with Google</button>
        </div>
      </section>`;
  }

  return `
    <section class="flex flex-col gap-2">
      <h3 class="text-[11px] font-bold uppercase tracking-wider text-muted px-1">Cloud Sync &amp; Google Account</h3>
      <div class="rounded-2xl bg-card p-4 shadow-card-sm border border-black/[0.04] flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-xs font-extrabold text-navy truncate block">${esc(auth.user?.email || 'Signed in')}</span>
            <span class="text-[11px] text-muted block">Status: ${esc(sync.status)}${sync.pendingCount ? ` (${sync.pendingCount} pending)` : ''}</span>
          </div>
          <button type="button" onclick="triggerManualSync()" class="px-3 py-1.5 rounded-full bg-teal/15 text-teal text-xs font-bold shrink-0 active:scale-95">Sync Now</button>
        </div>
        ${sync.lastError ? `<p class="text-[11px] text-alert bg-alert/10 px-2.5 py-1.5 rounded-xl font-semibold">${esc(sync.lastError)}</p>` : ''}
        ${sync.conflictNotice ? `<p class="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-xl">${esc(sync.conflictNotice)}</p>` : ''}
        <button type="button" id="prof-logout-btn" onclick="triggerLogoutConfirm()"
          class="w-full py-2.5 rounded-xl bg-navy text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95">
          <span class="material-symbols-outlined text-[16px]">logout</span>Sign Out
        </button>
      </div>
    </section>`;
};

// ---------------------------------------------------------------------------
// Wire Bridges & Initialize Auth + Sync Subscriptions
// ---------------------------------------------------------------------------
window._EQ_enqueueCloud = (opType, entityKey, payload) => enqueueCloudOp(opType, entityKey, payload);
window._EQ_AUTH = { getAuthSnapshot, openAuthScreen, triggerGoogleSignIn, triggerLogoutConfirm };
window._EQ_SYNC = { getSyncSnapshot, getSyncDiagnostics, detectMigratableLocalData, flushSyncQueue, pullCloudAndReconcile };

Object.assign(window, {
  openAuthScreen,
  closeAuthScreen,
  continueOfflineLocal,
  triggerGoogleSignIn,
  triggerLogoutConfirm,
  triggerManualSync,
  handleMigrationChoice,
  renderHeaderSyncPill,
});

async function bootstrapPhase5() {
  let activeCloudUserId = null;

  subscribeAuth(async (auth) => {
    renderHeaderSyncPill();
    renderAuthScreen();

    if (auth.session && auth.user?.id !== activeCloudUserId) {
      activeCloudUserId = auth.user.id;
      await flushSyncQueue();
      await pullCloudAndReconcile();
      startRealtimeSync();
      maybePromptMigration(auth.user.id);
    } else if (!auth.session && activeCloudUserId) {
      activeCloudUserId = null;
      stopRealtimeSync();
    }

    const profOverlay = document.getElementById('profile-overlay');
    if (profOverlay && !profOverlay.classList.contains('hidden')) {
      window.openProfileSettings?.();
    }
  });

  let lastShownSyncErr = '';
  subscribeSync((sync) => {
    renderHeaderSyncPill();
    if (sync.conflictNotice) {
      window.showToast(sync.conflictNotice);
    }
    if (sync.status === 'error' && sync.lastError && sync.lastError !== lastShownSyncErr) {
      lastShownSyncErr = sync.lastError;
      window.showToast(`Cloud sync error: ${sync.lastError}`);
    } else if (sync.status === 'synced') {
      lastShownSyncErr = '';
    }
  });

  await initAuth();
  renderHeaderSyncPill();
  renderAuthScreen();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapPhase5);
} else {
  bootstrapPhase5();
}
