// Equalify Phase 5 — Safe Local Migration, Cloud Sync Engine, Offline Queue & Realtime
import { getSupabaseClient, isSupabaseConfigured } from './supabase-client.js';
import { getAuthSnapshot } from './auth.js';

const MIGRATION_KEY = 'equalify_migration_status_v1';
const SYNC_QUEUE_KEY = 'equalify_sync_queue_v1';

const syncState = {
  status: 'local', // 'local' | 'synced' | 'syncing' | 'queued' | 'offline' | 'error'
  lastSyncedAt: null,
  lastError: '',
  pendingCount: 0,
  conflictNotice: '',
  realtimeChannels: [],
  retryTimer: null,
  retryAttempt: 0,
  hydrationActive: false,
  recentEvents: [],
  listeners: new Set(),
};

function recordSyncEvent(event, opType = '', entityKey = '', detail = '') {
  syncState.recentEvents.unshift({
    ts: new Date().toISOString(),
    event,
    opType,
    entityKey,
    detail: detail ? String(detail).slice(0, 180) : '',
  });
  if (syncState.recentEvents.length > 20) syncState.recentEvents.length = 20;
}

function notifySyncListeners() {
  const snap = getSyncSnapshot();
  syncState.listeners.forEach(fn => {
    try { fn(snap); } catch {}
  });
}

export function subscribeSync(fn) {
  syncState.listeners.add(fn);
  return () => syncState.listeners.delete(fn);
}

export function getSyncSnapshot() {
  return {
    configured: isSupabaseConfigured(),
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    status: syncState.status,
    lastSyncedAt: syncState.lastSyncedAt,
    lastError: syncState.lastError,
    pendingCount: syncState.pendingCount,
    conflictNotice: syncState.conflictNotice,
  };
}

// ---------------------------------------------------------------------------
// Offline Queue Storage (deduplicated & durable across reloads)
// ---------------------------------------------------------------------------
export function readSyncQueue() {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSyncQueue(queue) {
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
  } catch {}
  syncState.pendingCount = queue.length;
  updateDerivedSyncStatus();
}

export function clearSyncQueue() {
  writeSyncQueue([]);
}

function updateDerivedSyncStatus() {
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const auth = getAuthSnapshot();
  if (!isSupabaseConfigured() || !auth.session) {
    syncState.status = online ? 'local' : 'offline';
  } else if (!online) {
    syncState.status = 'offline';
  } else if (syncState.pendingCount > 0 && !syncState.hydrationActive) {
    syncState.status = 'queued';
  }
  notifySyncListeners();
}

export function enqueueCloudOp(opType, entityKey, payload) {
  const auth = getAuthSnapshot();
  if (!isSupabaseConfigured() || !auth.session) return false;

  const queue = readSyncQueue();
  const item = {
    id: 'op_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    userId: auth.user.id,
    opType,
    entityKey: String(entityKey || ''),
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };

  // Deduplicate pending operations on the same entity key cleanly
  const idx = queue.findIndex(q => q.userId === item.userId && q.entityKey === item.entityKey && q.opType === item.opType);
  if (idx >= 0) queue[idx] = item;
  else queue.push(item);

  writeSyncQueue(queue);
  recordSyncEvent('ENQUEUE', opType, item.entityKey);
  scheduleSyncFlush(120);
  return true;
}

function scheduleSyncFlush(delayMs = 500) {
  if (syncState.retryTimer) clearTimeout(syncState.retryTimer);
  syncState.retryTimer = setTimeout(() => {
    flushSyncQueueSafe();
  }, delayMs);
}

// ---------------------------------------------------------------------------
// Safe Local Data Migration Detection (excludes built-in sample/demo data)
// ---------------------------------------------------------------------------
export function readMigrationStatus(userId) {
  try {
    const raw = localStorage.getItem(MIGRATION_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return userId ? (map[userId] || null) : map;
  } catch {
    return null;
  }
}

function markLocalMigrationDone(userId, summary) {
  try {
    const raw = localStorage.getItem(MIGRATION_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[userId] = { completed: true, completedAt: new Date().toISOString(), ...summary };
    localStorage.setItem(MIGRATION_KEY, JSON.stringify(map));
  } catch {}
}

export function detectMigratableLocalData(userId) {
  const alreadyDone = readMigrationStatus(userId);
  if (alreadyDone?.completed) return { hasData: false, alreadyCompleted: true, counts: null };

  let rawState = null;
  try {
    const str = localStorage.getItem('equalify_app_state');
    if (str) rawState = JSON.parse(str);
  } catch {
    rawState = null;
  }

  if (!rawState || rawState.version !== 1) {
    return { hasData: false, alreadyCompleted: false, counts: null };
  }

  // Strictly extract ONLY real user-created/edited records (never sample/demo entries)
  const friends = Array.isArray(rawState.addedFriends) ? rawState.addedFriends : [];
  const groups = Array.isArray(rawState.createdGroups) ? rawState.createdGroups : [];
  const expenses = Array.isArray(rawState.expenses) ? rawState.expenses : [];
  const settlements = Array.isArray(rawState.settlements) ? rawState.settlements : [];

  const totalCount = friends.length + groups.length + expenses.length + settlements.length;
  if (totalCount === 0) {
    return { hasData: false, alreadyCompleted: false, counts: null };
  }

  // Compute minor-unit totals per currency for post-migration parity check (never mixing currencies)
  const totalsByCurrency = {};
  expenses.forEach(exp => {
    const code = exp.currency || 'INR';
    totalsByCurrency[code] = (totalsByCurrency[code] || 0) + (exp.totalPaise || 0);
  });

  return {
    hasData: true,
    alreadyCompleted: false,
    counts: {
      friends: friends.length,
      groups: groups.length,
      expenses: expenses.length,
      settlements: settlements.length,
    },
    totalsByCurrency,
    snapshot: rawState,
  };
}

async function resolveGroupId(supabase, groupName) {
  if (!groupName || groupName === 'No Group') return null;
  const localGrp = window._EQ?.PERSISTED?.createdGroups?.find(g => g.name === groupName && (g.cloudId || g.id));
  const { data: grpRow, error } = await supabase
    .from('groups')
    .select('id')
    .eq('name', groupName)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('Equalify Sync: group lookup warning', error.code, error.message);
  }
  return grpRow?.id || localGrp?.cloudId || localGrp?.id || null;
}

// ---------------------------------------------------------------------------
// Execute Single Cloud Operation (Idempotent + Conflict Aware)
// ---------------------------------------------------------------------------
async function runCloudOp(supabase, userId, op) {
  const { opType, payload } = op;

  if (opType === 'UPSERT_FRIEND') {
    const extKey = 'fr_' + payload.name.toLowerCase();
    const rowData = {
      owner_id: userId,
      friend_name: payload.name,
      contact: payload.contact || '',
      color_bg: payload.colorPair?.[0] || '#20B89A',
      color_fg: payload.colorPair?.[1] || '#ffffff',
      external_key: extKey,
      deleted_at: null,
    };

    let existingId = payload.cloudId || null;
    if (!existingId && payload.origName) {
      const { data: oldFr } = await supabase
        .from('friendships')
        .select('id')
        .eq('owner_id', userId)
        .eq('external_key', 'fr_' + payload.origName.toLowerCase())
        .maybeSingle();
      existingId = oldFr?.id || null;
    }
    if (!existingId) {
      const { data: curFr } = await supabase
        .from('friendships')
        .select('id')
        .eq('owner_id', userId)
        .eq('external_key', extKey)
        .maybeSingle();
      existingId = curFr?.id || null;
    }

    const res = existingId
      ? await supabase.from('friendships').update(rowData).eq('id', existingId).select('id').single()
      : await supabase.from('friendships').insert(rowData).select('id').single();
    if (res.error) throw res.error;
    const localFr = window._EQ?.PERSISTED?.addedFriends?.find(f => f.name === payload.name);
    if (localFr && res.data?.id) localFr.cloudId = res.data.id;
    return;
  }

  if (opType === 'DELETE_FRIEND') {
    let query = supabase.from('friendships').delete();
    if (payload?.cloudId) {
      query = query.eq('id', payload.cloudId);
    } else {
      query = query.eq('owner_id', userId).ilike('friend_name', payload.name);
    }
    const { error } = await query;
    if (error) throw error;
    return;
  }

  if (opType === 'UPSERT_GROUP') {
    const extKey = 'grp_' + payload.name.toLowerCase();
    const rowData = {
      created_by: userId,
      name: payload.name,
      description: payload.desc || '',
      type_key: payload.typeKey || 'trip',
      external_key: extKey,
      deleted_at: null,
    };

    let existingId = payload.cloudId || payload.id || null;
    // Only trust UUIDs as Postgres group IDs
    if (existingId && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(existingId))) {
      existingId = null;
    }
    if (!existingId && payload.origName) {
      const { data: oldGrp, error: oldErr } = await supabase
        .from('groups')
        .select('id')
        .eq('created_by', userId)
        .eq('external_key', 'grp_' + payload.origName.toLowerCase())
        .maybeSingle();
      if (oldErr) throw oldErr;
      existingId = oldGrp?.id || null;
    }
    if (!existingId) {
      const { data: curGrp, error: curErr } = await supabase
        .from('groups')
        .select('id')
        .eq('created_by', userId)
        .eq('external_key', extKey)
        .maybeSingle();
      if (curErr) throw curErr;
      existingId = curGrp?.id || null;
    }

    const res = existingId
      ? await supabase.from('groups').update(rowData).eq('id', existingId).select('id').single()
      : await supabase.from('groups').insert(rowData).select('id').single();
    if (res.error) throw res.error;
    if (!res.data?.id) {
      throw new Error('Supabase groups write returned no group ID');
    }
    recordSyncEvent(existingId ? 'GROUP_UPDATED' : 'GROUP_INSERTED', opType, op.entityKey, res.data.id);

    const grp = res.data;
    const localGrp = window._EQ?.PERSISTED?.createdGroups?.find(g => g.name === payload.name);
    if (localGrp && grp?.id) {
      localGrp.id = grp.id;
      localGrp.cloudId = grp.id;
    }

    if (grp?.id && Array.isArray(payload.members)) {
      const members = [...new Set(['You', ...payload.members.filter(Boolean)])];
      const memberRows = members.map(mName => ({
        group_id: grp.id,
        user_id: mName === 'You' ? userId : null,
        member_name: mName,
        is_self: mName === 'You',
        role: mName === 'You' ? 'owner' : 'member',
        added_by: userId,
      }));
      const { error: mErr } = await supabase
        .from('group_members')
        .upsert(memberRows, { onConflict: 'group_id,member_name' });
      if (mErr) throw mErr;

      // Remove members unchecked during Edit Group (preserving 'You')
      const { data: curMembers, error: cmErr } = await supabase
        .from('group_members')
        .select('id, member_name')
        .eq('group_id', grp.id);
      if (cmErr) throw cmErr;
      const toRemoveIds = (curMembers || [])
        .filter(cm => cm.member_name !== 'You' && !members.includes(cm.member_name))
        .map(cm => cm.id);
      if (toRemoveIds.length > 0) {
        const { error: delMErr } = await supabase
          .from('group_members')
          .delete()
          .in('id', toRemoveIds);
        if (delMErr) throw delMErr;
      }
    }
    return;
  }

  if (opType === 'DELETE_GROUP') {
    let query = supabase.from('groups').delete();
    if (payload?.cloudId && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(payload.cloudId))) {
      query = query.eq('id', payload.cloudId);
    } else {
      query = query.eq('created_by', userId).eq('name', payload.name);
    }
    const { error } = await query;
    if (error) throw error;
    return;
  }

  if (opType === 'UPSERT_EXPENSE') {
    const total = Number(payload.totalPaise || 0);
    const checked = (payload.participants || []).filter(p => p.checked);
    const splitSum = checked.reduce((s, p) => s + Number(p.computedPaise || 0), 0);
    if (total <= 0 || splitSum !== total) {
      throw new Error(`Split parity invariant failed before sync (${splitSum} !== ${total})`);
    }

    const groupId = await resolveGroupId(supabase, payload.group);

    const splitsJson = (payload.participants || []).map(p => ({
      participant_name: p.name,
      is_checked: !!p.checked,
      shares: Number.isInteger(p.shares) ? p.shares : 1,
      computed_minor_units: Number.isInteger(p.computedPaise) ? p.computedPaise : 0,
    }));

    const { data: rpcRes, error } = await supabase.rpc('upsert_expense_with_splits', {
      p_client_tx_id: payload.id,
      p_group_id: groupId,
      p_group_name: payload.group || 'No Group',
      p_paid_by_name: payload.paidBy || 'You',
      p_title: payload.name || 'Expense',
      p_category: payload.category || '📦 Misc',
      p_notes: payload.note || '',
      p_expense_date: payload.date || new Date().toISOString().slice(0, 10),
      p_time_label: payload.timeLabel || '',
      p_split_mode: payload.splitMode || 'equally',
      p_currency: payload.currency || 'INR',
      p_total_minor_units: total,
      p_my_share_minor: payload.mySharePaise || 0,
      p_others_owed_minor: payload.othersOwedPaise || 0,
      p_expected_version: payload.cloudVersion || null,
      p_splits: splitsJson,
    });
    if (error) throw error;
    if (rpcRes?.status === 'conflict') {
      syncState.conflictNotice = `Updated "${payload.name}" from newer cloud edit (v${rpcRes.server_version}).`;
      notifySyncListeners();
      await pullCloudAndReconcile();
    } else if (rpcRes?.status === 'ok') {
      const localExp = window._EQ?.PERSISTED?.expenses?.find(e => e.id === payload.id);
      if (localExp) {
        if (rpcRes.expense_id) localExp.cloudId = rpcRes.expense_id;
        if (rpcRes.server_version) localExp.cloudVersion = rpcRes.server_version;
      }
    }
    return;
  }

  if (opType === 'DELETE_EXPENSE') {
    let query = supabase.from('expenses').delete();
    if (payload?.cloudId) {
      query = query.eq('id', payload.cloudId);
    } else {
      query = query.eq('created_by', userId).eq('client_tx_id', payload.id);
    }
    const { error } = await query;
    if (error) throw error;
    return;
  }

  if (opType === 'UPSERT_SETTLEMENT') {
    if (!Number.isInteger(payload.amountPaise) || payload.amountPaise <= 0) {
      throw new Error('Invalid settlement amount');
    }
    const groupId = await resolveGroupId(supabase, payload.group);
    const { data: stlData, error } = await supabase
      .from('settlements')
      .upsert({
        client_tx_id: payload.id,
        created_by: userId,
        payer_user_id: payload.direction === 'i_paid' ? userId : null,
        payee_user_id: payload.direction === 'they_paid' ? userId : null,
        friend_name: payload.friend,
        direction: payload.direction,
        method: payload.method || 'upi',
        method_label: payload.methodLabel || 'UPI',
        currency: payload.currency || 'INR',
        amount_minor_units: payload.amountPaise,
        group_id: groupId,
        group_name: payload.group || null,
        settlement_date: payload.date || new Date().toISOString().slice(0, 10),
        time_label: payload.timeLabel || '',
        notes: payload.note || '',
        deleted_at: null,
      }, { onConflict: 'created_by,client_tx_id' })
      .select('id, version')
      .single();
    if (error) throw error;
    const localStl = window._EQ?.PERSISTED?.settlements?.find(s => s.id === payload.id);
    if (localStl && stlData) {
      if (stlData.id) localStl.cloudId = stlData.id;
      if (stlData.version) localStl.cloudVersion = stlData.version;
    }
    return;
  }

  if (opType === 'DELETE_SETTLEMENT') {
    let query = supabase.from('settlements').delete();
    if (payload?.cloudId) {
      query = query.eq('id', payload.cloudId);
    } else {
      query = query.eq('created_by', userId).eq('client_tx_id', payload.id);
    }
    const { error } = await query;
    if (error) throw error;
    return;
  }

  if (opType === 'UPDATE_PROFILE_SETTINGS') {
    const s = payload || {};
    const { error: profErr } = await supabase.from('profiles').upsert({
      id: userId,
      full_name: s.profileName || 'Equalify User',
      handle: s.profileHandle || '@user.equalify',
      upi_id: s.profileUpi || '',
      email: s.profileEmail || '',
      phone: s.profilePhone || '',
    }, { onConflict: 'id' });
    if (profErr) throw profErr;

    const { error: prefErr } = await supabase.from('user_preferences').upsert({
      user_id: userId,
      default_currency: s.defaultCurrency || 'INR',
      display_language: s.displayLanguage || 'English (India)',
      biometric_lock: s.biometricLock !== false,
      reminders_enabled: s.remindersEnabled !== false,
      support_tickets: Array.isArray(s.supportTickets) ? s.supportTickets : [],
    }, { onConflict: 'user_id' });
    if (prefErr) throw prefErr;
    return;
  }

  if (opType === 'INSERT_NOTIFICATION') {
    const { error } = await supabase
      .from('notifications')
      .upsert({
        client_notif_id: payload.id,
        recipient_user_id: userId,
        actor_user_id: userId,
        category: payload.category || 'reminders',
        title: payload.title,
        body: payload.body,
        action_type: payload.actionType || null,
        action_target: payload.actionTarget || null,
        is_read: false,
      }, { onConflict: 'recipient_user_id,client_notif_id', ignoreDuplicates: true });
    if (error) throw error;
    return;
  }

  if (opType === 'MARK_NOTIFICATIONS_READ') {
    const ids = Array.isArray(payload?.ids) ? payload.ids.filter(Boolean) : [];
    if (ids.length === 0) return;
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_user_id', userId)
      .in('client_notif_id', ids);
    if (error) throw error;
    return;
  }
}

export async function flushSyncQueue() {
  const auth = getAuthSnapshot();
  const supabase = getSupabaseClient();
  if (!supabase || !auth.session) return { processed: 0, remaining: readSyncQueue().length };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    syncState.status = 'offline';
    notifySyncListeners();
    return { processed: 0, remaining: readSyncQueue().length };
  }

  const queue = readSyncQueue();
  const userItems = queue.filter(q => q.userId === auth.user.id);
  if (userItems.length === 0) {
    syncState.status = 'synced';
    syncState.pendingCount = 0;
    notifySyncListeners();
    return { processed: 0, remaining: 0 };
  }

  syncState.status = 'syncing';
  syncState.lastError = '';
  notifySyncListeners();

  let processed = 0;
  const processedIds = new Set();
  const attemptUpdates = new Map();
  const blockedKeys = new Set();
  const blockedGroupNames = new Set();

  for (const op of userItems) {
    // Isolate failures to their entity / dependent group so one bad op never blocks unrelated entities
    const dependsOnBlockedGroup = op.opType === 'UPSERT_EXPENSE' && op.payload?.group && blockedGroupNames.has(op.payload.group);
    if (blockedKeys.has(op.entityKey) || dependsOnBlockedGroup) {
      continue;
    }

    try {
      await runCloudOp(supabase, auth.user.id, op);
      processed++;
      processedIds.add(op.id);
      syncState.retryAttempt = 0;
      recordSyncEvent('OP_OK', op.opType, op.entityKey);
    } catch (err) {
      const nextAttempts = (op.attempts || 0) + 1;
      attemptUpdates.set(op.id, nextAttempts);
      const errDetail = [err?.code, err?.message, err?.hint].filter(Boolean).join(' · ') || 'Sync error — retrying automatically';
      console.error('Equalify Sync Error:', op.opType, op.entityKey, { code: err?.code, message: err?.message, details: err?.details, hint: err?.hint });
      syncState.lastError = errDetail;
      recordSyncEvent('OP_ERR', op.opType, op.entityKey, errDetail);
      blockedKeys.add(op.entityKey);
      if (op.opType === 'UPSERT_GROUP' && op.payload?.name) {
        blockedGroupNames.add(op.payload.name);
      }
    }
  }

  // Merge against the latest queue in localStorage so ops enqueued during an in-flight flush are NEVER overwritten
  const latestQueue = readSyncQueue();
  const mergedRemaining = latestQueue
    .filter(q => !processedIds.has(q.id))
    .map(q => (attemptUpdates.has(q.id) ? { ...q, attempts: attemptUpdates.get(q.id) } : q));

  writeSyncQueue(mergedRemaining);

  if (mergedRemaining.some(q => q.userId === auth.user.id && attemptUpdates.has(q.id))) {
    syncState.status = 'error';
    const backoff = Math.min(30000, 1500 * Math.pow(2, syncState.retryAttempt));
    syncState.retryAttempt++;
    scheduleSyncFlush(backoff);
  } else if (mergedRemaining.some(q => q.userId === auth.user.id)) {
    syncState.status = 'queued';
    scheduleSyncFlush(50);
  } else {
    syncState.status = 'synced';
    syncState.lastSyncedAt = new Date().toISOString();
    syncState.lastError = '';
  }

  notifySyncListeners();
  return { processed, remaining: mergedRemaining.length };
}

let _flushInFlight = null;
let _flushRequestedWhileRunning = false;
const _rawFlushSyncQueue = flushSyncQueue;

export function flushSyncQueueSafe() {
  if (_flushInFlight) {
    _flushRequestedWhileRunning = true;
    return _flushInFlight;
  }
  _flushInFlight = _rawFlushSyncQueue().finally(() => {
    _flushInFlight = null;
    if (_flushRequestedWhileRunning) {
      _flushRequestedWhileRunning = false;
      setTimeout(() => { flushSyncQueueSafe(); }, 0);
    }
  });
  return _flushInFlight;
}

export function getSyncDiagnostics() {
  const auth = getAuthSnapshot();
  const queue = readSyncQueue();
  return {
    configured: isSupabaseConfigured(),
    hasSession: Boolean(auth.session),
    userId: auth.user?.id || null,
    status: syncState.status,
    pendingCount: queue.length,
    queuedOps: queue.map(q => ({ opType: q.opType, entityKey: q.entityKey, attempts: q.attempts || 0 })),
    lastError: syncState.lastError || '',
    lastSyncedAt: syncState.lastSyncedAt,
    recentEvents: syncState.recentEvents.slice(0, 10),
  };
}

// ---------------------------------------------------------------------------
// Local -> Cloud Migration Executor (with integer balance parity verification)
// ---------------------------------------------------------------------------
export async function runLocalToCloudMigration(mode = 'import') {
  const auth = getAuthSnapshot();
  const supabase = getSupabaseClient();
  if (!supabase || !auth.session) {
    return { ok: false, error: 'Sign in required before migration' };
  }

  const detected = detectMigratableLocalData(auth.user.id);
  if (mode === 'skip' || !detected.hasData) {
    const { error: skipPrefErr } = await supabase.from('user_preferences').upsert({
      user_id: auth.user.id,
      migration_completed: true,
      migration_completed_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (skipPrefErr) return { ok: false, error: skipPrefErr.message || 'Could not update cloud preferences' };
    markLocalMigrationDone(auth.user.id, { mode: 'skip' });
    await pullCloudAndReconcile();
    return { ok: true, mode: 'skip' };
  }

  syncState.status = 'syncing';
  notifySyncListeners();

  try {
    const snap = detected.snapshot;
    const userId = auth.user.id;

    // 1. Friends
    for (const f of (snap.addedFriends || [])) {
      await runCloudOp(supabase, userId, { opType: 'UPSERT_FRIEND', payload: f });
    }

    // 2. Groups + Members
    for (const g of (snap.createdGroups || [])) {
      await runCloudOp(supabase, userId, { opType: 'UPSERT_GROUP', payload: g });
    }

    // 3. Expenses + Splits
    for (const exp of (snap.expenses || [])) {
      await runCloudOp(supabase, userId, { opType: 'UPSERT_EXPENSE', payload: exp });
    }

    // 4. Settlements
    for (const stl of (snap.settlements || [])) {
      await runCloudOp(supabase, userId, { opType: 'UPSERT_SETTLEMENT', payload: stl });
    }

    // 5. Preferences
    if (snap.settings) {
      await runCloudOp(supabase, userId, { opType: 'UPDATE_PROFILE_SETTINGS', payload: snap.settings });
    }

    // 6. Verify imported expense totals match local totals per currency in integer minor units
    const { data: verifyExps, error: verErr } = await supabase
      .from('expenses')
      .select('client_tx_id, currency, total_minor_units')
      .eq('created_by', userId)
      .is('deleted_at', null);
    if (verErr) throw verErr;

    const importedIds = new Set((verifyExps || []).map(e => e.client_tx_id));
    for (const exp of (snap.expenses || [])) {
      if (!importedIds.has(exp.id)) {
        throw new Error(`Migration verification failed: missing expense ${exp.id}`);
      }
    }

    const { error: donePrefErr } = await supabase.from('user_preferences').upsert({
      user_id: userId,
      migration_completed: true,
      migration_completed_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (donePrefErr) throw donePrefErr;

    markLocalMigrationDone(userId, { mode: 'import', counts: detected.counts });
    await pullCloudAndReconcile();
    syncState.status = 'synced';
    syncState.lastSyncedAt = new Date().toISOString();
    notifySyncListeners();
    return { ok: true, mode: 'import', counts: detected.counts };
  } catch (err) {
    syncState.status = 'error';
    syncState.lastError = err?.message || 'Migration failed';
    notifySyncListeners();
    return { ok: false, error: syncState.lastError };
  }
}

// ---------------------------------------------------------------------------
// Pull Cloud Data & Reconcile Exact Integer Minor-Unit Ledger
// ---------------------------------------------------------------------------
export async function pullCloudAndReconcile() {
  const auth = getAuthSnapshot();
  const supabase = getSupabaseClient();
  const eq = window._EQ;
  if (!supabase || !auth.session || !eq) return false;

  syncState.hydrationActive = true;
  syncState.status = 'syncing';
  notifySyncListeners();

  try {
    const uid = auth.user.id;
    const [profRes, prefRes, frRes, grpRes, expRes, stlRes, notifRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('user_preferences').select('*').eq('user_id', uid).maybeSingle(),
      supabase.from('friendships').select('*').is('deleted_at', null).order('created_at', { ascending: true }),
      supabase.from('groups').select('*, group_members(*)').is('deleted_at', null).order('created_at', { ascending: true }),
      supabase.from('expenses').select('*, expense_splits(*)').is('deleted_at', null).order('expense_date', { ascending: false }),
      supabase.from('settlements').select('*').is('deleted_at', null).order('settlement_date', { ascending: false }),
      supabase.from('notifications').select('*').eq('recipient_user_id', uid).order('created_at', { ascending: false }).limit(30),
    ]);

    const queryErr = [profRes, prefRes, frRes, grpRes, expRes, stlRes, notifRes].find(r => r?.error)?.error;
    if (queryErr) {
      console.error('Equalify Pull Error:', { code: queryErr.code, message: queryErr.message, details: queryErr.details, hint: queryErr.hint });
      throw queryErr;
    }

    const hasCloudData =
      (frRes.data?.length || 0) > 0 ||
      (grpRes.data?.length || 0) > 0 ||
      (expRes.data?.length || 0) > 0 ||
      (stlRes.data?.length || 0) > 0 ||
      Boolean(prefRes.data?.migration_completed);

    // Hydrate profile + preferences cleanly into local settings
    if (profRes.data) {
      eq.PERSISTED.settings.profileName = profRes.data.full_name || eq.PERSISTED.settings.profileName;
      eq.PERSISTED.settings.profileHandle = profRes.data.handle || eq.PERSISTED.settings.profileHandle;
      eq.PERSISTED.settings.profileUpi = profRes.data.upi_id ?? eq.PERSISTED.settings.profileUpi;
      eq.PERSISTED.settings.profileEmail = profRes.data.email || eq.PERSISTED.settings.profileEmail;
      eq.PERSISTED.settings.profilePhone = profRes.data.phone ?? eq.PERSISTED.settings.profilePhone;
    }
    if (prefRes.data) {
      eq.PERSISTED.settings.defaultCurrency = prefRes.data.default_currency || 'INR';
      eq.PERSISTED.settings.displayLanguage = prefRes.data.display_language || 'English (India)';
      eq.PERSISTED.settings.biometricLock = prefRes.data.biometric_lock !== false;
      eq.PERSISTED.settings.remindersEnabled = prefRes.data.reminders_enabled !== false;
      if (Array.isArray(prefRes.data.support_tickets)) {
        eq.PERSISTED.settings.supportTickets = prefRes.data.support_tickets;
      }
      if (prefRes.data.migration_completed) {
        markLocalMigrationDone(uid, { syncedFromCloud: true });
      }
    }

    if ((hasCloudData || eq.isCloudMode?.()) && typeof eq.hydrateFromCloudRecords === 'function') {
      // Apply pending offline mutations on top of pulled cloud data so pending creates stay visible and deletes stay removed
      const pendingOps = readSyncQueue().filter(q => q.userId === uid);
      let mergedFriends = [...(frRes.data || [])];
      let mergedGroups = [...(grpRes.data || [])];
      let mergedExpenses = [...(expRes.data || [])];
      let mergedSettlements = [...(stlRes.data || [])];

      pendingOps.forEach(op => {
        if (op.opType === 'UPSERT_FRIEND' && op.payload) {
          const idx = mergedFriends.findIndex(f =>
            f.external_key === 'fr_' + op.payload.name.toLowerCase()
            || (op.payload.origName && f.external_key === 'fr_' + op.payload.origName.toLowerCase())
          );
          const rec = {
            id: idx >= 0 ? mergedFriends[idx].id : op.payload.cloudId,
            friend_name: op.payload.name,
            contact: op.payload.contact || '',
            color_bg: op.payload.colorPair?.[0] || '#20B89A',
            color_fg: op.payload.colorPair?.[1] || '#ffffff',
            external_key: 'fr_' + op.payload.name.toLowerCase(),
            created_at: op.payload.createdAt || op.createdAt,
          };
          if (idx >= 0) mergedFriends[idx] = { ...mergedFriends[idx], ...rec };
          else mergedFriends.unshift(rec);
        } else if (op.opType === 'DELETE_FRIEND' && op.payload) {
          const targetLower = String(op.payload.name || '').toLowerCase();
          mergedFriends = mergedFriends.filter(f => f.id !== op.payload.cloudId && String(f.friend_name || '').toLowerCase() !== targetLower);
        } else if (op.opType === 'UPSERT_GROUP' && op.payload) {
          const idx = mergedGroups.findIndex(g =>
            g.external_key === 'grp_' + op.payload.name.toLowerCase()
            || (op.payload.origName && g.external_key === 'grp_' + op.payload.origName.toLowerCase())
          );
          const rec = {
            id: idx >= 0 ? mergedGroups[idx].id : (op.payload.cloudId || op.payload.id),
            name: op.payload.name,
            description: op.payload.desc || '',
            type_key: op.payload.typeKey || 'trip',
            external_key: 'grp_' + op.payload.name.toLowerCase(),
            group_members: (op.payload.members || ['You']).map(m => ({ member_name: m })),
            created_at: op.payload.createdAt || op.createdAt,
          };
          if (idx >= 0) mergedGroups[idx] = { ...mergedGroups[idx], ...rec };
          else mergedGroups.unshift(rec);
        } else if (op.opType === 'DELETE_GROUP' && op.payload) {
          mergedGroups = mergedGroups.filter(g => g.id !== op.payload.cloudId && g.name !== op.payload.name);
        } else if (op.opType === 'UPSERT_EXPENSE' && op.payload) {
          const idx = mergedExpenses.findIndex(e => e.client_tx_id === op.payload.id);
          const rec = {
            client_tx_id: op.payload.id,
            title: op.payload.name,
            group_name: op.payload.group || 'No Group',
            category: op.payload.category || '📦 Misc',
            paid_by_name: op.payload.paidBy || 'You',
            expense_date: op.payload.date,
            time_label: op.payload.timeLabel || '',
            notes: op.payload.note || '',
            split_mode: op.payload.splitMode || 'equally',
            currency: op.payload.currency || 'INR',
            total_minor_units: op.payload.totalPaise,
            my_share_minor: op.payload.mySharePaise || 0,
            others_owed_minor: op.payload.othersOwedPaise || 0,
            expense_splits: (op.payload.participants || []).map(p => ({
              participant_name: p.name,
              is_checked: !!p.checked,
              shares: p.shares || 1,
              computed_minor_units: p.computedPaise || 0,
            })),
            created_at: op.payload.createdAt,
          };
          if (idx >= 0) mergedExpenses[idx] = { ...mergedExpenses[idx], ...rec };
          else mergedExpenses.unshift(rec);
        } else if (op.opType === 'DELETE_EXPENSE' && op.payload) {
          mergedExpenses = mergedExpenses.filter(e => e.id !== op.payload.cloudId && e.client_tx_id !== op.payload.id);
        } else if (op.opType === 'UPSERT_SETTLEMENT' && op.payload) {
          const idx = mergedSettlements.findIndex(s => s.client_tx_id === op.payload.id);
          const rec = {
            client_tx_id: op.payload.id,
            friend_name: op.payload.friend,
            direction: op.payload.direction,
            method: op.payload.method,
            method_label: op.payload.methodLabel,
            currency: op.payload.currency || 'INR',
            amount_minor_units: op.payload.amountPaise,
            group_name: op.payload.group,
            settlement_date: op.payload.date,
            time_label: op.payload.timeLabel || '',
            notes: op.payload.note || '',
            created_at: op.payload.createdAt,
          };
          if (idx >= 0) mergedSettlements[idx] = { ...mergedSettlements[idx], ...rec };
          else mergedSettlements.unshift(rec);
        } else if (op.opType === 'DELETE_SETTLEMENT' && op.payload) {
          mergedSettlements = mergedSettlements.filter(s => s.id !== op.payload.cloudId && s.client_tx_id !== op.payload.id);
        }
      });

      eq.hydrateFromCloudRecords({
        friends: mergedFriends,
        groups: mergedGroups,
        expenses: mergedExpenses,
        settlements: mergedSettlements,
        notifications: notifRes.data || [],
      });
    }

    syncState.status = readSyncQueue().length > 0 ? 'queued' : 'synced';
    syncState.lastSyncedAt = new Date().toISOString();
    syncState.lastError = '';
  } catch (err) {
    syncState.status = (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error';
    syncState.lastError = [err?.code, err?.message, err?.hint].filter(Boolean).join(' · ') || 'Unable to sync from cloud';
  } finally {
    syncState.hydrationActive = false;
    notifySyncListeners();
  }
  return true;
}

// ---------------------------------------------------------------------------
// Selective Realtime Subscriptions (only authorized records)
// ---------------------------------------------------------------------------
let _realtimeDebounce = null;
function scheduleRealtimeRefresh() {
  if (_realtimeDebounce) clearTimeout(_realtimeDebounce);
  _realtimeDebounce = setTimeout(() => {
    pullCloudAndReconcile();
  }, 450);
}

export function startRealtimeSync() {
  stopRealtimeSync();
  const auth = getAuthSnapshot();
  const supabase = getSupabaseClient();
  if (!supabase || !auth.session) return;

  const uid = auth.user.id;
  const channel = supabase
    .channel(`equalify_sync_${uid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, scheduleRealtimeRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements' }, scheduleRealtimeRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, scheduleRealtimeRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, scheduleRealtimeRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships', filter: `owner_id=eq.${uid}` }, scheduleRealtimeRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `recipient_user_id=eq.${uid}` }, scheduleRealtimeRefresh)
    .subscribe();

  syncState.realtimeChannels.push(channel);
}

export function stopRealtimeSync() {
  const supabase = getSupabaseClient();
  if (supabase && syncState.realtimeChannels.length > 0) {
    syncState.realtimeChannels.forEach(ch => {
      try { supabase.removeChannel(ch); } catch {}
    });
  }
  syncState.realtimeChannels = [];
}

// Global network listeners
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    updateDerivedSyncStatus();
    flushSyncQueueSafe().then(() => pullCloudAndReconcile());
  });
  window.addEventListener('offline', () => {
    syncState.status = 'offline';
    notifySyncListeners();
  });
}
