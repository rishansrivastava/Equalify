// ── Tab switching ──────────────────────────────────────────────────────────
const TAB_MAP = {
  'tab-home':     'nav-home',
  'tab-groups':   'nav-groups',
  'tab-activity': 'nav-activity',
  'tab-friends':  'nav-friends',
};

let _currentTab = 'tab-home';
const _tabHistory = ['tab-home'];

function switchTab(tabId, opts = {}) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const panel = document.getElementById(tabId);
  if (panel) { panel.classList.add('active'); panel.scrollTop = 0; }
  const navId = TAB_MAP[tabId];
  if (navId) document.getElementById(navId).classList.add('active');

  _currentTab = tabId;
  if (!opts.fromBack) {
    if (tabId === 'tab-home') {
      _tabHistory.length = 0;
      _tabHistory.push('tab-home');
    } else if (_tabHistory[_tabHistory.length - 1] !== tabId) {
      _tabHistory.push(tabId);
    }
  }
}

function syncSafeLayoutOffsets() {
  const header = document.getElementById('app-header');
  const nav = document.getElementById('app-nav');
  const main = document.getElementById('app-main');
  if (!main) return;
  if (header && header.offsetHeight > 0) {
    main.style.paddingTop = `${header.offsetHeight}px`;
  }
  if (nav && nav.offsetHeight > 0) {
    main.style.paddingBottom = `${nav.offsetHeight}px`;
  }
}

function handleEqualifyBack() {
  // 1. Close topmost open overlay/sheet in strict descending z-index order
  const unifiedStack = [
    { type: 'overlay', id: 'confirm-modal', close: () => window.closeConfirmDialog?.() },
    { type: 'overlay', id: 'auth-screen', close: () => window.closeAuthScreen?.(), guard: el => el.dataset.manualOpen === '1' },
    { type: 'overlay', id: 'qr-modal', close: () => window.closeQrModal?.() },
    { type: 'overlay', id: 'dp-overlay', close: () => window.closeDatePicker?.() },
    { type: 'overlay', id: 'export-overlay', close: () => window.closeExportModal?.() },
    { type: 'overlay', id: 'friend-sort-overlay', close: () => window.closeFriendSortModal?.() },
    { type: 'sheet', id: 'af-sheet', close: closeAddFriend },
    { type: 'overlay', id: 'help-overlay', close: () => window.closeHelpSupport?.() },
    { type: 'sheet', id: 'cg-sheet', close: closeCreateGroup },
    { type: 'sheet', id: 'su-sheet', close: closeSettleUp },
    { type: 'sheet', id: 'ae-sheet', close: closeAddExpense },
    { type: 'overlay', id: 'profile-overlay', close: () => window.closeProfileSettings?.() },
    { type: 'overlay', id: 'notif-overlay', close: () => window.closeNotifications?.() },
    { type: 'overlay', id: 'expense-detail-overlay', close: () => window.closeExpenseDetail?.() },
    { type: 'overlay', id: 'friend-detail-overlay', close: () => window.closeFriendDetail?.() },
    { type: 'overlay', id: 'group-detail-overlay', close: () => window.closeGroupDetail?.() },
  ];
  for (const item of unifiedStack) {
    const el = document.getElementById(item.id);
    if (!el) continue;
    const isOpen = item.type === 'sheet' ? el.classList.contains('open') : !el.classList.contains('hidden');
    if (isOpen && (!item.guard || item.guard(el))) {
      item.close();
      return { handled: true, action: item.type === 'sheet' ? 'closed-sheet' : 'closed-overlay', target: item.id };
    }
  }

  // 2. Blur focused field inside main view or clear active search query on current tab
  const activeEl = document.activeElement;
  if (activeEl && activeEl.tagName && ['INPUT', 'SELECT', 'TEXTAREA'].includes(activeEl.tagName)) {
    activeEl.blur();
    return { handled: true, action: 'blurred-input' };
  }

  const searchMap = {
    'tab-groups': { id: 'group-search', fn: filterGroups },
    'tab-activity': { id: 'activity-search', fn: filterActivity },
    'tab-friends': { id: 'friend-search', fn: filterFriends },
  };
  const activeSearch = searchMap[_currentTab];
  if (activeSearch) {
    const inp = document.getElementById(activeSearch.id);
    if (inp && inp.value.trim().length > 0) {
      inp.value = '';
      activeSearch.fn();
      return { handled: true, action: 'cleared-search', target: activeSearch.id };
    }
  }

  // 3. Navigate back across visited tabs until Home
  if (_currentTab !== 'tab-home') {
    if (_tabHistory.length > 1) {
      _tabHistory.pop();
    }
    const prevTab = _tabHistory[_tabHistory.length - 1] || 'tab-home';
    switchTab(prevTab, { fromBack: true });
    return { handled: true, action: 'navigated-tab', tab: prevTab };
  }

  // 4. Already on Home with no overlay open -> allow OS exit
  return { handled: false, action: 'exit' };
}

// ── Toast helper ──────────────────────────────────────────────────────────
let _toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.opacity = '1';
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 2200);
}

// ── Group filter / search ─────────────────────────────────────────────────
let _groupFilter = 'all';
function setGroupFilter(btn, filter) {
  _groupFilter = filter;
  document.querySelectorAll('[onclick^="setGroupFilter"]').forEach(b => b.classList.remove('active-chip'));
  btn.classList.add('active-chip');
  filterGroups();
}
function filterGroups() {
  const q = (document.getElementById('group-search')?.value || '').trim().toLowerCase();
  const cards = document.querySelectorAll('#groups-container .group-card');
  let visible = 0;
  cards.forEach(card => {
    if (card.dataset.deleted === '1') {
      card.style.display = 'none';
      return;
    }
    const status = card.dataset.status || '';
    const name   = (card.dataset.name || '').toLowerCase();
    const matchF = _groupFilter === 'all' || status === _groupFilter;
    const matchQ = !q || name.includes(q) || card.innerText.toLowerCase().includes(q);
    card.style.display = (matchF && matchQ) ? '' : 'none';
    if (matchF && matchQ) visible++;
  });
  const counter = document.getElementById('group-counter');
  if (counter) counter.textContent = `Showing ${visible} group${visible !== 1 ? 's' : ''}`;
  const emptyEl = document.getElementById('groups-empty-state');
  if (emptyEl) {
    emptyEl.classList.toggle('hidden', visible > 0);
    emptyEl.classList.toggle('flex', visible === 0);
  }
}

// ── Activity filter / search / date range / sort ─────────────────────────
let _activityFilter = 'all';
let _activityDateFilter = { start: '', end: '', label: 'Nov 2026' };
let _activitySort = 'newest';

function setActivityFilter(btn, filter) {
  _activityFilter = filter;
  document.querySelectorAll('.activity-chip').forEach(b => b.classList.remove('active-chip'));
  btn.classList.add('active-chip');
  filterActivity();
}

function setActivityDateRange(start, end, label) {
  _activityDateFilter = { start: start || '', end: end || '', label: label || 'All Dates' };
  const btnText = document.getElementById('act-date-picker-label');
  if (btnText) btnText.textContent = _activityDateFilter.label;
  filterActivity();
}

function setActivitySort(sortKey) {
  _activitySort = sortKey || 'newest';
  const lbl = document.getElementById('act-sort-label');
  const map = { newest: 'Newest first', oldest: 'Oldest first', 'amount-desc': 'Highest amount', 'amount-asc': 'Lowest amount' };
  if (lbl) lbl.textContent = map[_activitySort] || 'Newest first';
  applyActivitySortOrder();
  filterActivity();
}

function applyActivitySortOrder() {
  const feed = document.getElementById('activity-feed');
  if (!feed) return;
  const groups = [...feed.querySelectorAll('.activity-group')];
  groups.forEach(grp => {
    const heading = grp.firstElementChild;
    const items = [...grp.querySelectorAll('.activity-item')];
    items.sort((a, b) => {
      const amtA = Math.abs(parseInt(a.dataset.amountPaise || '0', 10));
      const amtB = Math.abs(parseInt(b.dataset.amountPaise || '0', 10));
      const tsA = a.dataset.createdAt || a.dataset.date || '';
      const tsB = b.dataset.createdAt || b.dataset.date || '';
      if (_activitySort === 'amount-desc') return amtB - amtA;
      if (_activitySort === 'amount-asc') return amtA - amtB;
      if (_activitySort === 'oldest') return tsA.localeCompare(tsB);
      return tsB.localeCompare(tsA);
    });
    items.forEach(item => grp.appendChild(item));
    if (heading && grp.firstElementChild !== heading) grp.prepend(heading);
  });
  if (_activitySort === 'oldest') {
    groups.sort((a, b) => (a.dataset.dateKey || '').localeCompare(b.dataset.dateKey || ''));
  } else {
    groups.sort((a, b) => (b.dataset.dateKey || '').localeCompare(a.dataset.dateKey || ''));
  }
  const footer = document.getElementById('act-footer-count')?.closest('div');
  groups.forEach(g => feed.appendChild(g));
  if (footer) feed.appendChild(footer);
}

function filterActivity() {
  const q = (document.getElementById('activity-search')?.value || '').trim().toLowerCase();
  const items = document.querySelectorAll('.activity-item');
  const groups = document.querySelectorAll('.activity-group');
  const { start, end } = _activityDateFilter;
  let visibleCount = 0;
  items.forEach(item => {
    if (item.dataset.deleted === '1') {
      item.style.display = 'none';
      return;
    }
    const type = item.dataset.type || '';
    const itemDate = item.dataset.date || '';
    const matchF = _activityFilter === 'all' || type === _activityFilter;
    const matchQ = !q || item.innerText.toLowerCase().includes(q);
    const matchD = (!start || !itemDate || itemDate >= start) && (!end || !itemDate || itemDate <= end);
    const show = matchF && matchQ && matchD;
    item.style.display = show ? '' : 'none';
    if (show) visibleCount++;
  });
  groups.forEach(group => {
    const anyVisible = [...group.querySelectorAll('.activity-item')]
      .some(i => i.style.display !== 'none');
    group.style.display = anyVisible ? '' : 'none';
  });
  const emptyEl = document.getElementById('activity-empty-state');
  if (emptyEl) {
    emptyEl.classList.toggle('hidden', visibleCount > 0);
    emptyEl.classList.toggle('flex', visibleCount === 0);
  }
}

// ── Friend filter / search / sort ─────────────────────────────────────────
let _friendFilter = 'all';
let _friendSort = 'balance-desc';

function setFriendFilter(btn, filter) {
  _friendFilter = filter;
  document.querySelectorAll('.friend-chip').forEach(b => b.classList.remove('active-chip'));
  btn.classList.add('active-chip');
  filterFriends();
}

function setFriendSort(sortKey) {
  _friendSort = sortKey || 'balance-desc';
  const list = document.getElementById('friends-list');
  const lbl = document.getElementById('friends-sort-label');
  const labels = {
    'balance-desc': 'Sorted by balance',
    'owes-desc': 'Owes you highest',
    'owe-desc': 'You owe highest',
    'name-asc': 'Name A → Z',
    'name-desc': 'Name Z → A',
  };
  if (lbl) lbl.textContent = labels[_friendSort] || 'Sorted by balance';
  if (!list) return;
  const cards = [...list.querySelectorAll('.friend-card')];
  cards.sort((a, b) => {
    const na = a.dataset.name || '';
    const nb = b.dataset.name || '';
    const ba = FRIEND_BALANCES[na] ?? 0;
    const bb = FRIEND_BALANCES[nb] ?? 0;
    if (_friendSort === 'name-asc') return na.localeCompare(nb);
    if (_friendSort === 'name-desc') return nb.localeCompare(na);
    if (_friendSort === 'owes-desc') return bb - ba;
    if (_friendSort === 'owe-desc') return ba - bb;
    return Math.abs(bb) - Math.abs(ba);
  });
  cards.forEach(c => list.appendChild(c));
  filterFriends();
}

function filterFriends() {
  const q = (document.getElementById('friend-search')?.value || '').trim().toLowerCase();
  const cards = document.querySelectorAll('.friend-card');
  let visibleCount = 0;
  cards.forEach(card => {
    if (card.dataset.deleted === '1') {
      card.style.display = 'none';
      return;
    }
    const cat  = card.dataset.category || '';
    const name = (card.dataset.name || '').toLowerCase();
    const matchF = _friendFilter === 'all' || cat === _friendFilter;
    const matchQ = !q || name.includes(q) || card.innerText.toLowerCase().includes(q);
    const show = matchF && matchQ;
    card.style.display = show ? '' : 'none';
    if (show) visibleCount++;
  });
  const emptyEl = document.getElementById('friends-empty-state');
  if (emptyEl) {
    emptyEl.classList.toggle('hidden', visibleCount > 0);
    emptyEl.classList.toggle('flex', visibleCount === 0);
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  ADD EXPENSE — full client-side logic
// ══════════════════════════════════════════════════════════════════════════

// ── Shared state ───────────────────────────────────────────────────────────
const STORAGE_KEY = 'equalify_app_state';
const STORAGE_VERSION = 1;
const BASE_ACTIVITY_SPEND_PAISE = 3845000;
const BASE_ACTIVITY_EXPENSES_COUNT = 22;
const BASE_ACTIVITY_SETTLEMENTS_COUNT = 6;

const DEFAULT_GROUP_MEMBERS = {
  'Goa Beach Villa':     ['You', 'Aditya Verma', 'Tanvi Kulkarni', 'Ananya Rao', 'Priya Singh', 'Rohan Sharma'],
  'Flat 402 Indiranagar':['You', 'Rohan Sharma', 'Tanvi Kulkarni', 'Priya Singh'],
  'Manali Snow Trek':    ['You', 'Rohan Sharma', 'Aditya Verma', 'Ananya Rao', 'Vikram Malhotra'],
  'Office Lunch Crew':   ['You', 'Vikram Malhotra', 'Ananya Rao', 'Tanvi Kulkarni', 'Karan Mehta', 'Neha Joshi', 'Priya Singh'],
  'Coorg Trekkers':      ['You', 'Ananya Rao', 'Rohan Sharma', 'Priya Singh', 'Vikram Malhotra', 'Karan Mehta', 'Neha Joshi', 'Tanvi Kulkarni'],
  'No Group':            ['You', 'Aditya Verma', 'Rohan Sharma', 'Tanvi Kulkarni', 'Ananya Rao', 'Vikram Malhotra', 'Priya Singh', 'Karan Mehta', 'Neha Joshi'],
};

const DEFAULT_GROUP_BALANCES = {
  'Goa Beach Villa':     745000,
  'Flat 402 Indiranagar':-120000,
  'Manali Snow Trek':   1082000,
  'Office Lunch Crew':  -222000,
  'Coorg Trekkers':      520000,
  'Pune Road Trip 2024':      0,
};

const DEFAULT_AVATAR_COLORS = {
  'You':            ['#101C2C','#fff'],
  'Aditya Verma':   ['#20B89A','#fff'],
  'Rohan Sharma':   ['#101C2C','#fff'],
  'Tanvi Kulkarni': ['#E0E3E5','#191C1E'],
  'Ananya Rao':     ['#10B981','#fff'],
  'Vikram Malhotra':['#20B99A','#fff'],
  'Priya Singh':    ['#D7E3F9','#101C2C'],
  'Karan Mehta':    ['#E0E3E5','#191C1E'],
  'Neha Joshi':     ['#74F9D8','#002019'],
};

// Mutable balances (paise integers to avoid float issues)
const STATE = {
  netOwedToMe:  1485000,   // ₹14,850.00  (paise)
  owedToMe:     1827000,   // ₹18,270.00
  iOwe:          342000,   // ₹3,420.00
};

// ── Participant master list (per active group) ────────────────────────────
const GROUP_MEMBERS = JSON.parse(JSON.stringify(DEFAULT_GROUP_MEMBERS));
const GROUP_BALANCES = { ...DEFAULT_GROUP_BALANCES };
const GROUP_LAST_NOTES = {};

// avatar colours per person
const AVATAR_COLORS = JSON.parse(JSON.stringify(DEFAULT_AVATAR_COLORS));

// Supported currencies (minor units = 1/100th; never summed across different currencies)
const SUPPORTED_CURRENCIES = {
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN', name: 'Indian Rupee (₹)' },
  USD: { code: 'USD', symbol: '$', locale: 'en-US', name: 'US Dollar ($)' },
  EUR: { code: 'EUR', symbol: '€', locale: 'en-IE', name: 'Euro (€)' },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', name: 'British Pound (£)' },
  AED: { code: 'AED', symbol: 'د.إ', locale: 'en-AE', name: 'UAE Dirham (د.إ)' },
};

const DEFAULT_SETTINGS = {
  defaultCurrency: 'INR',
  displayLanguage: 'English (India)',
  biometricLock: true,
  remindersEnabled: true,
  profileName: 'Kabir Mehta',
  profileHandle: '@kabir.equalify',
  profileUpi: 'kabir@okhdfcbank',
  profileEmail: 'kabir.mehta@email.com',
  profilePhone: '+91 98201 94820',
  supportTickets: [],
};

// Built-in sample transaction details (allows opening, editing & deleting sample Activity items cleanly)
const SAMPLE_TRANSACTIONS = [
  {
    id: 'sample_exp_toscano',
    kind: 'expense',
    name: 'Toscano Italian Bistro',
    group: 'Goa Beach Villa',
    category: '🍽️ Dining',
    paidBy: 'You',
    date: '2026-11-18',
    timeLabel: '1:45 PM',
    note: 'Dinner at Toscano with the villa crew',
    currency: 'INR',
    totalPaise: 480000,
    splitMode: 'equally',
    participants: [
      { name: 'You', checked: true, shares: 1, computedPaise: 120000 },
      { name: 'Aditya Verma', checked: true, shares: 1, computedPaise: 120000 },
      { name: 'Priya Singh', checked: true, shares: 1, computedPaise: 120000 },
      { name: 'Ananya Rao', checked: true, shares: 1, computedPaise: 120000 },
    ],
    mySharePaise: 120000,
    othersOwedPaise: 360000,
    createdAt: '2026-11-18T13:45:00.000Z',
    isSample: true,
  },
  {
    id: 'sample_exp_blinkit',
    kind: 'expense',
    name: 'Blinkit Quick Groceries',
    group: 'Flat 402 Indiranagar',
    category: '🛒 Groceries',
    paidBy: 'Tanvi Kulkarni',
    date: '2026-11-18',
    timeLabel: '11:20 AM',
    note: 'Morning breakfast & household staples',
    currency: 'INR',
    totalPaise: 192000,
    splitMode: 'equally',
    participants: [
      { name: 'You', checked: true, shares: 1, computedPaise: 48000 },
      { name: 'Tanvi Kulkarni', checked: true, shares: 1, computedPaise: 48000 },
      { name: 'Rohan Sharma', checked: true, shares: 1, computedPaise: 48000 },
      { name: 'Priya Singh', checked: true, shares: 1, computedPaise: 48000 },
    ],
    mySharePaise: 48000,
    othersOwedPaise: 0,
    createdAt: '2026-11-18T11:20:00.000Z',
    isSample: true,
  },
  {
    id: 'sample_stl_aditya',
    kind: 'settlement',
    friend: 'Aditya Verma',
    amountPaise: 250000,
    direction: 'they_paid',
    method: 'upi',
    methodLabel: 'GPay UPI',
    date: '2026-11-17',
    timeLabel: '6:15 PM',
    note: 'Partial settlement for Goa villa stay',
    group: 'Goa Beach Villa',
    currency: 'INR',
    createdAt: '2026-11-17T18:15:00.000Z',
    isSample: true,
  },
  {
    id: 'sample_exp_airtel',
    kind: 'expense',
    name: 'Airtel Fiber & Electricity',
    group: 'Flat 402 Indiranagar',
    category: '⚡ Utilities',
    paidBy: 'You',
    date: '2026-11-17',
    timeLabel: '10:30 AM',
    note: 'Monthly broadband + BESCOM bill split',
    currency: 'INR',
    totalPaise: 255000,
    splitMode: 'equally',
    participants: [
      { name: 'You', checked: true, shares: 1, computedPaise: 85000 },
      { name: 'Rohan Sharma', checked: true, shares: 1, computedPaise: 85000 },
      { name: 'Tanvi Kulkarni', checked: true, shares: 1, computedPaise: 85000 },
    ],
    mySharePaise: 85000,
    othersOwedPaise: 170000,
    createdAt: '2026-11-17T10:30:00.000Z',
    isSample: true,
  },
  {
    id: 'sample_exp_manali',
    kind: 'expense',
    name: 'Tempo Traveler to Manali',
    group: 'Manali Snow Trek',
    category: '🚗 Travel',
    paidBy: 'Rohan Sharma',
    date: '2026-11-15',
    timeLabel: '4:00 PM',
    note: '5-way cab charter Chandigarh to Manali',
    currency: 'INR',
    totalPaise: 1600000,
    splitMode: 'equally',
    participants: [
      { name: 'You', checked: true, shares: 1, computedPaise: 320000 },
      { name: 'Rohan Sharma', checked: true, shares: 1, computedPaise: 320000 },
      { name: 'Aditya Verma', checked: true, shares: 1, computedPaise: 320000 },
      { name: 'Ananya Rao', checked: true, shares: 1, computedPaise: 320000 },
      { name: 'Vikram Malhotra', checked: true, shares: 1, computedPaise: 320000 },
    ],
    mySharePaise: 320000,
    othersOwedPaise: 0,
    createdAt: '2026-11-15T16:00:00.000Z',
    isSample: true,
  },
  {
    id: 'sample_exp_meghana',
    kind: 'expense',
    name: 'Meghana Foods Biryani',
    group: 'Office Lunch Crew',
    category: '🍽️ Dining',
    paidBy: 'You',
    date: '2026-11-13',
    timeLabel: '1:15 PM',
    note: 'Team Friday lunch order',
    currency: 'INR',
    totalPaise: 296000,
    splitMode: 'equally',
    participants: [
      { name: 'You', checked: true, shares: 1, computedPaise: 74000 },
      { name: 'Vikram Malhotra', checked: true, shares: 1, computedPaise: 74000 },
      { name: 'Ananya Rao', checked: true, shares: 1, computedPaise: 74000 },
      { name: 'Karan Mehta', checked: true, shares: 1, computedPaise: 74000 },
    ],
    mySharePaise: 74000,
    othersOwedPaise: 222000,
    createdAt: '2026-11-13T13:15:00.000Z',
    isSample: true,
  },
  {
    id: 'sample_stl_rohan',
    kind: 'settlement',
    friend: 'Rohan Sharma',
    amountPaise: 150000,
    direction: 'i_paid',
    method: 'upi',
    methodLabel: 'PhonePe UPI',
    date: '2026-11-10',
    timeLabel: '8:40 PM',
    note: 'Flat 402 October balance clear',
    group: 'Flat 402 Indiranagar',
    currency: 'INR',
    createdAt: '2026-11-10T20:40:00.000Z',
    isSample: true,
  },
];

// User-created & edited persisted ledger entries (schema v1 compatible)
const PERSISTED = {
  addedFriends: [],
  createdGroups: [],
  expenses: [],
  settlements: [],
  deletedGroups: [],
  editedGroups: {},
  deletedFriends: [],
  editedFriends: {},
  deletedSampleTx: [],
  editedSampleTx: {},
  notifications: [],
  readNotificationIds: [],
  settings: { ...DEFAULT_SETTINGS },
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// initials helper
function initials(name) {
  if (name === 'You') return 'KM';
  return name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase();
}

// ── Form state ─────────────────────────────────────────────────────────────
let ae = {
  splitMode: 'equally',
  currency: 'INR',
  editingId: null,
  members:   [],       // [{name, checked, unequalPaise, shares}]
};

function aeSyncCurrencyUI() {
  const cur = SUPPORTED_CURRENCIES[ae.currency] || SUPPORTED_CURRENCIES.INR;
  const symEl = document.getElementById('ae-currency-symbol');
  if (symEl) symEl.textContent = cur.symbol;
  const selEl = document.getElementById('ae-currency');
  if (selEl && selEl.value !== cur.code) selEl.value = cur.code;
}

function aeOnCurrencyChange() {
  const selEl = document.getElementById('ae-currency');
  ae.currency = SUPPORTED_CURRENCIES[selEl?.value]?.code || 'INR';
  aeSyncCurrencyUI();
  aeRecalcShares();
  aeUpdateSummary();
}

// ── Open / close ───────────────────────────────────────────────────────────
function openAddExpense(defaultGroup, editExp = null) {
  ae.editingId = editExp ? editExp.id : null;
  ae.currency = editExp ? (SUPPORTED_CURRENCIES[editExp.currency]?.code || 'INR') : (PERSISTED.settings?.defaultCurrency || 'INR');
  aeSyncCurrencyUI();

  const titleEl = document.getElementById('ae-sheet-title');
  if (titleEl) titleEl.textContent = editExp ? 'Edit Expense' : 'Add Expense';
  const saveLblEl = document.getElementById('ae-save-label');
  if (saveLblEl) saveLblEl.textContent = editExp ? 'Save Changes' : 'Save Expense';

  const amtEl = document.getElementById('ae-amount');
  if (editExp) {
    amtEl.value = (editExp.totalPaise / 100).toFixed(2);
    amtEl.className = amtEl.className.replace(/\bfilled\b|\bzero\b/g, '').trim() + ' filled';
  } else {
    amtEl.value = '';
    amtEl.className = amtEl.className.replace(/\bfilled\b|\bzero\b/g, '').trim() + ' zero';
  }

  document.getElementById('ae-name').value = editExp ? (editExp.name || '') : '';
  document.getElementById('ae-note').value = editExp ? (editExp.note || '') : '';
  const targetGroup = editExp ? editExp.group : defaultGroup;
  if (targetGroup && GROUP_MEMBERS[targetGroup]) {
    document.getElementById('ae-group').value = targetGroup;
  } else {
    const firstActiveGroup = Object.keys(GROUP_MEMBERS).find(g => g !== 'No Group') || 'No Group';
    document.getElementById('ae-group').value = firstActiveGroup;
  }
  document.getElementById('ae-cat').value = editExp ? (editExp.category || '🍽️ Dining') : '🍽️ Dining';
  document.getElementById('ae-paidby').value = editExp ? (editExp.paidBy === 'You' ? 'you' : editExp.paidBy) : 'you';
  document.getElementById('ae-date').value = editExp ? (editExp.date || new Date().toISOString().slice(0, 10)) : new Date().toISOString().slice(0, 10);

  ae.splitMode = editExp ? (editExp.splitMode || 'equally') : 'equally';
  document.querySelectorAll('.split-tab').forEach(t => t.classList.remove('active'));
  const activeTabBtn = document.getElementById(`tab-${ae.splitMode}`) || document.getElementById('tab-equally');
  if (activeTabBtn) activeTabBtn.classList.add('active');

  aeOnGroupChange();   // builds participant list
  if (editExp && Array.isArray(editExp.participants)) {
    const byName = new Map(editExp.participants.map(p => [p.name, p]));
    ae.members.forEach(m => {
      const savedP = byName.get(m.name);
      if (savedP) {
        m.checked = !!savedP.checked;
        m.shares = savedP.shares || 1;
        m.unequalPaise = savedP.computedPaise || 0;
        m.computedPaise = savedP.computedPaise || 0;
      } else {
        m.checked = false;
        m.shares = 1;
        m.unequalPaise = 0;
        m.computedPaise = 0;
      }
    });
    renderParticipants();
    aeRecalcShares();
  }
  aeUpdateSummary();

  document.getElementById('ae-backdrop').classList.add('open');
  document.getElementById('ae-sheet').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeAddExpense() {
  ae.editingId = null;
  document.getElementById('ae-backdrop').classList.remove('open');
  document.getElementById('ae-sheet').classList.remove('open');
  document.body.style.overflow = '';
}

// ── Wire "Add Expense" buttons ─────────────────────────────────────────────
// Called from onclick="showToast('Add Expense coming soon')" replacements:
// We replace the onclick in-place via event delegation instead of editing HTML.
function initEqualifyApp() {
  document.addEventListener('click', e => {
    const btn = e.target.closest('button, [role="button"]');
    if (!btn) return;
    const txt = btn.textContent.trim();
    if (txt === 'Add Expense' || btn.dataset.addExpense === '1') {
      e.stopPropagation();
      openAddExpense();
    }
  });

  // date default
  document.getElementById('ae-date').value = new Date().toISOString().slice(0,10);

  // Sync dynamic safe-area header/nav offsets
  syncSafeLayoutOffsets();
  window.addEventListener('resize', syncSafeLayoutOffsets);
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(syncSafeLayoutOffsets);
    const hdr = document.getElementById('app-header');
    const nav = document.getElementById('app-nav');
    if (hdr) ro.observe(hdr);
    if (nav) ro.observe(nav);
  }

  // Restore persisted client-side ledger (or gracefully fall back to sample data)
  loadPersistedState();
}

// ── Amount helpers ─────────────────────────────────────────────────────────
function aeGetAmountPaise() {
  const raw = parseFloat(document.getElementById('ae-amount').value) || 0;
  return Math.round(raw * 100);
}
function aeOnAmountChange() {
  const inp = document.getElementById('ae-amount');
  if (!inp.value || parseFloat(inp.value) === 0) {
    inp.classList.remove('filled'); inp.classList.add('zero');
  } else {
    inp.classList.remove('zero'); inp.classList.add('filled');
  }
  // reset unequal inputs when amount changes
  aeRecalcShares();
  aeUpdateSummary();
}
function aeAddAmount(n) {
  const cur = parseFloat(document.getElementById('ae-amount').value) || 0;
  document.getElementById('ae-amount').value = (cur + n).toFixed(2);
  aeOnAmountChange();
}
function aeSetAmount(n) {
  document.getElementById('ae-amount').value = n ? n.toFixed(2) : '';
  aeOnAmountChange();
}

// format minor units → "₹1,234.56" (default INR) or "$120.00" (foreign currency; never cross-summed)
function fmtMoney(minorUnits, currencyCode = 'INR') {
  const cur = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES.INR;
  const val = (Number(minorUnits) || 0) / 100;
  return cur.symbol + val.toLocaleString(cur.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtPaise(p, currencyCode = 'INR') {
  return fmtMoney(p, currencyCode);
}

// ── Group change → rebuild participant list ────────────────────────────────
function aeOnGroupChange() {
  const group = document.getElementById('ae-group').value;
  const members = GROUP_MEMBERS[group] || GROUP_MEMBERS['Goa Beach Villa'];
  ae.members = members.map(name => ({
    name,
    checked: true,
    unequalPaise: 0,  // used in unequal mode
    shares: 1,        // used in shares mode
  }));
  document.getElementById('ae-header-sub').textContent =
    group + ' · Shared split';
  renderParticipants();
  aeRecalcShares();
  aeUpdateSummary();
}

// ── Split mode ─────────────────────────────────────────────────────────────
function aeSetSplitMode(mode) {
  ae.splitMode = mode;
  document.querySelectorAll('.split-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + mode).classList.add('active');
  renderParticipants();
  aeRecalcShares();
  aeUpdateSummary();
}

function aeSelectAll() {
  ae.members.forEach(m => { m.checked = true; });
  renderParticipants();
  aeRecalcShares();
  aeUpdateSummary();
}

// ── Render participant rows ────────────────────────────────────────────────
function renderParticipants() {
  const container = document.getElementById('ae-participants');
  container.innerHTML = '';

  const paidBy = document.getElementById('ae-paidby').value;
  const paidByName = paidBy === 'you' ? 'You' : paidBy;

  ae.members.forEach((m, idx) => {
    const [bg, fg] = AVATAR_COLORS[m.name] || ['#ECEEF0','#191C1E'];
    const isPayer = m.name === paidByName;
    const row = document.createElement('div');
    row.className = 'participant-row flex items-center justify-between p-2.5 rounded-xl bg-surface-low border border-transparent gap-3' +
      (m.checked ? '' : ' excluded');

    // checkbox
    const chk = document.createElement('button');
    chk.type = 'button';
    chk.className = 'shrink-0 w-5 h-5 rounded-md flex items-center justify-center transition-colors ' +
      (m.checked ? 'bg-navy text-white' : 'bg-white border border-surface-high text-transparent');
    chk.innerHTML = `<span class="material-symbols-outlined text-[13px]">check</span>`;
    chk.onclick = () => { ae.members[idx].checked = !ae.members[idx].checked; renderParticipants(); aeRecalcShares(); aeUpdateSummary(); };

    // avatar
    const av = document.createElement('div');
    av.className = 'shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold';
    av.style.cssText = `background:${bg};color:${fg}`;
    av.textContent = initials(m.name);

    // label block
    const info = document.createElement('div');
    info.className = 'flex-1 min-w-0';
    const nameRow = document.createElement('div');
    nameRow.className = 'flex items-center gap-1.5';
    const nameSpan = document.createElement('span');
    nameSpan.className = 'text-xs font-bold text-navy truncate';
    nameSpan.textContent = m.name === 'You' ? 'You (Kabir M.)' : m.name;
    nameRow.appendChild(nameSpan);
    if (isPayer) {
      const badge = document.createElement('span');
      badge.className = 'px-1.5 py-0 rounded text-[9px] font-bold bg-surface-high text-muted';
      badge.textContent = 'Payer';
      nameRow.appendChild(badge);
    }
    const sub = document.createElement('p');
    sub.className = 'text-[10px] text-muted mt-0.5';
    sub.id = `ae-sub-${idx}`;
    sub.textContent = m.checked ? '—' : 'Excluded from split';
    info.appendChild(nameRow);
    info.appendChild(sub);

    // right control — depends on split mode
    const right = document.createElement('div');
    right.className = 'shrink-0 text-right';

    if (!m.checked) {
      right.innerHTML = `<span class="text-xs font-medium text-muted">₹0.00</span>`;
    } else if (ae.splitMode === 'equally') {
      const amtEl = document.createElement('span');
      amtEl.className = 'text-xs font-extrabold text-navy num';
      amtEl.id = `ae-amt-${idx}`;
      amtEl.textContent = '₹0.00';
      const owesLabel = document.createElement('p');
      owesLabel.className = 'text-[9px] font-semibold text-teal mt-0.5';
      owesLabel.id = `ae-owes-${idx}`;
      right.appendChild(amtEl);
      right.appendChild(owesLabel);
    } else if (ae.splitMode === 'unequally') {
      const inp = document.createElement('input');
      inp.type = 'number'; inp.inputMode = 'decimal'; inp.min = '0'; inp.step = '0.01';
      inp.className = 'w-20 text-right text-xs font-extrabold text-navy bg-white border border-surface-high rounded-lg px-2 py-1 focus:outline-none focus:border-navy/30 num';
      inp.value = (m.unequalPaise / 100).toFixed(2);
      inp.placeholder = '0.00';
      inp.oninput = () => {
        ae.members[idx].unequalPaise = Math.round((parseFloat(inp.value) || 0) * 100);
        aeRecalcShares();
        aeUpdateSummary();
      };
      right.appendChild(inp);
    } else { // shares
      const ctrl = document.createElement('div');
      ctrl.className = 'flex items-center gap-1';
      const dec = document.createElement('button');
      dec.type = 'button';
      dec.className = 'w-6 h-6 rounded-full bg-surface-high text-navy font-bold text-sm flex items-center justify-center active:scale-90';
      dec.textContent = '−';
      dec.onclick = () => { ae.members[idx].shares = Math.max(1, ae.members[idx].shares - 1); renderParticipants(); aeRecalcShares(); aeUpdateSummary(); };
      const shareNum = document.createElement('span');
      shareNum.className = 'w-6 text-center text-xs font-bold text-navy';
      shareNum.textContent = m.shares;
      const inc = document.createElement('button');
      inc.type = 'button';
      inc.className = 'w-6 h-6 rounded-full bg-navy text-white font-bold text-sm flex items-center justify-center active:scale-90';
      inc.textContent = '+';
      inc.onclick = () => { ae.members[idx].shares = ae.members[idx].shares + 1; renderParticipants(); aeRecalcShares(); aeUpdateSummary(); };
      ctrl.appendChild(dec); ctrl.appendChild(shareNum); ctrl.appendChild(inc);
      const amtEl = document.createElement('span');
      amtEl.className = 'text-[10px] text-muted text-right block mt-0.5 num';
      amtEl.id = `ae-amt-${idx}`;
      right.appendChild(ctrl);
      right.appendChild(amtEl);
    }

    row.appendChild(chk);
    row.appendChild(av);
    row.appendChild(info);
    row.appendChild(right);
    container.appendChild(row);
  });
}

// ── Recalc shares → update amount labels + validation ────────────────────
function aeRecalcShares() {
  const totalPaise = aeGetAmountPaise();
  const checked = ae.members.filter(m => m.checked);
  const n = checked.length;

  let splits = {}; // name → paise

  if (ae.splitMode === 'equally') {
    if (n === 0) {
      ae.members.forEach(m => { splits[m.name] = 0; });
    } else {
      // base share (floored) + 1 paise remainder to first members
      const base = Math.floor(totalPaise / n);
      const rem  = totalPaise - base * n;
      let ri = 0;
      checked.forEach((m, i) => { splits[m.name] = base + (i < rem ? 1 : 0); });
      ae.members.filter(m => !m.checked).forEach(m => { splits[m.name] = 0; });
    }
  } else if (ae.splitMode === 'unequally') {
    ae.members.forEach(m => { splits[m.name] = m.checked ? m.unequalPaise : 0; });
  } else { // shares
    const totalShares = checked.reduce((s,m) => s + m.shares, 0);
    if (totalShares === 0) {
      ae.members.forEach(m => { splits[m.name] = 0; });
    } else {
      // distribute proportionally with remainder fix
      const base = {};
      let assigned = 0;
      checked.forEach(m => {
        const p = Math.floor(totalPaise * m.shares / totalShares);
        base[m.name] = p; assigned += p;
      });
      // assign remaining paise to members with largest fractional part
      const rem = totalPaise - assigned;
      const sortedByFrac = [...checked].sort((a,b) => {
        const fa = (totalPaise * a.shares / totalShares) - Math.floor(totalPaise * a.shares / totalShares);
        const fb = (totalPaise * b.shares / totalShares) - Math.floor(totalPaise * b.shares / totalShares);
        return fb - fa;
      });
      sortedByFrac.slice(0, rem).forEach(m => { base[m.name] += 1; });
      checked.forEach(m => { splits[m.name] = base[m.name]; });
      ae.members.filter(m => !m.checked).forEach(m => { splits[m.name] = 0; });
    }
  }

  // store computed splits on members
  ae.members.forEach(m => { m.computedPaise = splits[m.name] || 0; });

  // update labels
  const paidByName = (() => {
    const v = document.getElementById('ae-paidby').value;
    return v === 'you' ? 'You' : v;
  })();

  ae.members.forEach((m, idx) => {
    const sub = document.getElementById(`ae-sub-${idx}`);
    const amtEl = document.getElementById(`ae-amt-${idx}`);
    const owesEl = document.getElementById(`ae-owes-${idx}`);

    if (!m.checked) {
      if (sub) sub.textContent = 'Excluded from split';
      return;
    }

    const p = m.computedPaise;
    const totalSh = ae.members.filter(m2=>m2.checked).reduce((s,m2)=>s+m2.shares,0);

    if (ae.splitMode === 'equally') {
      const pct = n > 0 ? (100/n).toFixed(1) : '0';
      if (sub) sub.textContent = `1/${n} share (${pct}%)`;
      if (amtEl) amtEl.textContent = fmtPaise(p, ae.currency);
      if (owesEl) {
        if (m.name === paidByName) {
          owesEl.textContent = 'Your share';
          owesEl.className = 'text-[9px] font-semibold text-muted mt-0.5';
        } else if (paidByName === 'You') {
          owesEl.textContent = 'Owes you';
          owesEl.className = 'text-[9px] font-semibold text-teal mt-0.5';
        } else {
          owesEl.textContent = 'Owes ' + paidByName;
          owesEl.className = 'text-[9px] font-semibold text-muted mt-0.5';
        }
      }
    } else if (ae.splitMode === 'unequally') {
      if (sub) {
        const pct = totalPaise > 0 ? ((p / totalPaise) * 100).toFixed(1) : '0';
        sub.textContent = pct + '% of total';
      }
    } else { // shares
      if (sub) {
        const pct = totalSh > 0 ? ((m.shares / totalSh) * 100).toFixed(1) : '0';
        sub.textContent = `${m.shares} share${m.shares !== 1 ? 's' : ''} (${pct}%)`;
      }
      if (amtEl) amtEl.textContent = fmtPaise(p, ae.currency);
    }
  });

  // validation
  const sumSplit = ae.members.reduce((s,m) => s + (m.computedPaise||0), 0);
  const val   = document.getElementById('ae-validation');
  const icon  = document.getElementById('ae-val-icon');
  const text  = document.getElementById('ae-val-text');
  const amts  = document.getElementById('ae-val-amounts');

  amts.textContent = fmtPaise(sumSplit, ae.currency) + ' / ' + fmtPaise(totalPaise, ae.currency);

  if (ae.splitMode === 'equally' || ae.splitMode === 'shares') {
    // always balanced by construction
    val.className = val.className.replace(/val-err|val-ok/g,'').trim() + ' val-ok';
    icon.textContent = 'check_circle';
    text.textContent = 'Sum matches total';
  } else {
    // unequal — check manually
    if (sumSplit === totalPaise) {
      val.className = val.className.replace(/val-err|val-ok/g,'').trim() + ' val-ok';
      icon.textContent = 'check_circle';
      text.textContent = 'Sum matches total';
    } else {
      val.className = val.className.replace(/val-err|val-ok/g,'').trim() + ' val-err';
      const diff = totalPaise - sumSplit;
      icon.textContent = 'error';
      text.textContent = diff > 0
        ? `${fmtPaise(diff, ae.currency)} remaining to assign`
        : `${fmtPaise(-diff, ae.currency)} over-assigned`;
    }
  }

  // subtitle
  const sp = document.getElementById('ae-split-subtitle');
  if (sp) sp.textContent = `${n} of ${ae.members.length} members involved`;
}

// ── Impact summary ────────────────────────────────────────────────────────
function aeUpdateSummary() {
  const totalPaise = aeGetAmountPaise();
  const curCode    = ae.currency || 'INR';
  const curSym     = (SUPPORTED_CURRENCIES[curCode] || SUPPORTED_CURRENCIES.INR).symbol;
  const paidByVal  = document.getElementById('ae-paidby').value;
  const paidByName = paidByVal === 'you' ? 'You' : paidByVal;
  const paidByYou  = paidByName === 'You';

  const myEntry   = ae.members.find(m => m.name === 'You');
  const myShareP  = myEntry?.computedPaise || 0;
  const otherOwedP = paidByYou
    ? ae.members.filter(m => m.name !== 'You' && m.checked).reduce((s,m) => s+(m.computedPaise||0), 0)
    : myShareP; // when someone else paid, I owe that person my share

  document.getElementById('ae-s-total').textContent   = fmtPaise(totalPaise, curCode);
  document.getElementById('ae-s-myshare').textContent = fmtPaise(myShareP, curCode);

  const saveAmt = document.getElementById('ae-save-amt');
  if (saveAmt) saveAmt.textContent = `• ${curSym}${(totalPaise/100).toFixed(0)}`;

  const impactLabel = document.getElementById('ae-impact-label');
  const impactBadge = document.getElementById('ae-impact-badge');
  const netLabel    = document.getElementById('ae-s-netlabel');
  const netAmt      = document.getElementById('ae-s-net');

  if (totalPaise === 0) {
    impactLabel.textContent = 'Enter an amount to preview';
    impactBadge.classList.add('hidden');
    netLabel.textContent = 'Lent / Owed';
    netAmt.textContent   = `${curSym}0.00`;
  } else if (paidByYou) {
    const lent = otherOwedP;
    impactLabel.textContent = `You will receive ${fmtPaise(lent, curCode)}`;
    impactBadge.textContent = `+${fmtPaise(lent, curCode)} owed`;
    impactBadge.classList.remove('hidden');
    netLabel.textContent = `Lent to ${ae.members.filter(m=>m.name!=='You'&&m.checked).length}`;
    netAmt.textContent   = '+' + fmtPaise(lent, curCode);
  } else {
    impactLabel.textContent = `You owe ${paidByName} ${fmtPaise(myShareP, curCode)}`;
    impactBadge.classList.add('hidden');
    netLabel.textContent = 'You owe';
    netAmt.textContent   = '-' + fmtPaise(myShareP, curCode);
  }
}

// ── Balance delta helper (strictly enforces non-mixing across currencies) ──
function applyExpenseBalanceDelta(exp, multiplier = 1) {
  if (!exp) return;
  const curCode = exp.currency || 'INR';
  if (curCode !== 'INR') {
    // Non-INR expenses are never added into INR balances; they are tracked separately per currency
    return;
  }
  const paidByYou = exp.paidBy === 'You';
  const myShare = exp.mySharePaise || 0;
  const others = (exp.participants || []).filter(m => m.name !== 'You' && m.checked);
  const othersOwed = others.reduce((s, m) => s + (m.computedPaise || 0), 0);

  if (paidByYou) {
    others.forEach(m => {
      if ((m.computedPaise || 0) > 0) {
        FRIEND_BALANCES[m.name] = (FRIEND_BALANCES[m.name] || 0) + multiplier * m.computedPaise;
      }
    });
  } else if (myShare > 0) {
    FRIEND_BALANCES[exp.paidBy] = (FRIEND_BALANCES[exp.paidBy] || 0) - multiplier * myShare;
  }

  if (exp.group && exp.group !== 'No Group') {
    const groupDelta = paidByYou ? othersOwed : -myShare;
    GROUP_BALANCES[exp.group] = (GROUP_BALANCES[exp.group] || 0) + multiplier * groupDelta;
  }
}

function removeTransactionDOM(txId) {
  const actCard = document.querySelector(`.activity-item[data-tx-id="${CSS.escape(txId)}"], .activity-item[data-sample-id="${CSS.escape(txId)}"]`);
  if (actCard) {
    if (actCard.dataset.sampleId) {
      actCard.dataset.deleted = '1';
      actCard.style.display = 'none';
    } else {
      const grp = actCard.closest('.activity-group');
      actCard.remove();
      if (grp) {
        const countEl = grp.querySelector('span.text-\\[11px\\].text-muted.font-medium');
        const rem = grp.querySelectorAll('.activity-item:not([data-deleted="1"])').length;
        if (rem === 0) grp.remove();
        else if (countEl) countEl.textContent = `${rem} transaction${rem !== 1 ? 's' : ''}`;
      }
    }
  }
  const homeCard = document.querySelector(`#home-recent-activity [data-home-tx-id="${CSS.escape(txId)}"], #home-recent-activity [data-sample-id="${CSS.escape(txId)}"]`);
  if (homeCard) {
    if (homeCard.dataset.sampleId) homeCard.style.display = 'none';
    else homeCard.remove();
  }
}

let _cloudModeActive = false;

function getAllTransactions() {
  const deletedSample = new Set(PERSISTED.deletedSampleTx || []);
  const samples = _cloudModeActive
    ? []
    : SAMPLE_TRANSACTIONS
      .filter(tx => !deletedSample.has(tx.id))
      .map(tx => (PERSISTED.editedSampleTx && PERSISTED.editedSampleTx[tx.id]) ? { ...PERSISTED.editedSampleTx[tx.id] } : { ...tx });
  const customExp = PERSISTED.expenses.map(e => ({ ...e, kind: 'expense' }));
  const customStl = PERSISTED.settlements.map(s => ({ ...s, kind: 'settlement' }));
  return [...customExp, ...customStl, ...samples].sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
}

function getTransactionById(txId) {
  return getAllTransactions().find(t => t.id === txId) || null;
}

// Compute non-INR balances grouped cleanly by currency code (never mixed with INR)
function computeForeignCurrencySummary() {
  const byCur = {};
  getAllTransactions().forEach(tx => {
    const code = tx.currency || 'INR';
    if (code === 'INR') return;
    if (!byCur[code]) {
      byCur[code] = { code, totalSpend: 0, owedToMe: 0, iOwe: 0, netOwedToMe: 0, byFriend: {}, byGroup: {} };
    }
    const bucket = byCur[code];
    if (tx.kind === 'expense') {
      bucket.totalSpend += tx.totalPaise || 0;
      const paidByYou = tx.paidBy === 'You';
      if (paidByYou) {
        (tx.participants || []).filter(p => p.checked && p.name !== 'You').forEach(p => {
          bucket.byFriend[p.name] = (bucket.byFriend[p.name] || 0) + (p.computedPaise || 0);
        });
      } else if ((tx.mySharePaise || 0) > 0) {
        bucket.byFriend[tx.paidBy] = (bucket.byFriend[tx.paidBy] || 0) - tx.mySharePaise;
      }
      if (tx.group && tx.group !== 'No Group') {
        const gDelta = paidByYou ? (tx.othersOwedPaise || 0) : -(tx.mySharePaise || 0);
        bucket.byGroup[tx.group] = (bucket.byGroup[tx.group] || 0) + gDelta;
      }
    }
  });
  Object.values(byCur).forEach(bucket => {
    let o = 0; let i = 0;
    Object.values(bucket.byFriend).forEach(v => {
      if (v > 0) o += v;
      else if (v < 0) i += Math.abs(v);
    });
    bucket.owedToMe = o;
    bucket.iOwe = i;
    bucket.netOwedToMe = o - i;
  });
  return byCur;
}

// ── Save expense (create or edit) → update live state ────────────────────
function aeSaveExpense() {
  const totalPaise = aeGetAmountPaise();
  const curCode = ae.currency || 'INR';
  if (totalPaise <= 0) { showToast('Please enter an amount'); return; }

  const checkedMembers = ae.members.filter(m => m.checked);
  if (checkedMembers.length === 0) { showToast('Please select at least one participant'); return; }

  const name   = document.getElementById('ae-name').value.trim() || 'Unnamed Expense';
  const group  = document.getElementById('ae-group').value;
  const cat    = document.getElementById('ae-cat').value;
  const paidByVal  = document.getElementById('ae-paidby').value;
  const paidByName = paidByVal === 'you' ? 'You' : paidByVal;
  const dateVal    = document.getElementById('ae-date').value || new Date().toISOString().slice(0,10);
  const note       = document.getElementById('ae-note').value.trim();

  // validate split matches total in integer minor units
  const sumSplit = ae.members.reduce((s,m) => s+(m.computedPaise||0), 0);
  if (sumSplit !== totalPaise) {
    showToast(`Split is off by ${fmtPaise(Math.abs(totalPaise - sumSplit), curCode)}`);
    return;
  }

  const myEntry    = ae.members.find(m => m.name === 'You' && m.checked);
  const myShare    = myEntry?.computedPaise || 0;
  const others     = ae.members.filter(m => m.name !== 'You' && m.checked);
  const othersOwed = others.reduce((s,m) => s+(m.computedPaise||0), 0);

  const editingId = ae.editingId;
  let oldExp = null;
  if (editingId) {
    oldExp = getTransactionById(editingId);
    if (oldExp && oldExp.kind === 'expense') {
      applyExpenseBalanceDelta(oldExp, -1);
      removeTransactionDOM(editingId);
    }
  }

  const now = new Date();
  const timeLabel = oldExp ? oldExp.timeLabel : now.toLocaleTimeString('en-IN', {hour:'2-digit', minute:'2-digit', hour12:true});

  const expenseRecord = {
    id: editingId || ('exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
    name,
    group,
    category: cat,
    paidBy: paidByName,
    date: dateVal,
    timeLabel,
    note,
    currency: curCode,
    totalPaise,
    splitMode: ae.splitMode,
    participants: ae.members.map(m => ({
      name: m.name,
      checked: !!m.checked,
      shares: Number.isInteger(m.shares) ? m.shares : (parseInt(m.shares, 10) || 1),
      computedPaise: Number.isInteger(m.computedPaise) ? m.computedPaise : 0,
    })),
    mySharePaise: myShare,
    othersOwedPaise: othersOwed,
    createdAt: oldExp ? (oldExp.createdAt || now.toISOString()) : now.toISOString(),
  };

  if (oldExp && oldExp.isSample) {
    if (!PERSISTED.deletedSampleTx.includes(oldExp.id)) PERSISTED.deletedSampleTx.push(oldExp.id);
    expenseRecord.id = 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    delete expenseRecord.isSample;
    PERSISTED.expenses.push(expenseRecord);
  } else if (editingId) {
    const idx = PERSISTED.expenses.findIndex(e => e.id === editingId);
    if (idx >= 0) PERSISTED.expenses[idx] = expenseRecord;
    else PERSISTED.expenses.push(expenseRecord);
  } else {
    PERSISTED.expenses.push(expenseRecord);
  }

  applyExpenseBalanceDelta(expenseRecord, +1);
  if (group && group !== 'No Group' && curCode === 'INR') {
    GROUP_LAST_NOTES[group] = name;
  }
  recalculateGlobalTotals();

  renderExpenseDOM(expenseRecord);
  syncAllFriendCardsUI();
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  if (!_cloudModeActive) savePersistedState();
  window._EQ_enqueueCloud?.('UPSERT_EXPENSE', expenseRecord.id, expenseRecord);

  closeAddExpense();
  showToast(`"${name}" ${editingId ? 'updated' : 'saved'} — ${fmtPaise(totalPaise, curCode)} split ${checkedMembers.length} ways`);
  window._EQ_refreshOpenViews?.(expenseRecord.id);

  if (!editingId) {
    setTimeout(() => switchTab('tab-activity'), 450);
  }
}

function openEditExpense(txId) {
  const tx = getTransactionById(txId);
  if (!tx || tx.kind !== 'expense') {
    showToast('Only expenses can be edited directly');
    return;
  }
  openAddExpense(tx.group, tx);
}

function deleteTransaction(txId) {
  const tx = getTransactionById(txId);
  if (!tx) return false;
  if (tx.kind === 'expense') {
    applyExpenseBalanceDelta(tx, -1);
    if (tx.isSample) {
      if (!PERSISTED.deletedSampleTx.includes(tx.id)) PERSISTED.deletedSampleTx.push(tx.id);
    } else {
      PERSISTED.expenses = PERSISTED.expenses.filter(e => e.id !== tx.id);
    }
  } else if (tx.kind === 'settlement') {
    if ((tx.currency || 'INR') === 'INR') {
      const iPaid = tx.direction === 'i_paid';
      FRIEND_BALANCES[tx.friend] = (FRIEND_BALANCES[tx.friend] || 0) + (iPaid ? -tx.amountPaise : tx.amountPaise);
      if (tx.group && GROUP_BALANCES[tx.group] !== undefined) {
        GROUP_BALANCES[tx.group] += (iPaid ? -tx.amountPaise : tx.amountPaise);
      }
    }
    if (tx.isSample) {
      if (!PERSISTED.deletedSampleTx.includes(tx.id)) PERSISTED.deletedSampleTx.push(tx.id);
    } else {
      PERSISTED.settlements = PERSISTED.settlements.filter(s => s.id !== tx.id);
    }
  }
  removeTransactionDOM(tx.id);
  recalculateGlobalTotals();
  syncAllFriendCardsUI();
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  if (!_cloudModeActive) savePersistedState();
  if (!tx.isSample) {
    window._EQ_enqueueCloud?.(tx.kind === 'settlement' ? 'DELETE_SETTLEMENT' : 'DELETE_EXPENSE', tx.id, tx);
  }
  showToast(`"${tx.name || ('Settlement · ' + tx.friend)}" deleted`);
  window._EQ_refreshOpenViews?.();
  return true;
}

// ════════════════════════════════════════════
// SETTLE UP FLOW
// ════════════════════════════════════════════

// Per-friend balance registry (paise). Positive = they owe me, Negative = I owe them.
const DEFAULT_FRIEND_BALANCES = {
  'Aditya Verma':    745000,
  'Tanvi Kulkarni':  360000,
  'Ananya Rao':      520000,
  'Priya Singh':     202000,
  'Rohan Sharma':   -120000,
  'Vikram Malhotra': -222000,
  'Karan Mehta':          0,
  'Neha Joshi':           0,
};
const FRIEND_BALANCES = { ...DEFAULT_FRIEND_BALANCES };

// Initials helper
function suInitials(name) {
  return name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase();
}

// Format signed paise for display (e.g. +₹1,200.00 / -₹1,200.00)
function suFmtSigned(paise) {
  const abs = Math.abs(paise);
  const str = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (paise >= 0 ? '+₹' : '-₹') + str;
}

// Active settle-up state
const su = {
  friend: '',
  balancePaise: 0,  // from FRIEND_BALANCES; positive = they owe me, negative = I owe them
};

function openSettleUp(friendName) {
  // Pick first friend with a non-zero balance if no name passed
  if (!friendName) {
    friendName = Object.keys(FRIEND_BALANCES).find(k => FRIEND_BALANCES[k] !== 0) || 'Rohan Sharma';
  }
  suSetFriend(friendName);

  // Set today's date
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('su-date').value = today;
  document.getElementById('su-note').value = '';

  // Reset method to UPI
  const upiRadio = document.querySelector('input[name="su-method"][value="upi"]');
  if (upiRadio) {
    upiRadio.checked = true;
    suSyncMethodTiles();
  }

  document.body.style.overflow = 'hidden';
  document.getElementById('su-backdrop').classList.add('open');
  document.getElementById('su-sheet').classList.add('open');
}

function closeSettleUp() {
  document.getElementById('su-backdrop').classList.remove('open');
  document.getElementById('su-sheet').classList.remove('open');
  document.body.style.overflow = '';
}

function suSetFriend(name) {
  su.friend = name;
  su.balancePaise = FRIEND_BALANCES[name] ?? 0;

  const absBalance = Math.abs(su.balancePaise);

  // Avatar + name
  document.getElementById('su-avatar').textContent = suInitials(name);
  document.getElementById('su-friend-name').textContent = name;

  // Balance badge
  const badge = document.getElementById('su-balance-badge');
  if (su.balancePaise > 0) {
    badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-positive/10 text-positive';
    badge.textContent = 'Owes you ' + fmtPaise(absBalance);
    document.getElementById('su-friend-sub').textContent = 'They owe you';
  } else if (su.balancePaise < 0) {
    badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-alert/10 text-alert';
    badge.textContent = 'You owe ' + fmtPaise(absBalance);
    document.getElementById('su-friend-sub').textContent = 'You owe them';
  } else {
    badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-surface-low text-muted';
    badge.textContent = 'All settled';
    document.getElementById('su-friend-sub').textContent = 'No outstanding balance';
  }

  // Direction arrow
  if (su.balancePaise < 0) {
    // I owe them → I pay them
    document.getElementById('su-payer-label').textContent = 'You';
    document.getElementById('su-receiver-label').textContent = name;
  } else {
    // They owe me → they pay me
    document.getElementById('su-payer-label').textContent = name;
    document.getElementById('su-receiver-label').textContent = 'You';
  }

  // Impact card — current
  document.getElementById('su-impact-current').textContent =
    su.balancePaise > 0 ? '+' + fmtPaise(absBalance)
    : su.balancePaise < 0 ? '-' + fmtPaise(absBalance)
    : '₹0.00 (settled)';

  // Build friend chips (only those with non-zero balance, excluding current)
  const chipsEl = document.getElementById('su-friend-chips');
  chipsEl.innerHTML = '';
  Object.entries(FRIEND_BALANCES).forEach(([fname, bal]) => {
    if (bal === 0) return;
    const chip = document.createElement('button');
    const isActive = fname === name;
    chip.className = `px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors active:scale-95 ${
      isActive
        ? 'bg-teal text-white'
        : 'bg-surface-low text-on-surface border border-black/[0.08]'
    }`;
    chip.textContent = fname.split(' ')[0];
    chip.onclick = () => { suSetFriend(fname); suOnAmountChange(); };
    chipsEl.appendChild(chip);
  });

  // Default amount to full balance
  const fullRupees = (absBalance / 100).toFixed(2);
  const amtEl = document.getElementById('su-amount');
  amtEl.value = absBalance > 0 ? fullRupees : '';
  amtEl.className = absBalance > 0 ? 'filled flex-1 text-[34px] font-extrabold tracking-tight bg-transparent border-none outline-none w-full tabular-nums' : 'zero flex-1 text-[34px] font-extrabold tracking-tight bg-transparent border-none outline-none w-full tabular-nums';

  suOnAmountChange();
}

function suGetAmountPaise() {
  const val = parseFloat(document.getElementById('su-amount').value) || 0;
  return Math.round(val * 100);
}

function suOnAmountChange() {
  const entered = suGetAmountPaise();
  const absBalance = Math.abs(su.balancePaise);
  const amtEl = document.getElementById('su-amount');
  amtEl.className = entered > 0
    ? 'filled flex-1 text-[34px] font-extrabold tracking-tight bg-transparent border-none outline-none w-full tabular-nums'
    : 'zero flex-1 text-[34px] font-extrabold tracking-tight bg-transparent border-none outline-none w-full tabular-nums';

  // Badge
  const badge = document.getElementById('su-badge');
  if (entered <= 0) {
    badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-low text-muted shrink-0';
    badge.textContent = 'enter amount';
  } else if (entered > absBalance) {
    badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-alert/10 text-alert shrink-0';
    badge.textContent = 'exceeds balance';
  } else if (entered === absBalance) {
    badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-positive/10 text-positive shrink-0';
    badge.textContent = 'full settlement';
  } else {
    badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal/10 text-teal shrink-0';
    badge.textContent = 'partial settlement';
  }

  // Impact deduction row
  document.getElementById('su-impact-deduct').textContent =
    entered > 0 ? '− ' + fmtPaise(entered) : '— ₹0.00';

  // Remaining
  const remaining = absBalance - entered;
  const remEl = document.getElementById('su-remaining');
  const tagEl = document.getElementById('su-status-tag');
  if (remaining <= 0 && entered > 0) {
    remEl.textContent = '₹0.00';
    tagEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-positive/20 text-positive';
    tagEl.textContent = 'Fully settled ✓';
  } else if (remaining > 0 && entered > 0) {
    const sign = su.balancePaise > 0 ? '+' : '-';
    remEl.textContent = sign + fmtPaise(remaining);
    tagEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/60';
    tagEl.textContent = 'Still outstanding';
  } else {
    remEl.textContent = su.balancePaise >= 0 ? '+' + fmtPaise(absBalance) : '-' + fmtPaise(absBalance);
    tagEl.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/50';
    tagEl.textContent = '—';
  }
}

function suSetQuickFull() {
  const abs = Math.abs(su.balancePaise);
  const amtEl = document.getElementById('su-amount');
  amtEl.value = abs > 0 ? (abs / 100).toFixed(2) : '0.00';
  suOnAmountChange();
}
function suSetQuickHalf() {
  const abs = Math.abs(su.balancePaise);
  const half = Math.floor(abs / 2);
  document.getElementById('su-amount').value = half > 0 ? (half / 100).toFixed(2) : '0.00';
  suOnAmountChange();
}
function suSetQuickCustom(rupees) {
  const abs = Math.abs(su.balancePaise);
  const capPaise = Math.min(rupees * 100, abs);
  document.getElementById('su-amount').value = (capPaise / 100).toFixed(2);
  suOnAmountChange();
}

function suSyncMethodTiles() {
  document.querySelectorAll('.su-method-tile').forEach(tile => {
    const radio = tile.querySelector('input[type="radio"]');
    const div = tile.querySelector('div');
    if (!div) return;
    if (radio && radio.checked) {
      div.classList.remove('border-black/[0.07]','bg-surface-low');
      div.classList.add('border-teal','bg-teal/10');
    } else {
      div.classList.remove('border-teal','bg-teal/10');
      div.classList.add('border-black/[0.07]','bg-surface-low');
    }
  });
}

// Wire method tile clicks
document.querySelectorAll('.su-method-tile input[type="radio"]').forEach(radio => {
  radio.addEventListener('change', suSyncMethodTiles);
});

function suSaveSettlement() {
  const amountPaise = suGetAmountPaise();
  const absBalance  = Math.abs(su.balancePaise);
  const name        = su.friend;

  if (amountPaise <= 0) {
    showToast('Please enter a settlement amount');
    return;
  }
  if (amountPaise > absBalance) {
    showToast(`Amount exceeds the ₹${(absBalance/100).toFixed(2)} outstanding balance`);
    return;
  }

  const method = document.querySelector('input[name="su-method"]:checked')?.value || 'upi';
  const methodLabel = { upi: 'UPI', cash: 'Cash', bank: 'IMPS/NEFT', other: 'Other' }[method] || 'UPI';
  const dateVal  = document.getElementById('su-date').value || new Date().toISOString().slice(0, 10);
  const noteVal  = document.getElementById('su-note').value.trim();

  const iOweDirection = su.balancePaise < 0; // I am paying them

  // ── Update FRIEND_BALANCES (integer paise) & reconcile global totals ─────
  if (su.balancePaise < 0) {
    FRIEND_BALANCES[name] = Math.min(0, su.balancePaise + amountPaise);
  } else {
    FRIEND_BALANCES[name] = Math.max(0, su.balancePaise - amountPaise);
  }
  recalculateGlobalTotals();

  // ── Adjust associated group balance (integer paise) ─────────────────────
  const targetGroup = findGroupForSettlement(name, iOweDirection);
  if (targetGroup) {
    const curGrpBal = GROUP_BALANCES[targetGroup] || 0;
    if (iOweDirection && curGrpBal < 0) {
      GROUP_BALANCES[targetGroup] = Math.min(0, curGrpBal + amountPaise);
    } else if (!iOweDirection && curGrpBal > 0) {
      GROUP_BALANCES[targetGroup] = Math.max(0, curGrpBal - amountPaise);
    }
  }

  const now = new Date();
  const timeLabel = now.toLocaleTimeString('en-IN', {hour:'2-digit', minute:'2-digit', hour12:true});

  const settlementRecord = {
    id: 'stl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    friend: name,
    amountPaise,
    direction: iOweDirection ? 'i_paid' : 'they_paid',
    method,
    methodLabel,
    currency: 'INR',
    date: dateVal,
    timeLabel,
    note: noteVal,
    group: targetGroup || null,
    createdAt: now.toISOString(),
  };

  PERSISTED.settlements.push(settlementRecord);
  renderSettlementDOM(settlementRecord);
  syncAllFriendCardsUI();
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  if (!_cloudModeActive) savePersistedState();
  window._EQ_enqueueCloud?.('UPSERT_SETTLEMENT', settlementRecord.id, settlementRecord);

  closeSettleUp();
  const toastMsg = iOweDirection
    ? `Paid ${fmtPaise(amountPaise)} to ${name} · recorded`
    : `${name}'s ${fmtPaise(amountPaise)} payment recorded`;
  showToast(toastMsg);
  setTimeout(() => switchTab('tab-activity'), 500);
}

// ════════════════════════════════════════════
// CREATE GROUP FLOW
// ════════════════════════════════════════════

const CG_TYPES = {
  trip:     { label: 'Trip / Tour', icon: 'villa', iconBg: 'bg-teal/20 text-teal', badge: 'Trip / Tour' },
  home:     { label: 'Home / Flat', icon: 'apartment', iconBg: 'bg-alert/10 text-alert', badge: 'Home / Flat' },
  dining:   { label: 'Dining', icon: 'restaurant', iconBg: 'bg-surface-high text-navy', badge: 'Dining' },
  couple:   { label: 'Couple', icon: 'favorite', iconBg: 'bg-alert/15 text-alert', badge: 'Couple' },
  activity: { label: 'Activity', icon: 'downhill_skiing', iconBg: 'bg-primary-fixed text-navy', badge: 'Activity' },
  other:    { label: 'Other', icon: 'groups', iconBg: 'bg-secondary-fixed/40 text-teal', badge: 'Other' },
};

const CG_SAMPLE_FRIENDS = [
  { name: 'Aditya Verma', subtitle: 'Goa Beach Villa · Flat 402' },
  { name: 'Tanvi Kulkarni', subtitle: 'Flat 402 Indiranagar' },
  { name: 'Ananya Rao', subtitle: 'Coorg Trekkers' },
  { name: 'Priya Singh', subtitle: 'Goa Beach Villa' },
  { name: 'Rohan Sharma', subtitle: 'Flat 402 Indiranagar · Roommate' },
  { name: 'Vikram Malhotra', subtitle: 'Office Lunch Crew' },
  { name: 'Neha Joshi', subtitle: 'Pune Road Trip' },
];

let cgEditingGroup = null;

function openCreateGroup(editGroupName = null) {
  cgEditingGroup = editGroupName || null;
  const titleEl = document.getElementById('cg-sheet-title');
  const subEl = document.getElementById('cg-sheet-sub');
  const saveLblEl = document.getElementById('cg-save-label');

  const nameInput = document.getElementById('cg-name');
  const descInput = document.getElementById('cg-desc');

  let preselectedMembers = null;
  if (cgEditingGroup) {
    const canon = canonicalGroupKey(cgEditingGroup);
    const meta = (PERSISTED.editedGroups && PERSISTED.editedGroups[canon])
      || PERSISTED.createdGroups.find(g => g.name === canon)
      || { name: canon, desc: GROUP_LAST_NOTES[canon] || '', typeKey: 'trip' };
    if (titleEl) titleEl.textContent = 'Edit Group';
    if (subEl) subEl.textContent = 'Update circle name, members & details';
    if (saveLblEl) saveLblEl.textContent = 'Save Group';
    if (nameInput) nameInput.value = meta.name || canon;
    if (descInput) descInput.value = meta.desc || '';
    const typeRadio = document.querySelector(`input[name="cg-type"][value="${meta.typeKey || 'trip'}"]`);
    if (typeRadio) typeRadio.checked = true;
    preselectedMembers = GROUP_MEMBERS[canon] || ['You'];
  } else {
    if (titleEl) titleEl.textContent = 'Create Group';
    if (subEl) subEl.textContent = 'Split expenses easily with friends';
    if (saveLblEl) saveLblEl.textContent = 'Create Group';
    if (nameInput) nameInput.value = '';
    if (descInput) descInput.value = '';
    const tripRadio = document.querySelector('input[name="cg-type"][value="trip"]');
    if (tripRadio) tripRadio.checked = true;
  }

  // Reset validation banner
  const valMsg = document.getElementById('cg-validation-msg');
  if (valMsg) {
    valMsg.classList.remove('flex');
    valMsg.classList.add('hidden');
  }

  // Render member selector
  cgRenderMembersList(preselectedMembers);

  // Update live preview
  cgUpdatePreview();

  // Show bottom sheet
  document.body.style.overflow = 'hidden';
  document.getElementById('cg-backdrop').classList.add('open');
  document.getElementById('cg-sheet').classList.add('open');

  setTimeout(() => {
    if (nameInput) nameInput.focus();
  }, 250);
}

function closeCreateGroup() {
  cgEditingGroup = null;
  document.getElementById('cg-backdrop').classList.remove('open');
  document.getElementById('cg-sheet').classList.remove('open');
  document.body.style.overflow = '';
}

function cgRenderMembersList(preselected = null) {
  const container = document.getElementById('cg-members-list');
  if (!container) return;
  container.innerHTML = '';
  const selectedSet = Array.isArray(preselected) ? new Set(preselected) : null;

  // 1. Current user (You) - always included, locked/disabled
  const youRow = document.createElement('label');
  youRow.className = 'flex items-center justify-between py-2.5 cursor-not-allowed select-none opacity-90';
  youRow.innerHTML = `
    <div class="flex items-center gap-3 min-w-0">
      <div class="w-10 h-10 rounded-full bg-navy text-white text-xs font-bold flex items-center justify-center shrink-0">KM</div>
      <div class="flex flex-col min-w-0">
        <div class="flex items-center gap-1.5">
          <span class="text-sm font-bold text-navy truncate">You</span>
          <span class="px-1.5 py-0.5 rounded bg-teal/15 text-teal text-[9px] font-extrabold uppercase tracking-wider">Creator</span>
        </div>
        <span class="text-[11px] text-muted truncate">Current User · Required</span>
      </div>
    </div>
    <div class="flex items-center justify-center">
      <input type="checkbox" value="You" checked disabled class="sr-only cg-member-cb">
      <div class="w-5 h-5 rounded-md bg-teal text-white flex items-center justify-center shrink-0 shadow-sm">
        <span class="material-symbols-outlined text-[15px]">check</span>
      </div>
    </div>`;
  container.appendChild(youRow);

  // Include all active friends (both sample + added, excluding deleted)
  const deletedSet = new Set(PERSISTED.deletedFriends || []);
  const allCandidates = [...CG_SAMPLE_FRIENDS];
  Object.keys(FRIEND_BALANCES).forEach(fname => {
    if (fname === 'You' || deletedSet.has(fname)) return;
    if (!allCandidates.some(c => c.name === fname)) {
      allCandidates.push({ name: fname, subtitle: 'Friend · Local' });
    }
  });

  // 2. Friend rows
  allCandidates.forEach((f, idx) => {
    if (deletedSet.has(f.name)) return;
    const isChecked = selectedSet ? selectedSet.has(f.name) : (idx === 0);
    const row = document.createElement('label');
    row.className = 'cg-member-row flex items-center justify-between py-2.5 cursor-pointer select-none active:bg-surface-low/50 rounded-xl px-1 -mx-1 transition-colors';
    const pair = AVATAR_COLORS[f.name] || ['#20B89A', '#fff'];
    const inits = initials(f.name);

    row.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style="background:${pair[0]};color:${pair[1]}">${inits}</div>
        <div class="flex flex-col min-w-0">
          <span class="text-sm font-bold text-navy truncate">${escHtml(f.name)}</span>
          <span class="text-[11px] text-muted truncate">${escHtml(f.subtitle)}</span>
        </div>
      </div>
      <div class="relative flex items-center justify-center">
        <input type="checkbox" value="${escHtml(f.name)}" ${isChecked ? 'checked' : ''} class="sr-only cg-member-cb" onchange="cgOnMemberToggle()">
        <div class="w-5 h-5 rounded-md border-2 border-black/20 bg-card flex items-center justify-center transition-colors cg-check-box">
          <span class="material-symbols-outlined text-[15px] text-white hidden">check</span>
        </div>
      </div>`;
    container.appendChild(row);
  });
}

function cgGetSelectedMembers() {
  const cbs = document.querySelectorAll('.cg-member-cb');
  const members = [];
  cbs.forEach(cb => {
    if (cb.checked) members.push(cb.value);
  });
  return members;
}

function cgOnMemberToggle() {
  cgUpdatePreview();
}

function cgUpdatePreview() {
  // 1. Group Name
  const rawName = document.getElementById('cg-name')?.value.trim() || '';
  const previewName = document.getElementById('cg-preview-name');
  if (previewName) previewName.textContent = rawName || 'Untitled Circle';

  // 2. Description
  const rawDesc = document.getElementById('cg-desc')?.value.trim() || '';
  const previewDesc = document.getElementById('cg-preview-desc');
  if (previewDesc) previewDesc.textContent = rawDesc || 'Ready for shared expenses';

  // 3. Type
  const typeKey = document.querySelector('input[name="cg-type"]:checked')?.value || 'trip';
  const typeInfo = CG_TYPES[typeKey] || CG_TYPES.trip;

  const previewIcon = document.getElementById('cg-preview-icon');
  if (previewIcon) previewIcon.textContent = typeInfo.icon;

  const previewIconBg = document.getElementById('cg-preview-icon-bg');
  if (previewIconBg) {
    previewIconBg.className = `w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 ${typeInfo.iconBg}`;
  }

  const previewTypeBadge = document.getElementById('cg-preview-type-badge');
  if (previewTypeBadge) previewTypeBadge.textContent = typeInfo.badge;

  // Sync type radio tile styles
  document.querySelectorAll('.cg-type-tile').forEach(tile => {
    const radio = tile.querySelector('input[type="radio"]');
    const div = tile.querySelector('div');
    if (!div || !radio) return;
    if (radio.checked) {
      div.classList.remove('border-black/[0.07]', 'bg-surface-low');
      div.classList.add('border-teal', 'bg-teal/10');
      div.querySelector('span.material-symbols-outlined')?.classList.add('text-teal');
    } else {
      div.classList.remove('border-teal', 'bg-teal/10');
      div.classList.add('border-black/[0.07]', 'bg-surface-low');
      div.querySelector('span.material-symbols-outlined')?.classList.remove('text-teal');
    }
  });

  // 4. Members
  const selected = cgGetSelectedMembers();
  const counterBadge = document.getElementById('cg-member-counter-badge');
  if (counterBadge) {
    counterBadge.textContent = `${selected.length} selected`;
    if (selected.length < 2) {
      counterBadge.className = 'px-2.5 py-1 rounded-full bg-alert/10 text-alert text-[11px] font-bold';
    } else {
      counterBadge.className = 'px-2.5 py-1 rounded-full bg-teal/10 text-teal text-[11px] font-bold';
    }
  }

  const previewMemberCount = document.getElementById('cg-preview-member-count');
  if (previewMemberCount) {
    previewMemberCount.textContent = `${selected.length} member${selected.length !== 1 ? 's' : ''}`;
  }

  // Preview Avatars
  const avatarsContainer = document.getElementById('cg-preview-avatars');
  if (avatarsContainer) {
    avatarsContainer.innerHTML = '';
    const maxDisplay = 4;
    const displayList = selected.slice(0, maxDisplay);

    displayList.forEach(name => {
      const bubble = document.createElement('div');
      bubble.className = 'w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-bold ring-2 ring-navy shrink-0';
      const pair = AVATAR_COLORS[name] || ['#20B89A', '#fff'];
      bubble.style.backgroundColor = pair[0];
      bubble.style.color = pair[1];
      bubble.textContent = initials(name);
      bubble.title = name;
      avatarsContainer.appendChild(bubble);
    });

    if (selected.length > maxDisplay) {
      const more = document.createElement('div');
      more.className = 'w-6 h-6 rounded-full bg-white/20 text-white text-[9px] font-extrabold flex items-center justify-center ring-2 ring-navy shrink-0';
      more.textContent = `+${selected.length - maxDisplay}`;
      avatarsContainer.appendChild(more);
    }
  }

  // Clear validation message if now valid
  const valMsg = document.getElementById('cg-validation-msg');
  if (valMsg && rawName && selected.length >= 2) {
    valMsg.classList.remove('flex');
    valMsg.classList.add('hidden');
  }
}

function cgSaveGroup() {
  const nameInput = document.getElementById('cg-name');
  const groupName = nameInput.value.trim();
  const descInput = document.getElementById('cg-desc');
  const desc = descInput.value.trim();
  const selectedMembers = cgGetSelectedMembers();

  const valMsg = document.getElementById('cg-validation-msg');
  const valText = document.getElementById('cg-validation-text');

  // Validate group name
  if (!groupName) {
    if (valMsg && valText) {
      valText.textContent = 'Please enter a group name';
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast('Please enter a group name');
    nameInput.focus();
    return;
  }

  const oldKey = cgEditingGroup ? canonicalGroupKey(cgEditingGroup) : null;

  // Validate unique name (allowing keeping same name when editing)
  const existingGroup = Object.keys(GROUP_MEMBERS).find(k => k.toLowerCase() === groupName.toLowerCase());
  if (existingGroup && (!oldKey || existingGroup.toLowerCase() !== oldKey.toLowerCase())) {
    if (valMsg && valText) {
      valText.textContent = 'A group with this name already exists';
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast('A group with this name already exists');
    nameInput.focus();
    return;
  }

  if (selectedMembers.length < 2) {
    if (valMsg && valText) {
      valText.textContent = 'Please select at least 1 other friend (minimum 2 members)';
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast('Select at least 1 other friend');
    return;
  }

  const typeKey = document.querySelector('input[name="cg-type"]:checked')?.value || 'trip';

  if (oldKey) {
    const oldBal = GROUP_BALANCES[oldKey] ?? 0;
    const oldNote = GROUP_LAST_NOTES[oldKey];
    if (oldKey !== groupName) {
      delete GROUP_MEMBERS[oldKey];
      delete GROUP_BALANCES[oldKey];
      if (oldNote) { delete GROUP_LAST_NOTES[oldKey]; GROUP_LAST_NOTES[groupName] = oldNote; }
      PERSISTED.expenses.forEach(e => { if (e.group === oldKey) e.group = groupName; });
      PERSISTED.settlements.forEach(s => { if (s.group === oldKey) s.group = groupName; });
    }
    GROUP_MEMBERS[groupName] = selectedMembers.slice();
    GROUP_BALANCES[groupName] = oldBal;
    if (desc) GROUP_LAST_NOTES[groupName] = desc;

    const createdIdx = PERSISTED.createdGroups.findIndex(g => g.name === oldKey);
    const existingGrp = createdIdx >= 0 ? PERSISTED.createdGroups[createdIdx] : null;
    if (createdIdx >= 0) {
      PERSISTED.createdGroups[createdIdx] = {
        ...PERSISTED.createdGroups[createdIdx],
        name: groupName,
        desc,
        typeKey,
        members: selectedMembers.slice(),
      };
    } else {
      PERSISTED.editedGroups[oldKey] = { origName: oldKey, name: groupName, desc, typeKey, members: selectedMembers.slice() };
    }

    // Update existing group DOM card & Home circle row & #ae-group option
    applyGroupMetaToDOM(oldKey, groupName, selectedMembers, desc);
    syncAllGroupCardsUI();
    syncGlobalBalanceUIs();
    if (!_cloudModeActive) savePersistedState();
    window._EQ_enqueueCloud?.('UPSERT_GROUP', 'grp_' + groupName.toLowerCase(), {
      id: existingGrp?.id,
      cloudId: existingGrp?.cloudId || existingGrp?.id,
      origName: oldKey,
      name: groupName,
      desc,
      typeKey,
      members: selectedMembers.slice(),
    });
    closeCreateGroup();
    showToast(`Group "${groupName}" updated`);
    window._EQ_refreshOpenViews?.(groupName);
    return;
  }

  const groupRecord = {
    name: groupName,
    desc: desc || '',
    typeKey,
    members: selectedMembers.slice(),
    balancePaise: 0,
    createdAt: new Date().toISOString(),
  };

  GROUP_MEMBERS[groupName] = groupRecord.members.slice();
  GROUP_BALANCES[groupName] = 0;
  PERSISTED.createdGroups.push(groupRecord);

  renderCreatedGroupDOM(groupRecord);
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  if (!_cloudModeActive) savePersistedState();
  window._EQ_enqueueCloud?.('UPSERT_GROUP', 'grp_' + groupName.toLowerCase(), groupRecord);

  closeCreateGroup();
  showToast(`Group "${groupName}" created with ${selectedMembers.length} members!`);
  setTimeout(() => switchTab('tab-groups'), 400);
}

function applyGroupMetaToDOM(oldName, newName, members, desc) {
  document.querySelectorAll('#groups-container .group-card').forEach(card => {
    if (canonicalGroupKey(card.dataset.name) === oldName) {
      card.dataset.name = newName;
      const title = card.querySelector('h2');
      if (title) title.textContent = newName;
      const countMeta = card.querySelector('.flex.items-center.gap-0\\.5');
      if (countMeta) countMeta.innerHTML = `<span class="material-symbols-outlined text-[13px]">group</span>${members.length}`;
      const descSpan = card.querySelector('.bg-surface-low\\/60 .truncate');
      if (descSpan && desc) descSpan.textContent = desc;
    }
  });
  document.querySelectorAll('#home-active-circles .home-circle-row').forEach(row => {
    if (canonicalGroupKey(row.dataset.groupKey) === oldName) {
      row.dataset.groupKey = newName;
      const title = row.querySelector('span.text-xs.font-bold');
      if (title) title.textContent = newName;
      const sub = row.querySelector('span.text-\\[11px\\].text-muted');
      if (sub) sub.textContent = `${members.length} members · Updated`;
    }
  });
  const aeSelect = document.getElementById('ae-group');
  if (aeSelect) {
    const opt = [...aeSelect.options].find(o => o.value === oldName || canonicalGroupKey(o.value) === oldName);
    if (opt) { opt.value = newName; opt.textContent = newName; }
  }
}

function openEditGroup(groupName) {
  openCreateGroup(groupName);
}

function deleteGroup(groupName) {
  const canon = canonicalGroupKey(groupName);
  delete GROUP_MEMBERS[canon];
  delete GROUP_BALANCES[canon];
  delete GROUP_LAST_NOTES[canon];
  if (PERSISTED.editedGroups) delete PERSISTED.editedGroups[canon];

  const targetGrp = PERSISTED.createdGroups.find(g => g.name === canon);
  const wasCreated = Boolean(targetGrp);
  if (wasCreated) {
    PERSISTED.createdGroups = PERSISTED.createdGroups.filter(g => g.name !== canon);
  } else if (!PERSISTED.deletedGroups.includes(canon)) {
    PERSISTED.deletedGroups.push(canon);
  }

  document.querySelectorAll('#groups-container .group-card').forEach(card => {
    if (canonicalGroupKey(card.dataset.name) === canon) {
      if (card.dataset.createdGroup === '1') card.remove();
      else { card.dataset.deleted = '1'; card.style.display = 'none'; }
    }
  });
  document.querySelectorAll('#home-active-circles .home-circle-row').forEach(row => {
    if (canonicalGroupKey(row.dataset.groupKey) === canon) row.style.display = 'none';
  });
  const aeSelect = document.getElementById('ae-group');
  if (aeSelect) {
    [...aeSelect.options].forEach(o => { if (canonicalGroupKey(o.value) === canon) o.remove(); });
  }

  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  if (!_cloudModeActive) savePersistedState();
  if (wasCreated || _cloudModeActive) {
    window._EQ_enqueueCloud?.('DELETE_GROUP', 'grp_' + canon.toLowerCase(), {
      name: canon,
      cloudId: targetGrp?.cloudId || targetGrp?.id,
    });
  }
  showToast(`Group "${canon}" removed`);
  return true;
}

// ════════════════════════════════════════════
// ADD FRIEND FLOW
// ════════════════════════════════════════════

const AF_PALETTES = [
  ['#20B89A', '#ffffff'], // Teal
  ['#10B981', '#ffffff'], // Emerald
  ['#101C2C', '#ffffff'], // Navy
  ['#6366F1', '#ffffff'], // Indigo
  ['#EC4899', '#ffffff'], // Pink
  ['#F59E0B', '#101C2C'], // Amber
  ['#0EA5E9', '#ffffff'], // Sky
  ['#8B5CF6', '#ffffff'], // Purple
];

let afSelectedColorIdx = 0;
let afEditingFriend = null;

function openAddFriend(editFriendName = null) {
  afEditingFriend = editFriendName || null;
  const titleEl = document.getElementById('af-sheet-title');
  const saveLblEl = document.getElementById('af-save-label');
  const nameInput = document.getElementById('af-name');
  const contactInput = document.getElementById('af-contact');

  if (afEditingFriend) {
    if (titleEl) titleEl.textContent = 'Edit Friend';
    if (saveLblEl) saveLblEl.textContent = 'Save Friend';
    const existing = PERSISTED.addedFriends.find(f => f.name === afEditingFriend)
      || (PERSISTED.editedFriends && PERSISTED.editedFriends[afEditingFriend]);
    if (nameInput) nameInput.value = existing?.name || afEditingFriend;
    const card = [...document.querySelectorAll('#friends-list .friend-card')].find(c => c.dataset.name === afEditingFriend);
    const cardSub = card?.querySelector('p')?.textContent || '';
    if (contactInput) contactInput.value = existing?.contact ?? cardSub;
    const pair = AVATAR_COLORS[afEditingFriend];
    const foundIdx = pair ? AF_PALETTES.findIndex(p => p[0].toLowerCase() === pair[0].toLowerCase()) : 0;
    afSelectedColorIdx = foundIdx >= 0 ? foundIdx : 0;
  } else {
    if (titleEl) titleEl.textContent = 'Add Friend';
    if (saveLblEl) saveLblEl.textContent = 'Add Friend';
    if (nameInput) nameInput.value = '';
    if (contactInput) contactInput.value = '';
    afSelectedColorIdx = 0;
  }

  const valMsg = document.getElementById('af-validation-msg');
  if (valMsg) {
    valMsg.classList.remove('flex');
    valMsg.classList.add('hidden');
  }

  afRenderColorOptions();
  afUpdatePreview();

  document.body.style.overflow = 'hidden';
  document.getElementById('af-backdrop').classList.add('open');
  document.getElementById('af-sheet').classList.add('open');

  setTimeout(() => {
    if (nameInput) nameInput.focus();
  }, 250);
}

function closeAddFriend() {
  afEditingFriend = null;
  document.getElementById('af-backdrop').classList.remove('open');
  document.getElementById('af-sheet').classList.remove('open');
  document.body.style.overflow = '';
}

function afRenderColorOptions() {
  const container = document.getElementById('af-color-options');
  if (!container) return;
  container.innerHTML = '';

  AF_PALETTES.forEach((pair, idx) => {
    const isSelected = idx === afSelectedColorIdx;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 ${
      isSelected ? 'ring-2 ring-navy ring-offset-2 scale-105' : 'opacity-80 hover:opacity-100'
    }`;
    btn.style.backgroundColor = pair[0];
    btn.style.color = pair[1];
    btn.innerHTML = isSelected ? '<span class="material-symbols-outlined text-[16px]">check</span>' : '';
    btn.onclick = () => afSetColor(idx);
    container.appendChild(btn);
  });
}

function afSetColor(idx) {
  afSelectedColorIdx = idx;
  afRenderColorOptions();
  afUpdatePreview();
}

function afUpdatePreview() {
  const nameInput = document.getElementById('af-name');
  const rawName = nameInput?.value.trim() || '';
  const contactInput = document.getElementById('af-contact');
  const rawContact = contactInput?.value.trim() || '';

  const previewName = document.getElementById('af-preview-name');
  if (previewName) previewName.textContent = rawName || "Friend's Name";

  const previewContact = document.getElementById('af-preview-contact');
  if (previewContact) previewContact.textContent = rawContact || 'No contact info · Local friend';

  const previewAvatar = document.getElementById('af-preview-avatar');
  if (previewAvatar) {
    const inits = rawName ? initials(rawName) : '?';
    previewAvatar.textContent = inits;
    const pair = AF_PALETTES[afSelectedColorIdx] || AF_PALETTES[0];
    previewAvatar.style.backgroundColor = pair[0];
    previewAvatar.style.color = pair[1];
  }

  // Clear validation if valid now
  const valMsg = document.getElementById('af-validation-msg');
  if (valMsg && rawName) {
    valMsg.classList.remove('flex');
    valMsg.classList.add('hidden');
  }
}

function afSaveFriend() {
  const nameInput = document.getElementById('af-name');
  const name = nameInput.value.trim();
  const contactInput = document.getElementById('af-contact');
  const contact = contactInput.value.trim();

  const valMsg = document.getElementById('af-validation-msg');
  const valText = document.getElementById('af-validation-text');

  if (!name) {
    if (valMsg && valText) {
      valText.textContent = "Please enter your friend's name";
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast("Please enter your friend's name");
    nameInput.focus();
    return;
  }

  const lowerName = name.toLowerCase();
  if (lowerName === 'you' || lowerName === 'kabir mehta') {
    if (valMsg && valText) {
      valText.textContent = 'Cannot add yourself as a new friend';
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast('Cannot add yourself as a new friend');
    nameInput.focus();
    return;
  }

  const oldName = afEditingFriend;
  const existingFriend = Object.keys(FRIEND_BALANCES).find(k => k.toLowerCase() === lowerName);
  if (existingFriend && (!oldName || existingFriend.toLowerCase() !== oldName.toLowerCase())) {
    if (valMsg && valText) {
      valText.textContent = `"${name}" is already in your friends list`;
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast(`"${name}" is already in your friends list`);
    nameInput.focus();
    return;
  }

  const colorPair = AF_PALETTES[afSelectedColorIdx] || AF_PALETTES[0];

  if (oldName) {
    const oldBal = FRIEND_BALANCES[oldName] ?? 0;
    if (oldName !== name) {
      delete FRIEND_BALANCES[oldName];
      delete AVATAR_COLORS[oldName];
      Object.values(GROUP_MEMBERS).forEach(arr => {
        const idx = arr.indexOf(oldName);
        if (idx >= 0) arr[idx] = name;
      });
    }
    FRIEND_BALANCES[name] = oldBal;
    AVATAR_COLORS[name] = [colorPair[0], colorPair[1]];

    const addedIdx = PERSISTED.addedFriends.findIndex(f => f.name === oldName);
    const existingFr = addedIdx >= 0 ? PERSISTED.addedFriends[addedIdx] : null;
    if (addedIdx >= 0) {
      PERSISTED.addedFriends[addedIdx] = { ...PERSISTED.addedFriends[addedIdx], name, contact, colorPair: [...colorPair] };
    } else {
      PERSISTED.editedFriends[oldName] = { origName: oldName, name, contact, colorPair: [...colorPair] };
    }

    const cgFriend = CG_SAMPLE_FRIENDS.find(f => f.name === oldName);
    if (cgFriend) { cgFriend.name = name; if (contact) cgFriend.subtitle = contact; }

    applyFriendMetaToDOM(oldName, name, contact, colorPair);
    syncPayerDropdown();
    syncAllFriendCardsUI();
    syncGlobalBalanceUIs();
    if (!_cloudModeActive) savePersistedState();
    window._EQ_enqueueCloud?.('UPSERT_FRIEND', 'fr_' + name.toLowerCase(), {
      cloudId: existingFr?.cloudId,
      origName: oldName,
      name,
      contact,
      colorPair: [...colorPair],
    });
    closeAddFriend();
    showToast(`Updated "${name}"`);
    window._EQ_refreshOpenViews?.(name);
    return;
  }

  const friendRecord = {
    name,
    contact,
    colorPair: [colorPair[0], colorPair[1]],
    createdAt: new Date().toISOString(),
  };

  AVATAR_COLORS[name] = [colorPair[0], colorPair[1]];
  FRIEND_BALANCES[name] = 0;

  if (!CG_SAMPLE_FRIENDS.some(f => f.name.toLowerCase() === lowerName)) {
    CG_SAMPLE_FRIENDS.unshift({
      name,
      subtitle: contact || 'Added contact · 1-on-1',
    });
  }

  if (GROUP_MEMBERS['No Group'] && !GROUP_MEMBERS['No Group'].includes(name)) {
    GROUP_MEMBERS['No Group'].push(name);
  }

  PERSISTED.addedFriends.push(friendRecord);
  renderAddedFriendDOM(friendRecord);
  syncPayerDropdown();
  syncAllFriendCardsUI();
  syncGlobalBalanceUIs();
  if (!_cloudModeActive) savePersistedState();
  window._EQ_enqueueCloud?.('UPSERT_FRIEND', 'fr_' + name.toLowerCase(), friendRecord);

  closeAddFriend();
  showToast(`"${name}" added to Friends!`);
  setTimeout(() => switchTab('tab-friends'), 400);
}

function applyFriendMetaToDOM(oldName, newName, contact, colorPair) {
  const card = [...document.querySelectorAll('#friends-list .friend-card')].find(c => c.dataset.name === oldName);
  if (card) {
    card.dataset.name = newName;
    const h3 = card.querySelector('h3');
    if (h3) h3.textContent = newName;
    const sub = card.querySelector('p');
    if (sub && contact) sub.textContent = contact;
    const av = card.querySelector('.rounded-full');
    if (av) {
      av.textContent = initials(newName);
      av.style.backgroundColor = colorPair[0];
      av.style.color = colorPair[1];
    }
  }
}

function openEditFriend(friendName) {
  openAddFriend(friendName);
}

function deleteFriend(friendName) {
  delete FRIEND_BALANCES[friendName];
  delete AVATAR_COLORS[friendName];
  if (PERSISTED.editedFriends) delete PERSISTED.editedFriends[friendName];

  const targetFr = PERSISTED.addedFriends.find(f => f.name === friendName);
  const wasAdded = Boolean(targetFr);
  if (wasAdded) {
    PERSISTED.addedFriends = PERSISTED.addedFriends.filter(f => f.name !== friendName);
  } else if (!PERSISTED.deletedFriends.includes(friendName)) {
    PERSISTED.deletedFriends.push(friendName);
  }

  Object.keys(GROUP_MEMBERS).forEach(g => {
    GROUP_MEMBERS[g] = (GROUP_MEMBERS[g] || []).filter(m => m !== friendName);
  });

  document.querySelectorAll('#friends-list .friend-card').forEach(card => {
    if (card.dataset.name === friendName) {
      if (wasAdded) card.remove();
      else { card.dataset.deleted = '1'; card.style.display = 'none'; }
    }
  });

  recalculateGlobalTotals();
  syncPayerDropdown();
  syncAllFriendCardsUI();
  syncGlobalBalanceUIs();
  if (!_cloudModeActive) savePersistedState();
  if (wasAdded || _cloudModeActive) {
    window._EQ_enqueueCloud?.('DELETE_FRIEND', 'fr_' + friendName.toLowerCase(), {
      name: friendName,
      cloudId: targetFr?.cloudId,
    });
  }
  showToast(`Removed ${friendName}`);
  return true;
}

// ════════════════════════════════════════════
// PERSISTENCE, RECONCILIATION & UI SYNC ENGINE
// ════════════════════════════════════════════

function recalculateGlobalTotals() {
  let owedToMe = 0;
  let iOwe = 0;
  Object.values(FRIEND_BALANCES).forEach(bal => {
    const intBal = Number.isInteger(bal) ? bal : Math.round(Number(bal) || 0);
    if (intBal > 0) owedToMe += intBal;
    else if (intBal < 0) iOwe += Math.abs(intBal);
  });
  STATE.owedToMe = owedToMe;
  STATE.iOwe = iOwe;
  STATE.netOwedToMe = owedToMe - iOwe;
}

function canonicalGroupKey(rawName) {
  const s = String(rawName || '').trim();
  if (s === 'Office Lunch Crew Koramangala' || s === 'Office Lunch Crew (Koramangala)') return 'Office Lunch Crew';
  if (s.startsWith('Manali Snow Trek')) return 'Manali Snow Trek';
  if (s.startsWith('Coorg Trekkers')) return 'Coorg Trekkers';
  return s;
}

function findGroupForSettlement(friendName, iOweDirection) {
  const staticMap = {
    'Rohan Sharma': 'Flat 402 Indiranagar',
    'Vikram Malhotra': 'Office Lunch Crew',
    'Aditya Verma': 'Goa Beach Villa',
    'Ananya Rao': 'Coorg Trekkers',
    'Tanvi Kulkarni': 'Flat 402 Indiranagar',
    'Priya Singh': 'Goa Beach Villa',
  };
  for (let i = PERSISTED.expenses.length - 1; i >= 0; i--) {
    const exp = PERSISTED.expenses[i];
    if (!exp.group || exp.group === 'No Group') continue;
    const involved = exp.paidBy === friendName ||
      (Array.isArray(exp.participants) && exp.participants.some(p => p.checked && p.name === friendName));
    if (!involved) continue;
    const gBal = GROUP_BALANCES[exp.group] || 0;
    if ((iOweDirection && gBal < 0) || (!iOweDirection && gBal > 0)) {
      return exp.group;
    }
  }
  const mapped = staticMap[friendName];
  if (mapped) {
    const gBal = GROUP_BALANCES[mapped] || 0;
    if ((iOweDirection && gBal < 0) || (!iOweDirection && gBal > 0)) {
      return mapped;
    }
  }
  return null;
}

function syncPayerDropdown() {
  const aePaidBy = document.getElementById('ae-paidby');
  if (!aePaidBy) return;
  const existing = new Set([...aePaidBy.options].map(o => o.value));
  Object.keys(FRIEND_BALANCES).forEach(name => {
    if (name === 'You' || existing.has(name)) return;
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    aePaidBy.appendChild(opt);
    existing.add(name);
  });
}

function renderAddedFriendDOM(friendObj) {
  const name = friendObj.name;
  const contact = friendObj.contact || '';
  const colorPair = Array.isArray(friendObj.colorPair) && friendObj.colorPair.length === 2
    ? friendObj.colorPair : (AVATAR_COLORS[name] || AF_PALETTES[0]);
  const inits = initials(name);

  const friendsList = document.getElementById('friends-list');
  if (friendsList) {
    const exists = [...friendsList.querySelectorAll('.friend-card:not([data-deleted="1"])')].some(c => c.dataset.name === name);
    if (!exists) {
      const card = document.createElement('div');
      card.className = 'friend-card rounded-2xl bg-card p-4 shadow-card-sm';
      card.setAttribute('data-category', 'settled');
      card.setAttribute('data-name', name);
      card.setAttribute('data-added-friend', '1');
      card.innerHTML = `
        <div class="flex items-start justify-between gap-3 mb-2.5">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-12 h-12 rounded-full text-sm font-bold flex items-center justify-center shrink-0 shadow-sm" style="background-color: ${escHtml(colorPair[0])}; color: ${escHtml(colorPair[1])};">${escHtml(inits)}</div>
            <div class="flex flex-col min-w-0">
              <h3 class="text-sm font-bold text-on-surface truncate">${escHtml(name)}</h3>
              <p class="text-[11px] text-muted truncate">${escHtml(contact || 'Added locally · 1-on-1')}</p>
            </div>
          </div>
          <div class="flex flex-col items-end shrink-0">
            <span class="text-[10px] font-bold uppercase tracking-wider text-muted">Settled</span>
            <span class="text-sm font-extrabold text-muted num">₹0.00</span>
          </div>
        </div>
        <div class="flex items-center justify-between bg-surface-low/40 rounded-xl px-3 py-2">
          <div class="flex items-center gap-1.5 min-w-0 text-muted">
            <span class="material-symbols-outlined text-[15px]">check_circle</span>
            <span class="text-[11px] truncate">No outstanding expenses</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button class="w-7 h-7 rounded-full bg-surface-low text-on-surface flex items-center justify-center active:scale-95" data-friend="${escHtml(name)}" onclick="openSettleUp(this.dataset.friend)" title="Settle Up">
              <span class="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>
          </div>
        </div>`;
      friendsList.prepend(card);
    }
  }
}

function renderCreatedGroupDOM(groupObj) {
  const groupName = groupObj.name;
  const desc = groupObj.desc || '';
  const members = Array.isArray(groupObj.members) ? groupObj.members : (GROUP_MEMBERS[groupName] || ['You']);
  const typeInfo = CG_TYPES[groupObj.typeKey] || CG_TYPES.trip;

  // 1. Add to Add Expense group select dropdown
  const aeSelect = document.getElementById('ae-group');
  if (aeSelect) {
    const hasOpt = [...aeSelect.options].some(o => o.value === groupName);
    if (!hasOpt) {
      const opt = document.createElement('option');
      opt.value = groupName;
      opt.textContent = groupName;
      aeSelect.insertBefore(opt, aeSelect.firstChild);
    }
  }

  // 2. Inject into Groups tab (#groups-container)
  const groupsContainer = document.getElementById('groups-container');
  if (groupsContainer) {
    const exists = [...groupsContainer.querySelectorAll('.group-card:not([data-deleted="1"])')].some(c => c.dataset.name === groupName);
    if (!exists) {
      const card = document.createElement('div');
      card.className = 'group-card rounded-2xl bg-card p-4 shadow-card-sm tappable transition-transform flex flex-col gap-3';
      card.setAttribute('data-status', 'settled');
      card.setAttribute('data-name', groupName);
      card.setAttribute('data-created-group', '1');
      card.innerHTML = `
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0">
            <div class="w-11 h-11 rounded-2xl ${typeInfo.iconBg} flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[22px]">${typeInfo.icon}</span>
            </div>
            <div class="min-w-0">
              <h2 class="text-sm font-bold text-on-surface truncate">${escHtml(groupName)}</h2>
              <div class="flex items-center gap-1.5 text-muted text-xs mt-0.5">
                <span class="flex items-center gap-0.5"><span class="material-symbols-outlined text-[13px]">group</span>${members.length}</span>
                <span>·</span><span>Saved circle</span>
              </div>
            </div>
          </div>
          <div class="shrink-0 text-right">
            <span class="text-sm font-bold text-muted num block">₹0.00</span>
            <span class="mt-0.5 px-2 py-0.5 rounded-full bg-surface-low text-muted text-[10px] font-bold inline-block">All settled</span>
          </div>
        </div>
        <div class="flex items-center justify-between bg-surface-low/60 rounded-xl px-3 py-2 text-muted text-xs">
          <div class="flex items-center gap-1.5 min-w-0 pr-2">
            <span class="material-symbols-outlined text-[13px] text-teal shrink-0">check_circle</span>
            <span class="truncate">${escHtml(desc || 'Ready for shared expenses')}</span>
          </div>
          <button class="flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal/10 text-teal text-[11px] font-bold active:scale-95 shrink-0" data-group="${escHtml(groupName)}" onclick="openAddExpense(this.dataset.group)">
            <span class="material-symbols-outlined text-[12px]">add</span>
            Add
          </button>
        </div>`;
      groupsContainer.prepend(card);
    }
  }

  // 3. Inject into Home tab Active Circles
  const activeCirclesSec = document.getElementById('home-active-circles');
  if (activeCirclesSec) {
    const exists = [...activeCirclesSec.querySelectorAll('.home-circle-row:not([data-hidden="1"])')].some(r => r.dataset.groupKey === groupName);
    if (!exists) {
      const homeItem = document.createElement('div');
      homeItem.setAttribute('data-group-key', groupName);
      homeItem.setAttribute('data-created-circle', '1');
      homeItem.className = 'home-circle-row flex items-center justify-between p-3.5 bg-card rounded-2xl border border-black/[0.04] shadow-card-sm tappable transition-transform';
      homeItem.innerHTML = `
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-full ${typeInfo.iconBg} flex items-center justify-center shrink-0">
            <span class="material-symbols-outlined text-[18px]">${typeInfo.icon}</span>
          </div>
          <div class="flex flex-col min-w-0 pr-2">
            <span class="text-xs font-bold text-navy truncate">${escHtml(groupName)}</span>
            <span class="text-[11px] text-muted truncate">${members.length} members · Saved circle</span>
          </div>
        </div>
        <div class="flex flex-col items-end shrink-0">
          <span class="text-xs font-bold text-muted num">₹0.00</span>
          <span class="text-[10px] font-semibold text-muted">settled</span>
        </div>`;
      const headingRow = activeCirclesSec.querySelector('.flex.items-center.justify-between');
      if (headingRow && headingRow.nextSibling) {
        activeCirclesSec.insertBefore(homeItem, headingRow.nextSibling);
      } else {
        activeCirclesSec.appendChild(homeItem);
      }
    }
  }
}

function getOrCreateActivityDateGroup(dateStr) {
  const feed = document.getElementById('activity-feed');
  if (!feed) return null;

  const dateObj = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
  const now = new Date();
  const isToday = dateObj.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = dateObj.toDateString() === yesterday.toDateString();

  const dateLabel = dateObj.toLocaleDateString('en-IN', {day:'numeric', month:'short'});
  const groupKey = isToday ? 'today' : ('saved-' + (dateStr || 'today'));
  const titleTxt = isToday ? `Today · ${dateLabel}` : isYesterday ? `Yesterday · ${dateLabel}` : dateLabel;

  let groupEl = feed.querySelector(`[data-date-group="${groupKey}"]`);
  if (!groupEl) {
    groupEl = document.createElement('div');
    groupEl.className = 'activity-group flex flex-col gap-2.5';
    groupEl.setAttribute('data-date-group', groupKey);
    groupEl.setAttribute('data-date-key', dateStr || new Date().toISOString().slice(0, 10));
    groupEl.innerHTML = `
      <div class="flex items-center justify-between px-1">
        <h2 class="text-[11px] font-bold uppercase tracking-wider text-muted">${escHtml(titleTxt)}</h2>
        <span class="text-[11px] text-muted font-medium tx-group-count">0 transactions</span>
      </div>`;
    feed.prepend(groupEl);
  }
  return groupEl;
}

function incrementActivityDateGroupCount(groupEl) {
  if (!groupEl) return;
  const countEl = groupEl.querySelector('.tx-group-count');
  if (countEl) {
    const cur = parseInt(countEl.textContent, 10) || 0;
    const next = cur + 1;
    countEl.textContent = `${next} transaction${next !== 1 ? 's' : ''}`;
  }
}

function renderExpenseDOM(exp) {
  const curCode = exp.currency || 'INR';
  const paidByYou = exp.paidBy === 'You';
  const catIcon = {
    '🍽️ Dining':'restaurant','🚗 Travel':'airport_shuttle',
    '⚡ Utilities':'bolt','🛒 Groceries':'shopping_basket',
    '🏕️ Activities':'forest','📦 Misc':'category',
  };
  const icon = catIcon[exp.category] || 'receipt';
  const isPositive = paidByYou;
  const displayAmt = isPositive ? '+' + fmtPaise(exp.othersOwedPaise || 0, curCode) : '-' + fmtPaise(exp.mySharePaise || 0, curCode);
  const amtColor = isPositive ? 'text-positive' : 'text-alert';
  const badgeTxt = isPositive ? 'You lent' : 'You owe';
  const badgeColor = isPositive ? 'bg-positive/10 text-positive' : 'bg-alert/10 text-alert';
  const curPill = curCode !== 'INR' ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-navy/10 text-navy text-[9px] font-bold">${escHtml(curCode)}</span>` : '';
  const checkedCount = (exp.participants || []).filter(p => p.checked).length;
  const splitLabel = exp.splitMode === 'unequally' ? 'Unequal' : exp.splitMode === 'shares' ? 'By shares' : 'Equal';
  const participantDesc = `${paidByYou ? 'Paid by you' : 'Paid by ' + exp.paidBy} · ${exp.group} (${splitLabel} · ${checkedCount})`;
  const iconBg = isPositive ? 'bg-navy text-white' : 'bg-surface-low text-on-surface';

  const dateGroup = getOrCreateActivityDateGroup(exp.date);
  if (dateGroup && !dateGroup.querySelector(`[data-tx-id="${exp.id}"]`)) {
    incrementActivityDateGroupCount(dateGroup);
    const article = document.createElement('article');
    article.className = 'activity-item p-3.5 rounded-2xl bg-card shadow-card-sm flex items-center justify-between gap-3 tappable transition-transform cursor-pointer';
    article.setAttribute('data-type', 'expense');
    article.setAttribute('data-tx-id', exp.id);
    article.setAttribute('data-date', exp.date || '');
    article.setAttribute('data-amount-paise', String(exp.totalPaise || 0));
    article.setAttribute('data-currency', curCode);
    article.setAttribute('data-created-at', exp.createdAt || exp.date || '');
    article.innerHTML = `
      <div class="flex items-center gap-3 min-w-0 flex-1">
        <div class="w-11 h-11 rounded-xl ${iconBg} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[22px]">${icon}</span>
        </div>
        <div class="flex flex-col min-w-0 flex-1">
          <span class="text-sm font-bold text-navy truncate">${escHtml(exp.name)}${curPill}</span>
          <p class="text-xs text-muted truncate">${escHtml(participantDesc)}</p>
          <div class="flex items-center gap-2 mt-0.5 text-muted text-[11px]">
            <span class="material-symbols-outlined text-[13px]">schedule</span><span>${escHtml(exp.timeLabel || '')} · ${escHtml(exp.date || '')}</span>
          </div>
        </div>
      </div>
      <div class="text-right shrink-0 ml-2 flex flex-col items-end">
        <span class="text-base font-extrabold ${amtColor} tracking-tight num">${displayAmt}</span>
        <span class="mt-0.5 px-2 py-0.5 rounded-full ${badgeColor} text-[10px] font-semibold">${badgeTxt}</span>
      </div>`;
    article.addEventListener('click', () => {
      if (typeof window.openExpenseDetail === 'function') window.openExpenseDetail(exp.id);
    });
    const heading = dateGroup.firstElementChild;
    if (heading && heading.nextSibling) {
      dateGroup.insertBefore(article, heading.nextSibling);
    } else {
      dateGroup.appendChild(article);
    }
  }

  const recentSection = document.getElementById('home-recent-activity');
  if (recentSection && !recentSection.querySelector(`[data-home-tx-id="${exp.id}"]`)) {
    const newItem = document.createElement('div');
    newItem.setAttribute('data-home-tx-id', exp.id);
    newItem.className = 'home-recent-row flex items-center justify-between p-3.5 bg-card rounded-2xl border border-black/[0.04] shadow-card-sm tappable transition-transform cursor-pointer';
    const iconBgHome = isPositive ? 'bg-navy/10 text-navy' : 'bg-alert/10 text-alert';
    newItem.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-full ${iconBgHome} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[18px]">${icon}</span>
        </div>
        <div class="flex flex-col min-w-0 pr-2">
          <span class="text-xs font-bold text-navy truncate">${escHtml(exp.name)}${curPill}</span>
          <span class="text-[11px] text-muted truncate">${escHtml(participantDesc)}</span>
          <span class="text-[10px] text-muted/70">${escHtml(exp.date || 'Today')} · ${escHtml(exp.timeLabel || '')}</span>
        </div>
      </div>
      <div class="flex flex-col items-end shrink-0">
        <span class="text-xs font-bold ${amtColor} num">${displayAmt}</span>
        <span class="text-[10px] font-semibold ${amtColor}">${badgeTxt}</span>
      </div>`;
    newItem.addEventListener('click', () => {
      if (typeof window.openExpenseDetail === 'function') window.openExpenseDetail(exp.id);
    });
    const heading = recentSection.querySelector('.flex.items-center.justify-between');
    if (heading && heading.nextSibling) {
      recentSection.insertBefore(newItem, heading.nextSibling);
    } else {
      recentSection.appendChild(newItem);
    }
  }
}

function renderSettlementDOM(stl) {
  const curCode = stl.currency || 'INR';
  const iOweDirection = stl.direction === 'i_paid';
  const dirLine = iOweDirection
    ? `You paid ${stl.friend} · ${stl.methodLabel}`
    : `${stl.friend} paid you · ${stl.methodLabel}`;
  const amtColor = iOweDirection ? 'text-alert' : 'text-positive';
  const badgeTxt = iOweDirection ? 'You paid' : 'Received';
  const badgeColor = iOweDirection ? 'bg-alert/10 text-alert' : 'bg-positive/10 text-positive';
  const displayAmt = iOweDirection ? '-' + fmtPaise(stl.amountPaise, curCode) : '+' + fmtPaise(stl.amountPaise, curCode);

  const dateGroup = getOrCreateActivityDateGroup(stl.date);
  if (dateGroup && !dateGroup.querySelector(`[data-tx-id="${stl.id}"]`)) {
    incrementActivityDateGroupCount(dateGroup);
    const article = document.createElement('article');
    article.className = 'activity-item p-3.5 rounded-2xl bg-card shadow-card-sm flex items-center justify-between gap-3 tappable transition-transform cursor-pointer';
    article.setAttribute('data-type', 'settlement');
    article.setAttribute('data-tx-id', stl.id);
    article.setAttribute('data-date', stl.date || '');
    article.setAttribute('data-amount-paise', String(stl.amountPaise || 0));
    article.setAttribute('data-currency', curCode);
    article.setAttribute('data-created-at', stl.createdAt || stl.date || '');
    article.innerHTML = `
      <div class="flex items-center gap-3 min-w-0 flex-1">
        <div class="w-11 h-11 rounded-xl bg-teal/15 text-teal flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[22px]">handshake</span>
        </div>
        <div class="flex flex-col min-w-0 flex-1">
          <span class="text-sm font-bold text-navy truncate">Settlement · ${escHtml(stl.friend)}</span>
          <p class="text-xs text-muted truncate">${escHtml(dirLine)}${stl.note ? ' · ' + escHtml(stl.note) : ''}</p>
          <div class="flex items-center gap-2 mt-0.5 text-muted text-[11px]">
            <span class="material-symbols-outlined text-[13px]">schedule</span><span>${escHtml(stl.timeLabel || '')} · ${escHtml(stl.date || '')}</span>
          </div>
        </div>
      </div>
      <div class="text-right shrink-0 ml-2 flex flex-col items-end">
        <span class="text-base font-extrabold ${amtColor} tracking-tight num">${displayAmt}</span>
        <span class="mt-0.5 px-2 py-0.5 rounded-full ${badgeColor} text-[10px] font-semibold">${badgeTxt}</span>
      </div>`;
    article.addEventListener('click', () => {
      if (typeof window.openExpenseDetail === 'function') window.openExpenseDetail(stl.id);
    });
    const heading = dateGroup.firstElementChild;
    if (heading && heading.nextSibling) {
      dateGroup.insertBefore(article, heading.nextSibling);
    } else {
      dateGroup.appendChild(article);
    }
  }

  const recentSection = document.getElementById('home-recent-activity');
  if (recentSection && !recentSection.querySelector(`[data-home-tx-id="${stl.id}"]`)) {
    const icoColor = iOweDirection ? 'bg-alert/10 text-alert' : 'bg-positive/10 text-positive';
    const newItem = document.createElement('div');
    newItem.setAttribute('data-home-tx-id', stl.id);
    newItem.className = 'home-recent-row flex items-center justify-between p-3.5 bg-card rounded-2xl border border-black/[0.04] shadow-card-sm tappable transition-transform cursor-pointer';
    newItem.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-full ${icoColor} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[18px]">handshake</span>
        </div>
        <div class="flex flex-col min-w-0 pr-2">
          <span class="text-xs font-bold text-navy truncate">Settlement · ${escHtml(stl.friend)}</span>
          <span class="text-[11px] text-muted truncate">${escHtml(stl.methodLabel)}</span>
          <span class="text-[10px] text-muted/70">${escHtml(stl.date || 'Today')} · ${escHtml(stl.timeLabel || '')}</span>
        </div>
      </div>
      <div class="flex flex-col items-end shrink-0">
        <span class="text-xs font-bold ${amtColor} num">${displayAmt}</span>
        <span class="text-[10px] font-semibold ${amtColor}">${badgeTxt}</span>
      </div>`;
    newItem.addEventListener('click', () => {
      if (typeof window.openExpenseDetail === 'function') window.openExpenseDetail(stl.id);
    });
    const heading = recentSection.querySelector('.flex.items-center.justify-between');
    if (heading && heading.nextSibling) {
      recentSection.insertBefore(newItem, heading.nextSibling);
    } else {
      recentSection.appendChild(newItem);
    }
  }
}

function syncAllFriendCardsUI() {
  let owesCount = 0;
  let oweCount = 0;
  let settledCount = 0;

  document.querySelectorAll('#friends-list .friend-card').forEach(card => {
    if (card.dataset.deleted === '1') return;
    const name = card.dataset.name;
    if (!name) return;
    const bal = FRIEND_BALANCES[name] ?? 0;
    const absBal = Math.abs(bal);
    const cat = bal > 0 ? 'owes-you' : bal < 0 ? 'you-owe' : 'settled';
    card.dataset.category = cat;

    if (bal > 0) owesCount++;
    else if (bal < 0) oweCount++;
    else settledCount++;

    const figEl = card.querySelector('.text-sm.font-extrabold.num, .text-sm.font-bold.num');
    const lblEl = card.querySelector('.text-\\[10px\\].font-bold.uppercase');
    if (figEl) {
      if (bal > 0) {
        figEl.className = 'text-sm font-extrabold text-positive num';
        figEl.textContent = '+' + fmtPaise(absBal);
      } else if (bal < 0) {
        figEl.className = 'text-sm font-extrabold text-alert num';
        figEl.textContent = '-' + fmtPaise(absBal);
      } else {
        figEl.className = 'text-sm font-extrabold text-muted num';
        figEl.textContent = '₹0.00';
      }
    }
    if (lblEl) {
      if (bal > 0) {
        lblEl.className = 'text-[10px] font-bold uppercase tracking-wider text-positive';
        lblEl.textContent = 'Owes you';
      } else if (bal < 0) {
        lblEl.className = 'text-[10px] font-bold uppercase tracking-wider text-alert';
        lblEl.textContent = 'You owe';
      } else {
        lblEl.className = 'text-[10px] font-bold uppercase tracking-wider text-muted';
        lblEl.textContent = 'Settled';
      }
    }

    // Ensure action area reflects current status (Settle Up / Remind / Chevron)
    const footerRow = card.lastElementChild;
    if (footerRow) {
      let btnWrap = footerRow.querySelector('.flex.items-center.gap-2.shrink-0');
      if (!btnWrap) {
        const singleBtn = footerRow.querySelector('button');
        if (singleBtn) {
          btnWrap = document.createElement('div');
          btnWrap.className = 'flex items-center gap-2 shrink-0';
          singleBtn.replaceWith(btnWrap);
        }
      }
      if (btnWrap) {
        const firstName = name.split(' ')[0];
        if (bal < 0) {
          btnWrap.innerHTML = `
            <button class="px-3.5 py-1 rounded-full bg-navy text-white text-[11px] font-bold active:scale-95 flex items-center gap-1 shadow-sm" data-friend="${escHtml(name)}" onclick="openSettleUp(this.dataset.friend)">
              <span class="material-symbols-outlined text-[13px]">account_balance_wallet</span>Settle Up
            </button>
            <button class="w-7 h-7 rounded-full bg-surface-low text-on-surface flex items-center justify-center active:scale-95" data-friend="${escHtml(name)}" onclick="openSettleUp(this.dataset.friend)" title="Settle Up">
              <span class="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>`;
        } else if (bal > 0) {
          btnWrap.innerHTML = `
            <button class="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-bold active:scale-95 flex items-center gap-1" data-friend="${escHtml(name)}" onclick="event.stopPropagation(); sendFriendNudge(this.dataset.friend)">
              <span class="material-symbols-outlined text-[13px]">notifications_active</span>Remind
            </button>
            <button class="w-7 h-7 rounded-full bg-surface-low text-on-surface flex items-center justify-center active:scale-95" data-friend="${escHtml(name)}" onclick="event.stopPropagation(); openFriendDetail(this.dataset.friend)" title="View Details">
              <span class="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>`;
        } else {
          btnWrap.innerHTML = `
            <button class="w-7 h-7 rounded-full bg-surface-low text-on-surface flex items-center justify-center active:scale-95" data-friend="${escHtml(name)}" onclick="event.stopPropagation(); openFriendDetail(this.dataset.friend)" title="View Details">
              <span class="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>`;
        }
      }
    }
  });

  const totalFriends = document.querySelectorAll('#friends-list .friend-card:not([data-deleted="1"])').length;
  const countBadge = document.getElementById('friends-count-badge');
  if (countBadge) countBadge.textContent = `${totalFriends} Friends`;

  const chipAll = document.getElementById('friend-filter-all-count');
  if (chipAll) chipAll.textContent = totalFriends;
  const chipOwes = document.getElementById('friend-filter-owes-count');
  if (chipOwes) chipOwes.textContent = owesCount;
  const chipOwe = document.getElementById('friend-filter-owe-count');
  if (chipOwe) chipOwe.textContent = oweCount;
  const chipSettled = document.getElementById('friend-filter-settled-count');
  if (chipSettled) chipSettled.textContent = settledCount;

  const owedSub = document.getElementById('friends-sum-owed-sub');
  if (owedSub) owedSub.textContent = `From ${owesCount} friend${owesCount !== 1 ? 's' : ''}`;
  const oweSub = document.getElementById('friends-sum-owe-sub');
  if (oweSub) oweSub.textContent = `To ${oweCount} friend${oweCount !== 1 ? 's' : ''}`;

  const actOwedSub = document.getElementById('act-sum-owed-sub');
  if (actOwedSub) actOwedSub.textContent = `From ${owesCount} member${owesCount !== 1 ? 's' : ''}`;
  const actOweSub = document.getElementById('act-sum-owe-sub');
  if (actOweSub) actOweSub.textContent = `To ${oweCount} member${oweCount !== 1 ? 's' : ''}`;

  filterFriends();
}

function syncAllGroupCardsUI() {
  let owedGroups = 0;
  let oweGroups = 0;
  let settledGroups = 0;

  document.querySelectorAll('#groups-container .group-card').forEach(gCard => {
    if (gCard.dataset.deleted === '1') return;
    const key = canonicalGroupKey(gCard.dataset.name);
    const bal = GROUP_BALANCES[key] ?? 0;
    const absBal = Math.abs(bal);
    const status = bal > 0 ? 'owed' : bal < 0 ? 'owe' : 'settled';
    gCard.dataset.status = status;

    if (bal > 0) owedGroups++;
    else if (bal < 0) oweGroups++;
    else settledGroups++;

    const figEl = gCard.querySelector('.shrink-0.text-right .text-sm.font-bold.num');
    const badgeEl = gCard.querySelector('.shrink-0.text-right span:last-child');
    if (figEl) {
      if (bal > 0) {
        figEl.className = 'text-sm font-bold text-positive num block';
        figEl.textContent = '+' + fmtPaise(absBal);
      } else if (bal < 0) {
        figEl.className = 'text-sm font-bold text-alert num block';
        figEl.textContent = '-' + fmtPaise(absBal);
      } else {
        figEl.className = 'text-sm font-bold text-muted num block';
        figEl.textContent = '₹0.00';
      }
    }
    if (badgeEl) {
      if (bal > 0) {
        badgeEl.className = 'mt-0.5 px-2 py-0.5 rounded-full bg-positive/10 text-positive text-[10px] font-bold inline-block';
        badgeEl.textContent = 'Net Balance';
      } else if (bal < 0) {
        badgeEl.className = 'mt-0.5 px-2 py-0.5 rounded-full bg-alert/10 text-alert text-[10px] font-bold inline-block';
        badgeEl.textContent = 'You owe';
      } else {
        badgeEl.className = 'mt-0.5 px-2 py-0.5 rounded-full bg-surface-low text-muted text-[10px] font-bold inline-block';
        badgeEl.textContent = 'All settled';
      }
    }

    if (GROUP_LAST_NOTES[key]) {
      const noteEl = gCard.querySelector('.bg-surface-low\\/60 .truncate');
      if (noteEl) {
        noteEl.innerHTML = `Last: <strong class="text-on-surface font-medium">${escHtml(GROUP_LAST_NOTES[key])}</strong>`;
      }
    }

    const settleBtn = gCard.querySelector('button[onclick*="openSettleUp"]');
    if (bal === 0 && settleBtn) {
      settleBtn.parentElement.innerHTML = `
        <div class="flex items-center gap-1.5 min-w-0 pr-2">
          <span class="material-symbols-outlined text-[13px] text-teal shrink-0">check_circle</span>
          <span class="truncate">Settled up</span>
        </div>
        <span class="material-symbols-outlined text-muted text-[16px] shrink-0">chevron_right</span>`;
    }
  });

  // Home Active Circles
  document.querySelectorAll('#home-active-circles .home-circle-row').forEach(hItem => {
    const key = canonicalGroupKey(hItem.dataset.groupKey);
    const bal = GROUP_BALANCES[key] ?? 0;
    const absBal = Math.abs(bal);
    const figEl = hItem.querySelector('.text-xs.font-bold.num');
    const lblEl = hItem.querySelector('span.text-\\[10px\\].font-semibold');
    if (figEl && lblEl) {
      if (bal > 0) {
        figEl.className = 'text-xs font-bold text-positive num';
        figEl.textContent = '+' + fmtPaise(absBal);
        lblEl.className = 'text-[10px] font-semibold text-positive';
        lblEl.textContent = 'you are owed';
      } else if (bal < 0) {
        figEl.className = 'text-xs font-bold text-alert num';
        figEl.textContent = '-' + fmtPaise(absBal);
        lblEl.className = 'text-[10px] font-semibold text-alert';
        lblEl.textContent = 'you owe';
      } else {
        figEl.className = 'text-xs font-bold text-muted num';
        figEl.textContent = '₹0.00';
        lblEl.className = 'text-[10px] font-semibold text-muted';
        lblEl.textContent = 'settled';
      }
    }
  });

  const totalCards = document.querySelectorAll('#groups-container .group-card:not([data-deleted="1"])').length;
  const grpBadge = document.getElementById('groups-count-badge');
  if (grpBadge) grpBadge.textContent = `${totalCards} Groups`;

  const chipAll = document.getElementById('grp-filter-all');
  if (chipAll) chipAll.textContent = `All (${totalCards})`;
  const chipOwed = document.getElementById('grp-filter-owed');
  if (chipOwed) chipOwed.textContent = `Owed to you (${owedGroups})`;
  const chipOwe = document.getElementById('grp-filter-owe');
  if (chipOwe) chipOwe.textContent = `You owe (${oweGroups})`;
  const chipSettled = document.getElementById('grp-filter-settled');
  if (chipSettled) chipSettled.textContent = `Settled (${settledGroups})`;

  filterGroups();
}

function syncGlobalBalanceUIs() {
  const absNet = Math.abs(STATE.netOwedToMe);
  const netSign = STATE.netOwedToMe > 0 ? '+' : STATE.netOwedToMe < 0 ? '-' : '';
  const netRupees = Math.floor(absNet / 100).toLocaleString('en-IN');
  const netPaise = String(absNet % 100).padStart(2, '0');
  const formattedNet = (STATE.netOwedToMe < 0 ? '-' : STATE.netOwedToMe > 0 ? '+' : '') + fmtPaise(absNet);

  // Home hero card
  const heroNet = document.getElementById('home-hero-net');
  if (heroNet) {
    heroNet.innerHTML = `<span class="text-[34px] font-extrabold text-navy leading-none num">${netSign}₹${netRupees}</span><span class="text-2xl font-bold text-navy/60 num">.${netPaise}</span>`;
  }
  const heroBadge = document.getElementById('home-hero-badge');
  if (heroBadge) {
    if (STATE.netOwedToMe > 0) {
      heroBadge.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal/10 text-teal text-xs font-bold font-inter';
      heroBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-teal"></span>Overall, you are owed';
    } else if (STATE.netOwedToMe < 0) {
      heroBadge.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-alert/10 text-alert text-xs font-bold font-inter';
      heroBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-alert"></span>Overall, you owe';
    } else {
      heroBadge.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-low text-muted text-xs font-bold font-inter';
      heroBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-muted"></span>All settled up';
    }
  }
  const homeOwe = document.getElementById('home-you-owe');
  if (homeOwe) homeOwe.textContent = fmtPaise(STATE.iOwe);
  const homeOwedTo = document.getElementById('home-owed-to-you');
  if (homeOwedTo) homeOwedTo.textContent = fmtPaise(STATE.owedToMe);

  const heroSub = document.getElementById('home-hero-sub');
  if (heroSub) {
    const activeCircles = Object.values(GROUP_BALANCES).filter(b => b !== 0).length;
    const pendingFriends = Object.values(FRIEND_BALANCES).filter(b => b < 0).length;
    heroSub.textContent = `Active across ${activeCircles} circle${activeCircles !== 1 ? 's' : ''} · ${pendingFriends} pending settlement${pendingFriends !== 1 ? 's' : ''}`;
  }

  // Friends summary card
  const absOwed = Math.abs(STATE.owedToMe);
  const owedRupees = Math.floor(absOwed / 100).toLocaleString('en-IN');
  const owedPaise = String(absOwed % 100).padStart(2, '0');
  const friendsOwedEl = document.getElementById('friends-sum-owed');
  if (friendsOwedEl) {
    friendsOwedEl.innerHTML = `${STATE.owedToMe > 0 ? '+' : ''}₹${owedRupees}<span class="text-sm text-positive/70">.${owedPaise}</span>`;
  }
  const absIOwe = Math.abs(STATE.iOwe);
  const oweRupees = Math.floor(absIOwe / 100).toLocaleString('en-IN');
  const owePaise = String(absIOwe % 100).padStart(2, '0');
  const friendsOweEl = document.getElementById('friends-sum-owe');
  if (friendsOweEl) {
    friendsOweEl.innerHTML = `₹${oweRupees}<span class="text-sm text-alert/70">.${owePaise}</span>`;
  }
  const friendsNetEl = document.getElementById('friends-sum-net');
  if (friendsNetEl) friendsNetEl.textContent = formattedNet;

  // Groups Net Position Banner
  const grpNetEl = document.getElementById('groups-net-amount');
  if (grpNetEl) grpNetEl.textContent = formattedNet;
  const grpOwedEl = document.getElementById('groups-owed-to-you');
  if (grpOwedEl) grpOwedEl.textContent = `${fmtPaise(STATE.owedToMe).replace(/\.00$/, '')} owed to you`;
  const grpYouOweEl = document.getElementById('groups-you-owe');
  if (grpYouOweEl) grpYouOweEl.textContent = `${fmtPaise(STATE.iOwe).replace(/\.00$/, '')} you owe`;

  const totalPool = STATE.owedToMe + STATE.iOwe;
  const tealPct = totalPool > 0 ? Math.round((STATE.owedToMe / totalPool) * 100) : 50;
  const alertPct = 100 - tealPct;
  const barTeal = document.getElementById('groups-bar-teal');
  const barAlert = document.getElementById('groups-bar-alert');
  if (barTeal) barTeal.style.width = `${tealPct}%`;
  if (barAlert) barAlert.style.width = `${alertPct}%`;

  // Activity summary card & filter counts (INR totals stay strict INR; multi-currency tracked separately)
  const deletedSampleSet = new Set(PERSISTED.deletedSampleTx || []);
  const deletedSampleExpSpend = SAMPLE_TRANSACTIONS
    .filter(t => t.kind === 'expense' && deletedSampleSet.has(t.id) && (t.currency || 'INR') === 'INR')
    .reduce((s, t) => s + (t.totalPaise || 0), 0);
  const deletedSampleExpCount = SAMPLE_TRANSACTIONS.filter(t => t.kind === 'expense' && deletedSampleSet.has(t.id)).length;
  const deletedSampleStlCount = SAMPLE_TRANSACTIONS.filter(t => t.kind === 'settlement' && deletedSampleSet.has(t.id)).length;

  const extraInrSpendPaise = PERSISTED.expenses
    .filter(e => (e.currency || 'INR') === 'INR')
    .reduce((s, e) => s + (e.totalPaise || 0), 0);
  const baseExpCount = _cloudModeActive ? 0 : Math.max(0, BASE_ACTIVITY_EXPENSES_COUNT - deletedSampleExpCount);
  const baseStlCount = _cloudModeActive ? 0 : Math.max(0, BASE_ACTIVITY_SETTLEMENTS_COUNT - deletedSampleStlCount);
  const baseSpend = _cloudModeActive ? 0 : Math.max(0, BASE_ACTIVITY_SPEND_PAISE - deletedSampleExpSpend);
  const expCount = baseExpCount + PERSISTED.expenses.length;
  const stlCount = baseStlCount + PERSISTED.settlements.length;
  const allCount = expCount + stlCount;

  const actSpend = document.getElementById('act-sum-spend');
  if (actSpend) actSpend.textContent = fmtPaise(baseSpend + extraInrSpendPaise);
  const actNet = document.getElementById('act-sum-net');
  if (actNet) actNet.textContent = formattedNet;
  const actOwed = document.getElementById('act-sum-owed');
  if (actOwed) actOwed.textContent = (STATE.owedToMe > 0 ? '+' : '') + fmtPaise(STATE.owedToMe);
  const actOwe = document.getElementById('act-sum-owe');
  if (actOwe) actOwe.textContent = fmtPaise(STATE.iOwe);

  // Display separate foreign-currency subtotals pill (never added into INR totals)
  const fxSummary = computeForeignCurrencySummary();
  const fxCodes = Object.keys(fxSummary);
  ['home-fx-strip', 'act-fx-strip'].forEach(elId => {
    const el = document.getElementById(elId);
    if (!el) return;
    if (fxCodes.length === 0) {
      el.classList.add('hidden');
      el.innerHTML = '';
    } else {
      el.classList.remove('hidden');
      el.innerHTML = fxCodes.map(code => {
        const b = fxSummary[code];
        const sign = b.netOwedToMe > 0 ? '+' : b.netOwedToMe < 0 ? '-' : '';
        return `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-navy/10 text-navy text-[11px] font-bold">${escHtml(code)} separate: ${sign}${fmtMoney(Math.abs(b.netOwedToMe), code)}</span>`;
      }).join(' ');
    }
  });

  const actAllChip = document.getElementById('act-filter-all-count');
  if (actAllChip) actAllChip.textContent = allCount;
  const actExpChip = document.getElementById('act-filter-exp-count');
  if (actExpChip) actExpChip.textContent = expCount;
  const actStlChip = document.getElementById('act-filter-stl-count');
  if (actStlChip) actStlChip.textContent = stlCount;
  const actFooter = document.getElementById('act-footer-count');
  if (actFooter) actFooter.textContent = `Showing last ${allCount} shared transactions`;

  filterActivity();
}

function buildPersistedSnapshot() {
  return {
    version: STORAGE_VERSION,
    savedAt: new Date().toISOString(),
    totals: {
      owedToMe: STATE.owedToMe,
      iOwe: STATE.iOwe,
      netOwedToMe: STATE.netOwedToMe,
    },
    friendBalances: { ...FRIEND_BALANCES },
    addedFriends: PERSISTED.addedFriends.map(f => ({ ...f, colorPair: [...f.colorPair] })),
    groupMembers: JSON.parse(JSON.stringify(GROUP_MEMBERS)),
    createdGroups: PERSISTED.createdGroups.map(g => ({ ...g, members: [...g.members] })),
    groupBalances: { ...GROUP_BALANCES },
    groupLastNotes: { ...GROUP_LAST_NOTES },
    expenses: PERSISTED.expenses.map(e => ({
      ...e,
      participants: (e.participants || []).map(p => ({ ...p })),
    })),
    settlements: PERSISTED.settlements.map(s => ({ ...s })),
    deletedGroups: [...(PERSISTED.deletedGroups || [])],
    editedGroups: JSON.parse(JSON.stringify(PERSISTED.editedGroups || {})),
    deletedFriends: [...(PERSISTED.deletedFriends || [])],
    editedFriends: JSON.parse(JSON.stringify(PERSISTED.editedFriends || {})),
    deletedSampleTx: [...(PERSISTED.deletedSampleTx || [])],
    editedSampleTx: JSON.parse(JSON.stringify(PERSISTED.editedSampleTx || {})),
    notifications: [...(PERSISTED.notifications || [])],
    readNotificationIds: [...(PERSISTED.readNotificationIds || [])],
    settings: { ...DEFAULT_SETTINGS, ...(PERSISTED.settings || {}) },
  };
}

function savePersistedState() {
  try {
    const payload = buildPersistedSnapshot();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('Equalify: unable to save local state', err);
    return false;
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isValidPersistedState(data) {
  if (!isPlainObject(data)) return false;
  if (data.version !== STORAGE_VERSION) return false;
  if (!isPlainObject(data.totals)) return false;
  if (!Number.isInteger(data.totals.owedToMe) || data.totals.owedToMe < 0) return false;
  if (!Number.isInteger(data.totals.iOwe) || data.totals.iOwe < 0) return false;
  if (!Number.isInteger(data.totals.netOwedToMe)) return false;
  if (data.totals.netOwedToMe !== data.totals.owedToMe - data.totals.iOwe) return false;

  if (!isPlainObject(data.friendBalances)) return false;
  for (const val of Object.values(data.friendBalances)) {
    if (!Number.isInteger(val)) return false;
  }

  if (!Array.isArray(data.addedFriends)) return false;
  for (const f of data.addedFriends) {
    if (!isPlainObject(f) || typeof f.name !== 'string' || !f.name.trim()) return false;
    if (!Array.isArray(f.colorPair) || f.colorPair.length !== 2) return false;
  }

  if (!isPlainObject(data.groupMembers)) return false;
  for (const members of Object.values(data.groupMembers)) {
    if (!Array.isArray(members) || members.some(m => typeof m !== 'string')) return false;
  }

  if (!Array.isArray(data.createdGroups)) return false;
  for (const g of data.createdGroups) {
    if (!isPlainObject(g) || typeof g.name !== 'string' || !g.name.trim()) return false;
    if (!Array.isArray(g.members) || g.members.length < 2) return false;
  }

  if (!isPlainObject(data.groupBalances)) return false;
  for (const val of Object.values(data.groupBalances)) {
    if (!Number.isInteger(val)) return false;
  }

  if (!Array.isArray(data.expenses)) return false;
  for (const e of data.expenses) {
    if (!isPlainObject(e) || typeof e.id !== 'string' || typeof e.name !== 'string') return false;
    if (!Number.isInteger(e.totalPaise) || e.totalPaise <= 0) return false;
    if (!['equally', 'unequally', 'shares'].includes(e.splitMode)) return false;
    if (!Array.isArray(e.participants)) return false;
    let sumChecked = 0;
    for (const p of e.participants) {
      if (!isPlainObject(p) || typeof p.name !== 'string' || !Number.isInteger(p.computedPaise) || p.computedPaise < 0) {
        return false;
      }
      if (p.checked) sumChecked += p.computedPaise;
    }
    if (sumChecked !== e.totalPaise) return false;
  }

  if (!Array.isArray(data.settlements)) return false;
  for (const s of data.settlements) {
    if (!isPlainObject(s) || typeof s.id !== 'string' || typeof s.friend !== 'string') return false;
    if (!Number.isInteger(s.amountPaise) || s.amountPaise <= 0) return false;
    if (!['i_paid', 'they_paid'].includes(s.direction)) return false;
  }

  return true;
}

function tagSampleDOMItems() {
  const sampleTitles = {
    'Toscano Italian Bistro': SAMPLE_TRANSACTIONS[0],
    'Blinkit Quick Groceries': SAMPLE_TRANSACTIONS[1],
    'UPI Settlement: Aditya Verma': SAMPLE_TRANSACTIONS[2],
    'Airtel Fiber & Electricity': SAMPLE_TRANSACTIONS[3],
    'Tempo Traveler to Manali': SAMPLE_TRANSACTIONS[4],
    'Meghana Foods Biryani': SAMPLE_TRANSACTIONS[5],
    'UPI Payment to Rohan S.': SAMPLE_TRANSACTIONS[6],
  };

  document.querySelectorAll('#activity-feed .activity-group').forEach(grp => {
    const h2 = grp.querySelector('h2')?.textContent || '';
    if (h2.includes('18 Nov')) grp.dataset.dateKey = '2026-11-18';
    else if (h2.includes('17 Nov')) grp.dataset.dateKey = '2026-11-17';
    else if (h2.includes('Earlier')) grp.dataset.dateKey = '2026-11-15';
  });

  document.querySelectorAll('#activity-feed .activity-item').forEach(item => {
    if (item.dataset.txId || item.dataset.sampleId) return;
    const title = item.querySelector('span.text-sm.font-bold')?.textContent?.trim();
    const meta = sampleTitles[title];
    if (meta) {
      item.dataset.sampleId = meta.id;
      item.dataset.date = meta.date;
      item.dataset.amountPaise = String(meta.totalPaise || meta.amountPaise || 0);
      item.dataset.currency = meta.currency || 'INR';
      item.dataset.createdAt = meta.createdAt;
      item.classList.add('cursor-pointer');
      item.addEventListener('click', () => {
        if (typeof window.openExpenseDetail === 'function') window.openExpenseDetail(meta.id);
      });
    }
  });

  const homeSampleMap = {
    'Toscano Italian Bistro': 'sample_exp_toscano',
    'Airtel Fiber & Bills': 'sample_exp_airtel',
    'Groceries & Supplies (Blinkit)': 'sample_exp_blinkit',
  };
  document.querySelectorAll('#home-recent-activity > div:not(:first-child)').forEach(row => {
    if (row.dataset.homeTxId || row.dataset.sampleId) return;
    const title = row.querySelector('span.text-xs.font-bold')?.textContent?.trim();
    const sid = homeSampleMap[title];
    if (sid) {
      row.dataset.sampleId = sid;
      row.classList.add('tappable', 'transition-transform', 'cursor-pointer');
      row.addEventListener('click', () => {
        if (typeof window.openExpenseDetail === 'function') window.openExpenseDetail(sid);
      });
    }
  });
}

function loadPersistedState() {
  tagSampleDOMItems();
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Equalify: localStorage unavailable, using sample data', err);
    syncPayerDropdown();
    window._EQ_onReady?.();
    return;
  }

  if (!raw) {
    // Fresh browser profile: keep sample data intact
    syncPayerDropdown();
    window._EQ_onReady?.();
    return;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('Equalify: corrupted saved state JSON, falling back to sample data', err);
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    syncPayerDropdown();
    window._EQ_onReady?.();
    return;
  }

  if (!isValidPersistedState(parsed)) {
    console.warn('Equalify: incompatible or invalid saved state, falling back to sample data');
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    syncPayerDropdown();
    window._EQ_onReady?.();
    return;
  }

  // Restore in-memory registries cleanly
  Object.keys(FRIEND_BALANCES).forEach(k => delete FRIEND_BALANCES[k]);
  Object.assign(FRIEND_BALANCES, DEFAULT_FRIEND_BALANCES, parsed.friendBalances);

  Object.keys(GROUP_MEMBERS).forEach(k => delete GROUP_MEMBERS[k]);
  Object.assign(GROUP_MEMBERS, JSON.parse(JSON.stringify(DEFAULT_GROUP_MEMBERS)), parsed.groupMembers);

  Object.keys(GROUP_BALANCES).forEach(k => delete GROUP_BALANCES[k]);
  Object.assign(GROUP_BALANCES, DEFAULT_GROUP_BALANCES, parsed.groupBalances);

  Object.keys(GROUP_LAST_NOTES).forEach(k => delete GROUP_LAST_NOTES[k]);
  if (isPlainObject(parsed.groupLastNotes)) {
    Object.assign(GROUP_LAST_NOTES, parsed.groupLastNotes);
  }

  PERSISTED.addedFriends = parsed.addedFriends.slice();
  PERSISTED.createdGroups = parsed.createdGroups.slice();
  PERSISTED.expenses = parsed.expenses.slice();
  PERSISTED.settlements = parsed.settlements.slice();
  PERSISTED.deletedGroups = Array.isArray(parsed.deletedGroups) ? parsed.deletedGroups.slice() : [];
  PERSISTED.editedGroups = isPlainObject(parsed.editedGroups) ? JSON.parse(JSON.stringify(parsed.editedGroups)) : {};
  PERSISTED.deletedFriends = Array.isArray(parsed.deletedFriends) ? parsed.deletedFriends.slice() : [];
  PERSISTED.editedFriends = isPlainObject(parsed.editedFriends) ? JSON.parse(JSON.stringify(parsed.editedFriends)) : {};
  PERSISTED.deletedSampleTx = Array.isArray(parsed.deletedSampleTx) ? parsed.deletedSampleTx.slice() : [];
  PERSISTED.editedSampleTx = isPlainObject(parsed.editedSampleTx) ? JSON.parse(JSON.stringify(parsed.editedSampleTx)) : {};
  PERSISTED.notifications = Array.isArray(parsed.notifications) ? parsed.notifications.slice() : [];
  PERSISTED.readNotificationIds = Array.isArray(parsed.readNotificationIds) ? parsed.readNotificationIds.slice() : [];
  PERSISTED.settings = { ...DEFAULT_SETTINGS, ...(isPlainObject(parsed.settings) ? parsed.settings : {}) };

  // Apply persisted deleted/edited friends
  PERSISTED.deletedFriends.forEach(fname => {
    delete FRIEND_BALANCES[fname];
    document.querySelectorAll('#friends-list .friend-card').forEach(c => {
      if (c.dataset.name === fname) { c.dataset.deleted = '1'; c.style.display = 'none'; }
    });
  });
  Object.values(PERSISTED.editedFriends).forEach(ef => {
    if (ef.origName && ef.name) {
      AVATAR_COLORS[ef.name] = ef.colorPair || AVATAR_COLORS[ef.origName] || AF_PALETTES[0];
      applyFriendMetaToDOM(ef.origName, ef.name, ef.contact, AVATAR_COLORS[ef.name]);
    }
  });

  // Apply persisted deleted/edited groups
  PERSISTED.deletedGroups.forEach(gname => {
    delete GROUP_MEMBERS[gname];
    delete GROUP_BALANCES[gname];
    document.querySelectorAll('#groups-container .group-card').forEach(c => {
      if (canonicalGroupKey(c.dataset.name) === gname) { c.dataset.deleted = '1'; c.style.display = 'none'; }
    });
    document.querySelectorAll('#home-active-circles .home-circle-row').forEach(r => {
      if (canonicalGroupKey(r.dataset.groupKey) === gname) r.style.display = 'none';
    });
    const aeSel = document.getElementById('ae-group');
    if (aeSel) [...aeSel.options].forEach(o => { if (canonicalGroupKey(o.value) === gname) o.remove(); });
  });
  Object.values(PERSISTED.editedGroups).forEach(eg => {
    if (eg.origName && eg.name) {
      applyGroupMetaToDOM(eg.origName, eg.name, eg.members || GROUP_MEMBERS[eg.name] || ['You'], eg.desc);
    }
  });

  // Apply deleted sample transactions
  PERSISTED.deletedSampleTx.forEach(sid => removeTransactionDOM(sid));

  // Restore added friends (avatars, Create Group list, Friends DOM)
  PERSISTED.addedFriends.forEach(friendObj => {
    AVATAR_COLORS[friendObj.name] = [friendObj.colorPair[0], friendObj.colorPair[1]];
    if (!CG_SAMPLE_FRIENDS.some(f => f.name.toLowerCase() === friendObj.name.toLowerCase())) {
      CG_SAMPLE_FRIENDS.unshift({
        name: friendObj.name,
        subtitle: friendObj.contact || 'Added contact · 1-on-1',
      });
    }
    renderAddedFriendDOM(friendObj);
  });

  // Restore created groups
  PERSISTED.createdGroups.forEach(groupObj => {
    renderCreatedGroupDOM(groupObj);
  });

  // Restore expenses & settlements in chronological order without duplicating sample items
  const combinedTx = [
    ...PERSISTED.expenses.map(e => ({ kind: 'expense', createdAt: e.createdAt || '', data: e })),
    ...PERSISTED.settlements.map(s => ({ kind: 'settlement', createdAt: s.createdAt || '', data: s })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  combinedTx.forEach(tx => {
    if (tx.kind === 'expense') renderExpenseDOM(tx.data);
    else renderSettlementDOM(tx.data);
  });

  // Reconcile totals from restored ledger & sync all UI views
  recalculateGlobalTotals();
  syncPayerDropdown();
  syncAllFriendCardsUI();
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  window._EQ_onReady?.();
}

function clearPersistedState(reload = true) {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (_) {}
  if (reload) location.reload();
}
window.resetEqualifyDemo = clearPersistedState;

function hydrateFromCloudRecords({ friends = [], groups = [], expenses = [], settlements = [], notifications = [] }) {
  _cloudModeActive = true;

  // Hide static demo DOM cards & remove previous dynamic DOM items cleanly without altering localStorage backup
  document.querySelectorAll('#friends-list .friend-card[data-added-friend="1"]').forEach(c => c.remove());
  document.querySelectorAll('#friends-list .friend-card').forEach(c => { c.dataset.deleted = '1'; c.style.display = 'none'; });
  document.querySelectorAll('#groups-container .group-card[data-created-group="1"]').forEach(c => c.remove());
  document.querySelectorAll('#groups-container .group-card').forEach(c => { c.dataset.deleted = '1'; c.style.display = 'none'; });
  document.querySelectorAll('#home-active-circles .home-circle-row[data-created-circle="1"]').forEach(r => r.remove());
  document.querySelectorAll('#home-active-circles .home-circle-row').forEach(r => { r.dataset.hidden = '1'; r.style.display = 'none'; });
  document.querySelectorAll('#activity-feed .activity-group').forEach(g => g.remove());
  document.querySelectorAll('#home-recent-activity > div:not(:first-child)').forEach(r => r.remove());

  const aeGrpSel = document.getElementById('ae-group');
  if (aeGrpSel) {
    aeGrpSel.innerHTML = '<option value="No Group">No Group (1-on-1)</option>';
  }

  Object.keys(FRIEND_BALANCES).forEach(k => delete FRIEND_BALANCES[k]);
  Object.keys(GROUP_MEMBERS).forEach(k => delete GROUP_MEMBERS[k]);
  Object.keys(GROUP_BALANCES).forEach(k => delete GROUP_BALANCES[k]);
  Object.keys(GROUP_LAST_NOTES).forEach(k => delete GROUP_LAST_NOTES[k]);
  GROUP_MEMBERS['No Group'] = ['You'];

  PERSISTED.addedFriends = [];
  PERSISTED.createdGroups = [];
  PERSISTED.expenses = [];
  PERSISTED.settlements = [];
  PERSISTED.notifications = [];

  friends.forEach(f => {
    const fRec = {
      cloudId: f.id,
      name: f.friend_name,
      contact: f.contact || '',
      colorPair: [f.color_bg || '#20B89A', f.color_fg || '#ffffff'],
      createdAt: f.created_at,
    };
    AVATAR_COLORS[fRec.name] = fRec.colorPair;
    FRIEND_BALANCES[fRec.name] = 0;
    if (!GROUP_MEMBERS['No Group'].includes(fRec.name)) GROUP_MEMBERS['No Group'].push(fRec.name);
    PERSISTED.addedFriends.push(fRec);
    renderAddedFriendDOM(fRec);
  });

  groups.forEach(g => {
    const memberNames = Array.isArray(g.group_members) && g.group_members.length > 0
      ? g.group_members.map(m => m.member_name)
      : ['You'];
    const gRec = {
      id: g.id,
      cloudId: g.id,
      name: g.name,
      desc: g.description || '',
      typeKey: g.type_key || 'trip',
      members: memberNames,
      balancePaise: 0,
      createdAt: g.created_at,
    };
    GROUP_MEMBERS[gRec.name] = gRec.members.slice();
    GROUP_BALANCES[gRec.name] = 0;
    PERSISTED.createdGroups.push(gRec);
    renderCreatedGroupDOM(gRec);
  });

  expenses.forEach(e => {
    const splits = Array.isArray(e.expense_splits) ? e.expense_splits : [];
    const expRec = {
      id: e.client_tx_id || e.id,
      cloudId: e.id,
      cloudVersion: e.version || 1,
      name: e.title,
      group: e.group_name || 'No Group',
      category: e.category || '📦 Misc',
      paidBy: e.paid_by_name || 'You',
      date: e.expense_date,
      timeLabel: e.time_label || '',
      note: e.notes || '',
      currency: e.currency || 'INR',
      totalPaise: Number(e.total_minor_units),
      splitMode: e.split_mode || 'equally',
      participants: splits.map(s => ({
        name: s.participant_name,
        checked: s.is_checked !== false,
        shares: Number.isInteger(s.shares) ? s.shares : 1,
        computedPaise: Number(s.computed_minor_units || 0),
      })),
      mySharePaise: Number(e.my_share_minor || 0),
      othersOwedPaise: Number(e.others_owed_minor || 0),
      createdAt: e.created_at,
    };
    PERSISTED.expenses.push(expRec);
    applyExpenseBalanceDelta(expRec, +1);
    if (expRec.group && expRec.group !== 'No Group' && expRec.currency === 'INR') {
      GROUP_LAST_NOTES[expRec.group] = expRec.name;
    }
    renderExpenseDOM(expRec);
  });

  settlements.forEach(s => {
    const stlRec = {
      id: s.client_tx_id || s.id,
      cloudId: s.id,
      cloudVersion: s.version || 1,
      friend: s.friend_name,
      amountPaise: Number(s.amount_minor_units),
      direction: s.direction,
      method: s.method || 'upi',
      methodLabel: s.method_label || 'UPI',
      date: s.settlement_date,
      timeLabel: s.time_label || '',
      note: s.notes || '',
      group: s.group_name || null,
      currency: s.currency || 'INR',
      createdAt: s.created_at,
    };
    PERSISTED.settlements.push(stlRec);
    if ((stlRec.currency || 'INR') === 'INR') {
      const iPaid = stlRec.direction === 'i_paid';
      FRIEND_BALANCES[stlRec.friend] = (FRIEND_BALANCES[stlRec.friend] || 0) + (iPaid ? stlRec.amountPaise : -stlRec.amountPaise);
      if (stlRec.group && GROUP_BALANCES[stlRec.group] !== undefined) {
        GROUP_BALANCES[stlRec.group] += (iPaid ? stlRec.amountPaise : -stlRec.amountPaise);
      }
    }
    renderSettlementDOM(stlRec);
  });

  notifications.forEach(n => {
    PERSISTED.notifications.push({
      id: n.client_notif_id || n.id,
      category: n.category || 'reminders',
      title: n.title,
      body: n.body,
      time: n.created_at ? n.created_at.slice(0, 10) : '',
      actionType: n.action_type || 'none',
      actionTarget: n.action_target || '',
    });
    if (n.is_read && !PERSISTED.readNotificationIds.includes(n.client_notif_id || n.id)) {
      PERSISTED.readNotificationIds.push(n.client_notif_id || n.id);
    }
  });

  recalculateGlobalTotals();
  syncPayerDropdown();
  syncAllFriendCardsUI();
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  window._EQ_onReady?.();
}

// Internal bridge for Phase 3 & Phase 5 modular UI screens (no duplicate ledger copies)
window._EQ = {
  SUPPORTED_CURRENCIES,
  DEFAULT_SETTINGS,
  STATE,
  FRIEND_BALANCES,
  GROUP_MEMBERS,
  GROUP_BALANCES,
  GROUP_LAST_NOTES,
  AVATAR_COLORS,
  PERSISTED,
  CG_TYPES,
  CG_SAMPLE_FRIENDS,
  AF_PALETTES,
  fmtMoney,
  fmtPaise,
  escHtml,
  initials,
  canonicalGroupKey,
  getAllTransactions,
  getTransactionById,
  computeForeignCurrencySummary,
  recalculateGlobalTotals,
  syncAllFriendCardsUI,
  syncAllGroupCardsUI,
  syncGlobalBalanceUIs,
  syncPayerDropdown,
  savePersistedState,
  clearPersistedState,
  openEditExpense,
  deleteTransaction,
  openEditGroup,
  deleteGroup,
  openEditFriend,
  deleteFriend,
  setActivityDateRange,
  setActivitySort,
  setFriendSort,
  hydrateFromCloudRecords,
  isCloudMode: () => _cloudModeActive,
  getActivityDateFilter: () => _activityDateFilter,
  getActivitySort: () => _activitySort,
  getFriendSort: () => _friendSort,
};

// Expose inline HTML event handlers on window for ES module compatibility
Object.assign(window, {
  switchTab,
  showToast,
  setGroupFilter,
  filterGroups,
  setActivityFilter,
  filterActivity,
  setActivityDateRange,
  setActivitySort,
  setFriendFilter,
  filterFriends,
  setFriendSort,
  openAddExpense,
  closeAddExpense,
  aeOnAmountChange,
  aeOnCurrencyChange,
  aeAddAmount,
  aeSetAmount,
  aeOnGroupChange,
  aeSetSplitMode,
  aeSelectAll,
  aeUpdateSummary,
  aeSaveExpense,
  openEditExpense,
  deleteTransaction,
  openSettleUp,
  closeSettleUp,
  suOnAmountChange,
  suSetQuickFull,
  suSetQuickHalf,
  suSetQuickCustom,
  suSaveSettlement,
  openCreateGroup,
  openEditGroup,
  deleteGroup,
  closeCreateGroup,
  cgOnMemberToggle,
  cgUpdatePreview,
  cgSaveGroup,
  openAddFriend,
  openEditFriend,
  deleteFriend,
  closeAddFriend,
  afUpdatePreview,
  afSaveFriend,
  handleEqualifyBack,
  syncSafeLayoutOffsets,
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initEqualifyApp);
} else {
  initEqualifyApp();
}