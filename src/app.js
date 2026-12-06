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
  // 1. Close topmost open bottom sheet first (respecting z-index stack)
  const sheetStack = [
    { id: 'af-sheet', close: closeAddFriend },
    { id: 'cg-sheet', close: closeCreateGroup },
    { id: 'su-sheet', close: closeSettleUp },
    { id: 'ae-sheet', close: closeAddExpense },
  ];
  for (const item of sheetStack) {
    const el = document.getElementById(item.id);
    if (el && el.classList.contains('open')) {
      item.close();
      return { handled: true, action: 'closed-sheet', target: item.id };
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
    const status = card.dataset.status || '';
    const name   = (card.dataset.name || '').toLowerCase();
    const matchF = _groupFilter === 'all' || status === _groupFilter;
    const matchQ = !q || name.includes(q) || card.innerText.toLowerCase().includes(q);
    card.style.display = (matchF && matchQ) ? '' : 'none';
    if (matchF && matchQ) visible++;
  });
  const counter = document.getElementById('group-counter');
  if (counter) counter.textContent = `Showing ${visible} group${visible !== 1 ? 's' : ''}`;
}

// ── Activity filter / search ──────────────────────────────────────────────
let _activityFilter = 'all';
function setActivityFilter(btn, filter) {
  _activityFilter = filter;
  document.querySelectorAll('.activity-chip').forEach(b => b.classList.remove('active-chip'));
  btn.classList.add('active-chip');
  filterActivity();
}
function filterActivity() {
  const q = (document.getElementById('activity-search')?.value || '').trim().toLowerCase();
  const items = document.querySelectorAll('.activity-item');
  const groups = document.querySelectorAll('.activity-group');
  items.forEach(item => {
    const type = item.dataset.type || '';
    const matchF = _activityFilter === 'all' || type === _activityFilter;
    const matchQ = !q || item.innerText.toLowerCase().includes(q);
    item.style.display = (matchF && matchQ) ? '' : 'none';
  });
  groups.forEach(group => {
    const anyVisible = [...group.querySelectorAll('.activity-item')]
      .some(i => i.style.display !== 'none');
    group.style.display = anyVisible ? '' : 'none';
  });
}

// ── Friend filter / search ────────────────────────────────────────────────
let _friendFilter = 'all';
function setFriendFilter(btn, filter) {
  _friendFilter = filter;
  document.querySelectorAll('.friend-chip').forEach(b => b.classList.remove('active-chip'));
  btn.classList.add('active-chip');
  filterFriends();
}
function filterFriends() {
  const q = (document.getElementById('friend-search')?.value || '').trim().toLowerCase();
  const cards = document.querySelectorAll('.friend-card');
  cards.forEach(card => {
    const cat  = card.dataset.category || '';
    const name = (card.dataset.name || '').toLowerCase();
    const matchF = _friendFilter === 'all' || cat === _friendFilter;
    const matchQ = !q || name.includes(q) || card.innerText.toLowerCase().includes(q);
    card.style.display = (matchF && matchQ) ? '' : 'none';
  });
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

// User-created persisted ledger entries (excludes initial static sample data)
const PERSISTED = {
  addedFriends: [],
  createdGroups: [],
  expenses: [],
  settlements: [],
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
  members:   [],       // [{name, checked, unequalPaise, shares}]
};

// ── Open / close ───────────────────────────────────────────────────────────
function openAddExpense(defaultGroup) {
  // reset form
  document.getElementById('ae-amount').value = '';
  document.getElementById('ae-amount').className =
    document.getElementById('ae-amount').className.replace(/\bfilled\b|\bzero\b/g,'').trim() + ' zero';
  document.getElementById('ae-name').value   = '';
  document.getElementById('ae-note').value   = '';
  if (defaultGroup && GROUP_MEMBERS[defaultGroup]) {
    document.getElementById('ae-group').value = defaultGroup;
  } else {
    document.getElementById('ae-group').value = 'Goa Beach Villa';
  }
  document.getElementById('ae-cat').value    = '🍽️ Dining';
  document.getElementById('ae-paidby').value = 'you';
  document.getElementById('ae-date').value   = new Date().toISOString().slice(0,10);

  ae.splitMode = 'equally';
  document.querySelectorAll('.split-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-equally').classList.add('active');

  aeOnGroupChange();   // builds participant list
  aeUpdateSummary();

  document.getElementById('ae-backdrop').classList.add('open');
  document.getElementById('ae-sheet').classList.add('open');
  // prevent body scroll
  document.body.style.overflow = 'hidden';
}

function closeAddExpense() {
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

// format paise → "₹1,234.56"
function fmtPaise(p) {
  return '₹' + (p / 100).toLocaleString('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2});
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
      if (amtEl) amtEl.textContent = fmtPaise(p);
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
      if (amtEl) amtEl.textContent = fmtPaise(p);
    }
  });

  // validation
  const sumSplit = ae.members.reduce((s,m) => s + (m.computedPaise||0), 0);
  const val   = document.getElementById('ae-validation');
  const icon  = document.getElementById('ae-val-icon');
  const text  = document.getElementById('ae-val-text');
  const amts  = document.getElementById('ae-val-amounts');

  amts.textContent = fmtPaise(sumSplit) + ' / ' + fmtPaise(totalPaise);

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
        ? `${fmtPaise(diff)} remaining to assign`
        : `${fmtPaise(-diff)} over-assigned`;
    }
  }

  // subtitle
  const sp = document.getElementById('ae-split-subtitle');
  if (sp) sp.textContent = `${n} of ${ae.members.length} members involved`;
}

// ── Impact summary ────────────────────────────────────────────────────────
function aeUpdateSummary() {
  const totalPaise = aeGetAmountPaise();
  const paidByVal  = document.getElementById('ae-paidby').value;
  const paidByName = paidByVal === 'you' ? 'You' : paidByVal;
  const paidByYou  = paidByName === 'You';

  const myEntry   = ae.members.find(m => m.name === 'You');
  const myShareP  = myEntry?.computedPaise || 0;
  const otherOwedP = paidByYou
    ? ae.members.filter(m => m.name !== 'You' && m.checked).reduce((s,m) => s+(m.computedPaise||0), 0)
    : myShareP; // when someone else paid, I owe that person my share

  document.getElementById('ae-s-total').textContent   = fmtPaise(totalPaise);
  document.getElementById('ae-s-myshare').textContent = fmtPaise(myShareP);

  const saveAmt = document.getElementById('ae-save-amt');
  if (saveAmt) saveAmt.textContent = `• ₹${(totalPaise/100).toFixed(0)}`;

  const impactLabel = document.getElementById('ae-impact-label');
  const impactBadge = document.getElementById('ae-impact-badge');
  const netLabel    = document.getElementById('ae-s-netlabel');
  const netAmt      = document.getElementById('ae-s-net');

  if (totalPaise === 0) {
    impactLabel.textContent = 'Enter an amount to preview';
    impactBadge.classList.add('hidden');
    netLabel.textContent = 'Lent / Owed';
    netAmt.textContent   = '₹0.00';
  } else if (paidByYou) {
    const lent = otherOwedP;
    impactLabel.textContent = `You will receive ${fmtPaise(lent)}`;
    impactBadge.textContent = `+${fmtPaise(lent)} owed`;
    impactBadge.classList.remove('hidden');
    netLabel.textContent = `Lent to ${ae.members.filter(m=>m.name!=='You'&&m.checked).length}`;
    netAmt.textContent   = '+' + fmtPaise(lent);
  } else {
    impactLabel.textContent = `You owe ${paidByName} ${fmtPaise(myShareP)}`;
    impactBadge.classList.add('hidden');
    netLabel.textContent = 'You owe';
    netAmt.textContent   = '-' + fmtPaise(myShareP);
  }
}

// ── Save expense → update live state ─────────────────────────────────────
function aeSaveExpense() {
  const totalPaise = aeGetAmountPaise();
  if (totalPaise <= 0) { showToast('Please enter an amount'); return; }

  const checkedMembers = ae.members.filter(m => m.checked);
  if (checkedMembers.length === 0) { showToast('Please select at least one participant'); return; }

  const name   = document.getElementById('ae-name').value.trim() || 'Unnamed Expense';
  const group  = document.getElementById('ae-group').value;
  const cat    = document.getElementById('ae-cat').value;
  const paidByVal  = document.getElementById('ae-paidby').value;
  const paidByName = paidByVal === 'you' ? 'You' : paidByVal;
  const paidByYou  = paidByName === 'You';
  const dateVal    = document.getElementById('ae-date').value || new Date().toISOString().slice(0,10);
  const note       = document.getElementById('ae-note').value.trim();

  // validate split matches total in paise
  const sumSplit = ae.members.reduce((s,m) => s+(m.computedPaise||0), 0);
  if (sumSplit !== totalPaise) {
    showToast(`Split is off by ₹${Math.abs((totalPaise-sumSplit)/100).toFixed(2)}`);
    return;
  }

  const myEntry    = ae.members.find(m => m.name === 'You' && m.checked);
  const myShare    = myEntry?.computedPaise || 0;
  const others     = ae.members.filter(m => m.name !== 'You' && m.checked);
  const othersOwed = others.reduce((s,m) => s+(m.computedPaise||0), 0);

  // ── Update per-friend balances (integer paise) & reconcile global totals ──
  if (paidByYou) {
    others.forEach(m => {
      if (m.computedPaise > 0) {
        FRIEND_BALANCES[m.name] = (FRIEND_BALANCES[m.name] || 0) + m.computedPaise;
      }
    });
  } else if (myShare > 0) {
    FRIEND_BALANCES[paidByName] = (FRIEND_BALANCES[paidByName] || 0) - myShare;
  }
  recalculateGlobalTotals();

  // ── Update group balance & last note ────────────────────────────────────
  if (group && group !== 'No Group') {
    const groupDelta = paidByYou ? othersOwed : -myShare;
    GROUP_BALANCES[group] = (GROUP_BALANCES[group] || 0) + groupDelta;
    GROUP_LAST_NOTES[group] = name;
  }

  const now = new Date();
  const timeLabel = now.toLocaleTimeString('en-IN', {hour:'2-digit', minute:'2-digit', hour12:true});

  const expenseRecord = {
    id: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    name,
    group,
    category: cat,
    paidBy: paidByName,
    date: dateVal,
    timeLabel,
    note,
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
    createdAt: now.toISOString(),
  };

  PERSISTED.expenses.push(expenseRecord);
  renderExpenseDOM(expenseRecord);
  syncAllFriendCardsUI();
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  savePersistedState();

  closeAddExpense();
  showToast(`"${name}" saved — ${fmtPaise(totalPaise)} split ${checkedMembers.length} ways`);

  // switch to Activity to show the new item
  setTimeout(() => switchTab('tab-activity'), 500);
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
  savePersistedState();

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

function openCreateGroup() {
  // Reset form inputs
  const nameInput = document.getElementById('cg-name');
  if (nameInput) nameInput.value = '';
  const descInput = document.getElementById('cg-desc');
  if (descInput) descInput.value = '';

  // Reset type to 'trip'
  const tripRadio = document.querySelector('input[name="cg-type"][value="trip"]');
  if (tripRadio) tripRadio.checked = true;

  // Reset validation banner
  const valMsg = document.getElementById('cg-validation-msg');
  if (valMsg) {
    valMsg.classList.remove('flex');
    valMsg.classList.add('hidden');
  }

  // Render member selector
  cgRenderMembersList();

  // Update live preview
  cgUpdatePreview();

  // Show bottom sheet
  document.body.style.overflow = 'hidden';
  document.getElementById('cg-backdrop').classList.add('open');
  document.getElementById('cg-sheet').classList.add('open');

  // Focus name input
  setTimeout(() => {
    if (nameInput) nameInput.focus();
  }, 250);
}

function closeCreateGroup() {
  document.getElementById('cg-backdrop').classList.remove('open');
  document.getElementById('cg-sheet').classList.remove('open');
  document.body.style.overflow = '';
}

function cgRenderMembersList() {
  const container = document.getElementById('cg-members-list');
  if (!container) return;
  container.innerHTML = '';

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

  // 2. Sample friends
  CG_SAMPLE_FRIENDS.forEach((f, idx) => {
    const isChecked = idx === 0; // Aditya checked by default to meet >=2 members
    const row = document.createElement('label');
    row.className = 'cg-member-row flex items-center justify-between py-2.5 cursor-pointer select-none active:bg-surface-low/50 rounded-xl px-1 -mx-1 transition-colors';
    const pair = AVATAR_COLORS[f.name] || ['#20B89A', '#fff'];
    const inits = initials(f.name);

    row.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style="background:${pair[0]};color:${pair[1]}">${inits}</div>
        <div class="flex flex-col min-w-0">
          <span class="text-sm font-bold text-navy truncate">${f.name}</span>
          <span class="text-[11px] text-muted truncate">${f.subtitle}</span>
        </div>
      </div>
      <div class="relative flex items-center justify-center">
        <input type="checkbox" value="${f.name}" ${isChecked ? 'checked' : ''} class="sr-only cg-member-cb" onchange="cgOnMemberToggle()">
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

  // 1. Validate unique name (case-insensitive check across all existing groups)
  const existingGroup = Object.keys(GROUP_MEMBERS).find(k => k.toLowerCase() === groupName.toLowerCase());
  if (existingGroup) {
    if (valMsg && valText) {
      valText.textContent = 'A group with this name already exists';
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast('A group with this name already exists');
    nameInput.focus();
    return;
  }

  // Validate minimum members (You + at least 1 other friend)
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
  const groupRecord = {
    name: groupName,
    desc: desc || '',
    typeKey,
    members: selectedMembers.slice(),
    balancePaise: 0,
    createdAt: new Date().toISOString(),
  };

  // Update shared state
  GROUP_MEMBERS[groupName] = groupRecord.members.slice();
  GROUP_BALANCES[groupName] = 0;
  PERSISTED.createdGroups.push(groupRecord);

  renderCreatedGroupDOM(groupRecord);
  syncAllGroupCardsUI();
  syncGlobalBalanceUIs();
  savePersistedState();

  // Close sheet & show toast notification
  closeCreateGroup();
  showToast(`Group "${groupName}" created with ${selectedMembers.length} members!`);

  // Switch to Groups tab to showcase the new circle
  setTimeout(() => switchTab('tab-groups'), 400);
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

function openAddFriend() {
  const nameInput = document.getElementById('af-name');
  if (nameInput) nameInput.value = '';
  const contactInput = document.getElementById('af-contact');
  if (contactInput) contactInput.value = '';

  const valMsg = document.getElementById('af-validation-msg');
  if (valMsg) {
    valMsg.classList.remove('flex');
    valMsg.classList.add('hidden');
  }

  afSelectedColorIdx = 0;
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

  // Validate presence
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

  // Validate duplicate
  const lowerName = name.toLowerCase();
  if (lowerName === 'you' || lowerName === 'karan mehta') {
    if (valMsg && valText) {
      valText.textContent = 'Cannot add yourself as a new friend';
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast('Cannot add yourself as a new friend');
    nameInput.focus();
    return;
  }

  const existingFriend = Object.keys(FRIEND_BALANCES).find(k => k.toLowerCase() === lowerName);
  if (existingFriend) {
    if (valMsg && valText) {
      valText.textContent = `"${name}" is already in your friends list`;
      valMsg.classList.remove('hidden');
      valMsg.classList.add('flex');
    }
    showToast(`"${name}" is already in your friends list`);
    nameInput.focus();
    return;
  }

  // Assign initials and avatar color
  const inits = initials(name);
  const colorPair = AF_PALETTES[afSelectedColorIdx] || AF_PALETTES[0];
  const friendRecord = {
    name,
    contact,
    colorPair: [colorPair[0], colorPair[1]],
    createdAt: new Date().toISOString(),
  };

  AVATAR_COLORS[name] = [colorPair[0], colorPair[1]];
  FRIEND_BALANCES[name] = 0;

  // Add to sample friends array so available in Create Group member selector
  if (!CG_SAMPLE_FRIENDS.some(f => f.name.toLowerCase() === lowerName)) {
    CG_SAMPLE_FRIENDS.unshift({
      name,
      subtitle: contact || 'Added contact · 1-on-1',
    });
  }

  // Add to 'No Group' participants in GROUP_MEMBERS
  if (GROUP_MEMBERS['No Group'] && !GROUP_MEMBERS['No Group'].includes(name)) {
    GROUP_MEMBERS['No Group'].push(name);
  }

  PERSISTED.addedFriends.push(friendRecord);
  renderAddedFriendDOM(friendRecord);
  syncPayerDropdown();
  syncAllFriendCardsUI();
  syncGlobalBalanceUIs();
  savePersistedState();

  closeAddFriend();
  showToast(`"${name}" added to Friends!`);

  // Switch to Friends tab so user immediately sees their new friend
  setTimeout(() => switchTab('tab-friends'), 400);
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
    const exists = [...friendsList.querySelectorAll('.friend-card')].some(c => c.dataset.name === name);
    if (!exists) {
      const card = document.createElement('div');
      card.className = 'friend-card rounded-2xl bg-card p-4 shadow-card-sm';
      card.setAttribute('data-category', 'settled');
      card.setAttribute('data-name', name);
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
    const exists = [...groupsContainer.querySelectorAll('.group-card')].some(c => c.dataset.name === groupName);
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
    const exists = [...activeCirclesSec.querySelectorAll('.home-circle-row')].some(r => r.dataset.groupKey === groupName);
    if (!exists) {
      const homeItem = document.createElement('div');
      homeItem.setAttribute('data-group-key', groupName);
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
  const paidByYou = exp.paidBy === 'You';
  const catIcon = {
    '🍽️ Dining':'restaurant','🚗 Travel':'airport_shuttle',
    '⚡ Utilities':'bolt','🛒 Groceries':'shopping_basket',
    '🏕️ Activities':'forest','📦 Misc':'category',
  };
  const icon = catIcon[exp.category] || 'receipt';
  const isPositive = paidByYou;
  const displayAmt = isPositive ? '+' + fmtPaise(exp.othersOwedPaise || 0) : '-' + fmtPaise(exp.mySharePaise || 0);
  const amtColor = isPositive ? 'text-positive' : 'text-alert';
  const badgeTxt = isPositive ? 'You lent' : 'You owe';
  const badgeColor = isPositive ? 'bg-positive/10 text-positive' : 'bg-alert/10 text-alert';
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
    article.innerHTML = `
      <div class="flex items-center gap-3 min-w-0 flex-1">
        <div class="w-11 h-11 rounded-xl ${iconBg} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[22px]">${icon}</span>
        </div>
        <div class="flex flex-col min-w-0 flex-1">
          <span class="text-sm font-bold text-navy truncate">${escHtml(exp.name)}</span>
          <p class="text-xs text-muted truncate">${escHtml(participantDesc)}</p>
          <div class="flex items-center gap-2 mt-0.5 text-muted text-[11px]">
            <span class="material-symbols-outlined text-[13px]">schedule</span><span>${escHtml(exp.timeLabel || '')}</span>
          </div>
        </div>
      </div>
      <div class="text-right shrink-0 ml-2 flex flex-col items-end">
        <span class="text-base font-extrabold ${amtColor} tracking-tight num">${displayAmt}</span>
        <span class="mt-0.5 px-2 py-0.5 rounded-full ${badgeColor} text-[10px] font-semibold">${badgeTxt}</span>
      </div>`;
    article.addEventListener('click', () => {
      const breakdown = (exp.participants || [])
        .filter(p => p.checked)
        .map(p => `${p.name === 'You' ? 'You' : p.name.split(' ')[0]}: ${fmtPaise(p.computedPaise)}`)
        .join(', ');
      showToast(`${exp.name} (${fmtPaise(exp.totalPaise)}) — ${breakdown}`);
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
    newItem.className = 'flex items-center justify-between p-3.5 bg-card rounded-2xl border border-black/[0.04] shadow-card-sm';
    const iconBgHome = isPositive ? 'bg-navy/10 text-navy' : 'bg-alert/10 text-alert';
    newItem.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-full ${iconBgHome} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[18px]">${icon}</span>
        </div>
        <div class="flex flex-col min-w-0 pr-2">
          <span class="text-xs font-bold text-navy truncate">${escHtml(exp.name)}</span>
          <span class="text-[11px] text-muted truncate">${escHtml(participantDesc)}</span>
          <span class="text-[10px] text-muted/70">${escHtml(exp.date || 'Today')} · ${escHtml(exp.timeLabel || '')}</span>
        </div>
      </div>
      <div class="flex flex-col items-end shrink-0">
        <span class="text-xs font-bold ${amtColor} num">${displayAmt}</span>
        <span class="text-[10px] font-semibold ${amtColor}">${badgeTxt}</span>
      </div>`;
    const heading = recentSection.querySelector('.flex.items-center.justify-between');
    if (heading && heading.nextSibling) {
      recentSection.insertBefore(newItem, heading.nextSibling);
    } else {
      recentSection.appendChild(newItem);
    }
  }
}

function renderSettlementDOM(stl) {
  const iOweDirection = stl.direction === 'i_paid';
  const dirLine = iOweDirection
    ? `You paid ${stl.friend} · ${stl.methodLabel}`
    : `${stl.friend} paid you · ${stl.methodLabel}`;
  const amtColor = iOweDirection ? 'text-alert' : 'text-positive';
  const badgeTxt = iOweDirection ? 'You paid' : 'Received';
  const badgeColor = iOweDirection ? 'bg-alert/10 text-alert' : 'bg-positive/10 text-positive';
  const displayAmt = iOweDirection ? '-' + fmtPaise(stl.amountPaise) : '+' + fmtPaise(stl.amountPaise);

  const dateGroup = getOrCreateActivityDateGroup(stl.date);
  if (dateGroup && !dateGroup.querySelector(`[data-tx-id="${stl.id}"]`)) {
    incrementActivityDateGroupCount(dateGroup);
    const article = document.createElement('article');
    article.className = 'activity-item p-3.5 rounded-2xl bg-card shadow-card-sm flex items-center justify-between gap-3 tappable transition-transform';
    article.setAttribute('data-type', 'settlement');
    article.setAttribute('data-tx-id', stl.id);
    article.innerHTML = `
      <div class="flex items-center gap-3 min-w-0 flex-1">
        <div class="w-11 h-11 rounded-xl bg-teal/15 text-teal flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[22px]">handshake</span>
        </div>
        <div class="flex flex-col min-w-0 flex-1">
          <span class="text-sm font-bold text-navy truncate">Settlement · ${escHtml(stl.friend)}</span>
          <p class="text-xs text-muted truncate">${escHtml(dirLine)}${stl.note ? ' · ' + escHtml(stl.note) : ''}</p>
          <div class="flex items-center gap-2 mt-0.5 text-muted text-[11px]">
            <span class="material-symbols-outlined text-[13px]">schedule</span><span>${escHtml(stl.timeLabel || '')}</span>
          </div>
        </div>
      </div>
      <div class="text-right shrink-0 ml-2 flex flex-col items-end">
        <span class="text-base font-extrabold ${amtColor} tracking-tight num">${displayAmt}</span>
        <span class="mt-0.5 px-2 py-0.5 rounded-full ${badgeColor} text-[10px] font-semibold">${badgeTxt}</span>
      </div>`;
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
    newItem.className = 'flex items-center justify-between p-3.5 bg-card rounded-2xl border border-black/[0.04] shadow-card-sm';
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
            <button class="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container text-[11px] font-bold active:scale-95 flex items-center gap-1" data-first="${escHtml(firstName)}" onclick="showToast('Reminder sent to ' + this.dataset.first + '!')">
              <span class="material-symbols-outlined text-[13px]">notifications_active</span>Remind
            </button>
            <button class="w-7 h-7 rounded-full bg-surface-low text-on-surface flex items-center justify-center active:scale-95" data-friend="${escHtml(name)}" onclick="openSettleUp(this.dataset.friend)" title="Settle Up">
              <span class="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>`;
        } else {
          btnWrap.innerHTML = `
            <button class="w-7 h-7 rounded-full bg-surface-low text-on-surface flex items-center justify-center active:scale-95" data-friend="${escHtml(name)}" onclick="openSettleUp(this.dataset.friend)" title="Settle Up">
              <span class="material-symbols-outlined text-[15px]">chevron_right</span>
            </button>`;
        }
      }
    }
  });

  const totalFriends = document.querySelectorAll('#friends-list .friend-card').length;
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

  const totalCards = document.querySelectorAll('#groups-container .group-card').length;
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

  // Activity summary card & filter counts
  const extraSpendPaise = PERSISTED.expenses.reduce((s, e) => s + (e.totalPaise || 0), 0);
  const expCount = BASE_ACTIVITY_EXPENSES_COUNT + PERSISTED.expenses.length;
  const stlCount = BASE_ACTIVITY_SETTLEMENTS_COUNT + PERSISTED.settlements.length;
  const allCount = expCount + stlCount;

  const actSpend = document.getElementById('act-sum-spend');
  if (actSpend) actSpend.textContent = fmtPaise(BASE_ACTIVITY_SPEND_PAISE + extraSpendPaise);
  const actNet = document.getElementById('act-sum-net');
  if (actNet) actNet.textContent = formattedNet;
  const actOwed = document.getElementById('act-sum-owed');
  if (actOwed) actOwed.textContent = (STATE.owedToMe > 0 ? '+' : '') + fmtPaise(STATE.owedToMe);
  const actOwe = document.getElementById('act-sum-owe');
  if (actOwe) actOwe.textContent = fmtPaise(STATE.iOwe);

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

function loadPersistedState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Equalify: localStorage unavailable, using sample data', err);
    syncPayerDropdown();
    return;
  }

  if (!raw) {
    // Fresh browser profile: keep sample data intact
    syncPayerDropdown();
    return;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('Equalify: corrupted saved state JSON, falling back to sample data', err);
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    syncPayerDropdown();
    return;
  }

  if (!isValidPersistedState(parsed)) {
    console.warn('Equalify: incompatible or invalid saved state, falling back to sample data');
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    syncPayerDropdown();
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
}

function clearPersistedState(reload = true) {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (_) {}
  if (reload) location.reload();
}
window.resetEqualifyDemo = clearPersistedState;

// Expose inline HTML event handlers on window for ES module compatibility
Object.assign(window, {
  switchTab,
  showToast,
  setGroupFilter,
  filterGroups,
  setActivityFilter,
  filterActivity,
  setFriendFilter,
  filterFriends,
  openAddExpense,
  closeAddExpense,
  aeOnAmountChange,
  aeAddAmount,
  aeSetAmount,
  aeOnGroupChange,
  aeSetSplitMode,
  aeSelectAll,
  aeUpdateSummary,
  aeSaveExpense,
  openSettleUp,
  closeSettleUp,
  suOnAmountChange,
  suSetQuickFull,
  suSetQuickHalf,
  suSetQuickCustom,
  suSaveSettlement,
  openCreateGroup,
  closeCreateGroup,
  cgOnMemberToggle,
  cgUpdatePreview,
  cgSaveGroup,
  openAddFriend,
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