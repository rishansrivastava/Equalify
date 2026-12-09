// Equalify Phase 3 — Complete App Functionality
// Vanilla JS UI controllers for Group Details, Friend Balance Details, Expense Details,
// Notifications, Profile & Settings, Help & Support, Date Picker, Export Modal, Sort & Confirm dialogs.

function eq() {
  return window._EQ;
}

const uiState = {
  openGroup: null,
  openFriend: null,
  friendLedgerFilter: 'all',
  openTxId: null,
  notifFilter: 'all',
  exportFormat: 'pdf',
  helpTopic: 'all',
  helpExpandedAll: false,
  profileEditing: false,
  supportOpen: false,
  confirmAction: null,
  dpStart: '',
  dpEnd: '',
  dpPreset: 'all',
};

function showOverlay(id, flexDisplay = true) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  el.classList.add(flexDisplay ? 'flex' : 'block');
  document.body.style.overflow = 'hidden';
}

function hideOverlay(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  el.classList.remove('flex', 'block');
  const anyStillOpen = [
    'group-detail-overlay', 'friend-detail-overlay', 'expense-detail-overlay',
    'notif-overlay', 'profile-overlay', 'help-overlay',
    'dp-overlay', 'export-overlay', 'friend-sort-overlay', 'qr-modal', 'confirm-modal',
  ].some(oid => {
    const o = document.getElementById(oid);
    return o && !o.classList.contains('hidden');
  });
  if (!anyStillOpen) {
    document.body.style.overflow = '';
  }
}

function closeTopPhase3Overlay() {
  const stack = [
    { id: 'confirm-modal', close: closeConfirmDialog },
    { id: 'qr-modal', close: closeQrModal },
    { id: 'dp-overlay', close: closeDatePicker },
    { id: 'export-overlay', close: closeExportModal },
    { id: 'friend-sort-overlay', close: closeFriendSortModal },
    { id: 'help-overlay', close: closeHelpSupport },
    { id: 'profile-overlay', close: closeProfileSettings },
    { id: 'notif-overlay', close: closeNotifications },
    { id: 'expense-detail-overlay', close: closeExpenseDetail },
    { id: 'friend-detail-overlay', close: closeFriendDetail },
    { id: 'group-detail-overlay', close: closeGroupDetail },
  ];
  for (const item of stack) {
    const el = document.getElementById(item.id);
    if (el && !el.classList.contains('hidden')) {
      item.close();
      return { handled: true, action: 'closed-overlay', target: item.id };
    }
  }
  return { handled: false };
}
window._EQ_closeTopOverlay = closeTopPhase3Overlay;

// ════════════════════════════════════════════
// CONFIRMATION DIALOG (destructive actions)
// ════════════════════════════════════════════
function openConfirmDialog({ title, message, confirmLabel = 'Confirm Delete', dangerous = true, onConfirm }) {
  const { escHtml } = eq();
  uiState.confirmAction = onConfirm;
  const el = document.getElementById('confirm-modal');
  if (!el) return;
  el.innerHTML = `
    <div class="w-full max-w-sm bg-card rounded-3xl shadow-2xl p-5 flex flex-col gap-4 border border-black/[0.06]" onclick="event.stopPropagation()">
      <div class="flex items-start gap-3">
        <div class="w-11 h-11 rounded-2xl ${dangerous ? 'bg-alert/15 text-alert' : 'bg-teal/15 text-teal'} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[24px]">${dangerous ? 'warning' : 'help'}</span>
        </div>
        <div class="min-w-0">
          <h3 class="text-base font-extrabold text-navy leading-snug">${escHtml(title)}</h3>
          <p class="text-xs text-muted mt-1 leading-relaxed">${escHtml(message)}</p>
        </div>
      </div>
      <div class="flex gap-2.5 pt-1">
        <button id="confirm-cancel-btn" type="button" onclick="closeConfirmDialog()"
          class="flex-1 py-3 rounded-2xl border border-black/10 bg-surface-low text-xs font-bold text-navy active:scale-95 transition-transform">
          Cancel
        </button>
        <button id="confirm-ok-btn" type="button" onclick="executeConfirmDialog()"
          class="flex-1 py-3 rounded-2xl ${dangerous ? 'bg-alert text-white' : 'bg-navy text-white'} text-xs font-extrabold active:scale-95 transition-transform shadow-sm">
          ${escHtml(confirmLabel)}
        </button>
      </div>
    </div>`;
  el.onclick = () => closeConfirmDialog();
  showOverlay('confirm-modal', true);
}

function closeConfirmDialog() {
  uiState.confirmAction = null;
  hideOverlay('confirm-modal');
}

function executeConfirmDialog() {
  const fn = uiState.confirmAction;
  closeConfirmDialog();
  if (typeof fn === 'function') fn();
}

// ════════════════════════════════════════════
// NOTIFICATIONS & NUDGES
// ════════════════════════════════════════════
function getNotificationFeedItems() {
  const { FRIEND_BALANCES, PERSISTED, getAllTransactions, fmtMoney } = eq();
  const base = [];

  // Persist user-dispatched nudges / reminders / system notices first
  (PERSISTED.notifications || []).forEach(n => base.push({ ...n }));

  // Auto-derive live pending reminders & recent ledger highlights
  Object.entries(FRIEND_BALANCES).forEach(([fname, bal]) => {
    if (bal < 0) {
      base.push({
        id: 'auto_owe_' + fname,
        category: 'reminders',
        title: `Settlement pending for ${fname}`,
        body: `You owe ${fmtMoney(Math.abs(bal), 'INR')}. Settle via UPI to clear this circle.`,
        time: 'Active balance',
        actionType: 'friend',
        actionTarget: fname,
      });
    } else if (bal >= 500000) {
      base.push({
        id: 'auto_owed_' + fname,
        category: 'reminders',
        title: `${fname} owes ${fmtMoney(bal, 'INR')}`,
        body: `Tap to view breakdown or send a gentle payment reminder.`,
        time: 'Active balance',
        actionType: 'friend',
        actionTarget: fname,
      });
    }
  });

  getAllTransactions().slice(0, 4).forEach(tx => {
    const code = tx.currency || 'INR';
    if (tx.kind === 'settlement') {
      base.push({
        id: 'auto_tx_' + tx.id,
        category: 'settlements',
        title: `Settlement · ${tx.friend}`,
        body: `${tx.direction === 'i_paid' ? 'You paid' : tx.friend + ' paid'} ${fmtMoney(tx.amountPaise, code)} via ${tx.methodLabel}`,
        time: `${tx.date || ''} ${tx.timeLabel || ''}`.trim(),
        actionType: 'tx',
        actionTarget: tx.id,
      });
    } else {
      base.push({
        id: 'auto_tx_' + tx.id,
        category: 'expenses',
        title: `${tx.name}`,
        body: `Paid by ${tx.paidBy} · Total ${fmtMoney(tx.totalPaise, code)} in ${tx.group}`,
        time: `${tx.date || ''} ${tx.timeLabel || ''}`.trim(),
        actionType: 'tx',
        actionTarget: tx.id,
      });
    }
  });

  const readSet = new Set(PERSISTED.readNotificationIds || []);
  return base.map(item => ({ ...item, unread: !readSet.has(item.id) }));
}

function syncNotificationBadge() {
  const items = getNotificationFeedItems();
  const unreadCount = items.filter(i => i.unread).length;
  const dot = document.getElementById('header-notif-dot');
  if (dot) {
    dot.classList.toggle('hidden', unreadCount === 0);
  }
}

function sendFriendNudge(friendName) {
  const { FRIEND_BALANCES, PERSISTED, savePersistedState, fmtMoney, isCloudMode } = eq();
  const bal = FRIEND_BALANCES[friendName] || 0;
  const firstName = friendName.split(' ')[0];
  const msg = bal > 0
    ? `Reminder sent to ${firstName} for ${fmtMoney(bal, 'INR')}`
    : `Nudge recorded for ${firstName}`;
  const notifObj = {
    id: 'nudge_' + Date.now(),
    category: 'reminders',
    title: `Reminder sent to ${friendName}`,
    body: bal > 0 ? `Shared balance reminder for ${fmtMoney(bal, 'INR')}.` : `Check-in nudge logged locally.`,
    time: 'Just now',
    actionType: 'friend',
    actionTarget: friendName,
  };
  PERSISTED.notifications.unshift(notifObj);
  if (PERSISTED.notifications.length > 25) PERSISTED.notifications.length = 25;
  if (!isCloudMode?.()) savePersistedState();
  window._EQ_enqueueCloud?.('INSERT_NOTIFICATION', notifObj.id, notifObj);
  syncNotificationBadge();
  window.showToast(msg);
}

function sendGroupReminders(groupName) {
  const { GROUP_MEMBERS, FRIEND_BALANCES, PERSISTED, savePersistedState, canonicalGroupKey, isCloudMode } = eq();
  const canon = canonicalGroupKey(groupName);
  const targets = groupName === 'all'
    ? Object.entries(FRIEND_BALANCES).filter(([, bal]) => bal > 0).map(([n]) => n)
    : (GROUP_MEMBERS[canon] || []).filter(m => m !== 'You' && (FRIEND_BALANCES[m] || 0) > 0);
  const count = targets.length;
  if (count === 0) {
    window.showToast('All members are settled — no reminders needed');
    return;
  }
  const notifObj = {
    id: 'remgrp_' + Date.now(),
    category: 'reminders',
    title: groupName === 'all' ? `Batch reminder sent (${count} friends)` : `${canon} reminders sent`,
    body: `Reminded ${targets.map(n => n.split(' ')[0]).join(', ')} locally.`,
    time: 'Just now',
    actionType: groupName === 'all' ? 'none' : 'group',
    actionTarget: canon,
  };
  PERSISTED.notifications.unshift(notifObj);
  if (!isCloudMode?.()) savePersistedState();
  window._EQ_enqueueCloud?.('INSERT_NOTIFICATION', notifObj.id, notifObj);
  syncNotificationBadge();
  window.showToast(`Reminders sent to ${count} member${count !== 1 ? 's' : ''}!`);
}

function openNotifications() {
  renderNotifications();
  showOverlay('notif-overlay', true);
}

function closeNotifications() {
  hideOverlay('notif-overlay');
}

function setNotifFilter(filter) {
  uiState.notifFilter = filter;
  renderNotifications();
}

function markAllNotificationsRead() {
  const { PERSISTED, savePersistedState, isCloudMode } = eq();
  const items = getNotificationFeedItems();
  const set = new Set(PERSISTED.readNotificationIds || []);
  items.forEach(i => set.add(i.id));
  PERSISTED.readNotificationIds = [...set];
  if (!isCloudMode?.()) savePersistedState();
  window._EQ_enqueueCloud?.('MARK_NOTIFICATIONS_READ', 'notif_read_all', { ids: PERSISTED.readNotificationIds });
  syncNotificationBadge();
  renderNotifications();
  window.showToast('All notifications marked as read');
}

function openNotifTarget(id, actionType, target) {
  const { PERSISTED, savePersistedState, isCloudMode } = eq();
  if (!PERSISTED.readNotificationIds.includes(id)) {
    PERSISTED.readNotificationIds.push(id);
    if (!isCloudMode?.()) savePersistedState();
    window._EQ_enqueueCloud?.('MARK_NOTIFICATIONS_READ', 'notif_read_' + id, { ids: [id] });
    syncNotificationBadge();
  }
  closeNotifications();
  if (actionType === 'friend' && target) openFriendDetail(target);
  else if (actionType === 'group' && target) openGroupDetail(target);
  else if (actionType === 'tx' && target) openExpenseDetail(target);
}

function renderNotifications() {
  const { escHtml, PERSISTED } = eq();
  const container = document.getElementById('notif-overlay');
  if (!container) return;

  const items = getNotificationFeedItems();
  const unreadCount = items.filter(i => i.unread).length;
  const f = uiState.notifFilter;
  const visible = items.filter(i => {
    if (f === 'unread') return i.unread;
    if (f === 'all') return true;
    return i.category === f;
  });

  const chip = (key, label) => `
    <button type="button" onclick="setNotifFilter('${key}')"
      class="shrink-0 h-8 px-3.5 rounded-full text-xs font-bold transition-all ${
        f === key ? 'bg-navy text-white shadow-sm' : 'bg-card text-muted border border-black/[0.06]'
      }">${label}</button>`;

  container.innerHTML = `
    <header class="shrink-0 bg-surface/95 backdrop-blur-md border-b border-black/[0.06] pt-safe">
      <div class="max-w-md mx-auto h-16 px-4 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <button type="button" aria-label="Go Back" onclick="closeNotifications()"
            class="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-navy hover:bg-surface-low active:scale-95">
            <span class="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div>
            <h1 class="text-base font-extrabold text-navy leading-tight">Notifications</h1>
            <p class="text-[11px] text-muted">${unreadCount} unread · Local alerts</p>
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="markAllNotificationsRead()"
            class="px-3 py-1.5 rounded-full text-xs font-bold text-teal hover:bg-teal/10 active:scale-95">
            Mark all read
          </button>
          <button type="button" aria-label="Settings" onclick="closeNotifications(); openProfileSettings()"
            class="w-9 h-9 rounded-full bg-card border border-black/[0.06] flex items-center justify-center text-navy">
            <span class="material-symbols-outlined text-[18px]">settings</span>
          </button>
        </div>
      </div>
    </header>
    <div class="flex-1 overflow-y-auto px-4 py-4 pb-10">
      <div class="max-w-md mx-auto flex flex-col gap-3">
        <div class="flex items-center gap-2 overflow-x-auto pb-1">
          ${chip('all', `All (${items.length})`)}
          ${chip('unread', `Unread (${unreadCount})`)}
          ${chip('reminders', 'Reminders')}
          ${chip('expenses', 'Expenses')}
          ${chip('settlements', 'Settlements')}
        </div>
        ${visible.length === 0 ? `
          <div class="p-10 rounded-2xl bg-card text-center flex flex-col items-center gap-2 shadow-card-sm">
            <span class="material-symbols-outlined text-[36px] text-muted">notifications_off</span>
            <p class="text-sm font-bold text-navy">No notifications here</p>
            <p class="text-xs text-muted">All reminders and activity alerts are up to date.</p>
          </div>
        ` : visible.map(item => `
          <article onclick="openNotifTarget('${escHtml(item.id)}','${escHtml(item.actionType)}','${escHtml(item.actionTarget)}')"
            class="relative flex items-start gap-3 p-4 rounded-2xl bg-card shadow-card-sm border border-black/[0.04] cursor-pointer active:scale-[0.99] transition-transform">
            ${item.unread ? '<span class="absolute top-4 left-2 w-2 h-2 rounded-full bg-teal"></span>' : ''}
            <div class="w-10 h-10 ml-1 rounded-xl ${item.category === 'settlements' ? 'bg-positive/15 text-positive' : item.category === 'reminders' ? 'bg-teal/15 text-teal' : 'bg-navy/10 text-navy'} flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[20px]">${item.category === 'settlements' ? 'payments' : item.category === 'reminders' ? 'notifications_active' : 'receipt_long'}</span>
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-start justify-between gap-2">
                <h3 class="text-sm font-bold text-navy leading-snug">${escHtml(item.title)}</h3>
                <span class="material-symbols-outlined text-[18px] text-muted shrink-0">chevron_right</span>
              </div>
              <p class="text-xs text-muted mt-0.5 leading-relaxed">${escHtml(item.body)}</p>
              <div class="flex items-center gap-2 mt-2 text-[10px] font-semibold text-muted/80">
                <span>${escHtml(item.time || 'Recently')}</span>
                ${PERSISTED.settings?.remindersEnabled === false ? '· Reminders muted' : ''}
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    </div>`;
}

// ════════════════════════════════════════════
// GROUP DETAILS SCREEN
// ════════════════════════════════════════════
function openGroupDetail(groupName) {
  const { canonicalGroupKey, GROUP_MEMBERS } = eq();
  const canon = canonicalGroupKey(groupName);
  if (!GROUP_MEMBERS[canon] && canon !== 'No Group') {
    window.showToast('Group not found');
    return;
  }
  uiState.openGroup = canon;
  renderGroupDetail();
  showOverlay('group-detail-overlay', true);
}

function closeGroupDetail() {
  uiState.openGroup = null;
  hideOverlay('group-detail-overlay');
}

function renderGroupDetail() {
  const {
    GROUP_MEMBERS, GROUP_BALANCES, GROUP_LAST_NOTES, AVATAR_COLORS,
    PERSISTED, fmtMoney, escHtml, initials, getAllTransactions, computeForeignCurrencySummary,
  } = eq();
  const canon = uiState.openGroup;
  if (!canon) return;
  const container = document.getElementById('group-detail-overlay');
  if (!container) return;

  const members = GROUP_MEMBERS[canon] || ['You'];
  const bal = GROUP_BALANCES[canon] ?? 0;
  const absBal = Math.abs(bal);
  const createdMeta = PERSISTED.createdGroups.find(g => g.name === canon) || PERSISTED.editedGroups?.[canon];
  const groupTx = getAllTransactions().filter(t => t.group === canon);

  // Per-currency spend inside this group (never mixed)
  const spendByCur = {};
  groupTx.filter(t => t.kind === 'expense').forEach(e => {
    const code = e.currency || 'INR';
    spendByCur[code] = (spendByCur[code] || 0) + (e.totalPaise || 0);
  });
  const fxSummary = computeForeignCurrencySummary();
  const fxPills = Object.keys(fxSummary).filter(c => (fxSummary[c].byGroup[canon] || 0) !== 0).map(code => {
    const val = fxSummary[code].byGroup[canon];
    const sign = val > 0 ? '+' : '-';
    return `<span class="px-2.5 py-1 rounded-full bg-white/15 text-white text-[11px] font-bold">${code}: ${sign}${fmtMoney(Math.abs(val), code)}</span>`;
  }).join('');

  // Pick a member with non-zero balance for quick settle
  const { FRIEND_BALANCES } = eq();
  const settleCandidate = members.find(m => m !== 'You' && (FRIEND_BALANCES[m] || 0) !== 0) || members.find(m => m !== 'You') || '';

  const balColor = bal > 0 ? 'text-teal' : bal < 0 ? 'text-alert' : 'text-white/70';
  const balStatus = bal > 0 ? 'Overall, group owes you' : bal < 0 ? 'Overall, you owe group' : 'All settled up in this circle';
  const balFormatted = (bal > 0 ? '+' : bal < 0 ? '-' : '') + fmtMoney(absBal, 'INR');

  container.innerHTML = `
    <header class="shrink-0 bg-navy text-white pt-safe shadow-md">
      <div class="max-w-md mx-auto h-16 px-4 flex items-center justify-between">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" aria-label="Go Back" onclick="closeGroupDetail()"
            class="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-white hover:bg-white/10 active:scale-95">
            <span class="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <div class="min-w-0">
            <h1 class="text-base font-extrabold truncate">${escHtml(canon)}</h1>
            <p class="text-[11px] text-white/65 truncate">${members.length} members · ${escHtml(createdMeta?.desc || GROUP_LAST_NOTES[canon] || 'Shared circle ledger')}</p>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" aria-label="Edit Group" onclick="openEditGroup('${escHtml(canon)}')"
            class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white active:scale-95">
            <span class="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <button type="button" aria-label="Delete Group" onclick="confirmDeleteGroup('${escHtml(canon)}')"
            class="w-9 h-9 rounded-full bg-white/10 hover:bg-alert/80 flex items-center justify-center text-white active:scale-95">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>
    </header>
    <div class="flex-1 overflow-y-auto px-4 py-4 pb-12">
      <div class="max-w-md mx-auto flex flex-col gap-4">
        <!-- Hero Net Card -->
        <div class="rounded-3xl bg-navy text-white p-5 shadow-card flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold uppercase tracking-wider text-white/60">Your Group Position (INR)</span>
            <span class="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold text-white/90">${groupTx.length} transactions</span>
          </div>
          <div class="text-3xl font-extrabold tracking-tight num ${balColor}">${balFormatted}</div>
          <p class="text-xs text-white/75">${balStatus}</p>
          ${fxPills ? `<div class="flex flex-wrap gap-1.5 pt-1">${fxPills}</div>` : ''}
          <div class="grid grid-cols-3 gap-2 pt-2">
            <button type="button" onclick="openAddExpense('${escHtml(canon)}')"
              class="py-2.5 px-2 rounded-xl bg-teal text-white text-xs font-extrabold flex items-center justify-center gap-1 active:scale-95">
              <span class="material-symbols-outlined text-[16px]">add</span>Add Split
            </button>
            <button type="button" onclick="openSettleUp('${escHtml(settleCandidate)}')"
              class="py-2.5 px-2 rounded-xl bg-white text-navy text-xs font-extrabold flex items-center justify-center gap-1 active:scale-95">
              <span class="material-symbols-outlined text-[16px]">payments</span>Settle Up
            </button>
            <button type="button" onclick="sendGroupReminders('${escHtml(canon)}')"
              class="py-2.5 px-2 rounded-xl bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-1 active:scale-95">
              <span class="material-symbols-outlined text-[16px]">notifications_active</span>Remind
            </button>
          </div>
        </div>

        <!-- Group Spend Summary (strictly separated per currency) -->
        <div class="rounded-2xl bg-card p-4 shadow-card-sm flex items-center justify-between">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-muted">Recorded Group Spend</span>
            <div class="text-lg font-extrabold text-navy num mt-0.5">
              ${Object.keys(spendByCur).length > 0
                ? Object.entries(spendByCur).map(([code, amt]) => fmtMoney(amt, code)).join(' · ')
                : '₹0.00 (base ledger active)'}
            </div>
          </div>
          <button type="button" onclick="openEditGroup('${escHtml(canon)}')"
            class="px-3 py-1.5 rounded-full bg-surface-low text-navy text-xs font-bold flex items-center gap-1 active:scale-95">
            <span class="material-symbols-outlined text-[15px]">group</span>Members (${members.length})
          </button>
        </div>

        <!-- Members List -->
        <section class="flex flex-col gap-2">
          <div class="flex items-center justify-between px-1">
            <h2 class="text-xs font-bold uppercase tracking-wider text-muted">Member Balances</h2>
            <button type="button" onclick="openEditGroup('${escHtml(canon)}')" class="text-xs font-bold text-teal">Manage</button>
          </div>
          <div class="rounded-2xl bg-card shadow-card-sm divide-y divide-black/[0.05] overflow-hidden">
            ${members.map(m => {
              const pair = AVATAR_COLORS[m] || ['#20B89A', '#ffffff'];
              const mBal = m === 'You' ? bal : (FRIEND_BALANCES[m] || 0);
              const mTxt = m === 'You'
                ? 'Circle creator'
                : (mBal > 0 ? `Owes you ${fmtMoney(mBal, 'INR')} overall` : mBal < 0 ? `You owe ${fmtMoney(Math.abs(mBal), 'INR')} overall` : 'Settled overall');
              return `
                <div ${m !== 'You' ? `onclick="openFriendDetail('${escHtml(m)}')"` : ''}
                  class="flex items-center justify-between p-3.5 ${m !== 'You' ? 'cursor-pointer hover:bg-surface-low/60 active:bg-surface-low' : ''}">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style="background:${pair[0]};color:${pair[1]}">${escHtml(initials(m))}</div>
                    <div class="min-w-0">
                      <p class="text-sm font-bold text-navy truncate">${m === 'You' ? 'You (Kabir Mehta)' : escHtml(m)}</p>
                      <p class="text-[11px] text-muted truncate">${escHtml(mTxt)}</p>
                    </div>
                  </div>
                  ${m !== 'You' ? '<span class="material-symbols-outlined text-muted text-[18px]">chevron_right</span>' : '<span class="px-2 py-0.5 rounded-full bg-teal/10 text-teal text-[10px] font-bold">You</span>'}
                </div>`;
            }).join('')}
          </div>
        </section>

        <!-- Group Expenses List -->
        <section class="flex flex-col gap-2">
          <div class="flex items-center justify-between px-1">
            <h2 class="text-xs font-bold uppercase tracking-wider text-muted">Group Activity</h2>
            <span class="text-[11px] text-muted">${groupTx.length} item${groupTx.length !== 1 ? 's' : ''}</span>
          </div>
          ${groupTx.length === 0 ? `
            <div class="p-6 rounded-2xl bg-card text-center flex flex-col items-center gap-2 shadow-card-sm">
              <span class="material-symbols-outlined text-[28px] text-muted">receipt</span>
              <p class="text-xs font-semibold text-muted">No recorded transactions in this view yet.</p>
              <button type="button" onclick="openAddExpense('${escHtml(canon)}')" class="px-4 py-2 rounded-full bg-navy text-white text-xs font-bold">Add First Expense</button>
            </div>
          ` : groupTx.map(tx => renderCompactTxRow(tx)).join('')}
        </section>
      </div>
    </div>`;
}

function confirmDeleteGroup(groupName) {
  const { GROUP_BALANCES, fmtMoney, deleteGroup } = eq();
  const bal = GROUP_BALANCES[groupName] || 0;
  const warn = bal !== 0
    ? `This group currently has an unsettled INR balance of ${fmtMoney(Math.abs(bal), 'INR')}. Deleting the group removes its circle view from Groups while keeping existing friend balances.`
    : `Remove "${groupName}" from your circles? You can re-create it later anytime.`;
  openConfirmDialog({
    title: `Delete "${groupName}"?`,
    message: warn,
    confirmLabel: 'Delete Group',
    dangerous: true,
    onConfirm: () => {
      deleteGroup(groupName);
      closeGroupDetail();
    },
  });
}

// ════════════════════════════════════════════
// FRIEND BALANCE DETAILS SCREEN
// ════════════════════════════════════════════
function openFriendDetail(friendName) {
  const { FRIEND_BALANCES } = eq();
  if (FRIEND_BALANCES[friendName] === undefined && !friendName) {
    window.showToast('Friend not found');
    return;
  }
  uiState.openFriend = friendName;
  uiState.friendLedgerFilter = 'all';
  renderFriendDetail();
  showOverlay('friend-detail-overlay', true);
}

function closeFriendDetail() {
  uiState.openFriend = null;
  hideOverlay('friend-detail-overlay');
}

function setFriendLedgerFilter(key) {
  uiState.friendLedgerFilter = key;
  renderFriendDetail();
}

function renderFriendDetail() {
  const {
    FRIEND_BALANCES, AVATAR_COLORS, GROUP_MEMBERS, PERSISTED,
    fmtMoney, escHtml, initials, getAllTransactions, computeForeignCurrencySummary,
  } = eq();
  const name = uiState.openFriend;
  if (!name) return;
  const container = document.getElementById('friend-detail-overlay');
  if (!container) return;

  const bal = FRIEND_BALANCES[name] ?? 0;
  const absBal = Math.abs(bal);
  const pair = AVATAR_COLORS[name] || ['#20B89A', '#ffffff'];
  const addedMeta = PERSISTED.addedFriends.find(f => f.name === name) || PERSISTED.editedFriends?.[name];
  const cardSub = [...document.querySelectorAll('#friends-list .friend-card')]
    .find(c => c.dataset.name === name)?.querySelector('p')?.textContent || '';
  const contactLine = addedMeta?.contact || cardSub || 'UPI Verified · Equalify Ledger';

  const sharedGroups = Object.entries(GROUP_MEMBERS)
    .filter(([g, members]) => g !== 'No Group' && members.includes(name))
    .map(([g]) => g);

  const friendTx = getAllTransactions().filter(tx => {
    if (tx.kind === 'settlement') return tx.friend === name;
    return tx.paidBy === name || (tx.participants || []).some(p => p.checked && p.name === name);
  });

  const filteredTx = friendTx.filter(tx => {
    if (uiState.friendLedgerFilter === 'all') return true;
    if (uiState.friendLedgerFilter === 'settlements') return tx.kind === 'settlement';
    if (tx.kind === 'expense') {
      if (uiState.friendLedgerFilter === 'lent') return tx.paidBy === 'You';
      if (uiState.friendLedgerFilter === 'owe') return tx.paidBy === name;
    }
    return false;
  });

  const fxSummary = computeForeignCurrencySummary();
  const fxNotes = Object.keys(fxSummary)
    .filter(code => (fxSummary[code].byFriend[name] || 0) !== 0)
    .map(code => {
      const val = fxSummary[code].byFriend[name];
      return `<span class="px-2.5 py-1 rounded-full bg-navy/10 text-navy text-[11px] font-bold">${code} balance: ${val > 0 ? '+' : '-'}${fmtMoney(Math.abs(val), code)}</span>`;
    }).join('');

  const netLabel = bal > 0 ? `${name.split(' ')[0]} owes you` : bal < 0 ? `You owe ${name.split(' ')[0]}` : 'All settled up';
  const netCls = bal > 0 ? 'text-positive' : bal < 0 ? 'text-alert' : 'text-muted';
  const netStr = (bal > 0 ? '+' : bal < 0 ? '-' : '') + fmtMoney(absBal, 'INR');

  const chip = (key, lbl) => `
    <button type="button" onclick="setFriendLedgerFilter('${key}')"
      class="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
        uiState.friendLedgerFilter === key ? 'bg-navy text-white' : 'bg-card text-muted border border-black/[0.06]'
      }">${lbl}</button>`;

  container.innerHTML = `
    <header class="shrink-0 bg-surface/95 backdrop-blur-md border-b border-black/[0.06] pt-safe">
      <div class="max-w-md mx-auto h-16 px-4 flex items-center justify-between">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" aria-label="Go Back" onclick="closeFriendDetail()"
            class="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-navy hover:bg-surface-low active:scale-95">
            <span class="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <h1 class="text-base font-extrabold text-navy truncate">Friend Balance</h1>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" aria-label="Edit Friend" onclick="openEditFriend('${escHtml(name)}')"
            class="w-9 h-9 rounded-full bg-card border border-black/[0.06] flex items-center justify-center text-navy active:scale-95">
            <span class="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <button type="button" aria-label="Remove Friend" onclick="confirmDeleteFriend('${escHtml(name)}')"
            class="w-9 h-9 rounded-full bg-card border border-black/[0.06] flex items-center justify-center text-alert active:scale-95">
            <span class="material-symbols-outlined text-[18px]">person_remove</span>
          </button>
        </div>
      </div>
    </header>
    <div class="flex-1 overflow-y-auto px-4 py-4 pb-12">
      <div class="max-w-md mx-auto flex flex-col gap-4">
        <!-- Hero Profile + Balance Box -->
        <div class="rounded-3xl bg-card p-5 shadow-card-sm border border-black/[0.04] flex flex-col gap-4">
          <div class="flex items-center gap-3.5">
            <div class="w-14 h-14 rounded-full flex items-center justify-center text-lg font-extrabold shrink-0 shadow-sm" style="background:${pair[0]};color:${pair[1]}">${escHtml(initials(name))}</div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <h2 class="text-lg font-extrabold text-navy truncate">${escHtml(name)}</h2>
                <span class="px-2 py-0.5 rounded-full bg-teal/15 text-teal text-[10px] font-bold shrink-0">UPI Verified</span>
              </div>
              <p class="text-xs text-muted truncate mt-0.5">${escHtml(contactLine)}</p>
            </div>
          </div>

          <div class="p-4 rounded-2xl bg-surface-low flex items-center justify-between gap-3">
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-muted">${escHtml(netLabel)}</span>
              <div class="text-2xl font-extrabold num mt-0.5 ${netCls}">${netStr}</div>
            </div>
            <button type="button" onclick="openSettleUp('${escHtml(name)}')"
              class="px-4 py-2.5 rounded-full ${bal !== 0 ? 'bg-navy text-white' : 'bg-card text-navy border border-black/10'} text-xs font-extrabold active:scale-95 shadow-sm">
              ${bal !== 0 ? 'Settle Up' : 'Record Pay'}
            </button>
          </div>
          ${fxNotes ? `<div class="flex flex-wrap gap-1.5">${fxNotes}</div>` : ''}

          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" onclick="openQrModal('${escHtml(name)}')"
              class="py-2.5 px-3 rounded-xl bg-surface-low text-navy text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95">
              <span class="material-symbols-outlined text-[17px] text-teal">qr_code_2</span>View UPI QR
            </button>
            <button type="button" onclick="sendFriendNudge('${escHtml(name)}')"
              class="py-2.5 px-3 rounded-xl bg-secondary-container text-on-secondary-container text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95">
              <span class="material-symbols-outlined text-[17px]">notifications_active</span>Send Nudge
            </button>
          </div>
        </div>

        <!-- Shared Circles -->
        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-bold uppercase tracking-wider text-muted px-1">Shared Circles (${sharedGroups.length})</h3>
          ${sharedGroups.length === 0 ? `
            <div class="p-3.5 rounded-2xl bg-card text-xs text-muted shadow-card-sm">Direct 1-on-1 contact only</div>
          ` : `
            <div class="flex items-center gap-2 overflow-x-auto pb-1">
              ${sharedGroups.map(g => `
                <button type="button" onclick="openGroupDetail('${escHtml(g)}')"
                  class="shrink-0 px-3.5 py-2 rounded-xl bg-card shadow-card-sm border border-black/[0.04] text-xs font-bold text-navy flex items-center gap-1.5 active:scale-95">
                  <span class="material-symbols-outlined text-[15px] text-teal">groups</span>${escHtml(g)}
                </button>`).join('')}
            </div>
          `}
        </section>

        <!-- Filtered Activity Ledger -->
        <section class="flex flex-col gap-2.5">
          <div class="flex items-center justify-between px-1">
            <h3 class="text-xs font-bold uppercase tracking-wider text-muted">Shared Ledger (${friendTx.length})</h3>
            <button type="button" onclick="openAddExpense('No Group')" class="text-xs font-bold text-teal">+ Add Split</button>
          </div>
          <div class="flex items-center gap-2 overflow-x-auto pb-0.5">
            ${chip('all', 'All')}
            ${chip('lent', 'You lent')}
            ${chip('owe', 'You owe')}
            ${chip('settlements', 'Settlements')}
          </div>
          ${filteredTx.length === 0 ? `
            <div class="p-6 rounded-2xl bg-card text-center text-xs text-muted shadow-card-sm">
              No matching transactions recorded in this view.
            </div>
          ` : filteredTx.map(tx => renderCompactTxRow(tx)).join('')}
        </section>
      </div>
    </div>`;
}

function confirmDeleteFriend(friendName) {
  const { FRIEND_BALANCES, fmtMoney, deleteFriend } = eq();
  const bal = FRIEND_BALANCES[friendName] || 0;
  const warn = bal !== 0
    ? `${friendName} has a pending INR balance of ${fmtMoney(Math.abs(bal), 'INR')}. Removing this friend will clear that balance from your dashboard.`
    : `Remove ${friendName} from your friends list? Shared expense records remain intact.`;
  openConfirmDialog({
    title: `Remove ${friendName}?`,
    message: warn,
    confirmLabel: 'Remove Friend',
    dangerous: true,
    onConfirm: () => {
      deleteFriend(friendName);
      closeFriendDetail();
    },
  });
}

// ════════════════════════════════════════════
// EXPENSE & SETTLEMENT DETAILS SCREEN
// ════════════════════════════════════════════
function renderCompactTxRow(tx) {
  const { fmtMoney, escHtml } = eq();
  const code = tx.currency || 'INR';
  if (tx.kind === 'settlement') {
    const iPaid = tx.direction === 'i_paid';
    return `
      <article onclick="openExpenseDetail('${escHtml(tx.id)}')"
        class="p-3.5 rounded-2xl bg-card shadow-card-sm border border-black/[0.04] flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-teal/15 text-teal flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[20px]">handshake</span>
          </div>
          <div class="min-w-0">
            <p class="text-xs font-bold text-navy truncate">Settlement · ${escHtml(tx.friend)}</p>
            <p class="text-[11px] text-muted truncate">${iPaid ? 'You paid' : tx.friend + ' paid'} · ${escHtml(tx.methodLabel)} · ${escHtml(tx.date || '')}</p>
          </div>
        </div>
        <span class="text-xs font-extrabold num ${iPaid ? 'text-alert' : 'text-positive'} shrink-0">${iPaid ? '-' : '+'}${fmtMoney(tx.amountPaise, code)}</span>
      </article>`;
  }
  const paidByYou = tx.paidBy === 'You';
  const netAmt = paidByYou ? (tx.othersOwedPaise || 0) : (tx.mySharePaise || 0);
  return `
    <article onclick="openExpenseDetail('${escHtml(tx.id)}')"
      class="p-3.5 rounded-2xl bg-card shadow-card-sm border border-black/[0.04] flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-xl ${paidByYou ? 'bg-navy text-white' : 'bg-surface-low text-navy'} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[19px]">receipt_long</span>
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-navy truncate">${escHtml(tx.name)}${code !== 'INR' ? ` (${escHtml(code)})` : ''}</p>
          <p class="text-[11px] text-muted truncate">Paid by ${escHtml(tx.paidBy)} · ${escHtml(tx.date || '')}</p>
        </div>
      </div>
      <div class="text-right shrink-0">
        <span class="text-xs font-extrabold num block ${paidByYou ? 'text-positive' : 'text-alert'}">${paidByYou ? '+' : '-'}${fmtMoney(netAmt, code)}</span>
        <span class="text-[10px] text-muted">${fmtMoney(tx.totalPaise, code)}</span>
      </div>
    </article>`;
}

function openExpenseDetail(txId) {
  const { getTransactionById } = eq();
  const tx = getTransactionById(txId);
  if (!tx) {
    window.showToast('Transaction details not found');
    return;
  }
  uiState.openTxId = txId;
  renderExpenseDetail();
  showOverlay('expense-detail-overlay', true);
}

function closeExpenseDetail() {
  uiState.openTxId = null;
  hideOverlay('expense-detail-overlay');
}

function renderExpenseDetail() {
  const { getTransactionById, fmtMoney, escHtml, initials, AVATAR_COLORS } = eq();
  const tx = getTransactionById(uiState.openTxId);
  if (!tx) return;
  const container = document.getElementById('expense-detail-overlay');
  if (!container) return;

  const curCode = tx.currency || 'INR';
  if (tx.kind === 'settlement') {
    const iPaid = tx.direction === 'i_paid';
    container.innerHTML = `
      <header class="shrink-0 bg-surface/95 backdrop-blur-md border-b border-black/[0.06] pt-safe">
        <div class="max-w-md mx-auto h-16 px-4 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <button type="button" aria-label="Go Back" onclick="closeExpenseDetail()" class="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-navy hover:bg-surface-low active:scale-95">
              <span class="material-symbols-outlined text-[22px]">arrow_back</span>
            </button>
            <h1 class="text-base font-extrabold text-navy">Settlement Details</h1>
          </div>
          <button type="button" aria-label="Delete Settlement" onclick="confirmDeleteTransaction('${escHtml(tx.id)}')"
            class="w-9 h-9 rounded-full bg-alert/10 text-alert flex items-center justify-center active:scale-95">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </header>
      <div class="flex-1 overflow-y-auto px-4 py-5 pb-12">
        <div class="max-w-md mx-auto flex flex-col gap-4">
          <div class="rounded-3xl bg-navy text-white p-5 shadow-card flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <span class="px-2.5 py-0.5 rounded-full bg-teal/20 text-teal text-[11px] font-bold">${escHtml(tx.methodLabel)} · ${escHtml(curCode)}</span>
              <span class="text-xs text-white/60">${escHtml(tx.date || '')} ${escHtml(tx.timeLabel || '')}</span>
            </div>
            <div class="text-3xl font-extrabold num">${fmtMoney(tx.amountPaise, curCode)}</div>
            <p class="text-xs text-white/80">${iPaid ? `You paid ${escHtml(tx.friend)}` : `${escHtml(tx.friend)} paid you`}${tx.group ? ' · ' + escHtml(tx.group) : ''}</p>
          </div>
          ${tx.note ? `<div class="rounded-2xl bg-card p-4 shadow-card-sm"><span class="text-[11px] font-bold uppercase text-muted">Note</span><p class="text-sm text-navy mt-1">${escHtml(tx.note)}</p></div>` : ''}
          <button type="button" onclick="confirmDeleteTransaction('${escHtml(tx.id)}')"
            class="w-full py-3.5 rounded-2xl bg-error-container text-on-error-container text-xs font-extrabold active:scale-95">
            Reverse & Delete Settlement
          </button>
        </div>
      </div>`;
    return;
  }

  const paidByYou = tx.paidBy === 'You';
  const participants = (tx.participants || []).filter(p => p.checked);
  const sumChecked = participants.reduce((s, p) => s + (p.computedPaise || 0), 0);
  const exactParity = sumChecked === tx.totalPaise;
  const splitLabel = tx.splitMode === 'unequally' ? 'Unequal Amounts' : tx.splitMode === 'shares' ? 'By Shares' : 'Equal Split';

  container.innerHTML = `
    <header class="shrink-0 bg-surface/95 backdrop-blur-md border-b border-black/[0.06] pt-safe">
      <div class="max-w-md mx-auto h-16 px-4 flex items-center justify-between">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" aria-label="Go Back" onclick="closeExpenseDetail()"
            class="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-navy hover:bg-surface-low active:scale-95">
            <span class="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <h1 class="text-base font-extrabold text-navy truncate">Expense Details</h1>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="exp-edit-btn" aria-label="Edit Expense" onclick="openEditExpense('${escHtml(tx.id)}')"
            class="px-3 py-1.5 rounded-full bg-card border border-black/[0.08] text-navy text-xs font-bold flex items-center gap-1 active:scale-95">
            <span class="material-symbols-outlined text-[16px]">edit</span>Edit
          </button>
          <button type="button" id="exp-delete-btn" aria-label="Delete Expense" onclick="confirmDeleteTransaction('${escHtml(tx.id)}')"
            class="w-9 h-9 rounded-full bg-alert/10 text-alert flex items-center justify-center active:scale-95">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>
    </header>
    <div class="flex-1 overflow-y-auto px-4 py-4 pb-12">
      <div class="max-w-md mx-auto flex flex-col gap-4">
        <!-- Hero Card -->
        <div class="rounded-3xl bg-card p-5 shadow-card-sm border border-black/[0.04] flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-teal/15 text-teal text-[11px] font-bold">${escHtml(tx.category || 'Expense')}</span>
            <button type="button" onclick="openGroupDetail('${escHtml(tx.group)}')" class="px-2.5 py-0.5 rounded-full bg-surface-low text-navy text-[11px] font-bold">
              ${escHtml(tx.group || 'No Group')}
            </button>
          </div>
          <div>
            <h2 class="text-xl font-extrabold text-navy leading-tight">${escHtml(tx.name)}</h2>
            <p class="text-xs text-muted mt-1">${escHtml(tx.date || '')} · ${escHtml(tx.timeLabel || '')} · ${splitLabel}</p>
          </div>
          <div class="flex items-baseline justify-between pt-2 border-t border-black/[0.05]">
            <span class="text-3xl font-extrabold text-navy num">${fmtMoney(tx.totalPaise, curCode)}</span>
            <span class="px-2.5 py-1 rounded-full bg-navy/10 text-navy text-[11px] font-bold">${escHtml(curCode)}</span>
          </div>
          <p class="text-xs font-semibold text-navy">Paid by <span class="text-teal font-extrabold">${tx.paidBy === 'You' ? 'You (Kabir Mehta)' : escHtml(tx.paidBy)}</span></p>
        </div>

        <!-- Personal Position -->
        <div class="rounded-2xl bg-navy text-white p-4 shadow-card-sm flex items-center justify-between gap-3">
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider text-white/60">Your Personal Position</span>
            <p class="text-lg font-extrabold num mt-0.5 ${paidByYou ? 'text-teal' : 'text-alert'}">
              ${paidByYou ? `+${fmtMoney(tx.othersOwedPaise || 0, curCode)} lent` : `-${fmtMoney(tx.mySharePaise || 0, curCode)} owed`}
            </p>
            <p class="text-[11px] text-white/70 mt-0.5">Your share: ${fmtMoney(tx.mySharePaise || 0, curCode)}</p>
          </div>
          <div class="px-3 py-1.5 rounded-xl bg-white/10 text-right">
            <span class="text-[10px] text-white/60 block">Participants</span>
            <span class="text-sm font-extrabold text-white">${participants.length} ways</span>
          </div>
        </div>

        <!-- Split Breakdown -->
        <div class="rounded-2xl bg-card p-4 shadow-card-sm flex flex-col gap-2.5">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold uppercase tracking-wider text-muted">Split Breakdown</h3>
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${exactParity ? 'bg-positive/10 text-positive' : 'bg-alert/10 text-alert'} text-[10px] font-bold">
              <span class="material-symbols-outlined text-[12px]">${exactParity ? 'verified' : 'error'}</span>
              ${exactParity ? 'Parity Verified' : 'Check Sum'}
            </span>
          </div>
          <div class="divide-y divide-black/[0.05]">
            ${participants.map(p => {
              const pair = AVATAR_COLORS[p.name] || ['#20B89A', '#ffffff'];
              const pct = tx.totalPaise > 0 ? ((p.computedPaise / tx.totalPaise) * 100).toFixed(1) : '0.0';
              const isPayer = p.name === tx.paidBy;
              return `
                <div class="py-2.5 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style="background:${pair[0]};color:${pair[1]}">${escHtml(initials(p.name))}</div>
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-navy truncate">${p.name === 'You' ? 'You (Kabir)' : escHtml(p.name)} ${isPayer ? '· Payer' : ''}</p>
                      <p class="text-[10px] text-muted">${pct}%${tx.splitMode === 'shares' ? ` · ${p.shares || 1} share(s)` : ''}</p>
                    </div>
                  </div>
                  <span class="text-xs font-extrabold text-navy num">${fmtMoney(p.computedPaise, curCode)}</span>
                </div>`;
            }).join('')}
          </div>
        </div>

        ${tx.note ? `
          <div class="rounded-2xl bg-card p-4 shadow-card-sm">
            <span class="text-[11px] font-bold uppercase tracking-wider text-muted">Notes</span>
            <p class="text-xs text-navy mt-1 leading-relaxed">${escHtml(tx.note)}</p>
          </div>` : ''}

        <!-- Footer Actions -->
        <div class="flex gap-2.5 pt-1">
          <button type="button" onclick="openEditExpense('${escHtml(tx.id)}')"
            class="flex-1 py-3.5 rounded-2xl bg-navy text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95">
            <span class="material-symbols-outlined text-[16px] text-teal">edit</span>Edit Expense
          </button>
          <button type="button" onclick="confirmDeleteTransaction('${escHtml(tx.id)}')"
            class="flex-1 py-3.5 rounded-2xl bg-error-container text-on-error-container text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95">
            <span class="material-symbols-outlined text-[16px]">delete</span>Delete Expense
          </button>
        </div>
      </div>
    </div>`;
}

function confirmDeleteTransaction(txId) {
  const { getTransactionById, fmtMoney, deleteTransaction } = eq();
  const tx = getTransactionById(txId);
  if (!tx) return;
  const code = tx.currency || 'INR';
  const label = tx.kind === 'settlement' ? `Settlement · ${tx.friend}` : tx.name;
  const amt = tx.kind === 'settlement' ? fmtMoney(tx.amountPaise, code) : fmtMoney(tx.totalPaise, code);
  openConfirmDialog({
    title: `Delete "${label}"?`,
    message: `This will remove ${label} (${amt}) and reverse its balance changes immediately.`,
    confirmLabel: 'Delete',
    dangerous: true,
    onConfirm: () => {
      deleteTransaction(txId);
      closeExpenseDetail();
    },
  });
}

// ════════════════════════════════════════════
// PROFILE & SETTINGS SCREEN
// ════════════════════════════════════════════
function applyProfileToHeader() {
  const { PERSISTED, initials } = eq();
  const name = PERSISTED.settings?.profileName || 'Kabir Mehta';
  const first = name.split(' ')[0] || 'Kabir';
  const greet = document.getElementById('header-greeting');
  if (greet) greet.textContent = `Hi, ${first} 👋`;
  const initEl = document.getElementById('header-profile-initials');
  if (initEl) initEl.textContent = initials(name);
}

function openProfileSettings() {
  renderProfileSettings();
  showOverlay('profile-overlay', true);
}

function closeProfileSettings() {
  uiState.profileEditing = false;
  hideOverlay('profile-overlay');
}

function toggleProfileEdit() {
  uiState.profileEditing = !uiState.profileEditing;
  renderProfileSettings();
}

function saveProfileDetails() {
  const { PERSISTED, savePersistedState, isCloudMode } = eq();
  const name = document.getElementById('prof-name-inp')?.value.trim();
  const handle = document.getElementById('prof-handle-inp')?.value.trim();
  const upi = document.getElementById('prof-upi-inp')?.value.trim();
  const email = document.getElementById('prof-email-inp')?.value.trim();
  const phone = document.getElementById('prof-phone-inp')?.value.trim();

  if (!name) { window.showToast('Name cannot be empty'); return; }
  PERSISTED.settings.profileName = name;
  if (handle) PERSISTED.settings.profileHandle = handle;
  if (upi) PERSISTED.settings.profileUpi = upi;
  if (email) PERSISTED.settings.profileEmail = email;
  if (phone) PERSISTED.settings.profilePhone = phone;

  uiState.profileEditing = false;
  if (!isCloudMode?.()) savePersistedState();
  window._EQ_enqueueCloud?.('UPDATE_PROFILE_SETTINGS', 'profile_settings', PERSISTED.settings);
  applyProfileToHeader();
  renderProfileSettings();
  window.showToast('Profile updated');
}

function updateSettingField(key, value) {
  const { PERSISTED, savePersistedState, isCloudMode } = eq();
  PERSISTED.settings[key] = value;
  if (!isCloudMode?.()) savePersistedState();
  window._EQ_enqueueCloud?.('UPDATE_PROFILE_SETTINGS', 'profile_settings', PERSISTED.settings);
  renderProfileSettings();
  if (key === 'defaultCurrency') window.showToast(`Default expense currency set to ${value}`);
}

function copyTextSafe(text, toastMsg = 'Copied!') {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).then(() => window.showToast(toastMsg)).catch(() => window.showToast(toastMsg));
  } else {
    window.showToast(toastMsg);
  }
}

function confirmResetDemoData() {
  const { clearPersistedState } = eq();
  openConfirmDialog({
    title: 'Reset All Local Data?',
    message: 'This clears all created groups, friends, expenses, settlements, and settings on this device and restores the initial sample dataset.',
    confirmLabel: 'Reset Demo',
    dangerous: true,
    onConfirm: () => {
      clearPersistedState(true);
    },
  });
}

function renderProfileSettings() {
  const { PERSISTED, GROUP_MEMBERS, FRIEND_BALANCES, SUPPORTED_CURRENCIES, escHtml, initials } = eq();
  const s = PERSISTED.settings || {};
  const container = document.getElementById('profile-overlay');
  if (!container) return;

  const groupCount = Object.keys(GROUP_MEMBERS).filter(k => k !== 'No Group').length;
  const friendCount = Object.keys(FRIEND_BALANCES).length;

  container.innerHTML = `
    <header class="shrink-0 bg-surface/95 backdrop-blur-md border-b border-black/[0.06] pt-safe">
      <div class="max-w-md mx-auto h-16 px-4 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <button type="button" aria-label="Go Back" onclick="closeProfileSettings()"
            class="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-navy hover:bg-surface-low active:scale-95">
            <span class="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <h1 class="text-base font-extrabold text-navy">Profile &amp; Settings</h1>
        </div>
        <button type="button" onclick="openHelpSupport()"
          class="px-3 py-1.5 rounded-full bg-teal/10 text-teal text-xs font-bold flex items-center gap-1 active:scale-95">
          <span class="material-symbols-outlined text-[15px]">help</span>Help
        </button>
      </div>
    </header>
    <div class="flex-1 overflow-y-auto px-4 py-4 pb-12">
      <div class="max-w-md mx-auto flex flex-col gap-4">
        <!-- Hero Profile Card -->
        <div class="rounded-3xl bg-card p-5 shadow-card-sm border border-black/[0.04] flex flex-col gap-3">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="w-16 h-16 rounded-full bg-navy text-white text-xl font-extrabold flex items-center justify-center shrink-0 shadow-md">${escHtml(initials(s.profileName || 'Kabir Mehta'))}</div>
              <div class="min-w-0">
                <h2 class="text-lg font-extrabold text-navy truncate">${escHtml(s.profileName || 'Kabir Mehta')}</h2>
                <p class="text-xs text-muted truncate">${escHtml(s.profileHandle || '@kabir.equalify')}</p>
                <span class="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-teal/15 text-teal text-[10px] font-bold">
                  <span class="material-symbols-outlined text-[12px]">verified</span>Local Ledger Account
                </span>
              </div>
            </div>
            <button type="button" onclick="toggleProfileEdit()"
              class="px-3 py-1.5 rounded-full bg-surface-low text-navy text-xs font-bold flex items-center gap-1 shrink-0 active:scale-95">
              <span class="material-symbols-outlined text-[15px]">${uiState.profileEditing ? 'close' : 'edit'}</span>
              ${uiState.profileEditing ? 'Cancel' : 'Edit'}
            </button>
          </div>
          ${uiState.profileEditing ? `
            <div class="flex flex-col gap-2.5 pt-2 border-t border-black/[0.06]">
              <input id="prof-name-inp" type="text" value="${escHtml(s.profileName || '')}" placeholder="Full Name"
                class="w-full px-3 py-2.5 rounded-xl bg-surface-low text-xs font-bold text-navy focus:outline-none border border-black/[0.06]">
              <input id="prof-handle-inp" type="text" value="${escHtml(s.profileHandle || '')}" placeholder="Handle (@name)"
                class="w-full px-3 py-2.5 rounded-xl bg-surface-low text-xs font-semibold text-navy focus:outline-none border border-black/[0.06]">
              <input id="prof-upi-inp" type="text" value="${escHtml(s.profileUpi || '')}" placeholder="Default UPI ID"
                class="w-full px-3 py-2.5 rounded-xl bg-surface-low text-xs font-semibold text-navy focus:outline-none border border-black/[0.06]">
              <div class="grid grid-cols-2 gap-2">
                <input id="prof-email-inp" type="email" value="${escHtml(s.profileEmail || '')}" placeholder="Email"
                  class="w-full px-3 py-2.5 rounded-xl bg-surface-low text-xs font-semibold text-navy focus:outline-none border border-black/[0.06]">
                <input id="prof-phone-inp" type="tel" value="${escHtml(s.profilePhone || '')}" placeholder="Phone"
                  class="w-full px-3 py-2.5 rounded-xl bg-surface-low text-xs font-semibold text-navy focus:outline-none border border-black/[0.06]">
              </div>
              <button type="button" onclick="saveProfileDetails()" class="py-2.5 rounded-xl bg-navy text-white text-xs font-extrabold active:scale-95">Save Profile</button>
            </div>
          ` : `
            <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted pt-1">
              <span class="flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">mail</span>${escHtml(s.profileEmail || '')}</span>
              <span class="flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">call</span>${escHtml(s.profilePhone || '')}</span>
            </div>
          `}
        </div>

        <!-- Account Summary -->
        <div class="grid grid-cols-3 gap-2.5">
          <div class="rounded-2xl bg-card p-3 shadow-card-sm text-center">
            <span class="text-lg font-extrabold text-navy block">${groupCount}</span>
            <span class="text-[10px] font-bold text-muted uppercase">Active Circles</span>
          </div>
          <div class="rounded-2xl bg-card p-3 shadow-card-sm text-center">
            <span class="text-lg font-extrabold text-navy block">${friendCount}</span>
            <span class="text-[10px] font-bold text-muted uppercase">Friends Linked</span>
          </div>
          <div class="rounded-2xl bg-card p-3 shadow-card-sm text-center">
            <span class="text-xs font-extrabold text-teal block mt-1">UPI Ready</span>
            <span class="text-[10px] text-muted truncate block mt-0.5">Local Device</span>
          </div>
        </div>

        <!-- Default UPI ID Banner -->
        <div class="rounded-2xl bg-card p-4 shadow-card-sm flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 rounded-full bg-teal/15 text-teal flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[20px]">account_balance</span>
            </div>
            <div class="min-w-0">
              <span class="text-xs font-bold text-navy block">Default UPI ID</span>
              <span class="text-xs text-muted truncate block">${escHtml(s.profileUpi || 'kabir@okhdfcbank')}</span>
            </div>
          </div>
          <button type="button" onclick="copyTextSafe('${escHtml(s.profileUpi || 'kabir@okhdfcbank')}','UPI ID copied!')"
            class="px-3 py-1.5 rounded-full bg-surface-low text-navy text-xs font-bold active:scale-95 shrink-0">
            Copy VPA
          </button>
        </div>

        <!-- Preferences -->
        <section class="flex flex-col gap-2">
          <h3 class="text-[11px] font-bold uppercase tracking-wider text-muted px-1">Preferences</h3>
          <div class="rounded-2xl bg-card shadow-card-sm divide-y divide-black/[0.05] overflow-hidden">
            <div class="p-4 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-surface-low flex items-center justify-center text-navy">
                  <span class="material-symbols-outlined text-[18px]">currency_rupee</span>
                </div>
                <div>
                  <span class="text-sm font-bold text-navy block">Default Expense Currency</span>
                  <span class="text-[11px] text-muted">Multi-currency totals never mix</span>
                </div>
              </div>
              <select aria-label="Default Currency" onchange="updateSettingField('defaultCurrency', this.value)"
                class="px-2.5 py-1.5 rounded-xl bg-surface-low text-xs font-bold text-navy border border-black/[0.06] focus:outline-none">
                ${Object.values(SUPPORTED_CURRENCIES).map(c => `<option value="${c.code}" ${s.defaultCurrency === c.code ? 'selected' : ''}>${c.code} ${c.symbol}</option>`).join('')}
              </select>
            </div>
            <div class="p-4 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-surface-low flex items-center justify-center text-navy">
                  <span class="material-symbols-outlined text-[18px]">notifications_active</span>
                </div>
                <div>
                  <span class="text-sm font-bold text-navy block">Reminder Badges</span>
                  <span class="text-[11px] text-muted">Show pending balance nudges</span>
                </div>
              </div>
              <button type="button" role="switch" aria-checked="${s.remindersEnabled ? 'true' : 'false'}"
                onclick="updateSettingField('remindersEnabled', ${!s.remindersEnabled})"
                class="w-12 h-7 rounded-full p-0.5 transition-colors flex items-center ${s.remindersEnabled ? 'bg-teal' : 'bg-surface-high'}">
                <span class="w-6 h-6 rounded-full bg-white shadow-sm transform transition-transform ${s.remindersEnabled ? 'translate-x-5' : 'translate-x-0'}"></span>
              </button>
            </div>
            <div class="p-4 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-surface-low flex items-center justify-center text-navy">
                  <span class="material-symbols-outlined text-[18px]">fingerprint</span>
                </div>
                <div>
                  <span class="text-sm font-bold text-navy block">App Lock Preference</span>
                  <span class="text-[11px] text-muted">Require device unlock on resume</span>
                </div>
              </div>
              <button type="button" role="switch" aria-checked="${s.biometricLock ? 'true' : 'false'}"
                onclick="updateSettingField('biometricLock', ${!s.biometricLock})"
                class="w-12 h-7 rounded-full p-0.5 transition-colors flex items-center ${s.biometricLock ? 'bg-teal' : 'bg-surface-high'}">
                <span class="w-6 h-6 rounded-full bg-white shadow-sm transform transition-transform ${s.biometricLock ? 'translate-x-5' : 'translate-x-0'}"></span>
              </button>
            </div>
          </div>
        </section>

        <!-- Data & Support -->
        <section class="flex flex-col gap-2">
          <h3 class="text-[11px] font-bold uppercase tracking-wider text-muted px-1">Data &amp; Support</h3>
          <div class="rounded-2xl bg-card shadow-card-sm divide-y divide-black/[0.05] overflow-hidden">
            <button type="button" onclick="openExportModal()" class="w-full p-4 flex items-center justify-between text-left hover:bg-surface-low/60">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-surface-low flex items-center justify-center text-navy">
                  <span class="material-symbols-outlined text-[18px]">file_download</span>
                </div>
                <div>
                  <span class="text-sm font-bold text-navy block">Export Split Data</span>
                  <span class="text-[11px] text-muted">PDF Print, CSV &amp; JSON backup</span>
                </div>
              </div>
              <span class="material-symbols-outlined text-muted text-[18px]">chevron_right</span>
            </button>
            <button type="button" onclick="openHelpSupport()" class="w-full p-4 flex items-center justify-between text-left hover:bg-surface-low/60">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-full bg-surface-low flex items-center justify-center text-navy">
                  <span class="material-symbols-outlined text-[18px]">support_agent</span>
                </div>
                <div>
                  <span class="text-sm font-bold text-navy block">Help &amp; Support Hub</span>
                  <span class="text-[11px] text-muted">Split math FAQs &amp; issue reporting</span>
                </div>
              </div>
              <span class="material-symbols-outlined text-muted text-[18px]">chevron_right</span>
            </button>
          </div>
        </section>

        <!-- Cloud Sync & Google Account Section -->
        ${typeof window.renderProfileCloudCardHTML === 'function' ? window.renderProfileCloudCardHTML() : ''}

        <button type="button" id="prof-reset-btn" onclick="confirmResetDemoData()"
          class="w-full py-3.5 rounded-2xl bg-error-container text-on-error-container text-xs font-extrabold flex items-center justify-center gap-2 active:scale-95 transition-transform">
          <span class="material-symbols-outlined text-[18px]">restart_alt</span>
          Reset Local Ledger to Demo Data
        </button>
        <p class="text-center text-[11px] text-muted pb-2">Equalify Android v2.5 · Supabase Cloud + Local v1</p>
      </div>
    </div>`;
}

// ════════════════════════════════════════════
// HELP & SUPPORT SCREEN
// ════════════════════════════════════════════
const HELP_FAQS = [
  {
    id: 'faq1',
    topic: 'splits',
    q: 'How does Equalify calculate unequal and share-based splits?',
    a: 'Equalify computes all INR amounts as exact integer paise (and foreign currencies in exact minor units). When dividing unequally divisible totals or share ratios, any remainder is allocated 1 minor unit at a time using largest-remainder rounding so member shares always sum to the exact expense total.',
  },
  {
    id: 'faq2',
    topic: 'upi',
    q: 'How do partial and full settlements work?',
    a: 'Open Settle Up from any friend card, Friend Details, or Home. Choose Full Balance, 50%, or enter a custom amount. Equalify updates both the friend balance and the associated group balance immediately on-device.',
  },
  {
    id: 'faq3',
    topic: 'groups',
    q: 'What happens if I edit or delete a group or friend?',
    a: 'If a group or friend has an active non-zero balance, Equalify asks for explicit confirmation before removal so no balances are dropped accidentally.',
  },
  {
    id: 'faq4',
    topic: 'export',
    q: 'Can different currencies be mixed together?',
    a: 'No. Equalify keeps each transaction in its original currency and never sums different currencies together directly. Non-INR expenses appear under dedicated per-currency badges alongside INR balances.',
  },
  {
    id: 'faq5',
    topic: 'export',
    q: 'How do I export activity reports to PDF or CSV?',
    a: 'Open Activity -> tap the Download icon (or go to Profile & Settings -> Export Split Data). You can filter by date range, preview the ledger summary, download a CSV spreadsheet, export JSON, or print/save a PDF.',
  },
];

function openHelpSupport() {
  renderHelpSupport();
  showOverlay('help-overlay', true);
}

function closeHelpSupport() {
  uiState.supportOpen = false;
  hideOverlay('help-overlay');
}

function setHelpTopic(topic) {
  uiState.helpTopic = topic;
  renderHelpSupport();
}

function toggleAllFaqs() {
  uiState.helpExpandedAll = !uiState.helpExpandedAll;
  renderHelpSupport();
}

function submitSupportTicket() {
  const { PERSISTED, savePersistedState, isCloudMode } = eq();
  const subj = document.getElementById('help-ticket-subject')?.value.trim();
  const msg = document.getElementById('help-ticket-msg')?.value.trim();
  if (!subj || !msg) {
    window.showToast('Please enter both a subject and description');
    return;
  }
  PERSISTED.settings.supportTickets = PERSISTED.settings.supportTickets || [];
  PERSISTED.settings.supportTickets.unshift({
    id: 'EQ-' + Math.floor(1000 + Math.random() * 9000),
    subject: subj,
    message: msg,
    createdAt: new Date().toISOString(),
  });
  if (!isCloudMode?.()) savePersistedState();
  window._EQ_enqueueCloud?.('UPDATE_PROFILE_SETTINGS', 'profile_settings', PERSISTED.settings);
  uiState.supportOpen = false;
  renderHelpSupport();
  window.showToast('Support note saved');
}

function filterHelpFaqsUI() {
  const q = (document.getElementById('help-faq-search')?.value || '').trim().toLowerCase();
  const items = document.querySelectorAll('#help-faq-list .faq-row');
  let count = 0;
  items.forEach(el => {
    const matchTopic = uiState.helpTopic === 'all' || el.dataset.topic === uiState.helpTopic;
    const matchText = !q || el.innerText.toLowerCase().includes(q);
    const show = matchTopic && matchText;
    el.style.display = show ? '' : 'none';
    if (show) count++;
  });
  const empty = document.getElementById('help-faq-empty');
  if (empty) empty.classList.toggle('hidden', count > 0);
}

function renderHelpSupport() {
  const { PERSISTED, escHtml } = eq();
  const container = document.getElementById('help-overlay');
  if (!container) return;
  const tickets = PERSISTED.settings?.supportTickets || [];

  const topicBtn = (k, lbl) => `
    <button type="button" onclick="setHelpTopic('${k}')"
      class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold ${
        uiState.helpTopic === k ? 'bg-navy text-white' : 'bg-card text-muted border border-black/[0.06]'
      }">${lbl}</button>`;

  container.innerHTML = `
    <header class="shrink-0 bg-surface/95 backdrop-blur-md border-b border-black/[0.06] pt-safe">
      <div class="max-w-md mx-auto h-16 px-4 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <button type="button" aria-label="Go Back" onclick="closeHelpSupport()"
            class="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-navy hover:bg-surface-low active:scale-95">
            <span class="material-symbols-outlined text-[22px]">arrow_back</span>
          </button>
          <h1 class="text-base font-extrabold text-navy">Help &amp; Support</h1>
        </div>
        <span class="px-2.5 py-1 rounded-full bg-teal/15 text-teal text-[11px] font-bold">Knowledge Base</span>
      </div>
    </header>
    <div class="flex-1 overflow-y-auto px-4 py-4 pb-12">
      <div class="max-w-md mx-auto flex flex-col gap-4">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-teal">Equalify Guide</span>
          <h2 class="text-xl font-extrabold text-navy mt-0.5">How can we help you?</h2>
          <p class="text-xs text-muted mt-0.5">Search answers about split rounding, multi-currency rules, and local backups.</p>
        </div>

        <div class="relative">
          <span class="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-muted text-[20px]">search</span>
          <input id="help-faq-search" type="text" placeholder="Search questions or keywords..." oninput="filterHelpFaqsUI()"
            class="w-full h-11 pl-10 pr-4 rounded-xl bg-card text-sm text-navy placeholder:text-muted shadow-card-sm border border-black/[0.05] focus:outline-none">
        </div>

        <div class="flex items-center gap-2 overflow-x-auto pb-1">
          ${topicBtn('all', 'All Topics')}
          ${topicBtn('splits', 'Splits & Math')}
          ${topicBtn('upi', 'UPI & Settle Up')}
          ${topicBtn('groups', 'Groups')}
          ${topicBtn('export', 'Currency & Export')}
        </div>

        <div class="flex items-center justify-between px-1">
          <h3 class="text-xs font-bold uppercase tracking-wider text-muted">Frequently Asked</h3>
          <button type="button" onclick="toggleAllFaqs()" class="text-xs font-bold text-teal">${uiState.helpExpandedAll ? 'Collapse all' : 'Expand all'}</button>
        </div>

        <div id="help-faq-list" class="flex flex-col gap-2.5">
          ${HELP_FAQS.map((item, idx) => {
            const open = uiState.helpExpandedAll || idx === 0;
            return `
              <details ${open ? 'open' : ''} data-topic="${item.topic}" class="faq-row rounded-2xl bg-card shadow-card-sm border border-black/[0.04] overflow-hidden">
                <summary class="p-4 text-sm font-bold text-navy cursor-pointer flex items-center justify-between gap-2 list-none">
                  <span>${escHtml(item.q)}</span>
                  <span class="material-symbols-outlined text-[18px] text-muted shrink-0">expand_more</span>
                </summary>
                <div class="px-4 pb-4 text-xs text-muted leading-relaxed border-t border-black/[0.04] pt-2.5">
                  ${escHtml(item.a)}
                </div>
              </details>`;
          }).join('')}
        </div>
        <div id="help-faq-empty" class="hidden p-6 rounded-2xl bg-card text-center text-xs text-muted">No matching FAQ topics found.</div>

        <!-- Local Support Note Form -->
        <section class="rounded-2xl bg-card p-4 shadow-card-sm border border-black/[0.04] flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-teal text-[20px]">bug_report</span>
              <span class="text-sm font-bold text-navy">Report an Issue or Feedback</span>
            </div>
            <button type="button" onclick="uiState.supportOpen = !uiState.supportOpen; renderHelpSupport()"
              class="text-xs font-bold text-teal">${uiState.supportOpen ? 'Close' : 'Open Form'}</button>
          </div>
          ${uiState.supportOpen ? `
            <div class="flex flex-col gap-2.5 pt-1">
              <input id="help-ticket-subject" type="text" placeholder="Subject (e.g. Export formatting question)"
                class="w-full px-3 py-2.5 rounded-xl bg-surface-low text-xs font-bold text-navy border border-black/[0.06] focus:outline-none">
              <textarea id="help-ticket-msg" rows="3" placeholder="Describe your issue or question..."
                class="w-full px-3 py-2.5 rounded-xl bg-surface-low text-xs text-navy border border-black/[0.06] focus:outline-none resize-none"></textarea>
              <button type="button" onclick="submitSupportTicket()"
                class="py-3 rounded-xl bg-navy text-white text-xs font-extrabold active:scale-95">Save Support Note Locally</button>
            </div>
          ` : ''}
          ${tickets.length > 0 ? `
            <div class="border-t border-black/[0.05] pt-2.5 flex flex-col gap-1.5">
              <span class="text-[10px] font-bold uppercase text-muted">Saved Local Notes (${tickets.length})</span>
              ${tickets.slice(0, 3).map(t => `<div class="text-xs text-navy bg-surface-low px-3 py-2 rounded-xl flex justify-between"><span class="font-semibold truncate">${escHtml(t.subject)}</span><span class="text-[10px] text-teal font-bold shrink-0 ml-2">${escHtml(t.id)}</span></div>`).join('')}
            </div>
          ` : ''}
        </section>
      </div>
    </div>`;
  filterHelpFaqsUI();
}

// ════════════════════════════════════════════
// ACTIVITY DATE PICKER SHEET
// ════════════════════════════════════════════
function openDatePicker() {
  const cur = eq().getActivityDateFilter();
  uiState.dpStart = cur.start || '';
  uiState.dpEnd = cur.end || '';
  renderDatePicker();
  showOverlay('dp-overlay', true);
}

function closeDatePicker() {
  hideOverlay('dp-overlay');
}

function selectDatePreset(preset) {
  const today = new Date();
  const iso = d => d.toISOString().slice(0, 10);
  uiState.dpPreset = preset;
  if (preset === 'all') {
    uiState.dpStart = '';
    uiState.dpEnd = '';
  } else if (preset === 'today') {
    uiState.dpStart = iso(today);
    uiState.dpEnd = iso(today);
  } else if (preset === 'week') {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    uiState.dpStart = iso(start);
    uiState.dpEnd = iso(today);
  } else if (preset === 'nov2026') {
    uiState.dpStart = '2026-11-01';
    uiState.dpEnd = '2026-11-30';
  }
  renderDatePicker();
}

function applyDatePicker() {
  const { setActivityDateRange } = eq();
  const start = document.getElementById('dp-start-inp')?.value || uiState.dpStart;
  const end = document.getElementById('dp-end-inp')?.value || uiState.dpEnd;
  let label = 'All Dates';
  if (start && end) {
    label = start === '2026-11-01' && end === '2026-11-30' ? 'Nov 2026' : `${start.slice(5)} → ${end.slice(5)}`;
  } else if (start) {
    label = `From ${start.slice(5)}`;
  } else if (end) {
    label = `Until ${end.slice(5)}`;
  }
  setActivityDateRange(start, end, label);
  closeDatePicker();
  window.showToast(`Date filter: ${label}`);
}

function renderDatePicker() {
  const { getAllTransactions, escHtml } = eq();
  const el = document.getElementById('dp-overlay');
  if (!el) return;
  const start = uiState.dpStart;
  const end = uiState.dpEnd;
  const matching = getAllTransactions().filter(t => (!start || !t.date || t.date >= start) && (!end || !t.date || t.date <= end)).length;

  const presetBtn = (key, label) => `
    <button type="button" onclick="selectDatePreset('${key}')"
      class="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold ${
        uiState.dpPreset === key ? 'bg-navy text-white' : 'bg-surface-low text-muted'
      }">${label}</button>`;

  el.innerHTML = `
    <div class="flex-1 w-full" onclick="closeDatePicker()"></div>
    <div class="w-full max-w-md mx-auto bg-card rounded-t-[28px] shadow-2xl p-5 pb-7 flex flex-col gap-4" onclick="event.stopPropagation()">
      <div class="w-10 h-1 rounded-full bg-surface-high mx-auto -mt-1"></div>
      <div class="flex items-start justify-between">
        <div>
          <h2 class="text-base font-extrabold text-navy">Select Date Range</h2>
          <p class="text-xs text-muted">Filter activity ledger &amp; exports</p>
        </div>
        <button type="button" onclick="closeDatePicker()" class="w-8 h-8 rounded-full bg-surface-low flex items-center justify-center text-muted">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
      <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
        ${presetBtn('all', 'All Dates')}
        ${presetBtn('today', 'Today')}
        ${presetBtn('week', 'Last 7 Days')}
        ${presetBtn('nov2026', 'Nov 2026')}
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="p-3 rounded-xl bg-surface-low">
          <label class="text-[10px] font-bold uppercase text-muted block mb-1">Start Date</label>
          <input id="dp-start-inp" type="date" value="${escHtml(start)}" onchange="uiState.dpStart=this.value; uiState.dpPreset='custom'; renderDatePicker()"
            class="w-full bg-transparent text-xs font-bold text-navy focus:outline-none">
        </div>
        <div class="p-3 rounded-xl bg-teal/10 border border-teal/20">
          <label class="text-[10px] font-bold uppercase text-teal block mb-1">End Date</label>
          <input id="dp-end-inp" type="date" value="${escHtml(end)}" onchange="uiState.dpEnd=this.value; uiState.dpPreset='custom'; renderDatePicker()"
            class="w-full bg-transparent text-xs font-bold text-navy focus:outline-none">
        </div>
      </div>
      <div class="px-3.5 py-2.5 rounded-xl bg-surface-low flex items-center justify-between text-xs">
        <span class="text-muted font-medium">Matching transactions</span>
        <span class="font-extrabold text-navy">${matching} found</span>
      </div>
      <div class="flex gap-2.5">
        <button type="button" onclick="selectDatePreset('all'); applyDatePicker()"
          class="flex-1 py-3 rounded-2xl border border-black/10 bg-surface-low text-xs font-bold text-navy">Clear Filter</button>
        <button type="button" onclick="applyDatePicker()"
          class="flex-[2] py-3 rounded-2xl bg-navy text-white text-xs font-extrabold">Apply Range</button>
      </div>
    </div>`;
}

// ════════════════════════════════════════════
// ACTIVITY EXPORT MODAL (PDF / Print, CSV, JSON)
// ════════════════════════════════════════════
function openExportModal() {
  renderExportModal();
  showOverlay('export-overlay', true);
}

function closeExportModal() {
  hideOverlay('export-overlay');
}

function setExportFormat(fmt) {
  uiState.exportFormat = fmt;
  renderExportModal();
}

function getExportFilteredTx() {
  const { getAllTransactions, getActivityDateFilter } = eq();
  const { start, end } = getActivityDateFilter();
  return getAllTransactions().filter(t => (!start || !t.date || t.date >= start) && (!end || !t.date || t.date <= end));
}

function executeExportReport() {
  const { fmtMoney, PERSISTED, escHtml } = eq();
  const txs = getExportFilteredTx();
  const fmt = uiState.exportFormat;
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (fmt === 'csv') {
    const header = ['Date', 'Type', 'Title', 'Group', 'Paid By', 'Currency', 'Total Amount', 'Your Share', 'Note'];
    const rows = txs.map(t => [
      t.date || '',
      t.kind,
      t.kind === 'settlement' ? `Settlement - ${t.friend}` : t.name,
      t.group || 'No Group',
      t.kind === 'settlement' ? (t.direction === 'i_paid' ? 'You' : t.friend) : t.paidBy,
      t.currency || 'INR',
      ((t.kind === 'settlement' ? t.amountPaise : t.totalPaise) / 100).toFixed(2),
      t.kind === 'settlement' ? ((t.amountPaise || 0) / 100).toFixed(2) : ((t.mySharePaise || 0) / 100).toFixed(2),
      t.note || '',
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equalify-ledger-${dateStamp}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    closeExportModal();
    window.showToast(`Exported ${txs.length} transactions as CSV`);
    return;
  }

  if (fmt === 'json') {
    const jsonStr = JSON.stringify({ exportedAt: new Date().toISOString(), transactions: txs, settings: PERSISTED.settings }, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equalify-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    closeExportModal();
    window.showToast(`Exported ${txs.length} transactions as JSON`);
    return;
  }

  // PDF / Print Report
  const printArea = document.getElementById('print-report-area');
  if (printArea) {
    printArea.innerHTML = `
      <div style="font-family: Plus Jakarta Sans, sans-serif; color:#101C2C;">
        <h1 style="font-size:20px;font-weight:800;margin-bottom:4px;">Equalify Ledger Statement</h1>
        <p style="font-size:12px;color:#535F72;margin-bottom:16px;">Generated ${dateStamp} · ${txs.length} transactions (currencies listed separately)</p>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="border-bottom:2px solid #101C2C;text-align:left;">
              <th style="padding:6px 4px;">Date</th>
              <th style="padding:6px 4px;">Item</th>
              <th style="padding:6px 4px;">Group</th>
              <th style="padding:6px 4px;">Paid By</th>
              <th style="padding:6px 4px;text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${txs.map(t => {
              const c = t.currency || 'INR';
              const amt = t.kind === 'settlement' ? t.amountPaise : t.totalPaise;
              const title = t.kind === 'settlement' ? `Settlement · ${t.friend}` : t.name;
              return `
                <tr style="border-bottom:1px solid #eceef0;">
                  <td style="padding:6px 4px;">${escHtml(t.date || '')}</td>
                  <td style="padding:6px 4px;font-weight:600;">${escHtml(title)}</td>
                  <td style="padding:6px 4px;">${escHtml(t.group || '1-on-1')}</td>
                  <td style="padding:6px 4px;">${escHtml(t.kind === 'settlement' ? (t.direction === 'i_paid' ? 'You' : t.friend) : t.paidBy)}</td>
                  <td style="padding:6px 4px;text-align:right;font-weight:700;">${escHtml(c)} ${fmtMoney(amt, c)}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }
  closeExportModal();
  window.showToast('Opening print/PDF report...');
  setTimeout(() => { try { window.print(); } catch (_) {} }, 150);
}

function renderExportModal() {
  const { fmtMoney, escHtml, getActivityDateFilter } = eq();
  const el = document.getElementById('export-overlay');
  if (!el) return;
  const txs = getExportFilteredTx();
  const { label } = getActivityDateFilter();

  // Compute separate totals per currency (never mixed)
  const spendByCur = {};
  txs.filter(t => t.kind === 'expense').forEach(t => {
    const code = t.currency || 'INR';
    spendByCur[code] = (spendByCur[code] || 0) + (t.totalPaise || 0);
  });

  const fmtCard = (key, title, sub, icon) => `
    <button type="button" onclick="setExportFormat('${key}')"
      class="p-3 rounded-2xl border-2 text-left flex flex-col gap-1 transition-all active:scale-95 ${
        uiState.exportFormat === key ? 'border-teal bg-teal/10' : 'border-black/[0.07] bg-card'
      }">
      <div class="flex items-center justify-between">
        <span class="material-symbols-outlined text-[20px] ${uiState.exportFormat === key ? 'text-teal' : 'text-navy'}">${icon}</span>
        ${uiState.exportFormat === key ? '<span class="material-symbols-outlined text-[16px] text-teal">check_circle</span>' : ''}
      </div>
      <span class="text-xs font-extrabold text-navy mt-1">${title}</span>
      <span class="text-[10px] text-muted">${sub}</span>
    </button>`;

  el.innerHTML = `
    <div class="flex-1 w-full" onclick="closeExportModal()"></div>
    <div class="w-full max-w-md mx-auto bg-card rounded-t-[28px] shadow-2xl p-5 pb-7 flex flex-col gap-4 max-h-[88vh] overflow-y-auto" onclick="event.stopPropagation()">
      <div class="w-10 h-1 rounded-full bg-surface-high mx-auto -mt-1"></div>
      <div class="flex items-start justify-between">
        <div>
          <h2 class="text-base font-extrabold text-navy">Export Activity Report</h2>
          <p class="text-xs text-muted">Download ledger statement (${escHtml(label || 'All Dates')})</p>
        </div>
        <button type="button" onclick="closeExportModal()" class="w-8 h-8 rounded-full bg-surface-low flex items-center justify-center text-muted">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
      <div class="p-3.5 rounded-2xl bg-surface-low flex flex-col gap-2">
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-navy">${txs.length} transactions ready</span>
          <span class="px-2 py-0.5 rounded-full bg-teal/15 text-teal text-[10px] font-bold">${escHtml(label || 'All')}</span>
        </div>
        <div class="text-xs text-muted">
          Totals by currency: <strong class="text-navy">${Object.entries(spendByCur).map(([c, a]) => `${c} ${fmtMoney(a, c)}`).join(' · ') || 'INR ₹0.00'}</strong>
        </div>
      </div>
      <div class="grid grid-cols-3 gap-2">
        ${fmtCard('pdf', 'PDF / Print', 'Formatted sheet', 'picture_as_pdf')}
        ${fmtCard('csv', 'CSV', 'Excel compatible', 'text_snippet')}
        ${fmtCard('json', 'JSON', 'Full backup', 'data_object')}
      </div>
      <div class="flex gap-2.5 pt-1">
        <button type="button" onclick="closeExportModal()" class="flex-1 py-3 rounded-2xl border border-black/10 bg-surface-low text-xs font-bold text-navy">Cancel</button>
        <button type="button" id="export-download-btn" onclick="executeExportReport()"
          class="flex-[2] py-3 rounded-2xl bg-navy text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95">
          <span class="material-symbols-outlined text-[17px] text-teal">download</span>
          ${uiState.exportFormat === 'pdf' ? 'Print / Save PDF' : `Download ${uiState.exportFormat.toUpperCase()}`}
        </button>
      </div>
    </div>`;
}

// ════════════════════════════════════════════
// FRIENDS SORT MODAL, QR MODAL & INVITES
// ════════════════════════════════════════════
function openFriendSortModal() {
  const el = document.getElementById('friend-sort-overlay');
  if (!el) return;
  const curSort = eq().getFriendSort();
  const opt = (key, title, desc) => `
    <button type="button" onclick="eq().setFriendSort('${key}'); closeFriendSortModal()"
      class="w-full p-3.5 rounded-2xl flex items-center justify-between text-left ${
        curSort === key ? 'bg-teal/10 border border-teal/30' : 'bg-surface-low'
      }">
      <div>
        <span class="text-xs font-extrabold text-navy block">${title}</span>
        <span class="text-[11px] text-muted">${desc}</span>
      </div>
      ${curSort === key ? '<span class="material-symbols-outlined text-teal text-[18px]">check_circle</span>' : ''}
    </button>`;
  el.innerHTML = `
    <div class="flex-1 w-full" onclick="closeFriendSortModal()"></div>
    <div class="w-full max-w-md mx-auto bg-card rounded-t-[28px] shadow-2xl p-5 pb-7 flex flex-col gap-2.5" onclick="event.stopPropagation()">
      <div class="w-10 h-1 rounded-full bg-surface-high mx-auto mb-1"></div>
      <div class="flex items-center justify-between mb-1">
        <h2 class="text-base font-extrabold text-navy">Sort Friends Ledger</h2>
        <button type="button" onclick="closeFriendSortModal()" class="w-8 h-8 rounded-full bg-surface-low flex items-center justify-center text-muted">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
      ${opt('balance-desc', 'Highest Balance First', 'Largest pending amounts at top')}
      ${opt('owes-desc', 'Owes You Highest', 'Friends owing you most first')}
      ${opt('owe-desc', 'You Owe Highest', 'Balances you owe first')}
      ${opt('name-asc', 'Alphabetical (A → Z)', 'Sort friends by first name')}
      ${opt('name-desc', 'Reverse Alphabetical (Z → A)', 'Sort Z to A')}
    </div>`;
  showOverlay('friend-sort-overlay', true);
}

function closeFriendSortModal() {
  hideOverlay('friend-sort-overlay');
}

function cycleActivitySort() {
  const order = ['newest', 'oldest', 'amount-desc', 'amount-asc'];
  const cur = eq().getActivitySort();
  const next = order[(order.indexOf(cur) + 1) % order.length];
  eq().setActivitySort(next);
}

function openQrModal(friendName = null) {
  const { PERSISTED, escHtml } = eq();
  const el = document.getElementById('qr-modal');
  if (!el) return;
  const upi = friendName
    ? `${friendName.toLowerCase().replace(/\s+/g, '')}@okupi`
    : (PERSISTED.settings?.profileUpi || 'kabir@okhdfcbank');
  const title = friendName ? `${friendName}'s UPI QR` : 'Your Equalify UPI QR';

  el.innerHTML = `
    <div class="w-full max-w-sm bg-card rounded-3xl shadow-2xl p-5 flex flex-col items-center gap-4 text-center" onclick="event.stopPropagation()">
      <div class="w-full flex items-center justify-between">
        <h3 class="text-base font-extrabold text-navy">${escHtml(title)}</h3>
        <button type="button" onclick="closeQrModal()" class="w-8 h-8 rounded-full bg-surface-low flex items-center justify-center text-muted">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
      <div class="p-4 rounded-2xl bg-surface-low border border-black/[0.06] flex flex-col items-center gap-2">
        <span class="material-symbols-outlined text-[88px] text-navy">qr_code_2</span>
        <span class="px-3 py-1 rounded-full bg-white text-xs font-bold text-navy border border-black/[0.06]">${escHtml(upi)}</span>
      </div>
      <p class="text-[11px] text-muted">Share or copy this UPI VPA to complete direct peer-to-peer payment, then record the settlement in Equalify.</p>
      <div class="w-full flex gap-2.5">
        <button type="button" onclick="copyTextSafe('${escHtml(upi)}','UPI ID copied!')"
          class="flex-1 py-3 rounded-2xl bg-surface-low text-navy text-xs font-extrabold active:scale-95">Copy UPI ID</button>
        <button type="button" onclick="closeQrModal(); openSettleUp(${friendName ? `'${escHtml(friendName)}'` : ''})"
          class="flex-1 py-3 rounded-2xl bg-navy text-white text-xs font-extrabold active:scale-95">Record Settle Up</button>
      </div>
    </div>`;
  el.onclick = () => closeQrModal();
  showOverlay('qr-modal', true);
}

function closeQrModal() {
  hideOverlay('qr-modal');
}

function inviteContacts() {
  const { PERSISTED } = eq();
  const handle = PERSISTED.settings?.profileHandle || '@kabir.equalify';
  copyTextSafe(`Split expenses cleanly with me on Equalify! Find me as ${handle}`, 'Invite message copied!');
}

// ════════════════════════════════════════════
// EVENT DELEGATION & REFRESH HOOKS
// ════════════════════════════════════════════
function wireCardDetailNavigation() {
  // Home Active Circles tap -> Group Details
  const circles = document.getElementById('home-active-circles');
  if (circles && !circles.dataset.p3Bound) {
    circles.dataset.p3Bound = '1';
    circles.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      const row = e.target.closest('.home-circle-row');
      if (row && row.dataset.groupKey) openGroupDetail(row.dataset.groupKey);
    });
  }

  // Groups cards tap -> Group Details
  const groups = document.getElementById('groups-container');
  if (groups && !groups.dataset.p3Bound) {
    groups.dataset.p3Bound = '1';
    groups.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      const card = e.target.closest('.group-card');
      if (card && card.dataset.name) openGroupDetail(card.dataset.name);
    });
  }

  // Friends cards tap -> Friend Balance Details
  const friends = document.getElementById('friends-list');
  if (friends && !friends.dataset.p3Bound) {
    friends.dataset.p3Bound = '1';
    friends.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      const card = e.target.closest('.friend-card');
      if (card && card.dataset.name) openFriendDetail(card.dataset.name);
    });
  }
}

window._EQ_refreshOpenViews = function refreshOpenViews(updatedTarget = null) {
  const gd = document.getElementById('group-detail-overlay');
  if (gd && !gd.classList.contains('hidden')) {
    if (updatedTarget && typeof updatedTarget === 'string' && eq().GROUP_MEMBERS[updatedTarget]) {
      uiState.openGroup = updatedTarget;
    }
    renderGroupDetail();
  }
  const fd = document.getElementById('friend-detail-overlay');
  if (fd && !fd.classList.contains('hidden')) {
    if (updatedTarget && typeof updatedTarget === 'string' && eq().FRIEND_BALANCES[updatedTarget] !== undefined) {
      uiState.openFriend = updatedTarget;
    }
    renderFriendDetail();
  }
  const ed = document.getElementById('expense-detail-overlay');
  if (ed && !ed.classList.contains('hidden')) {
    if (updatedTarget && typeof updatedTarget === 'string' && eq().getTransactionById(updatedTarget)) {
      uiState.openTxId = updatedTarget;
    }
    if (eq().getTransactionById(uiState.openTxId)) renderExpenseDetail();
    else closeExpenseDetail();
  }
  syncNotificationBadge();
};

window._EQ_onReady = function onPhase3Ready() {
  wireCardDetailNavigation();
  applyProfileToHeader();
  syncNotificationBadge();
};

Object.assign(window, {
  eq,
  uiState,
  openConfirmDialog,
  closeConfirmDialog,
  executeConfirmDialog,
  openNotifications,
  closeNotifications,
  setNotifFilter,
  markAllNotificationsRead,
  openNotifTarget,
  sendFriendNudge,
  sendGroupReminders,
  openGroupDetail,
  closeGroupDetail,
  confirmDeleteGroup,
  openFriendDetail,
  closeFriendDetail,
  setFriendLedgerFilter,
  confirmDeleteFriend,
  openExpenseDetail,
  closeExpenseDetail,
  confirmDeleteTransaction,
  openProfileSettings,
  closeProfileSettings,
  toggleProfileEdit,
  saveProfileDetails,
  updateSettingField,
  confirmResetDemoData,
  openHelpSupport,
  closeHelpSupport,
  setHelpTopic,
  toggleAllFaqs,
  submitSupportTicket,
  filterHelpFaqsUI,
  openDatePicker,
  closeDatePicker,
  selectDatePreset,
  applyDatePicker,
  openExportModal,
  closeExportModal,
  setExportFormat,
  executeExportReport,
  openFriendSortModal,
  closeFriendSortModal,
  cycleActivitySort,
  openQrModal,
  closeQrModal,
  inviteContacts,
  copyTextSafe,
});

// If app already initialized before phase3 module loaded, wire right away
if (window._EQ) {
  window._EQ_onReady();
}
