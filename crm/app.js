/* Silverback CRM — a local, single-user CRM. All data lives in localStorage. */
(() => {
'use strict';

/* ============================== Constants ============================== */
const STORE_KEY = 'libro-crm.v1';

const STAGES = [
  { id: 'new',         name: 'New lead',    color: 'var(--s-new)',         p: 0.10 },
  { id: 'qualified',   name: 'Qualified',   color: 'var(--s-qualified)',   p: 0.25 },
  { id: 'proposal',    name: 'Proposal',    color: 'var(--s-proposal)',    p: 0.50 },
  { id: 'negotiation', name: 'Negotiation', color: 'var(--s-negotiation)', p: 0.75 },
  { id: 'won',         name: 'Won',         color: 'var(--s-won)',         p: 1.00 },
];
const STAGE = Object.fromEntries(STAGES.map(s => [s.id, s]));

const TYPES = {
  lead:    { name: 'Lead',    color: 'var(--t-lead)' },
  client:  { name: 'Client',  color: 'var(--t-client)' },
  contact: { name: 'Contact', color: 'var(--t-contact)' },
};
const PEOPLE_HASH = { all: 'people', lead: 'leads', client: 'clients', contact: 'contacts' };
const SOURCES = ['Referral', 'Website', 'Cold call', 'Event', 'Social media', 'Partner', 'Other'];
const INDUSTRIES = ['Construction', 'Food & beverage', 'Manufacturing', 'Healthcare', 'Logistics', 'Design & marketing', 'Hospitality', 'Retail', 'Technology', 'Education', 'Professional services', 'Other'];

const ACTS = {
  call:    { name: 'Call',     icon: 'phone',    color: 'var(--s-qualified)' },
  email:   { name: 'Email',    icon: 'mail',     color: 'var(--s-proposal)' },
  meeting: { name: 'Meeting',  icon: 'calendar', color: 'var(--s-won)' },
  note:    { name: 'Note',     icon: 'note',     color: 'var(--s-new)' },
  stage:   { name: 'Pipeline', icon: 'columns',  color: 'var(--s-negotiation)' },
};
const TASK_KINDS = { call: 'Call', email: 'Email', meeting: 'Meeting', todo: 'To-do' };

const AVATAR_COLORS = ['#8a6a12', '#2f6b4c', '#7a4526', '#3f5873', '#5e4a75', '#2b6464', '#763a4f', '#56632a'];

/* ============================== Icons ============================== */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  columns: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .8 3.2 2.5 3.5 5.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 3.9-6 8-6s7.2 2 8 6"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8.5 12h7M8.5 16h5"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.7 0-2.8.9-2.8 2.1 0 2.9 5.8 1.5 5.8 4.3 0 1.2-1.2 2.1-3 2.1-1.3 0-2.5-.6-3-1.6M12 6.2v1.6M12 16.3v1.5"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 7.5 3 3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  file: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.8-3.6M4 13a8 8 0 0 0 14.8 3.6"/><path d="M4 4v4h4M20 20v-4h-4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  trend: '<path d="M3 17 9 11l4 4 8-8"/><path d="M15 7h6v6"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 21h7M9.5 17h5v4h-5z"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/>',
};
const icon = (name) => `<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg></span>`;
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });
}

/* ============================== Utilities ============================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoDateTime = (d) => `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const today = () => isoDate(new Date());
const shiftDays = (n, base = new Date()) => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const money = (v) => MXN.format(Math.round(v || 0));
const moneyShort = (v) => {
  v = v || 0;
  if (Math.abs(v) >= 1e6) return '$' + (v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + ' M';
  if (Math.abs(v) >= 1e4) return '$' + Math.round(v / 1e3) + ' k';
  return money(v);
};
const fmtDate = (s) => s ? new Date(s.length > 10 ? s : s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: s.slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' }) : '—';
const fmtTime = (s) => new Date(s).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
function relDay(s) {
  if (!s) return '';
  const d = daysBetween(today(), s);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d < 0) return `${-d}d overdue`;
  if (d < 7) return `In ${d}d`;
  return fmtDate(s);
}
function initials(name) {
  const p = String(name || '?').trim().split(/\s+/);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
}
function avatarColor(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVATAR_COLORS[h % AVATAR_COLORS.length]; }
const avatar = (c, cls = '') => `<span class="avatar ${cls}" style="--c:${avatarColor(c.id)}" aria-hidden="true">${esc(initials(c.name))}</span>`;
const typePill = (t) => `<span class="pill" style="--c:${TYPES[t]?.color}">${esc(TYPES[t]?.name || t)}</span>`;
const stagePill = (s) => `<span class="pill" style="--c:${STAGE[s]?.color}">${esc(STAGE[s]?.name || s)}</span>`;

/* ============================== Data ============================== */
const COLLS = ['companies', 'contacts', 'deals', 'activities', 'tasks', 'services', 'quotes', 'settings'];
function emptyDb() { return { version: 1, companies: [], contacts: [], deals: [], activities: [], tasks: [], services: [], quotes: [], settings: [] }; }
let db = emptyDb();
let mode = 'local';   // 'local' = this browser only, 'cloud' = saved online with the page
let ready = false;    // true once saved data has been read
let cloud = null;

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const d = JSON.parse(raw); if (d && Array.isArray(d.contacts)) return { ...emptyDb(), ...d }; }
  } catch (e) { console.warn('Could not read saved data', e); }
  return null;
}
function persist() {
  if (mode === 'cloud') { syncCloud(); return; }
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  catch (e) { toast('This browser blocked saving — export a backup to keep your work'); }
}

/* ---------- Online storage: one document per record, synced live ---------- */
const synced = Object.fromEntries(COLLS.map(c => [c, new Map()]));  // id -> last JSON known online
const writeQueue = new Map();   // "coll/id" -> body, or null to delete
const inflight = new Set();
let activeWrites = 0, saveError = '';

function syncCloud() {
  for (const c of COLLS) {
    const seen = new Set();
    for (const item of db[c]) {
      seen.add(item.id);
      const j = JSON.stringify(item);
      if (synced[c].get(item.id) !== j) { synced[c].set(item.id, j); enqueueWrite(`${c}/${item.id}`, JSON.parse(j)); }
    }
    for (const id of [...synced[c].keys()]) if (!seen.has(id)) { synced[c].delete(id); enqueueWrite(`${c}/${id}`, null); }
  }
}
function enqueueWrite(path, body) { writeQueue.set(path, body); pumpWrites(); }
function pumpWrites() {
  while (activeWrites < 4) {
    const path = [...writeQueue.keys()].find(p => !inflight.has(p));
    if (!path) break;
    const body = writeQueue.get(path); writeQueue.delete(path);
    inflight.add(path); activeWrites++;
    writeDoc(path, body, 0).finally(() => { inflight.delete(path); activeWrites--; pumpWrites(); });
  }
  showSaveState();
}
async function writeDoc(path, body, tries) {
  try {
    const ref = cloud.doc(path);
    await (body === null ? ref.delete() : ref.set(body));
    if (saveError && !writeQueue.size) { saveError = ''; }
  } catch (e) {
    const code = e && e.code;
    if ((code === 'unavailable' || code === 'resource_exhausted' || !code) && tries < 3) {
      await new Promise(r => setTimeout(r, 700 * (tries + 1) + Math.random() * 600));
      if (!writeQueue.has(path)) return writeDoc(path, body, tries + 1);
      return;
    }
    saveError = code === 'quota_exceeded' ? 'Storage is full. Delete old records so new changes can be saved.'
      : code === 'invalid_argument' ? 'You have view-only access here, so your changes are not saved.'
      : 'Some changes could not be saved. Check your connection and try again.';
    toast(saveError);
  }
}
function showSaveState() {
  const el = $('#save-state'); if (!el) return;
  const busy = activeWrites > 0 || writeQueue.size > 0;
  el.textContent = mode === 'local' ? 'Saved in this browser only · MXN'
    : !ready ? 'Connecting…' : saveError ? 'Changes not saved' : busy ? 'Saving…' : 'All changes saved online · MXN';
  el.classList.toggle('err', mode === 'cloud' && !!saveError);
}
function pendingIdsFor(c) {
  const pre = c + '/';
  return new Set([...writeQueue.keys(), ...inflight].filter(p => p.startsWith(pre)).map(p => p.slice(pre.length)));
}
let renderQueued = false;
function scheduleRender() { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); }

function startCloud(store) {
  cloud = store; mode = 'cloud';
  const confirmed = new Set();
  const slow = setTimeout(() => { if (!ready) setLoading('Still connecting to your saved data…', true); }, 10000);
  const finishLoading = () => { if (ready) return; ready = true; clearTimeout(slow); setLoading(null); showSaveState(); scheduleRender(); };
  for (const c of COLLS) {
    store.collection(c).onSnapshot(snap => {
      const pending = pendingIdsFor(c);
      const local = new Map(db[c].map(x => [x.id, x]));
      const next = [];
      const remoteIds = new Set();
      for (const d of snap.docs) {
        remoteIds.add(d.id);
        if (pending.has(d.id)) continue;
        const body = { ...JSON.parse(JSON.stringify(d.data() || {})), id: d.id };
        next.push(body); synced[c].set(d.id, JSON.stringify(body));
      }
      for (const id of pending) { const x = local.get(id); if (x) next.push(x); }
      for (const id of [...synced[c].keys()]) if (!remoteIds.has(id) && !pending.has(id)) synced[c].delete(id);
      db[c] = next;
      if (!snap.metadata.fromCache) confirmed.add(c);
      if (confirmed.size === COLLS.length) finishLoading();
      scheduleRender();
    }, err => {
      console.warn('Sync stopped for', c, err);
      if (!ready) { finishLoading(); }
      saveError = 'Lost the connection to your saved data. Reload the page to reconnect.';
      showSaveState(); toast(saveError);
    });
  }
}

function setLoading(msg, slow) {
  const el = $('#loading');
  if (!msg) { el.hidden = true; return; }
  el.hidden = false; $('#loading-msg').textContent = msg; el.classList.toggle('slow', !!slow);
}

/* ---------- In-page confirmation (the hosted page cannot use confirm()) ---------- */
function ask(message, okLabel = 'Delete') {
  return new Promise(resolve => {
    const d = $('#confirm');
    $('#confirm-msg').textContent = message;
    const ok = $('#confirm-ok'); ok.textContent = okLabel;
    d.returnValue = '';
    d.onclose = () => resolve(d.returnValue === 'ok');
    d.showModal(); ok.focus();
  });
}

const byId = (coll, id) => db[coll].find(x => x.id === id);
const companyOf = (contact) => contact && contact.companyId ? byId('companies', contact.companyId) : null;
const contactOfDeal = (deal) => byId('contacts', deal.contactId);
const companyOfDeal = (deal) => companyOf(contactOfDeal(deal));
const dealsOfContact = (id) => db.deals.filter(d => d.contactId === id);
const contactsOfCompany = (id) => db.contacts.filter(c => c.companyId === id);
const dealsOfCompany = (id) => { const ids = new Set(contactsOfCompany(id).map(c => c.id)); return db.deals.filter(d => ids.has(d.contactId)); };
const byNewest = (a, b) => b.at.localeCompare(a.at) || (b.ts || 0) - (a.ts || 0);
const activitiesOf = (id) => db.activities.filter(a => a.contactId === id).sort(byNewest);
const tasksOf = (id) => db.tasks.filter(t => t.contactId === id);
const lastActivity = (id) => activitiesOf(id)[0];
const openTasksOf = (id) => tasksOf(id).filter(t => !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
const sum = (arr, f) => arr.reduce((n, x) => n + (+f(x) || 0), 0);

/* ---------- Retainers ---------- */
const monthKey = (off = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthName = (key) => new Date(key + '-01T12:00').toLocaleDateString('en-US', { month: 'long' });
const isActiveRetainer = (c) => !!(c.retainer && c.retainer.status !== 'paused');
const retainerClients = () => db.contacts.filter(c => c.retainer);
const mrr = () => sum(db.contacts.filter(isActiveRetainer), c => c.retainer.fee);
function monthElapsed() { const d = new Date(); return d.getDate() / new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); }
function production(c, key = monthKey()) {
  const ds = c.deliverables || [];
  const target = sum(ds, d => d.perMonth);
  const done = sum(ds, d => Math.min((d.done || {})[key] || 0, d.perMonth));
  return { target, done, pct: target ? done / target : 0 };
}
/* Deadlines: each deliverable's items get due dates this month.
   'even' spreads them through the month (from the retainer's start day if it began this month);
   'deadline' makes them all due on a set day. */
function slotDates(c, d) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const D = new Date(y, m + 1, 0).getDate();
  const start = c.retainer?.startDate || '';
  const startDay = start.slice(0, 7) === monthKey() ? +start.slice(8, 10) : 1;
  const N = d.perMonth || 0;
  return Array.from({ length: N }, (_, i) => {
    let day;
    if (d.schedule === 'deadline') day = Math.max(startDay, Math.min(D, +d.dueDay || D));
    else { const span = D - startDay + 1; day = startDay - 1 + Math.max(1, Math.ceil((i + 1) * span / N)); }
    return isoDate(new Date(y, m, day));
  });
}
function deliverableStatus(c, d) {
  const n = (d.done || {})[monthKey()] || 0;
  const slots = slotDates(c, d), t = today();
  const remaining = slots.slice(n);
  return {
    n, N: slots.length,
    overdue: remaining.filter(x => x < t).length,
    dueToday: remaining.filter(x => x === t).length,
    next: remaining.find(x => x >= t) || null,
    shouldBy: slots.filter(x => x <= t).length,
  };
}
function dueBadge(st) {
  if (st.n >= st.N) return '<span class="badge done">Done this month</span>';
  if (st.overdue) return `<span class="badge late">${st.overdue} overdue</span>`;
  if (st.dueToday) return `<span class="badge today">${st.dueToday > 1 ? st.dueToday + ' due today' : 'Due today'}</span>`;
  return st.next ? `<span class="badge">Due ${esc(relDay(st.next).toLowerCase())}</span>` : '';
}
/* Everything overdue, due today, or due within `days` days, most urgent first. */
function productionDue(days = 7) {
  const out = [];
  for (const c of db.contacts.filter(isActiveRetainer)) for (const d of c.deliverables || []) {
    const st = deliverableStatus(c, d);
    if (st.n >= st.N) continue;
    if (st.overdue || st.dueToday || (st.next && daysBetween(today(), st.next) <= days)) out.push({ c, d, st });
  }
  return out.sort((a, b) => (b.st.overdue - a.st.overdue) || (a.st.next || '9').localeCompare(b.st.next || '9'));
}
const overdueCount = () => productionDue(0).filter(x => x.st.overdue).length;
const clientOverdue = (c) => (c.deliverables || []).some(d => deliverableStatus(c, d).overdue > 0);
function nextDeadline(c) {
  return (c.deliverables || []).map(d => deliverableStatus(c, d)).filter(st => st.n < st.N && st.next).map(st => st.next).sort()[0] || null;
}
function paceBadge(c) {
  const p = production(c);
  if (!isActiveRetainer(c) || !p.target) return '';
  if (p.done >= p.target) return '<span class="badge done">Complete</span>';
  return clientOverdue(c) ? '<span class="badge late">Behind</span>' : '<span class="badge today">On track</span>';
}
function productionDuePanel(limit) {
  const items = productionDue(7);
  const body = items.length ? items.slice(0, limit || items.length).map(({ c, d, st }) => {
    const why = st.overdue ? `${st.n} of ${st.N} done · should be ${st.shouldBy} by today`
      : st.dueToday ? `${st.n} of ${st.N} done · ${st.dueToday} due today`
      : `${st.n} of ${st.N} done · next one ${esc(fmtDate(st.next))}`;
    return `<div class="fu" data-testid="production-due">
      ${avatar(c)}
      <div class="fu-main">
        <div class="fu-name"><button class="link-btn" data-action="open-contact" data-id="${c.id}">${esc(c.name)}</button> <span class="muted">· ${esc(d.name)}</span></div>
        <div class="fu-task">${why}</div>
      </div>
      ${dueBadge(st)}
      <button class="btn sm" data-action="deliv-step" data-id="${c.id}" data-d="${d.id}" data-step="1" aria-label="Mark one ${esc(d.name)} for ${esc(c.name)} as produced">+1 done</button>
    </div>`;
  }).join('') : `<div class="empty"><strong>Nothing due this week</strong>All retainer work is on schedule.</div>`;
  const over = items.filter(x => x.st.overdue).length;
  return `<div class="panel" data-testid="production-panel">
    <div class="panel-head">${icon('calendar')}<h2>Production due</h2><span class="sub">${over ? `${over} overdue · ` : ''}next 7 days</span>
      <span class="right"><a class="btn sm ghost" href="#retainers">Retainers ${icon('arrow')}</a></span></div>
    <div class="panel-body">${body}</div></div>`;
}
const DELIV_SUGGEST = ['Instagram posts', 'Carousels', 'Reels / short videos', 'Stories', 'Blog articles', 'Landing pages', 'SEO report', 'Google Ads management', 'Meta Ads campaigns', 'Newsletter', 'Photo shoot', 'Website updates'];

function logActivity(contactId, type, text, at = isoDateTime(new Date())) {
  const a = { id: uid(), contactId, type, text, at, ts: Date.now() };
  db.activities.push(a);
  return a;
}

function seed() {
  const d = emptyDb();
  const now = new Date();
  const D = (n) => isoDate(shiftDays(n, now));
  const T = (n, h = 10, m = 0) => { const x = shiftDays(n, now); x.setHours(h, m, 0, 0); return isoDateTime(x); };

  const co = (name, industry, city, website, phone) => { const c = { id: uid(), name, industry, city, website, phone, createdAt: D(-120) }; d.companies.push(c); return c; };
  const altamira = co('Grupo Altamira', 'Construction', 'Monterrey', 'grupoaltamira.mx', '81 8340 2210');
  const cafe = co('Café Tierra Alta', 'Food & beverage', 'Oaxaca', 'tierraalta.mx', '951 514 0098');
  const bajio = co('Textiles del Bajío', 'Manufacturing', 'León', 'textilesbajio.com', '477 712 4420');
  const clinica = co('Clínica Santa Fe', 'Healthcare', 'Ciudad de México', 'clinicasantafe.mx', '55 5292 8800');
  const peninsular = co('Logística Peninsular', 'Logistics', 'Mérida', 'logpeninsular.mx', '999 926 1170');
  const nube = co('Estudio Nube', 'Design & marketing', 'Guadalajara', 'estudionube.mx', '33 3615 7781');
  const marina = co('Hotel Casa Marina', 'Hospitality', 'Puerto Vallarta', 'casamarina.mx', '322 222 4040');
  const hidalgo = co('Ferretería Hidalgo', 'Retail', 'Puebla', 'ferreteriahidalgo.mx', '222 246 1032');

  const ct = (name, type, company, title, email, phone, source, created) => {
    const c = { id: uid(), name, type, companyId: company?.id || '', title, email, phone, source, notes: '', createdAt: D(created) };
    d.contacts.push(c); return c;
  };
  const mariana = ct('Mariana Ortega', 'client', altamira, 'Procurement director', 'mariana.ortega@grupoaltamira.mx', '81 1234 5678', 'Referral', -95);
  const diego = ct('Diego Ramírez', 'lead', cafe, 'Owner', 'diego@tierraalta.mx', '951 120 3344', 'Event', -12);
  const sofia = ct('Sofía Hernández', 'lead', bajio, 'Operations manager', 's.hernandez@textilesbajio.com', '477 300 1122', 'Website', -20);
  const luis = ct('Luis Fernando Castro', 'client', clinica, 'Administrator', 'lcastro@clinicasantafe.mx', '55 4100 2290', 'Partner', -150);
  const ana = ct('Ana Lucía Méndez', 'lead', peninsular, 'Head of logistics', 'ana.mendez@logpeninsular.mx', '999 410 7788', 'Cold call', -8);
  const jorge = ct('Jorge Villalobos', 'lead', nube, 'Creative director', 'jorge@estudionube.mx', '33 1820 6655', 'Social media', -30);
  const valeria = ct('Valeria Torres', 'client', marina, 'General manager', 'vtorres@casamarina.mx', '322 150 9001', 'Referral', -210);
  const ricardo = ct('Ricardo Salinas', 'lead', hidalgo, 'Owner', 'ricardo@ferreteriahidalgo.mx', '222 330 4471', 'Website', -4);
  const paola = ct('Paola Jiménez', 'contact', altamira, 'Executive assistant', 'paola.j@grupoaltamira.mx', '81 1234 5000', 'Referral', -90);
  const emilio = ct('Emilio Navarro', 'lead', null, 'Freelance architect', 'emilio.navarro@gmail.com', '55 6677 8899', 'Referral', -2);
  const camila = ct('Camila Rojas', 'lead', clinica, 'Marketing lead', 'crojas@clinicasantafe.mx', '55 4100 2301', 'Partner', -15);
  const andres = ct('Andrés Gutiérrez', 'contact', peninsular, 'Finance', 'agutierrez@logpeninsular.mx', '999 410 7700', 'Cold call', -8);
  const fernanda = ct('Fernanda Luna', 'lead', marina, 'Events coordinator', 'eventos@casamarina.mx', '322 150 9020', 'Referral', -25);
  const tomas = ct('Tomás Aguilar', 'client', bajio, 'CEO', 'taguilar@textilesbajio.com', '477 712 4400', 'Event', -180);

  const dl = (title, contact, value, stage, close, created) => {
    const x = { id: uid(), title, contactId: contact.id, value, stage, expectedClose: D(close), createdAt: D(created), stageAt: D(Math.min(0, created + 3)) };
    if (stage === 'won') x.closedAt = D(close);
    d.deals.push(x); return x;
  };
  dl('Site supervision retainer 2027', mariana, 480000, 'negotiation', 9, -40);
  dl('Warehouse expansion study', mariana, 215000, 'won', -18, -80);
  dl('Coffee shop POS + inventory', diego, 38500, 'qualified', 21, -10);
  dl('Production line audit', sofia, 126000, 'proposal', 14, -18);
  dl('Patient portal redesign', luis, 342000, 'won', -35, -120);
  dl('Annual maintenance contract', luis, 96000, 'negotiation', 5, -25);
  dl('Fleet routing pilot', ana, 165000, 'new', 45, -7);
  dl('Brand refresh collaboration', jorge, 72000, 'qualified', 30, -26);
  dl('Booking engine integration', valeria, 254000, 'proposal', 18, -22);
  dl('Hotel loyalty program', valeria, 610000, 'won', -60, -190);
  dl('E-commerce catalog', ricardo, 54000, 'new', 40, -3);
  dl('Residential project pitch', emilio, 28000, 'new', 60, -1);
  dl('Clinic campaign landing pages', camila, 47500, 'proposal', -2, -14);
  dl('Wedding season package', fernanda, 118000, 'qualified', 25, -20);
  dl('Uniform supply chain dashboard', tomas, 189000, 'negotiation', 12, -35);

  const ac = (c, type, text, at) => d.activities.push({ id: uid(), contactId: c.id, type, text, at });
  ac(mariana, 'meeting', 'On-site walkthrough at the Apodaca warehouse. Wants supervision coverage for 3 sites.', T(-6, 11));
  ac(mariana, 'email', 'Sent revised retainer proposal with tiered hours.', T(-2, 16, 20));
  ac(mariana, 'call', 'Asked for 8% discount on annual prepay. Said I would confirm by Friday.', T(-1, 13, 5));
  ac(diego, 'call', 'Intro call. 2 locations, currently using spreadsheets for inventory.', T(-11, 10, 30));
  ac(diego, 'note', 'Very price-sensitive; mentioned a competitor quote around $30k.', T(-11, 10, 50));
  ac(sofia, 'email', 'Shared case study from a similar textile plant.', T(-16, 9, 15));
  ac(sofia, 'meeting', 'Video call with plant team. Main pain: unplanned downtime on line 2.', T(-9, 12));
  ac(luis, 'call', 'Renewal check-in. Happy with the portal; wants maintenance included.', T(-5, 17));
  ac(ana, 'call', 'Cold call — interested, asked for a pilot scope on 12 trucks.', T(-7, 11, 40));
  ac(jorge, 'email', 'Sent portfolio and two references.', T(-20, 15));
  ac(jorge, 'note', 'Follow up after their holiday campaign wraps.', T(-14, 9));
  ac(valeria, 'meeting', 'Quarterly review. Loyalty program is up 22% in repeat bookings.', T(-12, 13));
  ac(valeria, 'email', 'Booking engine proposal sent, waiting on IT review.', T(-3, 10, 10));
  ac(ricardo, 'note', 'Came in via website form. Wants online catalog of ~2,000 SKUs.', T(-4, 18, 22));
  ac(emilio, 'call', 'Referred by Mariana. Small project, potential for more.', T(-1, 9, 45));
  ac(camila, 'email', 'Sent landing page proposal. Close date slipped, need a nudge.', T(-6, 14));
  ac(fernanda, 'meeting', 'Visited the venue; 14 weddings booked for spring.', T(-10, 16));
  ac(tomas, 'call', 'Wants dashboard ready before Q1 board meeting.', T(-4, 12, 30));

  const tk = (title, c, due, kind = 'call', done = false) => d.tasks.push({ id: uid(), title, contactId: c?.id || '', due: D(due), kind, done, createdAt: D(-5) });
  tk('Confirm discount decision', mariana, 0, 'call');
  tk('Send pricing comparison vs. competitor', diego, 0, 'email');
  tk('Nudge on landing page proposal', camila, -2, 'call');
  tk('Book discovery call', ricardo, 0, 'call');
  tk('Send pilot scope document', ana, -1, 'email');
  tk('Follow up on IT review', valeria, 2, 'email');
  tk('Prepare dashboard demo', tomas, 3, 'meeting');
  tk('Check in after campaign', jorge, 6, 'call');
  tk('Draft renewal contract', luis, 1, 'todo');
  tk('Send venue package PDF', fernanda, 4, 'email');
  tk('Thank-you note for referral', mariana, -3, 'email', true);
  tk('Intro email with portfolio', emilio, -1, 'email', true);

  const mk = (off) => { const x = new Date(now); x.setDate(1); x.setMonth(x.getMonth() + off); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}`; };
  const ret = (c, fee, since, day, scope, items, status = 'active') => {
    c.retainer = { fee, status, startDate: D(since), billingDay: day, scope };
    c.deliverables = items.map(([name, perMonth, cur, prev, notes]) => ({
      id: uid(), name, perMonth, notes: notes || '',
      done: { ...(prev ? { [mk(-1)]: prev } : {}), ...(cur ? { [mk(0)]: cur } : {}) },
    }));
  };
  ret(mariana, 38000, -300, 1, 'Social media management and paid ads for Grupo Altamira.',
    [['Instagram posts', 12, 7, 12, '3 per week'], ['Reels / short videos', 4, 1, 4], ['Meta Ads campaigns', 2, 2, 2]]);
  ret(valeria, 45000, -200, 5, 'Full digital marketing: content, SEO and a monthly report.',
    [['Instagram posts', 16, 9, 15], ['Blog articles', 4, 1, 4, 'SEO-focused'], ['SEO report', 1, 0, 1], ['Newsletter', 2, 1, 2]]);
  ret(luis, 22000, -140, 15, 'Website maintenance and Google Ads.',
    [['Website updates', 4, 3, 4], ['Google Ads management', 1, 1, 1]]);
  const sched = (c, name, dueDay) => { const x = c.deliverables.find(d => d.name === name); x.schedule = 'deadline'; x.dueDay = dueDay; };
  sched(valeria, 'SEO report', 5);
  sched(mariana, 'Meta Ads campaigns', 3);
  d.services = standardServices();
  d.services.push(...standardPackages(d.services));
  d.settings = [{ id: 'business', name: 'Silverback', legalName: '', rfc: '', email: '', phone: '', address: '', website: '', bank: '', terms: DEFAULT_TERMS, termsEn: DEFAULT_TERMS_EN, validDays: 15, lang: 'es' }];
  const svc = (name) => d.services.find(s => s.name === name);
  let qn = 0;
  const quote = (contact, title, status, dateOff, iva, lines, discount = 0, lang = 'es') => {
    const q = { id: uid(), number: `COT-${now.getFullYear()}-${String(++qn).padStart(3, '0')}`, contactId: contact.id, lang, title, date: D(dateOff), validDays: 15,
      status, iva, discount, notes: '', createdAt: D(dateOff),
      items: lines.map(([name, qty, price]) => { const s = svc(name), t = svcText(s, lang); return { id: uid(), serviceId: s.id, name: t.name, description: t.description, qty, unit: t.unit, price: price ?? s.price }; }) };
    if (lang === 'en') contact.quoteLang = 'en';
    d.quotes.push(q); return q;
  };
  quote(fernanda, 'Wedding season videos', 'accepted', -40, true, [['Video comercial', 1], ['Reel / video corto', 6], ['Sesión de fotos', 1]], 3000, 'en');
  quote(sofia, 'Lanzamiento de línea textil en redes', 'sent', -6, true, [['Video para anuncios', 4], ['Administración de Meta Ads', 3], ['Carrusel', 8]]);
  quote(jorge, 'Marca personal del director creativo', 'sent', -3, false, [['Estrategia de marca personal', 1], ['Video talking head', 8], ['Gestión de marca personal', 3]]);
  quote(diego, 'Fotos de menú y campaña local', 'draft', -1, true, [['Sesión de fotos', 1], ['Posts para redes sociales', 12], ['Administración de Google Ads', 2]]);
  ret(tomas, 18000, -90, 10, 'Monthly carousels for LinkedIn and Instagram.', [['Carousels', 6, 0, 6]], 'paused');
  return d;
}

/* ============================== UI state ============================== */
const ui = {
  view: 'overview', peopleType: 'all',
  pipe: { q: '', company: '', close: '' },
  people: { q: '', company: '', source: '', sort: 'recent' },
  companies: { q: '', industry: '' },
  tasks: { q: '', status: 'open' },
  quotes: { q: '', status: 'all', tab: 'list' },
  quoteId: null,             // quote open in the editor
  drawer: null,               // { kind: 'contact'|'company', id }
  composerType: 'call',
};

function commit(msg) {
  if (!ready) { toast('Still loading your data — try again in a moment'); return; }
  persist();
  render();
  if (msg) toast(msg);
}

/* ============================== Routing ============================== */
function route() {
  const h = location.hash.replace(/^#/, '') || 'overview';
  const people = { people: 'all', leads: 'lead', clients: 'client', contacts: 'contact' };
  if (people[h]) { ui.view = 'people'; ui.peopleType = people[h]; }
  else ui.view = ['overview', 'pipeline', 'retainers', 'companies', 'tasks', 'quotes'].includes(h) ? h : 'overview';
  render();
  $('#view').scrollTop = 0;
}

/* ============================== Render ============================== */
function render() {
  const titles = {
    overview: ['Today', 'Overview'],
    pipeline: ['Sales', 'Pipeline'],
    people: ['People', { lead: 'Leads', client: 'Clients', contact: 'Contacts', all: 'All contacts' }[ui.peopleType]],
    retainers: ['Recurring work', 'Monthly retainers'],
    companies: ['Accounts', 'Companies'],
    tasks: ['Work', 'Tasks & follow-ups'],
    quotes: ['Sales', ui.quoteId && byId('quotes', ui.quoteId) ? 'Quote' : 'Quotes'],
  };
  const [eb, t] = titles[ui.view];
  $('#page-eyebrow').textContent = ui.view === 'overview' ? new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : eb;
  $('#page-title').textContent = t;
  document.title = `${t} · Silverback CRM`;

  const navKey = ui.view === 'people' ? PEOPLE_HASH[ui.peopleType] : ui.view;
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.view === navKey));
  $('#nc-lead').textContent = db.contacts.filter(c => c.type === 'lead').length;
  $('#nc-client').textContent = db.contacts.filter(c => c.type === 'client').length;
  $('#nc-all').textContent = db.contacts.length;
  $('#nc-co').textContent = db.companies.length;
  const late = overdueCount(), nr = $('#nc-ret');
  nr.textContent = late || db.contacts.filter(isActiveRetainer).length;
  nr.classList.toggle('hot', late > 0);
  nr.title = late ? `${late} deliverable${late === 1 ? '' : 's'} overdue` : 'Active retainers';
  const qs = db.quotes.filter(q => q.status === 'sent').length;
  $('#nc-quotes').textContent = qs || '';
  $('#nc-quotes').title = qs ? `${qs} sent, waiting for an answer` : '';
  const due = dueTasks().length;
  $('#nc-tasks').textContent = due || '';
  $('#nc-tasks').title = due ? `${due} due today or overdue` : '';

  const act = document.activeElement;
  const fkey = act?.dataset?.filter, fpos = fkey && act.tagName === 'INPUT' ? act.selectionStart : null;
  // keep the caret in an editor field when the page re-renders (e.g. a change arrives from another device)
  const keepId = !fkey && act?.id && $('#view').contains(act) ? act.id : null;
  let kpos = null; try { if (keepId && act.selectionStart != null) kpos = [act.selectionStart, act.selectionEnd]; } catch (e) { kpos = null; }
  const v = $('#view');
  v.innerHTML = ({ overview: viewOverview, pipeline: viewPipeline, people: viewPeople, retainers: viewRetainers, companies: viewCompanies, tasks: viewTasks, quotes: viewQuotes })[ui.view]();
  if (keepId) { const n = document.getElementById(keepId); if (n && n !== document.activeElement) { n.focus(); try { if (kpos) n.setSelectionRange(kpos[0], kpos[1]); } catch (e) { /* not a text field */ } } }
  if (ui.view === 'pipeline') bindBoard();
  renderDrawer();
  if (fkey) { const n = $(`[data-filter="${fkey}"]`); if (n) { n.focus(); if (fpos != null) n.setSelectionRange(fpos, fpos); } }
  showSaveState();
}

/* ---------- Stats ---------- */
function computeStats() {
  const leads = db.contacts.filter(c => c.type === 'lead');
  const recentLeads = leads.filter(c => c.createdAt && daysBetween(c.createdAt, today()) <= 30).length;
  const open = db.deals.filter(d => d.stage !== 'won');
  const won = db.deals.filter(d => d.stage === 'won');
  const pipeline = sum(open, d => d.value);
  const weighted = sum(open, d => d.value * STAGE[d.stage].p);
  return { leads: leads.length, recentLeads, open: open.length, avg: open.length ? pipeline / open.length : 0, pipeline, weighted, won: won.length, wonValue: sum(won, d => d.value) };
}
function statCards() {
  const s = computeStats();
  return `<div class="stats" data-testid="stats">
    <div class="stat" style="--c:var(--t-lead)" data-stat="leads">
      <div class="stat-label">${icon('spark')}Total leads</div>
      <div class="stat-value">${s.leads}</div>
      <div class="stat-sub"><b>+${s.recentLeads}</b> in the last 30 days</div>
    </div>
    <div class="stat" style="--c:var(--s-proposal)" data-stat="open">
      <div class="stat-label">${icon('columns')}Open deals</div>
      <div class="stat-value">${s.open}</div>
      <div class="stat-sub">Avg. ticket <b>${money(s.avg)}</b></div>
    </div>
    <div class="stat" style="--c:var(--accent)" data-stat="pipeline">
      <div class="stat-label">${icon('trend')}Pipeline value</div>
      <div class="stat-value">${money(s.pipeline)}<span class="cur">MXN</span></div>
      <div class="stat-sub">Weighted forecast <b>${money(s.weighted)}</b></div>
    </div>
    <div class="stat" style="--c:var(--s-won)" data-stat="won">
      <div class="stat-label">${icon('trophy')}Won deals</div>
      <div class="stat-value">${s.won}</div>
      <div class="stat-sub">Closed revenue <b>${money(s.wonValue)}</b></div>
    </div>
  </div>`;
}

/* ---------- Overview ---------- */
function dueTasks() {
  const t = today();
  return db.tasks.filter(x => !x.done && x.due && x.due <= t).sort((a, b) => a.due.localeCompare(b.due));
}
function followUpList(limit) {
  const items = dueTasks();
  if (!items.length) return `<div class="empty"><strong>You're all caught up</strong>No follow-ups due today.</div>`;
  return items.slice(0, limit || items.length).map(t => {
    const c = byId('contacts', t.contactId);
    const co = companyOf(c);
    const late = t.due < today();
    return `<div class="fu" data-testid="followup">
      ${c ? avatar(c) : `<span class="avatar">${icon('check')}</span>`}
      <div class="fu-main">
        <div class="fu-name">${c ? `<button data-action="open-contact" data-id="${c.id}">${esc(c.name)}</button>` : 'No contact'} ${co ? `<span class="muted">· ${esc(co.name)}</span>` : ''}</div>
        <div class="fu-task">${esc(TASK_KINDS[t.kind] || 'To-do')}: ${esc(t.title)}</div>
      </div>
      <span class="badge ${late ? 'late' : 'today'}">${esc(relDay(t.due))}</span>
      <div class="fu-actions">
        ${c && c.phone ? `<a class="icon-btn" href="tel:${esc(c.phone.replace(/\s/g, ''))}" title="Call ${esc(c.phone)}" aria-label="Call ${esc(c.name)}">${icon('phone')}</a>` : ''}
        ${c && c.email ? `<a class="icon-btn" href="mailto:${esc(c.email)}" title="Email ${esc(c.email)}" aria-label="Email ${esc(c.name)}">${icon('mail')}</a>` : ''}
        <button class="icon-btn" data-action="toggle-task" data-id="${t.id}" title="Mark done" aria-label="Mark “${esc(t.title)}” done">${icon('check')}</button>
      </div>
    </div>`;
  }).join('');
}
function feed(acts, showWho) {
  if (!acts.length) return `<div class="empty">No activity yet.</div>`;
  return `<ul class="feed">${acts.map(a => {
    const k = ACTS[a.type] || ACTS.note; const c = byId('contacts', a.contactId);
    return `<li data-testid="activity">
      <span class="act-ico" style="--c:${k.color}">${icon(k.icon)}</span>
      <div>
        <div class="act-head">${!showWho ? `<button class="icon-btn act-del" data-action="delete-activity" data-id="${a.id}" title="Delete entry" aria-label="Delete entry">${icon('trash')}</button>` : ''}
          <b>${esc(k.name)}</b>${showWho && c ? ` with <button class="link-btn" data-action="open-contact" data-id="${c.id}">${esc(c.name)}</button>` : ''} · ${esc(fmtDate(a.at))}, ${esc(fmtTime(a.at))}</div>
        <div class="act-text">${esc(a.text)}</div>
      </div></li>`;
  }).join('')}</ul>`;
}
function welcome() {
  if (!ready || db.contacts.length || db.companies.length || db.deals.length) return '';
  return `<div class="panel welcome" data-testid="welcome">
    <img src="assets/emblem.png" alt="" width="72" height="72">
    <div class="welcome-text"><h2>Welcome to Silverback CRM</h2>
      <p>Your CRM is empty. Add your first lead to get started, or load sample data to explore every feature first (you can erase it later from the sidebar).</p>
      <div class="welcome-actions">
        <button class="btn primary" data-action="new-contact" data-type="lead">${icon('plus')}Add your first lead</button>
        <button class="btn" data-action="load-sample">${icon('refresh')}Load sample data</button>
      </div></div></div>`;
}
function viewOverview() {
  const open = db.deals.filter(d => d.stage !== 'won');
  const max = Math.max(1, ...STAGES.map(s => sum(db.deals.filter(d => d.stage === s.id), d => d.value)));
  const recent = [...db.activities].sort(byNewest).slice(0, 8);
  const closingSoon = open.filter(d => d.expectedClose && daysBetween(today(), d.expectedClose) <= 14).sort((a, b) => a.expectedClose.localeCompare(b.expectedClose));
  return `${welcome()}${statCards()}
  <div class="grid-2">
    <div class="stack">
      ${db.contacts.some(isActiveRetainer) ? productionDuePanel(8) : ''}
      <div class="panel" data-testid="followups-panel">
        <div class="panel-head">${icon('bell')}<h2>Follow up today</h2><span class="sub">${dueTasks().length} due</span>
          <span class="right"><a class="btn sm ghost" href="#tasks">All tasks ${icon('arrow')}</a></span></div>
        <div class="panel-body">${followUpList(8)}</div>
      </div>
      <div class="panel">
        <div class="panel-head">${icon('calendar')}<h2>Closing in the next 2 weeks</h2></div>
        <div class="panel-body">${closingSoon.length ? closingSoon.map(d => miniDeal(d, true)).join('') : '<div class="empty">Nothing closing soon.</div>'}</div>
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head">${icon('columns')}<h2>Pipeline by stage</h2><span class="right"><a class="btn sm ghost" href="#pipeline">Open board ${icon('arrow')}</a></span></div>
        <div class="panel-body">${STAGES.map(s => {
          const ds = db.deals.filter(d => d.stage === s.id); const v = sum(ds, d => d.value);
          return `<div class="stage-row" style="--c:${s.color}"><span class="name"><span class="dot"></span>${s.name}</span>
            <span class="bar"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span>
            <span class="amt">${money(v)} <span class="muted">· ${ds.length}</span></span></div>`;
        }).join('')}</div>
      </div>
      ${retainerOverview()}
      <div class="panel">
        <div class="panel-head">${icon('note')}<h2>Recent activity</h2></div>
        <div class="panel-body">${feed(recent, true)}</div>
      </div>
    </div>
  </div>`;
}
function miniDeal(d, withDate) {
  const c = contactOfDeal(d); const late = d.stage !== 'won' && d.expectedClose && d.expectedClose < today();
  return `<div class="mini-deal" data-action="edit-deal" data-id="${d.id}" role="button" tabindex="0">
    <div class="t">${esc(d.title)}<div class="muted" style="font-weight:400;font-size:12.5px">${c ? esc(c.name) : '—'}${withDate ? ` · <span class="${late ? 'mono' : ''}" style="${late ? 'color:var(--danger)' : ''}">${esc(relDay(d.expectedClose))}</span>` : ''}</div></div>
    ${stagePill(d.stage)}<span class="v">${money(d.value)}</span></div>`;
}

/* ---------- Pipeline ---------- */
function filteredDeals() {
  const f = ui.pipe; const q = norm(f.q); const t = today();
  return db.deals.filter(d => {
    const c = contactOfDeal(d); const co = companyOf(c);
    if (q && !norm([d.title, c?.name, co?.name].join(' ')).includes(q)) return false;
    if (f.company && co?.id !== f.company) return false;
    if (f.close === 'overdue' && !(d.stage !== 'won' && d.expectedClose < t)) return false;
    if (f.close === '30' && !(d.expectedClose >= t && daysBetween(t, d.expectedClose) <= 30)) return false;
    if (f.close === 'big' && d.value < 100000) return false;
    return true;
  });
}
function companyOptions(sel, emptyLabel = 'All companies') {
  return `<option value="">${emptyLabel}</option>` + [...db.companies].sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.id}" ${sel === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}
function viewPipeline() {
  const f = ui.pipe; const deals = filteredDeals();
  const filtering = f.q || f.company || f.close;
  const max = Math.max(1, ...STAGES.map(s => sum(deals.filter(d => d.stage === s.id), d => d.value)));
  return `${statCards()}
  <div class="toolbar">
    <div class="filter-search">${icon('search')}<input class="input" data-filter="pipe.q" value="${esc(f.q)}" placeholder="Filter deals…" aria-label="Filter deals"></div>
    <select class="input" data-filter="pipe.company" aria-label="Company">${companyOptions(f.company)}</select>
    <select class="input" data-filter="pipe.close" aria-label="Close date">
      <option value="">Any close date</option>
      <option value="30" ${f.close === '30' ? 'selected' : ''}>Closing in 30 days</option>
      <option value="overdue" ${f.close === 'overdue' ? 'selected' : ''}>Past close date</option>
      <option value="big" ${f.close === 'big' ? 'selected' : ''}>Over $100,000</option>
    </select>
    ${filtering ? `<button class="link-btn" data-action="clear-filters" data-scope="pipe">Clear filters</button>` : ''}
    <span class="grow"></span>
    <span class="result-count">${deals.length} deal${deals.length === 1 ? '' : 's'} · drag cards between stages</span>
    <button class="btn" data-action="new-deal">${icon('plus')}Add deal</button>
  </div>
  <div class="board" data-testid="board">${STAGES.map((s, i) => {
    const ds = deals.filter(d => d.stage === s.id).sort((a, b) => b.value - a.value);
    const total = sum(ds, d => d.value);
    return `<section class="col" data-stage="${s.id}" style="--c:${s.color}" aria-label="${s.name}">
      <header class="col-head">
        <div class="col-title"><span class="dot"></span>${s.name}<span class="count" data-testid="count-${s.id}">${ds.length}</span></div>
        <div class="col-total" data-testid="total-${s.id}">${money(total)}<small>MXN</small></div>
        <div class="col-bar"><i style="width:${(total / max * 100).toFixed(1)}%"></i></div>
      </header>
      <div class="col-body">
        ${ds.map(d => dealCard(d, STAGES[i + 1])).join('') || `<div class="col-empty">Drop a deal here</div>`}
        <button class="col-add" data-action="new-deal" data-stage="${s.id}">+ Add deal</button>
      </div>
    </section>`;
  }).join('')}</div>`;
}
function dealCard(d, next) {
  const c = contactOfDeal(d); const co = companyOf(c);
  const late = d.stage !== 'won' && d.expectedClose && d.expectedClose < today();
  return `<article class="deal" draggable="true" data-deal="${d.id}" style="--c:${STAGE[d.stage].color}" tabindex="0" aria-label="${esc(d.title)}, ${money(d.value)}">
    <div class="deal-title">${esc(d.title)}</div>
    <div class="deal-meta">${esc(co?.name || 'No company')} · ${esc(c?.name || 'No contact')}</div>
    <div class="deal-foot">
      <span class="deal-value" data-testid="deal-value">${money(d.value)}</span>
      <span class="deal-date ${late ? 'late' : ''}" title="Expected close">${d.stage === 'won' ? 'Won ' + esc(fmtDate(d.closedAt || d.expectedClose)) : esc(relDay(d.expectedClose))}</span>
    </div>
    ${next ? `<button class="icon-btn advance" data-action="advance-deal" data-id="${d.id}" title="Move to ${next.name}" aria-label="Move ${esc(d.title)} to ${next.name}">${icon('arrow')}</button>` : ''}
  </article>`;
}
function bindBoard() {
  let dragId = null;
  $$('.deal').forEach(card => {
    card.addEventListener('dragstart', e => {
      dragId = card.dataset.deal;
      e.dataTransfer.setData('text/plain', dragId);
      e.dataTransfer.effectAllowed = 'move';
      requestAnimationFrame(() => card.classList.add('dragging'));
    });
    card.addEventListener('dragend', () => { card.classList.remove('dragging'); $$('.col.over').forEach(c => c.classList.remove('over')); });
    card.addEventListener('click', e => { if (!e.target.closest('[data-action]')) editDeal(card.dataset.deal); });
    card.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === card) editDeal(card.dataset.deal); });
  });
  $$('.col').forEach(col => {
    col.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; col.classList.add('over'); });
    col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); });
    col.addEventListener('drop', e => {
      e.preventDefault(); col.classList.remove('over');
      const id = e.dataTransfer.getData('text/plain') || dragId;
      if (id) moveDeal(id, col.dataset.stage);
    });
  });
}
function moveDeal(id, stage) {
  const d = byId('deals', id);
  if (!d || d.stage === stage || !STAGE[stage]) return;
  const from = STAGE[d.stage].name;
  d.stage = stage; d.stageAt = today();
  if (stage === 'won') d.closedAt = today(); else delete d.closedAt;
  let msg = `“${d.title}” moved to ${STAGE[stage].name}`;
  if (d.contactId) {
    logActivity(d.contactId, 'stage', `“${d.title}” moved from ${from} to ${STAGE[stage].name} (${money(d.value)})`);
    const c = byId('contacts', d.contactId);
    if (stage === 'won' && c && c.type !== 'client') { c.type = 'client'; msg += ` · ${c.name} is now a client`; }
  }
  commit(msg);
}

/* ---------- People ---------- */
function viewPeople() {
  const f = ui.people; const q = norm(f.q); const type = ui.peopleType;
  const counts = { all: db.contacts.length, lead: 0, client: 0, contact: 0 };
  db.contacts.forEach(c => counts[c.type]++);
  let list = db.contacts.filter(c => {
    if (type !== 'all' && c.type !== type) return false;
    const co = companyOf(c);
    if (q && !norm([c.name, c.email, c.phone, c.title, co?.name, c.source].join(' ')).includes(q)) return false;
    if (f.company && c.companyId !== f.company) return false;
    if (f.source && c.source !== f.source) return false;
    return true;
  });
  const openVal = (c) => sum(dealsOfContact(c.id).filter(d => d.stage !== 'won'), d => d.value);
  const sorters = {
    recent: (a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''),
    name: (a, b) => a.name.localeCompare(b.name),
    value: (a, b) => openVal(b) - openVal(a),
    activity: (a, b) => (lastActivity(b.id)?.at || '').localeCompare(lastActivity(a.id)?.at || ''),
  };
  list.sort(sorters[f.sort] || sorters.recent);
  const filtering = f.q || f.company || f.source;
  const newType = type === 'all' ? 'contact' : type;
  return `
  <div class="toolbar">
    <div class="tabs" role="tablist">
      ${['all', 'lead', 'client', 'contact'].map(t => `<a class="tab ${type === t ? 'on' : ''}" role="tab" aria-selected="${type === t}" href="#${PEOPLE_HASH[t]}">${t === 'all' ? 'All' : TYPES[t].name + 's'} <span class="n">${counts[t]}</span></a>`).join('')}
    </div>
    <div class="filter-search">${icon('search')}<input class="input" data-filter="people.q" value="${esc(f.q)}" placeholder="Name, email, phone…" aria-label="Filter people"></div>
    <select class="input" data-filter="people.company" aria-label="Company">${companyOptions(f.company)}</select>
    <select class="input" data-filter="people.source" aria-label="Source"><option value="">All sources</option>${SOURCES.map(s => `<option ${f.source === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <select class="input" data-filter="people.sort" aria-label="Sort">
      ${[['recent', 'Newest first'], ['name', 'Name A–Z'], ['value', 'Open pipeline'], ['activity', 'Last activity']].map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select>
    ${filtering ? `<button class="link-btn" data-action="clear-filters" data-scope="people">Clear filters</button>` : ''}
    <span class="grow"></span>
    <span class="result-count">${list.length} shown</span>
    <button class="btn" data-action="new-contact" data-type="${newType}">${icon('plus')}Add ${TYPES[newType].name.toLowerCase()}</button>
  </div>
  ${list.length ? `<div class="table-wrap"><table data-testid="people-table">
    <thead><tr><th>Name</th><th>Type</th><th>Company</th><th>Phone</th><th>Source</th><th>Last activity</th><th>Next task</th><th class="num">Open pipeline</th></tr></thead>
    <tbody>${list.map(c => {
      const co = companyOf(c); const la = lastActivity(c.id); const nt = openTasksOf(c.id)[0]; const ov = openVal(c);
      return `<tr data-action="open-contact" data-id="${c.id}" tabindex="0">
        <td><div class="who">${avatar(c)}<div><div class="who-name">${esc(c.name)}</div><div class="who-sub">${esc(c.email || c.title || '')}</div></div></div></td>
        <td>${typePill(c.type)}${c.retainer ? ` <span class="badge" title="Monthly retainer">${icon('repeat')}Retainer</span>` : ''}</td>
        <td>${co ? esc(co.name) : '<span class="muted">—</span>'}</td>
        <td class="mono" style="font-size:12.5px;white-space:nowrap">${esc(c.phone || '—')}</td>
        <td class="muted">${esc(c.source || '—')}</td>
        <td>${la ? `<span class="muted">${esc(ACTS[la.type]?.name)} · ${esc(fmtDate(la.at))}</span>` : '<span class="muted">—</span>'}</td>
        <td>${nt ? `<span class="badge ${nt.due < today() ? 'late' : nt.due === today() ? 'today' : ''}">${esc(relDay(nt.due))}</span>` : '<span class="muted">—</span>'}</td>
        <td class="num">${ov ? money(ov) : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('')}</tbody></table></div>`
  : `<div class="panel"><div class="empty"><strong>No one matches</strong>${filtering ? 'Try clearing the filters.' : 'Add your first one with the button above.'}</div></div>`}`;
}

/* ---------- Companies ---------- */
function viewCompanies() {
  const f = ui.companies; const q = norm(f.q);
  const list = db.companies.filter(c => {
    if (q && !norm([c.name, c.industry, c.city, c.website].join(' ')).includes(q)) return false;
    if (f.industry && c.industry !== f.industry) return false;
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name));
  const industries = [...new Set(db.companies.map(c => c.industry).filter(Boolean))].sort();
  return `
  <div class="toolbar">
    <div class="filter-search">${icon('search')}<input class="input" data-filter="companies.q" value="${esc(f.q)}" placeholder="Name, city, industry…" aria-label="Filter companies"></div>
    <select class="input" data-filter="companies.industry" aria-label="Industry"><option value="">All industries</option>${industries.map(i => `<option ${f.industry === i ? 'selected' : ''}>${esc(i)}</option>`).join('')}</select>
    ${f.q || f.industry ? `<button class="link-btn" data-action="clear-filters" data-scope="companies">Clear filters</button>` : ''}
    <span class="grow"></span>
    <span class="result-count">${list.length} shown</span>
    <button class="btn" data-action="new-company">${icon('plus')}Add company</button>
  </div>
  ${list.length ? `<div class="table-wrap"><table data-testid="companies-table">
    <thead><tr><th>Company</th><th>Industry</th><th>City</th><th>People</th><th class="num">Open pipeline</th><th class="num">Won</th></tr></thead>
    <tbody>${list.map(c => {
      const ds = dealsOfCompany(c.id); const ppl = contactsOfCompany(c.id);
      const hasClient = ppl.some(p => p.type === 'client');
      return `<tr data-action="open-company" data-id="${c.id}" tabindex="0">
        <td><div class="who"><span class="avatar" style="--c:${avatarColor(c.id)};border-radius:8px">${esc(initials(c.name))}</span><div><div class="who-name">${esc(c.name)}</div><div class="who-sub">${esc(c.website || '')}</div></div></div></td>
        <td>${esc(c.industry || '—')}</td>
        <td>${esc(c.city || '—')}</td>
        <td>${ppl.length} ${hasClient ? typePill('client') : ''}</td>
        <td class="num">${money(sum(ds.filter(d => d.stage !== 'won'), d => d.value))}</td>
        <td class="num">${money(sum(ds.filter(d => d.stage === 'won'), d => d.value))}</td>
      </tr>`;
    }).join('')}</tbody></table></div>`
  : `<div class="panel"><div class="empty"><strong>No companies found</strong></div></div>`}`;
}

/* ---------- Tasks ---------- */
function taskRow(t, showContact = true) {
  const c = byId('contacts', t.contactId); const t0 = today();
  const cls = t.done ? 'done' : !t.due ? '' : t.due < t0 ? 'late' : t.due === t0 ? 'today' : '';
  return `<div class="task-row ${t.done ? 'is-done' : ''}" data-testid="task">
    <button class="check ${t.done ? 'on' : ''}" data-action="toggle-task" data-id="${t.id}" role="checkbox" aria-checked="${t.done}" aria-label="Complete “${esc(t.title)}”">${icon('check')}</button>
    <div class="task-main">
      <div class="task-title">${esc(t.title)}</div>
      <div class="task-sub">${esc(TASK_KINDS[t.kind] || 'To-do')}${showContact && c ? ` · <button data-action="open-contact" data-id="${c.id}">${esc(c.name)}</button>` : ''}</div>
    </div>
    <span class="badge ${cls}">${t.done ? 'Done' : esc(t.due ? relDay(t.due) : 'No date')}</span>
    <button class="icon-btn" data-action="edit-task" data-id="${t.id}" aria-label="Edit task">${icon('edit')}</button>
  </div>`;
}
function viewTasks() {
  const f = ui.tasks; const q = norm(f.q); const t0 = today();
  const statusFn = {
    open: t => !t.done, today: t => !t.done && t.due === t0, overdue: t => !t.done && t.due && t.due < t0,
    upcoming: t => !t.done && t.due > t0, done: t => t.done,
  };
  const counts = Object.fromEntries(Object.entries(statusFn).map(([k, fn]) => [k, db.tasks.filter(fn).length]));
  const list = db.tasks.filter(statusFn[f.status] || statusFn.open).filter(t => {
    if (!q) return true; const c = byId('contacts', t.contactId);
    return norm([t.title, c?.name, companyOf(c)?.name].join(' ')).includes(q);
  }).sort((a, b) => f.status === 'done' ? (b.due || '').localeCompare(a.due || '') : (a.due || '9').localeCompare(b.due || '9'));
  return `<div class="grid-2">
    <div class="panel">
      <div class="panel-head">${icon('check')}<h2>Tasks</h2><span class="right"><button class="btn sm" data-action="new-task">${icon('plus')}New task</button></span></div>
      <div style="padding:12px 16px;border-bottom:1px solid var(--line);display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <div class="tabs" role="tablist">${[['open', 'Open'], ['today', 'Today'], ['overdue', 'Overdue'], ['upcoming', 'Upcoming'], ['done', 'Done']].map(([k, l]) =>
          `<button class="tab ${f.status === k ? 'on' : ''}" role="tab" aria-selected="${f.status === k}" data-action="task-status" data-status="${k}">${l} <span class="n">${counts[k]}</span></button>`).join('')}</div>
        <div class="filter-search">${icon('search')}<input class="input" data-filter="tasks.q" value="${esc(f.q)}" placeholder="Filter tasks…" aria-label="Filter tasks" style="width:180px"></div>
      </div>
      <div data-testid="task-list">${list.length ? list.map(t => taskRow(t)).join('') : '<div class="empty">Nothing here.</div>'}</div>
    </div>
    <div class="stack">
    <div class="panel" data-testid="followups-panel">
      <div class="panel-head">${icon('bell')}<h2>Who to follow up with today</h2><span class="sub">${dueTasks().length}</span></div>
      <div class="panel-body">${followUpList()}</div>
    </div>
    ${db.contacts.some(isActiveRetainer) ? productionDuePanel() : ''}
    </div>
  </div>`;
}

/* ---------- Retainers view ---------- */
function progressCell(c) {
  const p = production(c);
  if (!p.target) return '<span class="muted">No deliverables</span>';
  return `<div class="prog"><span class="prog-bar"><i style="width:${(p.pct * 100).toFixed(0)}%"></i></span><span class="mono">${p.done}/${p.target}</span></div>`;
}
function viewRetainers() {
  const list = retainerClients().sort((a, b) => (isActiveRetainer(b) - isActiveRetainer(a)) || (b.retainer.fee - a.retainer.fee));
  const active = list.filter(isActiveRetainer);
  const tot = active.reduce((a, c) => { const p = production(c); a.t += p.target; a.d += p.done; return a; }, { t: 0, d: 0 });
  const behind = active.filter(clientOverdue).length;
  const late = overdueCount();
  const month = monthName(monthKey());
  return `<div class="stats" data-testid="retainer-stats">
    <div class="stat" style="--c:var(--accent)" data-stat="mrr"><div class="stat-label">${icon('repeat')}Monthly recurring revenue</div>
      <div class="stat-value">${money(mrr())}<span class="cur">MXN</span></div><div class="stat-sub">Per year <b>${money(mrr() * 12)}</b></div></div>
    <div class="stat" style="--c:var(--s-won)" data-stat="retainers"><div class="stat-label">${icon('star')}Active retainers</div>
      <div class="stat-value">${active.length}</div><div class="stat-sub">${list.length - active.length} paused</div></div>
    <div class="stat" style="--c:var(--s-qualified)" data-stat="produced"><div class="stat-label">${icon('check')}Produced in ${esc(month)}</div>
      <div class="stat-value">${tot.d}<span class="cur">of ${tot.t}</span></div><div class="stat-sub"><b>${tot.t ? Math.round(tot.d / tot.t * 100) : 0}%</b> of this month's work</div></div>
    <div class="stat" style="--c:var(--danger)" data-stat="behind"><div class="stat-label">${icon('bell')}Behind schedule</div>
      <div class="stat-value">${behind}</div><div class="stat-sub">${late ? `<b>${late}</b> deliverable${late === 1 ? '' : 's'} overdue` : 'Nothing overdue'}</div></div>
  </div>
  ${list.length ? `<div class="table-wrap"><table data-testid="retainers-table">
    <thead><tr><th>Client</th><th>Status</th><th class="num">Fee / month</th><th>Since</th><th>Bills on</th><th>${esc(month)} production</th><th>Next deadline</th><th></th></tr></thead>
    <tbody>${list.map(c => { const co = companyOf(c); const r = c.retainer; return `<tr data-action="open-contact" data-id="${c.id}" tabindex="0">
      <td><div class="who">${avatar(c)}<div><div class="who-name">${esc(c.name)}</div><div class="who-sub">${esc(co?.name || '')}</div></div></div></td>
      <td><span class="pill" style="--c:${isActiveRetainer(c) ? 'var(--ok)' : 'var(--t-contact)'}">${isActiveRetainer(c) ? 'Active' : 'Paused'}</span></td>
      <td class="num">${money(r.fee)}</td>
      <td class="muted">${esc(fmtDate(r.startDate))}</td>
      <td class="muted">${r.billingDay ? 'Day ' + esc(r.billingDay) : '—'}</td>
      <td>${progressCell(c)}</td>
      <td class="muted">${isActiveRetainer(c) && nextDeadline(c) ? esc(relDay(nextDeadline(c))) : '—'}</td>
      <td>${paceBadge(c)}</td></tr>`; }).join('')}</tbody></table></div>`
  : `<div class="panel"><div class="empty"><strong>No retainers yet</strong>Open a client and choose <b>Set up retainer</b> to record their monthly fee and what you produce for them.</div></div>`}`;
}
function retainerOverview() {
  const active = db.contacts.filter(isActiveRetainer).sort((a, b) => production(a).pct - production(b).pct);
  if (!active.length) return '';
  return `<div class="panel" data-testid="retainer-panel">
    <div class="panel-head">${icon('repeat')}<h2>Retainers · ${money(mrr())}<span class="muted" style="font-weight:400"> / month</span></h2>
      <span class="right"><a class="btn sm ghost" href="#retainers">All retainers ${icon('arrow')}</a></span></div>
    <div class="panel-body">${active.slice(0, 5).map(c => `<div class="ret-row" data-action="open-contact" data-id="${c.id}" role="button" tabindex="0">
      ${avatar(c)}<div class="fu-main"><div class="fu-name">${esc(c.name)}</div>${progressCell(c)}</div>${paceBadge(c)}</div>`).join('')}</div>
  </div>`;
}

/* ---------- Retainer section in the contact panel ---------- */
function retainerSection(c) {
  const r = c.retainer;
  if (!r) return `<div class="section" data-testid="retainer-section"><div class="section-head"><h3>Monthly retainer</h3></div>
    <div class="retainer-empty"><span class="muted">Not on a monthly retainer.</span>
      <button class="btn sm" data-action="edit-retainer" data-id="${c.id}">${icon('repeat')}Set up retainer</button></div></div>`;
  const key = monthKey(); const ds = c.deliverables || [];
  const p = production(c, key); const prev = production(c, monthKey(-1));
  const on = r.status !== 'paused';
  return `<div class="section" data-testid="retainer-section">
    <div class="section-head"><h3>Monthly retainer</h3><span class="right"><button class="btn sm ghost" data-action="edit-retainer" data-id="${c.id}">${icon('edit')}Edit</button></span></div>
    <div class="retainer-card">
      <div><div class="ret-fee" data-testid="retainer-fee">${money(r.fee)}<span class="cur">MXN / month</span></div>
        <div class="muted">Since ${esc(fmtDate(r.startDate))}${r.billingDay ? ` · bills on day ${esc(r.billingDay)}` : ''}</div></div>
      <span class="pill" style="--c:${on ? 'var(--ok)' : 'var(--t-contact)'}">${on ? 'Active' : 'Paused'}</span>
    </div>
    ${r.scope ? `<p class="ret-scope">${esc(r.scope)}</p>` : ''}
    <div class="section-head" style="margin-top:16px"><h3>What we produce · ${esc(monthName(key))}</h3><span class="right mono muted" data-testid="production-total">${p.done}/${p.target}</span></div>
    ${ds.length ? `<div class="panel">${ds.map(d => deliverableRow(c, d, key)).join('')}</div>` : '<div class="muted">Nothing listed yet. Add what you deliver every month.</div>'}
    <div class="ret-foot"><button class="btn sm" data-action="new-deliverable" data-id="${c.id}">${icon('plus')}Add deliverable</button>
      ${prev.target && (r.startDate || '') < monthKey() + '-01' ? `<span class="muted">${esc(monthName(monthKey(-1)))}: ${prev.done} of ${prev.target} delivered</span>` : ''}</div>
  </div>`;
}
function deliverableRow(c, d, key) {
  const n = (d.done || {})[key] || 0;
  const pct = d.perMonth ? Math.min(100, n / d.perMonth * 100) : 0;
  const live = key === monthKey() && isActiveRetainer(c);
  const when = d.schedule === 'deadline' ? `All due by day ${esc(d.dueDay || 'end of month')}` : 'Spread through the month';
  return `<div class="deliv ${n >= d.perMonth ? 'complete' : ''}" data-testid="deliverable">
    <div class="deliv-main"><div class="deliv-name">${esc(d.name)} ${live ? dueBadge(deliverableStatus(c, d)) : ''}</div>
      <div class="task-sub">${when}${d.notes ? ` · ${esc(d.notes)}` : ''}</div>
      <span class="prog-bar"><i style="width:${pct.toFixed(0)}%"></i></span></div>
    <div class="deliv-count mono"><b>${n}</b>/${d.perMonth}</div>
    <div class="stepper">
      <button class="icon-btn" data-action="deliv-step" data-id="${c.id}" data-d="${d.id}" data-step="-1" aria-label="One less ${esc(d.name)}" ${n <= 0 ? 'disabled' : ''}>−</button>
      <button class="icon-btn plus" data-action="deliv-step" data-id="${c.id}" data-d="${d.id}" data-step="1" aria-label="Mark one more ${esc(d.name)} as produced">+</button>
    </div>
    <button class="icon-btn" data-action="edit-deliverable" data-id="${c.id}" data-d="${d.id}" aria-label="Edit ${esc(d.name)}">${icon('edit')}</button>
  </div>`;
}
function editRetainer(id) {
  const c = byId('contacts', id); if (!c) return;
  const r = c.retainer;
  openForm({
    title: r ? `Retainer · ${c.name}` : `Set up retainer · ${c.name}`, submitLabel: r ? 'Save' : 'Start retainer',
    values: r || { status: 'active', startDate: today(), billingDay: new Date().getDate() },
    fields: [
      { name: 'fee', label: 'Monthly fee (MXN)', type: 'number', required: true, placeholder: '25000' },
      { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['paused', 'Paused']] },
      { name: 'startDate', label: 'Start date', type: 'date' },
      { name: 'billingDay', label: 'Billing day of the month', type: 'number', placeholder: '1' },
      { name: 'scope', label: 'Scope of the agreement', type: 'textarea', span: 1, placeholder: 'e.g. Social media management and a monthly SEO report' },
    ],
    onSubmit: (v) => {
      const day = Math.round(v.billingDay);
      v.billingDay = day >= 1 && day <= 31 ? day : '';
      const isNew = !c.retainer;
      c.retainer = { ...v };
      if (isNew) {
        if (c.type !== 'client') c.type = 'client';
        c.deliverables = c.deliverables || [];
        logActivity(c.id, 'note', `Started a monthly retainer at ${money(v.fee)} per month`);
      }
      commit(isNew ? 'Retainer set up — now add what you produce' : 'Retainer saved');
    },
    onDelete: r ? async () => {
      if (!await ask(`End ${c.name}'s retainer? The list of deliverables and its history are removed too.`, 'End retainer')) return;
      delete c.retainer; delete c.deliverables;
      logActivity(c.id, 'note', 'Monthly retainer ended');
      commit('Retainer ended');
    } : null,
  });
}
function editDeliverable(cid, did) {
  const c = byId('contacts', cid); if (!c) return;
  const d = did ? (c.deliverables || []).find(x => x.id === did) : null;
  openForm({
    title: d ? 'Edit deliverable' : `Add deliverable · ${c.name}`, submitLabel: d ? 'Save' : 'Add',
    values: d ? { schedule: 'even', ...d } : { perMonth: 4, schedule: 'even' },
    fields: [
      { name: 'name', label: 'What we produce', required: true, list: DELIV_SUGGEST, span: 1, placeholder: 'e.g. Instagram posts' },
      { name: 'perMonth', label: 'How many per month', type: 'number', required: true },
      { name: 'schedule', label: 'When is it due?', type: 'select', options: [['even', 'Spread evenly through the month'], ['deadline', 'All due by a set day']] },
      { name: 'dueDay', label: 'Due day of the month (for a set day)', type: 'number', placeholder: 'e.g. 25' },
      { name: 'notes', label: 'Details (optional)', placeholder: 'e.g. 3 per week, brand templates' },
    ],
    onSubmit: (v) => {
      const n = Math.max(1, Math.round(v.perMonth));
      const day = Math.round(v.dueDay);
      const when = { schedule: v.schedule === 'deadline' ? 'deadline' : 'even', dueDay: day >= 1 && day <= 31 ? day : '' };
      if (when.schedule === 'deadline' && !when.dueDay) when.dueDay = 28;
      if (d) Object.assign(d, { name: v.name, perMonth: n, notes: v.notes }, when);
      else (c.deliverables = c.deliverables || []).push({ id: uid(), name: v.name, perMonth: n, notes: v.notes, done: {}, ...when });
      commit(d ? 'Deliverable saved' : 'Deliverable added');
    },
    onDelete: d ? async () => {
      if (!await ask(`Remove “${d.name}” from ${c.name}'s retainer?`, 'Remove')) return;
      c.deliverables = c.deliverables.filter(x => x.id !== d.id);
      commit('Deliverable removed');
    } : null,
  });
}

/* ============================== Quotes ============================== */
/* The app is in English. Each quote's document (preview + PDF) is in English or Spanish,
   so it can go to US or Mexican clients. */
const IVA_RATE = 0.16;
const SERVICE_CATS = [['video', 'Video'], ['photo', 'Photography'], ['social', 'Social media'], ['ads', 'Ads campaigns'], ['brand', 'Personal brand'], ['other', 'Other']];
const CAT = Object.fromEntries(SERVICE_CATS);
const LANGS = { en: 'English', es: 'Spanish' };
const QSTATUS = {
  draft: { name: 'Draft', color: 'var(--t-contact)' },
  sent: { name: 'Sent', color: 'var(--s-proposal)' },
  accepted: { name: 'Accepted', color: 'var(--ok)' },
  rejected: { name: 'Rejected', color: 'var(--danger)' },
};
/* Standard price list: [category, Spanish name, Spanish details, Spanish unit, English name, English details, English unit, price]. */
const STANDARD_SERVICES = [
  ['video', 'Video comercial', 'Producción completa: guion, grabación y edición', 'video', 'Commercial video', 'Full production: script, shoot and edit', 'video', 25000],
  ['video', 'Video para anuncios', 'Video corto pensado para Meta Ads o Google Ads', 'video', 'Video for ads', 'Short video made for Meta Ads or Google Ads', 'video', 6000],
  ['video', 'Video talking head', 'Persona hablando a cámara, editado con subtítulos', 'video', 'Talking-head video', 'Person speaking to camera, edited with subtitles', 'video', 3500],
  ['video', 'Reel / video corto', 'Edición vertical para Instagram y TikTok', 'video', 'Reel / short video', 'Vertical edit for Instagram and TikTok', 'video', 2500],
  ['photo', 'Sesión de fotos', 'Media jornada, incluye 20 fotos editadas', 'sesión', 'Photo shoot', 'Half day, includes 20 edited photos', 'shoot', 8000],
  ['photo', 'Foto editada adicional', '', 'foto', 'Additional edited photo', '', 'photo', 350],
  ['social', 'Posts para redes sociales', 'Diseño y copy', 'post', 'Social media posts', 'Design and copy', 'post', 600],
  ['social', 'Carrusel', 'Hasta 10 láminas', 'carrusel', 'Carousel', 'Up to 10 slides', 'carousel', 900],
  ['social', 'Historias', '', 'historia', 'Stories', '', 'story', 250],
  ['social', 'Community management', 'Publicación y respuesta a comentarios y mensajes', 'mes', 'Community management', 'Posting and replying to comments and messages', 'month', 6000],
  ['ads', 'Administración de Meta Ads', 'Facebook e Instagram, incluye reporte mensual', 'mes', 'Meta Ads management', 'Facebook and Instagram, includes a monthly report', 'month', 7000],
  ['ads', 'Administración de Google Ads', 'Búsqueda y display, incluye reporte mensual', 'mes', 'Google Ads management', 'Search and display, includes a monthly report', 'month', 8000],
  ['ads', 'Configuración de campaña', 'Estructura, públicos y anuncios', 'campaña', 'Campaign setup', 'Structure, audiences and ads', 'campaign', 4000],
  ['brand', 'Estrategia de marca personal', 'Posicionamiento, tono y plan de contenido', 'proyecto', 'Personal brand strategy', 'Positioning, tone and content plan', 'project', 15000],
  ['brand', 'Gestión de marca personal', 'Contenido y presencia mensual en redes', 'mes', 'Personal brand management', 'Monthly content and social media presence', 'month', 12000],
  ['other', 'Consultoría', '', 'hora', 'Consulting', '', 'hour', 1200],
];
const standardServices = () => STANDARD_SERVICES.map(([category, name, description, unit, nameEn, descriptionEn, unitEn, price]) =>
  ({ id: uid(), category, name, description, unit, nameEn, descriptionEn, unitEn, price }));
const STD_BY_ES = Object.fromEntries(STANDARD_SERVICES.map(r => [norm(r[1]), r]));
/* A service's text in one language. Older records only have Spanish; the standard list fills in the English. */
/* Monthly packages: [Spanish name, English name, [[service (Spanish name), how many per month]], price per month]. */
const STANDARD_PACKAGES = [
  ['Paquete Inicial', 'Starter package', [['Reel / video corto', 4]], 9000],
  ['Paquete Crecimiento', 'Growth package', [['Reel / video corto', 6]], 13500],
  ['Paquete Pro', 'Pro package', [['Reel / video corto', 8], ['Administración de Meta Ads', 1]], 24000],
  ['Paquete Élite', 'Elite package', [['Reel / video corto', 12], ['Administración de Meta Ads', 1], ['Administración de Google Ads', 1]], 40000],
];
function standardPackages(services) {
  const find = (n) => services.find(s => s.kind !== 'package' && norm(s.name) === norm(n));
  return STANDARD_PACKAGES.map(([name, nameEn, inc, price]) => ({ id: uid(), kind: 'package', category: 'package', name, nameEn, description: '', descriptionEn: '', price,
    includes: inc.map(([n, qty]) => ({ serviceId: find(n)?.id, qty })).filter(x => x.serviceId) })).filter(p => p.includes.length);
}
const isPackage = (s) => s?.kind === 'package';
const plainServices = () => db.services.filter(s => !isPackage(s));
const packagesList = () => db.services.filter(isPackage).sort((a, b) => (+a.price || 0) - (+b.price || 0));
function pkgIncludes(p, lang) {
  return (p.includes || []).map(x => { const s = byId('services', x.serviceId); return s && +x.qty ? `${+x.qty} × ${svcText(s, lang).name}` : null; }).filter(Boolean).join(', ');
}
const pkgRegular = (p) => sum(p.includes || [], x => (+x.qty || 0) * (+byId('services', x.serviceId)?.price || 0));
function svcText(s, lang) {
  if (isPackage(s)) {
    const inc = pkgIncludes(s, lang), extra = lang === 'en' ? s.descriptionEn : s.description;
    return { name: (lang === 'en' ? s.nameEn || s.name : s.name || s.nameEn) || '', unit: lang === 'en' ? 'month' : 'mes',
      description: [inc && (lang === 'en' ? 'Includes each month: ' : 'Incluye al mes: ') + inc, extra].filter(Boolean).join('. ') };
  }
  const std = STD_BY_ES[norm(s.name)];
  if (lang === 'en') return { name: s.nameEn || std?.[4] || s.name || '', description: s.descriptionEn ?? (std ? std[5] : s.description) ?? '', unit: s.unitEn || std?.[6] || s.unit || '' };
  return { name: s.name || s.nameEn || '', description: s.description ?? '', unit: s.unit || s.unitEn || '' };
}
const DEFAULT_TERMS = 'Precios en pesos mexicanos (MXN).\nAnticipo del 50% para iniciar producción y 50% a la entrega final.\nIncluye 2 rondas de revisión por entregable. Cada revisión adicional: $500 MXN por entregable.\nTiempo de producción: 7 a 10 días hábiles por entregable, a partir del anticipo y del material necesario.\nEntregas urgentes (menos de 5 días hábiles): recargo del 30%.\nLos cambios de alcance se cotizan por separado.\nSujeto a los Términos y Condiciones de Silverback Media Agency.';
const DEFAULT_TERMS_EN = 'Prices in Mexican pesos (MXN).\n50% deposit to start production and 50% on final delivery.\nIncludes 2 rounds of revisions per deliverable. Each additional round: $500 MXN per deliverable.\nProduction time: 7 to 10 business days per deliverable, from receipt of the deposit and all required materials.\nRush delivery (under 5 business days): 30% surcharge.\nChanges in scope are quoted separately.\nSubject to the Silverback Media Agency Terms and Conditions.';
const business = () => ({ name: 'Silverback', legalName: '', rfc: '', email: '', phone: '', address: '', website: '', bank: '', bankEn: '',
  terms: DEFAULT_TERMS, termsEn: DEFAULT_TERMS_EN, validDays: 15, lang: 'es', ...(byId('settings', 'business') || {}) });

/* Words printed on the quote document, per language. */
const DOC = {
  es: { locale: 'es-MX', kind: 'COTIZACIÓN', to: 'Para', date: 'Fecha', valid: 'Vigencia', validUntil: (d) => `Hasta el ${d}`, project: 'Concepto',
    service: 'Servicio', qty: 'Cant.', unitPrice: 'Precio unitario', amount: 'Importe', per: (u) => `por ${u}`, sub: 'Subtotal', disc: 'Descuento',
    iva: 'IVA (16%)', total: 'Total', noIva: 'Precios sin IVA. Si requiere factura se agrega el 16% de IVA.', notes: 'Notas', terms: 'Condiciones',
    bank: 'Datos bancarios', page: (p, n) => `Página ${p} de ${n}`, chooseClient: 'Elige un cliente', empty: 'Agrega servicios a la cotización', service1: 'Servicio' },
  en: { locale: 'en-US', kind: 'QUOTE', to: 'Prepared for', date: 'Date', valid: 'Valid until', validUntil: (d) => d, project: 'Project',
    service: 'Service', qty: 'Qty', unitPrice: 'Unit price', amount: 'Amount', per: (u) => `per ${u}`, sub: 'Subtotal', disc: 'Discount',
    iva: 'IVA (16% Mexican VAT)', total: 'Total', noIva: 'Prices exclude IVA. 16% IVA (Mexican VAT) is added if an official invoice (factura) is required.',
    notes: 'Notes', terms: 'Terms', bank: 'Bank details', page: (p, n) => `Page ${p} of ${n}`, chooseClient: 'Choose a client', empty: 'Add services to the quote', service1: 'Service' },
};
const qLang = (q) => q.lang === 'en' ? 'en' : 'es';

const money2 = (v) => '$' + (Math.round((+v || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parseNum = (v) => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
const fmtDateLong = (s, lang) => s ? new Date(s + 'T12:00').toLocaleDateString(DOC[lang].locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const quoteValidUntil = (q) => isoDate(shiftDays(Math.max(0, Math.round(+q.validDays || 0)), new Date((q.date || today()) + 'T12:00')));
function quoteTotals(q) {
  const sub = sum(q.items || [], i => (+i.qty || 0) * (+i.price || 0));
  const disc = Math.min(sub, +q.discount || 0);
  const base = sub - disc;
  const iva = q.iva ? Math.round(base * IVA_RATE * 100) / 100 : 0;
  return { sub, disc, base, iva, total: base + iva };
}
const quotesOf = (cid) => db.quotes.filter(q => q.contactId === cid).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.number || '').localeCompare(a.number || ''));
const quotePill = (s) => `<span class="pill" style="--c:${QSTATUS[s]?.color}">${esc(QSTATUS[s]?.name || s)}</span>`;
const langTag = (q) => `<span class="lang-tag" title="${LANGS[qLang(q)]} quote">${qLang(q).toUpperCase()}</span>`;
function nextQuoteNumber() {
  const pre = `COT-${new Date().getFullYear()}-`;
  const n = Math.max(0, ...db.quotes.map(q => String(q.number || '')).filter(s => s.startsWith(pre)).map(s => parseInt(s.slice(pre.length), 10) || 0));
  return pre + String(n + 1).padStart(3, '0');
}
function newQuote(contactId) {
  if (!ready) { toast('Still loading your data — try again in a moment'); return; }
  const b = business(), c = contactId && byId('contacts', contactId);
  const q = { id: uid(), number: nextQuoteNumber(), contactId: contactId || '', lang: c?.quoteLang || b.lang || 'es', title: '', date: today(), validDays: b.validDays || 15,
    status: 'draft', iva: true, discount: 0, items: [], notes: '', createdAt: today() };
  db.quotes.push(q);
  openQuote(q.id);
  persist();
  toast(`Quote ${q.number} started`);
}
function openQuote(id) {
  ui.quoteId = id; ui.drawer = null;
  if (location.hash !== '#quotes') location.hash = '#quotes'; else { render(); $('#view').scrollTop = 0; }
}
function addQuoteLine(q, s) {
  q.items = q.items || [];
  if (!s) { q.items.push({ id: uid(), name: '', description: '', qty: 1, unit: '', price: 0 }); return; }
  const t = svcText(s, qLang(q));
  q.items.push({ id: uid(), serviceId: s.id, name: t.name, description: t.description, qty: 1, unit: t.unit, price: +s.price || 0 });
}
/* Switch a quote's language. Lines that still read as their price-list service are translated; edited lines are left alone. */
function setQuoteLang(q, lang) {
  const from = qLang(q); if (from === lang) return;
  for (const i of q.items || []) {
    const s = i.serviceId && byId('services', i.serviceId); if (!s) continue;
    const a = svcText(s, from), b = svcText(s, lang);
    if (i.name === a.name) i.name = b.name;
    if ((i.description || '') === (a.description || '')) i.description = b.description;
    if ((i.unit || '') === (a.unit || '')) i.unit = b.unit;
  }
  q.lang = lang;
  const c = byId('contacts', q.contactId); if (c) c.quoteLang = lang;   // remember it for this client's next quote
}
let quoteSaveTimer = null;
function persistSoon() { clearTimeout(quoteSaveTimer); quoteSaveTimer = setTimeout(persist, 350); }

/* ---------- The quote document (same layout on screen and in the PDF) ---------- */
function quoteDocHTML(q) {
  const L = qLang(q), T = DOC[L];
  const b = business(), c = byId('contacts', q.contactId), co = c && companyOf(c), t = quoteTotals(q);
  const items = (q.items || []).filter(i => i.name || +i.price);
  const issuer = [b.legalName, b.rfc && `RFC ${b.rfc}`, b.email, b.phone, b.website].filter(Boolean).map(esc).join(' · ');
  const terms = L === 'en' ? b.termsEn : b.terms, bank = L === 'en' ? (b.bankEn || b.bank) : b.bank;
  return `<div class="qdoc" data-testid="quote-doc" lang="${L}">
    <div class="qdoc-band"><img src="assets/emblem.png" alt="" width="44" height="44"><div class="qdoc-brand">${esc(b.name || 'Silverback')}</div>
      <div class="qdoc-kind"><div>${T.kind}</div><div class="qdoc-num">${esc(q.number)}</div></div></div>
    ${issuer ? `<div class="qdoc-issuer">${issuer}</div>` : ''}
    ${b.address ? `<div class="qdoc-issuer" style="padding-top:2px">${esc(b.address)}</div>` : ''}
    <div class="qdoc-meta">
      <div><div class="qdoc-lab">${T.to}</div><div class="qdoc-strong">${c ? esc(c.name) : `<span class="qdoc-missing">${T.chooseClient}</span>`}</div>
        ${co ? `<div>${esc(co.name)}</div>` : ''}${c?.email ? `<div>${esc(c.email)}</div>` : ''}${c?.phone ? `<div>${esc(c.phone)}</div>` : ''}</div>
      <div><div class="qdoc-lab">${T.date}</div><div>${esc(fmtDateLong(q.date, L))}</div>
        <div class="qdoc-lab" style="margin-top:6px">${T.valid}</div><div>${esc(T.validUntil(fmtDateLong(quoteValidUntil(q), L)))}</div></div>
    </div>
    ${q.title ? `<div class="qdoc-title"><span class="qdoc-lab">${T.project}</span> ${esc(q.title)}</div>` : ''}
    <table class="qdoc-table"><thead><tr><th>${T.service}</th><th class="n">${T.qty}</th><th class="n">${T.unitPrice}</th><th class="n">${T.amount}</th></tr></thead>
      <tbody>${items.length ? items.map(i => `<tr><td><b>${esc(i.name || T.service1)}</b>${i.description ? `<div class="qdoc-desc">${esc(i.description)}</div>` : ''}</td>
        <td class="n">${esc(+i.qty || 0)}</td><td class="n">${money2(i.price)}${i.unit ? `<div class="qdoc-desc">${esc(T.per(i.unit))}</div>` : ''}</td><td class="n">${money2((+i.qty || 0) * (+i.price || 0))}</td></tr>`).join('')
      : `<tr><td colspan="4" class="qdoc-missing">${T.empty}</td></tr>`}</tbody></table>
    <div class="qdoc-totals">
      <div><span>${T.sub}</span><span>${money2(t.sub)}</span></div>
      ${t.disc ? `<div><span>${T.disc}</span><span>− ${money2(t.disc)}</span></div>` : ''}
      ${q.iva ? `<div><span>${T.iva}</span><span>${money2(t.iva)}</span></div>` : ''}
      <div class="qdoc-total"><span>${T.total}</span><span>${money2(t.total)} MXN</span></div>
      ${q.iva ? '' : `<div class="qdoc-note">${T.noIva}</div>`}
    </div>
    ${q.notes ? `<div class="qdoc-block"><div class="qdoc-lab">${T.notes}</div><div class="qdoc-pre">${esc(q.notes)}</div></div>` : ''}
    ${terms ? `<div class="qdoc-block"><div class="qdoc-lab">${T.terms}</div><div class="qdoc-pre">${esc(terms)}</div></div>` : ''}
    ${bank ? `<div class="qdoc-block"><div class="qdoc-lab">${T.bank}</div><div class="qdoc-pre">${esc(bank)}</div></div>` : ''}
  </div>`;
}

/* ---------- Views ---------- */
function viewQuotes() {
  const q = ui.quoteId && byId('quotes', ui.quoteId);
  if (q) return quoteEditor(q);
  ui.quoteId = null;
  const tab = ui.quotes.tab;
  const tabs = `<div class="tabs" role="tablist" style="margin-bottom:16px">${[['list', 'Quotes'], ['prices', 'Price list'], ['business', 'Business details']].map(([k, l]) =>
    `<button class="tab ${tab === k ? 'on' : ''}" role="tab" aria-selected="${tab === k}" data-action="quotes-tab" data-tab="${k}">${l}</button>`).join('')}</div>`;
  return tabs + (tab === 'prices' ? viewPriceList() : tab === 'business' ? viewBusiness() : viewQuoteList());
}
function viewQuoteList() {
  const f = ui.quotes;
  const all = db.quotes;
  const by = (s) => all.filter(q => q.status === s);
  const tot = (arr) => sum(arr, q => quoteTotals(q).total);
  const decided = by('accepted').length + by('rejected').length;
  const list = all.filter(q => (f.status === 'all' || q.status === f.status) && (!f.q || norm([q.number, q.title, byId('contacts', q.contactId)?.name, companyOf(byId('contacts', q.contactId) || {})?.name].join(' ')).includes(norm(f.q))))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.number || '').localeCompare(a.number || ''));
  return `<div class="stats" data-testid="quote-stats">
    <div class="stat" style="--c:var(--s-proposal)" data-stat="sent"><div class="stat-label">${icon('mail')}Sent, waiting for an answer</div>
      <div class="stat-value">${by('sent').length}</div><div class="stat-sub">Worth <b>${money(tot(by('sent')))}</b></div></div>
    <div class="stat" style="--c:var(--ok)" data-stat="accepted"><div class="stat-label">${icon('check')}Accepted</div>
      <div class="stat-value">${by('accepted').length}</div><div class="stat-sub">Worth <b>${money(tot(by('accepted')))}</b></div></div>
    <div class="stat" style="--c:var(--accent)" data-stat="rate"><div class="stat-label">${icon('trend')}Acceptance rate</div>
      <div class="stat-value">${decided ? Math.round(by('accepted').length / decided * 100) + '%' : '—'}</div><div class="stat-sub">${decided} answered</div></div>
    <div class="stat" style="--c:var(--t-contact)" data-stat="drafts"><div class="stat-label">${icon('edit')}Drafts</div>
      <div class="stat-value">${by('draft').length}</div><div class="stat-sub">Not sent yet</div></div>
  </div>
  <div class="panel">
    <div style="padding:12px 16px;border-bottom:1px solid var(--line);display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <div class="tabs" role="tablist">${[['all', 'All'], ...Object.entries(QSTATUS).map(([k, s]) => [k, s.name])].map(([k, l]) =>
        `<button class="tab ${f.status === k ? 'on' : ''}" role="tab" aria-selected="${f.status === k}" data-action="quote-status-filter" data-status="${k}">${l} <span class="n">${k === 'all' ? all.length : by(k).length}</span></button>`).join('')}</div>
      <div class="filter-search">${icon('search')}<input class="input" data-filter="quotes.q" value="${esc(f.q)}" placeholder="Filter quotes…" aria-label="Filter quotes" style="width:200px"></div>
      <span class="grow"></span>
      <button class="btn primary" data-action="new-quote">${icon('plus')}New quote</button>
    </div>
    ${list.length ? `<div class="table-wrap" style="border:0;border-radius:0"><table data-testid="quotes-table">
      <thead><tr><th>Number</th><th>Client</th><th>Project</th><th>Date</th><th class="num">Total</th><th>Status</th></tr></thead>
      <tbody>${list.map(q => { const c = byId('contacts', q.contactId); return `<tr data-action="open-quote" data-id="${q.id}" tabindex="0">
        <td class="mono">${esc(q.number)} ${langTag(q)}</td>
        <td>${c ? `<div class="who">${avatar(c)}<div><div class="who-name">${esc(c.name)}</div><div class="who-sub">${esc(companyOf(c)?.name || '')}</div></div></div>` : '<span class="muted">No client</span>'}</td>
        <td>${esc(q.title || '—')}<div class="who-sub">${(q.items || []).length} line${(q.items || []).length === 1 ? '' : 's'}${q.iva ? ' · incl. IVA' : ''}</div></td>
        <td class="muted">${esc(fmtDate(q.date))}</td>
        <td class="num">${money2(quoteTotals(q).total)}</td>
        <td>${quotePill(q.status)}</td></tr>`; }).join('')}</tbody></table></div>`
    : `<div class="empty"><strong>${all.length ? 'No quotes match' : 'No quotes yet'}</strong>${all.length ? 'Try another filter.' : 'Create one here or from a client’s panel. Set up your price list first so you can add services in one click.'}</div>`}
  </div>`;
}
function packagesPanel() {
  const pk = packagesList();
  if (!pk.length) return `<div class="panel" style="margin-bottom:14px" data-testid="packages-empty"><div class="panel-head">${icon('repeat')}<h2>Monthly packages</h2></div>
    <div class="panel-body"><p class="muted" style="margin:0 0 12px">Bundle services into a monthly package, like 4, 6, 8 or 12 reels a month with ad campaigns, with one monthly price.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm primary" data-action="load-packages">${icon('refresh')}Add the standard packages</button>
    <button class="btn sm" data-action="new-package">${icon('plus')}New package</button></div></div></div>`;
  return `<div class="table-wrap" style="margin-bottom:14px"><table data-testid="package-table" style="table-layout:fixed">
    <thead><tr><th>Monthly packages</th><th style="width:22%">Unit</th><th class="num" style="width:130px">Price</th><th style="width:56px"></th></tr></thead>
    <tbody>${pk.map(p => { const en = svcText(p, 'en'), es = svcText(p, 'es'), reg = pkgRegular(p); return `<tr data-action="edit-package" data-id="${p.id}" tabindex="0">
      <td><div class="who-name">${esc(en.name)}</div><div class="who-sub">${esc(en.description)}</div>
        <div class="who-sub es-line"><span class="lang-tag">ES</span> ${esc(es.name)}</div></td>
      <td class="muted">per month</td>
      <td class="num">${money(p.price)}${reg > (+p.price || 0) ? `<div class="who-sub">Saves ${money(reg - p.price)}</div>` : ''}</td>
      <td><span class="icon-btn" aria-hidden="true">${icon('edit')}</span></td></tr>`; }).join('')}</tbody></table></div>`;
}
function viewPriceList() {
  const svcs = plainServices();
  if (!svcs.length) return `<div class="panel"><div class="empty" data-testid="prices-empty"><strong>Your price list is empty</strong>
    The price list holds the services you sell and what you usually charge. Every quote starts from it.
    <div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <button class="btn primary" data-action="load-services">${icon('refresh')}Start with the standard list</button>
      <button class="btn" data-action="new-service">${icon('plus')}Add a service</button></div>
    <div class="muted" style="margin-top:10px;font-size:12.5px">The standard list has videos (commercial, for ads, talking head), photos, posts, Meta Ads, Google Ads and personal brand work, in English and Spanish, with suggested prices you can change.</div></div></div>`;
  const catOf = (s) => CAT[s.category] ? s.category : 'other';
  return `<div class="panel" style="margin-bottom:16px"><div class="panel-head">${icon('note')}<h2>Price list</h2><span class="sub">${svcs.length} services · prices before IVA</span>
      <span class="right" style="display:flex;gap:6px"><button class="btn sm" data-action="new-package">${icon('plus')}New package</button><button class="btn sm primary" data-action="new-service">${icon('plus')}Add service</button></span></div>
    <div class="panel-body muted" style="padding-top:0">These are your usual prices. On each quote you can still change the quantity and the price. Each service has an English and a Spanish name, so it reads right on quotes in either language.</div></div>
  ${packagesPanel()}
  ${SERVICE_CATS.filter(([k]) => svcs.some(s => catOf(s) === k)).map(([k, label]) => `<div class="table-wrap" style="margin-bottom:14px"><table data-testid="price-table" style="table-layout:fixed">
    <thead><tr><th>${esc(label)}</th><th style="width:22%">Unit</th><th class="num" style="width:130px">Price</th><th style="width:56px"></th></tr></thead>
    <tbody>${svcs.filter(s => catOf(s) === k).sort((a, b) => svcText(a, 'en').name.localeCompare(svcText(b, 'en').name)).map(s => { const en = svcText(s, 'en'), es = svcText(s, 'es'); return `<tr data-action="edit-service" data-id="${s.id}" tabindex="0">
      <td><div class="who-name">${esc(en.name)}</div>${en.description ? `<div class="who-sub">${esc(en.description)}</div>` : ''}
        ${es.name !== en.name || es.description ? `<div class="who-sub es-line"><span class="lang-tag">ES</span> ${esc(es.name)}${es.description ? ' — ' + esc(es.description) : ''}</div>` : ''}</td>
      <td class="muted">${en.unit ? 'per ' + esc(en.unit) : '—'}</td>
      <td class="num">${money(s.price)}</td>
      <td><span class="icon-btn" aria-hidden="true">${icon('edit')}</span></td></tr>`; }).join('')}</tbody></table></div>`).join('')}`;
}
function viewBusiness() {
  const b = business();
  const row = (l, v) => `<div class="fact"><dt>${l}</dt><dd>${v ? `<span style="white-space:pre-wrap">${esc(v)}</span>` : '<span class="muted">—</span>'}</dd></div>`;
  const wide = (l, v) => `<div class="fact" style="grid-column:1/-1"><dt>${l}</dt><dd style="white-space:pre-wrap">${v ? esc(v) : '<span class="muted">—</span>'}</dd></div>`;
  return `<div class="grid-2"><div class="panel" data-testid="business-panel">
    <div class="panel-head">${icon('building')}<h2>What appears on your quotes</h2>
      <span class="right"><button class="btn sm primary" data-action="edit-business">${icon('edit')}Edit</button></span></div>
    <div class="panel-body"><dl class="facts">
      ${row('Brand name', b.name)}${row('Legal business name', b.legalName)}${row('RFC (tax ID)', b.rfc)}${row('Email', b.email)}${row('Phone', b.phone)}${row('Website', b.website)}
      ${wide('Address', b.address)}
      <div class="fact"><dt>Quotes are valid for</dt><dd>${esc(b.validDays)} days</dd></div>
      <div class="fact"><dt>Default quote language</dt><dd>${LANGS[b.lang] || 'Spanish'}</dd></div>
      ${wide('Terms on English quotes', b.termsEn)}
      ${wide('Terms on Spanish quotes', b.terms)}
      ${wide('Bank details on English quotes', b.bankEn || b.bank)}
      ${wide('Bank details on Spanish quotes', b.bank)}
    </dl></div></div>
    <div class="panel"><div class="panel-head">${icon('note')}<h2>How quotes work</h2></div><div class="panel-body q-help">
      <p><b>1.</b> Set your prices once in the <b>Price list</b>.</p>
      <p><b>2.</b> Open a client and choose <b>New quote</b>, or start one here.</p>
      <p><b>3.</b> Choose <b>English</b> or <b>Spanish</b> for the document. The CRM remembers each client’s language for next time.</p>
      <p><b>4.</b> Add services, change quantities or prices, and tick the invoice box if the client needs a factura (adds 16% IVA).</p>
      <p><b>5.</b> Download the PDF and send it. Mark it <b>Sent</b>, then <b>Accepted</b> to count it as won in your pipeline.</p>
    </div></div></div>`;
}
function quoteEditor(q) {
  const t = quoteTotals(q);
  const svcs = plainServices(), pk = packagesList();
  const pkgLines = quotePackageLines(q);
  const c = byId('contacts', q.contactId);
  const L = qLang(q);
  const dealLinked = q.dealId && byId('deals', q.dealId);
  const inp = (field, attrs = '') => `id="q-${field}" data-q="${field}" ${attrs}`;
  const catOf = (s) => CAT[s.category] ? s.category : 'other';
  return `<div class="q-top" data-testid="quote-editor">
    <button class="btn sm ghost" data-action="close-quote">${icon('arrow')}<span>All quotes</span></button>
    <h2 class="q-num mono">${esc(q.number)}</h2>${quotePill(q.status)}
    <span class="grow"></span>
    <button class="btn" data-action="quote-duplicate" data-id="${q.id}">${icon('copy')}Duplicate</button>
    <button class="btn danger" data-action="quote-delete" data-id="${q.id}" aria-label="Delete quote">${icon('trash')}</button>
    <button class="btn primary" data-action="quote-pdf" data-id="${q.id}">${icon('download')}Download PDF</button>
  </div>
  <div class="q-grid">
    <div class="stack">
      <div class="panel"><div class="panel-head">${icon('user')}<h2>Client and details</h2></div><div class="panel-body q-fields">
        <div class="field span2"><label for="q-contactId">Client</label><div class="q-client"><select class="input" ${inp('contactId')}>${contactSelect('— Choose a client —').map(([v, l]) => `<option value="${esc(v)}" ${v === q.contactId ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <button type="button" class="btn" data-action="quote-new-client">${icon('plus')}Add new client</button></div></div>
        <div class="field span2"><span class="field-label" id="q-lang-label">Quote language</span>
          <div class="seg q-lang" role="radiogroup" aria-labelledby="q-lang-label" data-testid="quote-lang">${Object.entries(LANGS).map(([k, l]) =>
            `<button type="button" role="radio" aria-checked="${L === k}" class="${L === k ? 'on' : ''}" data-action="quote-lang" data-lang="${k}">${l}</button>`).join('')}</div></div>
        <div class="field span2"><label for="q-title">Project (what is this quote for?)</label><input class="input" ${inp('title')} value="${esc(q.title)}" placeholder="${L === 'en' ? 'e.g. Spring launch campaign' : 'e.g. Campaña de lanzamiento de primavera'}"></div>
        <div class="field"><label for="q-date">Date</label><input class="input" type="date" ${inp('date')} value="${esc(q.date)}"></div>
        <div class="field"><label for="q-validDays">Valid for (days)</label><input class="input" ${inp('validDays', 'data-num="1" inputmode="numeric"')} value="${esc(q.validDays)}"></div>
        <div class="field"><label for="q-status">Status</label><select class="input" ${inp('status')}>${Object.entries(QSTATUS).map(([k, s]) => `<option value="${k}" ${k === q.status ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
        <div class="field"><span class="field-label">Pipeline</span>${dealLinked ? `<button class="btn sm" data-action="open-contact" data-id="${q.contactId}">${icon('coin')}${esc(STAGE[dealLinked.stage]?.name || '')} deal</button>`
          : `<button class="btn sm" data-action="quote-deal" data-id="${q.id}" ${c ? '' : 'disabled'}>${icon('coin')}Add as deal</button>`}</div>
        ${pkgLines.length ? `<div class="field span2"><span class="field-label">Monthly retainer</span>${c?.retainer?.quoteId === q.id
          ? `<button class="btn sm" data-action="open-contact" data-id="${c.id}">${icon('repeat')}Retainer active · ${money(c.retainer.fee)} / month</button>`
          : `<button class="btn sm" data-action="quote-retainer" data-id="${q.id}" ${c ? '' : 'disabled'}>${icon('repeat')}Start monthly retainer from this package</button>
             <span class="muted" style="font-size:12px">Sets ${c ? esc(c.name) + '’s' : 'the client’s'} monthly fee and what you produce each month, so you can track it in Retainers.</span>`}</div>` : ''}
      </div></div>

      <div class="panel" data-testid="quote-lines"><div class="panel-head">${icon('coin')}<h2>What we’re charging</h2><span class="sub">${(q.items || []).length} line${(q.items || []).length === 1 ? '' : 's'} · written in ${LANGS[L]}</span></div>
        <div class="panel-body">
          ${(q.items || []).length ? `<div class="q-lines">${q.items.map(i => `<div class="q-line" data-testid="quote-line" data-line="${i.id}">
            <div class="q-line-main">
              <input class="input q-name" id="qi-name-${i.id}" data-qi="${i.id}" data-f="name" value="${esc(i.name)}" placeholder="Service" aria-label="Service">
              <input class="input q-desc" id="qi-description-${i.id}" data-qi="${i.id}" data-f="description" value="${esc(i.description)}" placeholder="Details shown on the quote (optional)" aria-label="Details">
            </div>
            <div class="q-line-nums">
              <label class="q-mini"><span>Qty</span><input class="input mono" id="qi-qty-${i.id}" data-qi="${i.id}" data-f="qty" data-num="1" inputmode="decimal" value="${esc(i.qty)}" aria-label="Quantity of ${esc(i.name)}"></label>
              <label class="q-mini"><span>Unit</span><input class="input" id="qi-unit-${i.id}" data-qi="${i.id}" data-f="unit" value="${esc(i.unit)}" placeholder="video" aria-label="Unit"></label>
              <label class="q-mini q-price"><span>Price (MXN)</span><input class="input mono" id="qi-price-${i.id}" data-qi="${i.id}" data-f="price" data-num="1" inputmode="decimal" value="${esc(i.price)}" aria-label="Unit price of ${esc(i.name)}"></label>
              <div class="q-line-total mono" data-line-total="${i.id}">${money2((+i.qty || 0) * (+i.price || 0))}</div>
              <button class="icon-btn" data-action="quote-line-remove" data-id="${i.id}" aria-label="Remove ${esc(i.name || 'line')}">${icon('x')}</button>
            </div></div>`).join('')}</div>` : '<div class="muted" style="padding:6px 0 12px">No services yet. Add them from your price list below.</div>'}
          <div class="q-add">
            ${svcs.length || pk.length ? `<select class="input" id="q-add-service" aria-label="Add a service or package from the price list">
              <option value="">＋ Add from price list…</option>
              ${pk.length ? `<optgroup label="Monthly packages">${pk.map(p => { const x = svcText(p, L); return `<option value="${p.id}">${esc(x.name)} — ${money(p.price)} / ${esc(x.unit)}</option>`; }).join('')}</optgroup>` : ''}
              ${SERVICE_CATS.filter(([k]) => svcs.some(s => catOf(s) === k)).map(([k, label]) => `<optgroup label="${esc(label)}">${svcs.filter(s => catOf(s) === k).map(s => { const x = svcText(s, L); return `<option value="${s.id}">${esc(x.name)} — ${money(s.price)}${x.unit ? ' / ' + esc(x.unit) : ''}</option>`; }).join('')}</optgroup>`).join('')}
            </select>` : `<button class="btn sm" data-action="quotes-tab" data-tab="prices">${icon('note')}Set up your price list</button>`}
            <button class="btn sm" data-action="quote-line-add">${icon('plus')}Custom line</button>
          </div>
        </div></div>

      <div class="panel"><div class="panel-head">${icon('note')}<h2>IVA, discount and notes</h2></div><div class="panel-body q-fields">
        <label class="q-check span2"><input type="checkbox" ${inp('iva')} ${q.iva ? 'checked' : ''}><span><b>Client needs an official invoice (factura)</b> — adds 16% IVA to the total</span></label>
        <div class="field"><label for="q-discount">Discount (MXN, before IVA)</label><input class="input mono" ${inp('discount', 'data-num="1" inputmode="decimal"')} value="${esc(q.discount || '')}" placeholder="0"></div>
        <div class="field" id="q-totals" data-testid="quote-totals">${quoteTotalsHTML(t, q)}</div>
        <div class="field span2"><label for="q-notes">Notes for this client (printed on the quote)</label><textarea class="input" rows="3" ${inp('notes')} placeholder="${L === 'en' ? 'e.g. One shoot day at your location. Delivery in 10 business days.' : 'e.g. Grabación en 1 día en sus instalaciones. Entrega en 10 días hábiles.'}">${esc(q.notes)}</textarea></div>
      </div></div>
    </div>
    <div class="q-preview-wrap"><div class="q-preview-label">Preview · ${LANGS[L]}</div><div id="q-preview">${quoteDocHTML(q)}</div></div>
  </div>`;
}
const quotePackageLines = (q) => (q.items || []).filter(i => isPackage(byId('services', i.serviceId)));
async function retainerFromQuote(q) {
  const c = byId('contacts', q.contactId); if (!c) { toast('Choose a client first'); return; }
  const lines = quotePackageLines(q); if (!lines.length) return;
  if (c.retainer && !await ask(`Replace ${c.name}’s current retainer and its deliverables with this package?`, 'Replace')) return;
  const fee = sum(lines, i => +i.price || 0);
  const agg = new Map();
  for (const i of lines) for (const x of byId('services', i.serviceId).includes || []) {
    const s = byId('services', x.serviceId); if (!s || !+x.qty) continue;
    const n = svcText(s, 'en').name; agg.set(n, (agg.get(n) || 0) + (+x.qty));
  }
  c.retainer = { fee, status: 'active', startDate: today(), billingDay: new Date().getDate(), quoteId: q.id,
    scope: `${lines.map(i => svcText(byId('services', i.serviceId), 'en').name).join(' + ')} (quote ${q.number})` };
  c.deliverables = [...agg].map(([name, perMonth]) => ({ id: uid(), name, perMonth, notes: '', done: {} }));
  if (c.type !== 'client') c.type = 'client';
  logActivity(c.id, 'note', `Started a monthly retainer at ${money(fee)} per month from quote ${q.number}`);
  commit(`${c.name} is now on a ${money(fee)} monthly retainer`);
}
function editPackage(id) {
  const p = id && byId('services', id);
  const svcs = plainServices().sort((a, b) => svcText(a, 'en').name.localeCompare(svcText(b, 'en').name));
  if (!svcs.length) { toast('Add services to your price list first'); return; }
  const qtyOf = (sid) => (p?.includes || []).find(x => x.serviceId === sid)?.qty || '';
  const values = p ? { nameEn: p.nameEn || p.name, name: p.name, descriptionEn: p.descriptionEn, description: p.description, price: p.price } : {};
  for (const s of svcs) values['inc_' + s.id] = qtyOf(s.id);
  openForm({
    title: p ? 'Edit monthly package' : 'New monthly package', submitLabel: p ? 'Save' : 'Add package', values,
    fields: [
      { name: 'nameEn', label: 'Name in English', required: true, placeholder: 'e.g. Growth package' },
      { name: 'name', label: 'Name in Spanish', placeholder: 'e.g. Paquete Crecimiento' },
      { name: 'price', label: 'Price per month (MXN, before IVA). Leave empty to charge the full price of what’s included', type: 'number', span: 1, placeholder: 'e.g. 13500' },
      ...svcs.map(s => ({ name: 'inc_' + s.id, label: `${svcText(s, 'en').name} · per month`, type: 'number', placeholder: '0' })),
      { name: 'descriptionEn', label: 'Extra details in English (optional)', span: 1, placeholder: 'e.g. Monthly content calendar and results report' },
      { name: 'description', label: 'Extra details in Spanish (optional)', span: 1, placeholder: 'e.g. Calendario de contenido y reporte mensual' },
    ],
    onSubmit: (v) => {
      const pos = (sid) => { const i = (p?.includes || []).findIndex(x => x.serviceId === sid); return i < 0 ? 1e9 : i; };   // keep the package's own order
      const includes = svcs.map(s => ({ serviceId: s.id, qty: Math.round(+v['inc_' + s.id] || 0) })).filter(x => x.qty > 0).sort((a, b) => pos(a.serviceId) - pos(b.serviceId));
      if (!includes.length) { toast('Set how many of at least one service the package includes'); return; }
      const data = { kind: 'package', category: 'package', nameEn: v.nameEn, name: v.name || v.nameEn, descriptionEn: v.descriptionEn, description: v.description, includes };
      data.price = +v.price || pkgRegular(data);
      if (p) Object.assign(p, data); else db.services.push({ id: uid(), ...data });
      commit(p ? 'Package saved' : 'Package added');
    },
    onDelete: p ? async () => { if (await ask(`Delete the “${p.nameEn || p.name}” package? Quotes that already use it keep their lines.`, 'Delete')) { db.services = db.services.filter(x => x.id !== p.id); commit('Package deleted'); } } : null,
  });
}
function quoteTotalsHTML(t, q) {
  return `<div class="q-sum"><div><span>Subtotal</span><b class="mono">${money2(t.sub)}</b></div>
    ${t.disc ? `<div><span>Discount</span><b class="mono">− ${money2(t.disc)}</b></div>` : ''}
    <div><span>IVA 16%</span><b class="mono">${q.iva ? money2(t.iva) : 'Not included'}</b></div>
    <div class="q-sum-total"><span>Total</span><b class="mono" data-testid="quote-total">${money2(t.total)}</b></div></div>`;
}
function refreshQuoteLive(q) {
  const t = quoteTotals(q);
  for (const i of q.items || []) { const el = $(`[data-line-total="${i.id}"]`); if (el) el.textContent = money2((+i.qty || 0) * (+i.price || 0)); }
  const tot = $('#q-totals'); if (tot) tot.innerHTML = quoteTotalsHTML(t, q);
  const pv = $('#q-preview'); if (pv) pv.innerHTML = quoteDocHTML(q);
}
function updateQuoteField(el) {
  const q = byId('quotes', ui.quoteId); if (!q) return;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.num) v = parseNum(v);
  if (el.dataset.qi) {
    const it = (q.items || []).find(i => i.id === el.dataset.qi); if (!it) return;
    it[el.dataset.f] = v;
  } else {
    const field = el.dataset.q, before = q[field];
    q[field] = v;
    if (field === 'status' && before !== v) {
      if (q.contactId) logActivity(q.contactId, 'note', `Quote ${q.number} marked ${QSTATUS[v].name.toLowerCase()} (${money2(quoteTotals(q).total)})`);
      if (v === 'accepted' && q.dealId && byId('deals', q.dealId) && byId('deals', q.dealId).stage !== 'won') { moveDeal(q.dealId, 'won'); toast(`${q.number} accepted — the deal moved to Won`); return; }
      commit(`${q.number} marked ${QSTATUS[v].name.toLowerCase()}`);
      if (v === 'accepted' && quotePackageLines(q).length && byId('contacts', q.contactId)?.retainer?.quoteId !== q.id) toast('Monthly package accepted. Use “Start monthly retainer” to track it');
      return;
    }
    if (field === 'contactId') {
      const c = byId('contacts', v);
      if (c?.quoteLang && c.quoteLang !== qLang(q)) { setQuoteLang(q, c.quoteLang); commit(`Switched to ${LANGS[c.quoteLang]}, ${c.name}’s usual language`); return; }
      commit(); return;
    }
  }
  refreshQuoteLive(q);
  persistSoon();
}
function editService(id) {
  const s = id && byId('services', id);
  const en = s ? svcText(s, 'en') : {}, es = s ? svcText(s, 'es') : {};
  openForm({
    title: s ? 'Edit service' : 'Add a service to the price list', submitLabel: s ? 'Save' : 'Add',
    values: s ? { ...s, nameEn: en.name, descriptionEn: en.description, unitEn: en.unit, name: es.name, description: es.description, unit: es.unit } : { category: 'video' },
    fields: [
      { name: 'nameEn', label: 'Name in English', required: true, placeholder: 'e.g. Video for ads' },
      { name: 'name', label: 'Name in Spanish', placeholder: 'e.g. Video para anuncios' },
      { name: 'descriptionEn', label: 'Details in English (optional)', placeholder: 'e.g. Up to 60 seconds, vertical' },
      { name: 'description', label: 'Details in Spanish (optional)', placeholder: 'e.g. Hasta 60 segundos, vertical' },
      { name: 'unitEn', label: 'Charged per (English)', placeholder: 'e.g. video, post, month' },
      { name: 'unit', label: 'Charged per (Spanish)', placeholder: 'e.g. video, post, mes' },
      { name: 'category', label: 'Type', type: 'select', options: SERVICE_CATS },
      { name: 'price', label: 'Usual price (MXN, before IVA)', type: 'number', required: true, placeholder: '6000' },
    ],
    onSubmit: (v) => {
      if (!v.name) v.name = v.nameEn;           // fall back to the English name on Spanish quotes
      if (!v.unit) v.unit = v.unitEn;
      if (s) Object.assign(s, v); else db.services.push({ id: uid(), ...v });
      commit(s ? 'Service saved' : 'Service added to the price list');
    },
    onDelete: s ? async () => { if (await ask(`Remove “${en.name}” from the price list? Quotes that already use it keep their lines.`, 'Remove')) { db.services = db.services.filter(x => x.id !== s.id); commit('Service removed'); } } : null,
  });
}
function editBusiness() {
  const b = business();
  openForm({
    title: 'Business details for quotes', submitLabel: 'Save', values: b,
    fields: [
      { name: 'name', label: 'Brand name', required: true },
      { name: 'legalName', label: 'Legal business name' },
      { name: 'rfc', label: 'RFC (tax ID)' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'phone', label: 'Phone' },
      { name: 'website', label: 'Website' },
      { name: 'address', label: 'Address', span: 1 },
      { name: 'validDays', label: 'Quotes are valid for (days)', type: 'number' },
      { name: 'lang', label: 'Default quote language', type: 'select', options: [['es', 'Spanish'], ['en', 'English']] },
      { name: 'termsEn', label: 'Terms on English quotes', type: 'textarea', span: 1 },
      { name: 'terms', label: 'Terms on Spanish quotes', type: 'textarea', span: 1 },
      { name: 'bankEn', label: 'Bank details on English quotes (optional)', type: 'textarea', span: 1, placeholder: 'Bank, account holder, CLABE' },
      { name: 'bank', label: 'Bank details on Spanish quotes (optional)', type: 'textarea', span: 1, placeholder: 'Banco, titular, CLABE' },
    ],
    onSubmit: (v) => {
      v.validDays = Math.max(1, Math.round(v.validDays) || 15);
      const cur = byId('settings', 'business');
      if (cur) Object.assign(cur, v); else db.settings.push({ id: 'business', ...v });
      commit('Business details saved');
    },
  });
}
let jsPdfLoading = null;
function loadJsPdf() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  jsPdfLoading = jsPdfLoading || new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'vendor/jspdf.umd.min.js';
    s.onload = () => window.jspdf?.jsPDF ? res(window.jspdf.jsPDF) : rej(new Error('no jsPDF'));
    s.onerror = () => { jsPdfLoading = null; rej(new Error('PDF library failed to load')); };
    document.head.appendChild(s);
  });
  return jsPdfLoading;
}
/* Silverback emblem on black, embedded so the PDF never depends on fetching a file. */
const PDF_LOGO = 'data:image/jpeg;base64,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';
async function buildQuotePdf(q) {
  const JsPDF = await loadJsPdf();
  const L = qLang(q), TX = DOC[L];
  const b = business(), c = byId('contacts', q.contactId), co = c && companyOf(c), t = quoteTotals(q);
  const doc = new JsPDF({ unit: 'pt', format: 'letter' });
  doc.setLanguage(L === 'en' ? 'en-US' : 'es-MX');
  const W = 612, H = 792, M = 48, R = W - M;
  const GOLD = [246, 186, 27], INK = [20, 20, 18], GREY = [110, 108, 100], LINE = [225, 222, 214];
  const txt = (s, x, y, o = {}) => doc.text(String(s ?? ''), x, y, o);
  const font = (style, size, color = INK) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  // header band
  doc.setFillColor(5, 5, 5); doc.rect(0, 0, W, 92, 'F');
  doc.setFillColor(...GOLD); doc.rect(0, 92, W, 3, 'F');
  try { doc.addImage(PDF_LOGO, 'JPEG', M, 20, 52, 52); } catch (e) { /* draw without logo */ }
  font('bold', 20, GOLD); txt((b.name || 'Silverback').toUpperCase(), M + 66, 53);
  font('bold', 16, [255, 255, 255]); txt(TX.kind, R, 44, { align: 'right' });
  font('normal', 11, GOLD); txt(q.number, R, 62, { align: 'right' });
  let y = 116;
  const issuer = [b.legalName, b.rfc && `RFC ${b.rfc}`, b.email, b.phone, b.website].filter(Boolean).join('  ·  ');
  if (issuer) { font('normal', 8.5, GREY); doc.splitTextToSize(issuer, R - M).forEach(l => { txt(l, M, y); y += 11; }); }
  if (b.address) { font('normal', 8.5, GREY); doc.splitTextToSize(b.address, R - M).forEach(l => { txt(l, M, y); y += 11; }); }
  y += 14;
  // client + dates
  const top = y;
  font('bold', 8, GREY); txt(TX.to.toUpperCase(), M, y); y += 15;
  font('bold', 12); txt(c ? c.name : '—', M, y); y += 15;
  font('normal', 9.5, [60, 58, 52]);
  for (const l of [co?.name, c?.email, c?.phone].filter(Boolean)) { txt(l, M, y); y += 13; }
  let y2 = top; const X2 = 360;
  font('bold', 8, GREY); txt(TX.date.toUpperCase(), X2, y2); y2 += 15; font('normal', 10); txt(fmtDateLong(q.date, L), X2, y2); y2 += 20;
  font('bold', 8, GREY); txt(TX.valid.toUpperCase(), X2, y2); y2 += 15; font('normal', 10); txt(TX.validUntil(fmtDateLong(quoteValidUntil(q), L)), X2, y2); y2 += 13;
  y = Math.max(y, y2) + 14;
  if (q.title) { font('bold', 8, GREY); txt(TX.project.toUpperCase(), M, y); y += 14; font('bold', 11); doc.splitTextToSize(q.title, R - M).forEach(l => { txt(l, M, y); y += 14; }); y += 6; }
  // items table
  const cQty = 360, cPrice = 470, cAmt = R;
  const head = () => {
    doc.setFillColor(...GOLD); doc.rect(M, y, R - M, 22, 'F');
    font('bold', 8.5, INK); txt(TX.service.toUpperCase(), M + 8, y + 14); txt(TX.qty.toUpperCase(), cQty, y + 14, { align: 'right' }); txt(TX.unitPrice.toUpperCase(), cPrice, y + 14, { align: 'right' }); txt(TX.amount.toUpperCase(), cAmt - 8, y + 14, { align: 'right' });
    y += 22;
  };
  const room = (h) => { if (y + h > H - 70) { doc.addPage(); y = M; head(); } };
  head();
  const items = (q.items || []).filter(i => i.name || +i.price);
  for (const i of items) {
    font('bold', 10); const nameL = doc.splitTextToSize(i.name || TX.service1, cQty - M - 60);
    font('normal', 8.5); const descL = i.description ? doc.splitTextToSize(i.description, cQty - M - 60) : [];
    const h = Math.max(12 + nameL.length * 13 + descL.length * 11 + 6, i.unit ? 36 : 0);
    room(h);
    let yy = y + 16;
    font('bold', 10); nameL.forEach(l => { txt(l, M + 8, yy); yy += 13; });
    font('normal', 8.5, GREY); descL.forEach(l => { txt(l, M + 8, yy - 1); yy += 11; });
    font('normal', 10); txt(String(+i.qty || 0), cQty, y + 16, { align: 'right' });
    txt(money2(i.price), cPrice, y + 16, { align: 'right' });
    if (i.unit) { font('normal', 8.5, GREY); txt(TX.per(i.unit), cPrice, y + 28, { align: 'right' }); }
    font('bold', 10); txt(money2((+i.qty || 0) * (+i.price || 0)), cAmt - 8, y + 16, { align: 'right' });
    y += h;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.6); doc.line(M, y, R, y);
  }
  // totals
  y += 16; room(110);
  const lab = 440;
  const line = (l, v, bold) => { font(bold ? 'bold' : 'normal', 10, bold ? INK : [60, 58, 52]); txt(l, lab, y, { align: 'right' }); txt(v, cAmt - 8, y, { align: 'right' }); y += 16; };
  line(TX.sub, money2(t.sub));
  if (t.disc) line(TX.disc, '- ' + money2(t.disc));
  if (q.iva) line(TX.iva, money2(t.iva));
  y += 2;
  doc.setFillColor(...GOLD); doc.rect(lab - 110, y - 4, cAmt - lab + 110, 26, 'F');
  font('bold', 12, INK); txt(TX.total.toUpperCase(), lab, y + 13, { align: 'right' }); txt(money2(t.total) + ' MXN', cAmt - 8, y + 13, { align: 'right' });
  y += 36;
  if (!q.iva) { font('italic', 8.5, GREY); doc.splitTextToSize(TX.noIva, 330).forEach(l => { txt(l, cAmt - 8, y, { align: 'right' }); y += 11; }); y += 5; }
  // notes, terms, bank details
  for (const [title, body] of [[TX.notes, q.notes], [TX.terms, L === 'en' ? b.termsEn : b.terms], [TX.bank, L === 'en' ? (b.bankEn || b.bank) : b.bank]]) {
    if (!body) continue;
    font('normal', 9, [60, 58, 52]); const lines = doc.splitTextToSize(body, R - M);
    room(26 + lines.length * 12);
    y += 8; font('bold', 8, GREY); txt(title.toUpperCase(), M, y); y += 13;
    font('normal', 9, [60, 58, 52]); lines.forEach(l => { room(12); txt(l, M, y); y += 12; });
  }
  // footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINE); doc.line(M, H - 40, R, H - 40);
    font('normal', 8, GREY);
    txt(`${b.name || 'Silverback'} · ${q.number}`, M, H - 26);
    txt(TX.page(p, pages), R, H - 26, { align: 'right' });
  }
  return doc;
}
async function downloadQuotePdf(q, btn) {
  if (!(q.items || []).length) { toast('Add at least one service first'); return; }
  const c = byId('contacts', q.contactId);
  const filename = `${q.number}${c ? ' ' + c.name : ''}.pdf`.replace(/[\\/:*?"<>|]+/g, '-');
  if (btn) btn.disabled = true;
  try {
    const doc = await buildQuotePdf(q);
    const blob = doc.output('blob');
    if (hosted()) {
      let dl = null; try { dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
      if (!dl) { toast('Downloads are not available in this view'); return; }
      try { await dl.save({ filename, data: blob }); toast('PDF saved'); }
      catch (e) { if (e?.code !== 'declined') toast(e?.code === 'host_unavailable' ? 'This app cannot save files — open the CRM in a browser to download the PDF' : 'The PDF could not be saved'); return; }
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('PDF downloaded');
    }
    if (q.status === 'draft') toast('Sent it to the client? Set the status to Sent');
  } catch (e) {
    console.warn(e); toast('Could not make the PDF. Check your connection and try again');
  } finally { if (btn) btn.disabled = false; }
}
function quotesSection(c) {
  const qs = quotesOf(c.id);
  return `<div class="section" data-testid="quotes-section"><div class="section-head"><h3>Quotes · ${qs.length}</h3>
    <span class="right"><button class="btn sm" data-action="new-quote" data-contact="${c.id}">${icon('plus')}New quote</button></span></div>
    ${qs.length ? `<div class="panel">${qs.map(q => `<div class="ret-row" data-action="open-quote" data-id="${q.id}" role="button" tabindex="0">
      <span class="mono" style="font-size:12px">${esc(q.number)}</span>
      <div class="fu-main"><div class="fu-name">${esc(q.title || 'Quote')}</div><div class="fu-task">${esc(fmtDate(q.date))} · ${money2(quoteTotals(q).total)}${q.iva ? ' incl. IVA' : ''} · ${LANGS[qLang(q)]}</div></div>
      ${quotePill(q.status)}</div>`).join('')}</div>` : '<div class="muted">No quotes yet.</div>'}</div>`;
}

/* ============================== Drawer ============================== */
function openDrawer(kind, id) { ui.drawer = { kind, id }; renderDrawer(); setTimeout(() => $('#drawer .close')?.focus(), 30); }
function closeDrawer() { ui.drawer = null; renderDrawer(); }
function renderDrawer() {
  const el = $('#drawer'); const scrim = $('#scrim');
  const d = ui.drawer;
  const rec = d && byId(d.kind === 'contact' ? 'contacts' : 'companies', d.id);
  if (!rec) { ui.drawer = null; el.hidden = true; scrim.hidden = true; el.innerHTML = ''; return; }
  const keepScroll = el.querySelector('.drawer-body')?.scrollTop || 0;
  const oldTa = el.querySelector('#composer-text');
  const draft = oldTa?.value || '';
  const hadFocus = oldTa && document.activeElement === oldTa, sel = hadFocus ? [oldTa.selectionStart, oldTa.selectionEnd] : null;
  el.innerHTML = d.kind === 'contact' ? contactDrawer(rec) : companyDrawer(rec);
  el.hidden = false; scrim.hidden = false;
  const body = el.querySelector('.drawer-body'); if (body) body.scrollTop = keepScroll;
  const ta = el.querySelector('#composer-text');
  if (ta && draft && el.dataset.for === d.id) ta.value = draft;
  if (ta && hadFocus && el.dataset.for === d.id) { ta.focus(); ta.setSelectionRange(sel[0], sel[1]); }
  el.dataset.for = d.id;
}
function contactDrawer(c) {
  const co = companyOf(c); const deals = dealsOfContact(c.id);
  const tasks = tasksOf(c.id).sort((a, b) => (a.done - b.done) || (a.due || '9').localeCompare(b.due || '9'));
  const acts = activitiesOf(c.id);
  return `<div class="drawer-head">
    <div class="drawer-top">${avatar(c, 'lg')}
      <div style="min-width:0;flex:1"><h2 id="drawer-title">${esc(c.name)}</h2>
        <div class="muted">${esc(c.title || '')}${c.title && co ? ' at ' : ''}${co ? `<button class="link-btn" data-action="open-company" data-id="${co.id}">${esc(co.name)}</button>` : ''}</div>
        <div style="margin-top:8px;display:flex;gap:6px;align-items:center">${typePill(c.type)}${c.source ? `<span class="badge">${esc(c.source)}</span>` : ''}</div>
      </div>
      <div class="drawer-tools">
        <button class="icon-btn" data-action="edit-contact" data-id="${c.id}" title="Edit" aria-label="Edit contact">${icon('edit')}</button>
        <button class="icon-btn" data-action="delete-contact" data-id="${c.id}" title="Delete" aria-label="Delete contact">${icon('trash')}</button>
        <button class="icon-btn close" data-action="close-drawer" aria-label="Close">${icon('x')}</button>
      </div>
    </div>
    <div class="drawer-actions">
      <button class="btn sm" data-action="compose" data-type="call">${icon('phone')}Log call</button>
      <button class="btn sm" data-action="compose" data-type="email">${icon('mail')}Log email</button>
      <button class="btn sm" data-action="compose" data-type="note">${icon('note')}Add note</button>
      <button class="btn sm" data-action="new-task" data-contact="${c.id}">${icon('bell')}Follow-up</button>
      <button class="btn sm" data-action="new-deal" data-contact="${c.id}">${icon('coin')}Deal</button>
      ${c.type === 'lead' ? `<button class="btn sm accent" data-action="convert" data-id="${c.id}">${icon('star')}Make client</button>` : ''}
    </div>
  </div>
  <div class="drawer-body">
    <div class="section"><dl class="facts">
      <div class="fact"><dt>Email</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'}</dd></div>
      <div class="fact"><dt>Phone</dt><dd class="mono">${c.phone ? `<a href="tel:${esc(c.phone.replace(/\s/g, ''))}">${esc(c.phone)}</a>` : '—'}</dd></div>
      <div class="fact"><dt>Added</dt><dd>${esc(fmtDate(c.createdAt))}</dd></div>
      <div class="fact"><dt>Open pipeline</dt><dd class="mono">${money(sum(deals.filter(d => d.stage !== 'won'), d => d.value))}</dd></div>
      ${c.notes ? `<div class="fact" style="grid-column:1/-1"><dt>Notes</dt><dd style="white-space:pre-wrap">${esc(c.notes)}</dd></div>` : ''}
    </dl></div>
    ${retainerSection(c)}
    ${quotesSection(c)}
    <div class="section"><div class="section-head"><h3>Deals · ${deals.length}</h3></div>
      ${deals.length ? deals.map(d => miniDeal(d)).join('') : '<div class="muted">No deals yet.</div>'}</div>
    <div class="section"><div class="section-head"><h3>Tasks · ${tasks.filter(t => !t.done).length} open</h3></div>
      ${tasks.length ? `<div class="panel">${tasks.map(t => taskRow(t, false)).join('')}</div>` : '<div class="muted">No tasks.</div>'}</div>
    <div class="section" data-testid="activity-section"><div class="section-head"><h3>Activity log · ${acts.length}</h3></div>
      <div class="composer">
        <textarea id="composer-text" placeholder="What happened? e.g. “Called, wants a revised quote by Friday”" aria-label="Activity details"></textarea>
        <div class="composer-foot">
          <div class="seg" role="radiogroup" aria-label="Activity type">${['call', 'email', 'meeting', 'note'].map(k =>
            `<button type="button" role="radio" aria-checked="${ui.composerType === k}" class="${ui.composerType === k ? 'on' : ''}" data-action="composer-type" data-type="${k}">${icon(ACTS[k].icon)}${ACTS[k].name}</button>`).join('')}</div>
          <span class="grow"></span>
          <input type="datetime-local" class="input" id="composer-at" value="${isoDateTime(new Date())}" aria-label="When">
          <button class="btn sm primary" data-action="log-activity" data-id="${c.id}">Log</button>
        </div>
      </div>
      ${feed(acts, false)}
    </div>
  </div>`;
}
function companyDrawer(co) {
  const people = contactsOfCompany(co.id); const deals = dealsOfCompany(co.id);
  const ids = new Set(people.map(p => p.id));
  const acts = db.activities.filter(a => ids.has(a.contactId)).sort(byNewest).slice(0, 12);
  return `<div class="drawer-head">
    <div class="drawer-top"><span class="avatar lg" style="--c:${avatarColor(co.id)};border-radius:12px">${esc(initials(co.name))}</span>
      <div style="min-width:0;flex:1"><h2 id="drawer-title">${esc(co.name)}</h2><div class="muted">${esc([co.industry, co.city].filter(Boolean).join(' · '))}</div></div>
      <div class="drawer-tools">
        <button class="icon-btn" data-action="edit-company" data-id="${co.id}" title="Edit" aria-label="Edit company">${icon('edit')}</button>
        <button class="icon-btn" data-action="delete-company" data-id="${co.id}" title="Delete" aria-label="Delete company">${icon('trash')}</button>
        <button class="icon-btn close" data-action="close-drawer" aria-label="Close">${icon('x')}</button>
      </div>
    </div>
    <div class="drawer-actions">
      <button class="btn sm" data-action="new-contact" data-type="contact" data-company="${co.id}">${icon('user')}Add person</button>
      <button class="btn sm" data-action="new-deal-company" data-company="${co.id}">${icon('coin')}Deal</button>
    </div>
  </div>
  <div class="drawer-body">
    <div class="section"><dl class="facts">
      <div class="fact"><dt>Website</dt><dd>${co.website ? `<a href="https://${esc(co.website.replace(/^https?:\/\//, ''))}" target="_blank" rel="noopener">${esc(co.website)}</a>` : '—'}</dd></div>
      <div class="fact"><dt>Phone</dt><dd class="mono">${esc(co.phone || '—')}</dd></div>
      <div class="fact"><dt>Open pipeline</dt><dd class="mono">${money(sum(deals.filter(d => d.stage !== 'won'), d => d.value))}</dd></div>
      <div class="fact"><dt>Won to date</dt><dd class="mono">${money(sum(deals.filter(d => d.stage === 'won'), d => d.value))}</dd></div>
    </dl></div>
    <div class="section"><div class="section-head"><h3>People · ${people.length}</h3></div>
      ${people.length ? `<div class="panel">${people.map(p => `<div class="task-row" style="cursor:pointer" data-action="open-contact" data-id="${p.id}">${avatar(p)}<div class="task-main"><div class="task-title">${esc(p.name)}</div><div class="task-sub">${esc(p.title || '')}</div></div>${typePill(p.type)}</div>`).join('')}</div>` : '<div class="muted">No people yet.</div>'}</div>
    <div class="section"><div class="section-head"><h3>Deals · ${deals.length}</h3></div>${deals.length ? deals.map(d => miniDeal(d)).join('') : '<div class="muted">No deals.</div>'}</div>
    <div class="section"><div class="section-head"><h3>Recent activity</h3></div>${feed(acts, true)}</div>
  </div>`;
}

/* ============================== Forms (modal) ============================== */
let formHandler = null;
function openForm({ title, fields, values = {}, submitLabel = 'Save', onSubmit, onDelete }) {
  const dlg = $('#modal'); const form = $('#modal-form');
  form.innerHTML = `<div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x')}</button></div>
  <div class="modal-body">${fields.map(f => {
    const v = values[f.name] ?? f.value ?? '';
    const req = f.required ? ' required' : '';
    const lab = `<label for="f-${f.name}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</label>`;
    let ctl;
    if (f.type === 'select') ctl = `<select class="input" id="f-${f.name}" name="${f.name}"${req}>${f.options.map(([ov, ol]) => `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') ctl = `<textarea class="input" id="f-${f.name}" name="${f.name}" rows="3" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    else ctl = `<input class="input" id="f-${f.name}" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}"${f.list ? ` list="dl-${f.name}"` : ''}${f.type === 'number' ? ' min="0" step="1" inputmode="numeric"' : ''}${req}>${f.list ? `<datalist id="dl-${f.name}">${f.list.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}`;
    return `<div class="field ${f.span ? 'span2' : ''}" data-field="${f.name}">${lab}${ctl}</div>`;
  }).join('')}</div>
  <div class="modal-foot">${onDelete ? `<button type="button" class="btn danger" data-action="modal-delete">${icon('trash')}Delete</button>` : ''}<span class="grow"></span>
    <button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn primary">${esc(submitLabel)}</button></div>`;
  formHandler = { fields, onSubmit, onDelete };
  dlg.showModal();
  form.querySelector('input,select,textarea')?.focus();
}
$('#modal-form').addEventListener('submit', e => {
  e.preventDefault();
  if (!formHandler) return;
  const form = e.target; const data = {}; let ok = true;
  $$('.field', form).forEach(f => { f.classList.remove('invalid'); f.querySelector('.err')?.remove(); });
  for (const f of formHandler.fields) {
    const el = form.elements[f.name]; let v = el.value.trim();
    if (f.required && !v) { ok = false; markInvalid(f.name, 'Required'); continue; }
    if (f.type === 'number') { v = v === '' ? 0 : Number(v.replace(/[,$\s]/g, '')); if (!Number.isFinite(v) || v < 0) { ok = false; markInvalid(f.name, 'Enter a positive amount'); continue; } }
    if (f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { ok = false; markInvalid(f.name, 'Enter a valid email'); continue; }
    data[f.name] = v;
  }
  if (!ok) { form.querySelector('.invalid .input')?.focus(); return; }
  const h = formHandler; $('#modal').close(); formHandler = null;
  h.onSubmit(data);
});
function markInvalid(name, msg) {
  const f = $(`#modal-form [data-field="${name}"]`); if (!f) return;
  f.classList.add('invalid'); f.insertAdjacentHTML('beforeend', `<span class="err">${esc(msg)}</span>`);
}
$('#modal').addEventListener('close', () => { formHandler = null; });

const contactSelect = (emptyLabel = '— None —') => [['', emptyLabel], ...[...db.contacts].sort((a, b) => a.name.localeCompare(b.name)).map(c => [c.id, c.name + (companyOf(c) ? ` · ${companyOf(c).name}` : '')])];

function findOrCreateCompany(name) {
  name = (name || '').trim(); if (!name) return '';
  const hit = db.companies.find(c => norm(c.name) === norm(name));
  if (hit) return hit.id;
  const co = { id: uid(), name, industry: '', city: '', website: '', phone: '', createdAt: today() };
  db.companies.push(co); return co.id;
}

function editContact(id, preset = {}) {
  const c = id ? byId('contacts', id) : null;
  const type = c?.type || preset.type || 'lead';
  const companyName = c ? (companyOf(c)?.name || '') : (preset.company ? byId('companies', preset.company)?.name || '' : '');
  openForm({
    title: c ? `Edit ${c.name}` : `New ${TYPES[type].name.toLowerCase()}`,
    values: { ...c, type, company: companyName, source: c?.source || (type === 'lead' ? 'Website' : ''), quoteLang: c?.quoteLang || preset.quoteLang || business().lang || 'es' },
    fields: [
      { name: 'name', label: 'Full name', required: true, span: 1 },
      { name: 'type', label: 'Type', type: 'select', options: Object.entries(TYPES).map(([k, v]) => [k, v.name]) },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'phone', label: 'Phone', type: 'tel', placeholder: '55 1234 5678' },
      { name: 'company', label: 'Company', list: db.companies.map(x => x.name), placeholder: 'Type to pick or create' },
      { name: 'title', label: 'Job title' },
      { name: 'source', label: 'Source', type: 'select', options: [['', '—'], ...SOURCES.map(s => [s, s])] },
      { name: 'quoteLang', label: 'Quote language', type: 'select', options: [['es', 'Spanish'], ['en', 'English']] },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 1 },
    ],
    onSubmit: (v) => {
      const companyId = findOrCreateCompany(v.company); delete v.company;
      if (c) { Object.assign(c, v, { companyId }); commit('Saved'); }
      else {
        const nc = { id: uid(), ...v, companyId, createdAt: today() };
        db.contacts.push(nc);
        if (preset.onCreated) { preset.onCreated(nc); commit(`${nc.name} added and set on this quote`); return; }
        commit(`${TYPES[nc.type].name} added`);
        openDrawer('contact', nc.id);
      }
    },
    onDelete: c ? () => deleteContact(c.id) : null,
  });
}
function editCompany(id) {
  const co = id ? byId('companies', id) : null;
  openForm({
    title: co ? `Edit ${co.name}` : 'New company', values: co || {},
    fields: [
      { name: 'name', label: 'Company name', required: true, span: 1 },
      { name: 'industry', label: 'Industry', list: INDUSTRIES },
      { name: 'city', label: 'City' },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'website', label: 'Website', span: 1, placeholder: 'example.mx' },
    ],
    onSubmit: (v) => {
      if (co) { Object.assign(co, v); commit('Saved'); }
      else { const n = { id: uid(), ...v, createdAt: today() }; db.companies.push(n); commit('Company added'); openDrawer('company', n.id); }
    },
    onDelete: co ? () => deleteCompany(co.id) : null,
  });
}
function editDeal(id, preset = {}) {
  const d = id ? byId('deals', id) : null;
  if (!d && !db.contacts.length) { toast('Add a contact first'); return; }
  openForm({
    title: d ? 'Edit deal' : 'New deal',
    values: d || { stage: preset.stage || 'new', contactId: preset.contact || '', expectedClose: isoDate(shiftDays(30)) },
    fields: [
      { name: 'title', label: 'Deal name', required: true, span: 1, placeholder: 'e.g. Website redesign' },
      { name: 'value', label: 'Value (MXN)', type: 'number', required: true, placeholder: '50000' },
      { name: 'contactId', label: 'Contact', type: 'select', required: true, options: contactSelect('— Choose —'), span: 1 },
      { name: 'stage', label: 'Stage', type: 'select', options: STAGES.map(s => [s.id, s.name]) },
      { name: 'expectedClose', label: 'Expected close', type: 'date' },
    ],
    onSubmit: (v) => {
      if (d) {
        const stage = v.stage; delete v.stage;
        Object.assign(d, v);
        if (stage !== d.stage) { moveDeal(d.id, stage); return; }
        commit('Deal saved');
      } else {
        const n = { id: uid(), ...v, createdAt: today(), stageAt: today() };
        if (n.stage === 'won') n.closedAt = today();
        db.deals.push(n);
        logActivity(n.contactId, 'stage', `New deal “${n.title}” in ${STAGE[n.stage].name} (${money(n.value)})`);
        commit('Deal added');
      }
    },
    onDelete: d ? async () => { if (await ask(`Delete the deal “${d.title}”?`)) { db.deals = db.deals.filter(x => x.id !== d.id); commit('Deal deleted'); } } : null,
  });
}
function editTask(id, preset = {}) {
  const t = id ? byId('tasks', id) : null;
  openForm({
    title: t ? 'Edit task' : 'New follow-up task',
    values: t || { kind: 'call', due: today(), contactId: preset.contact || '' },
    fields: [
      { name: 'title', label: 'What needs to happen?', required: true, span: 1, placeholder: 'e.g. Call to confirm the quote' },
      { name: 'contactId', label: 'Who', type: 'select', options: contactSelect() },
      { name: 'kind', label: 'Type', type: 'select', options: Object.entries(TASK_KINDS) },
      { name: 'due', label: 'Due date', type: 'date', required: true },
    ],
    onSubmit: (v) => {
      if (t) { Object.assign(t, v); commit('Task saved'); }
      else { db.tasks.push({ id: uid(), ...v, done: false, createdAt: today() }); commit(v.due <= today() ? 'Added to today’s follow-ups' : 'Task added'); }
    },
    onDelete: t ? () => { db.tasks = db.tasks.filter(x => x.id !== t.id); commit('Task deleted'); } : null,
  });
}
async function deleteContact(id) {
  const c = byId('contacts', id); if (!c) return;
  const n = dealsOfContact(id).length;
  if (!await ask(`Delete ${c.name}?${n ? ` Their ${n} deal(s),` : ' Their'} tasks and activity will also be removed.`)) return;
  db.contacts = db.contacts.filter(x => x.id !== id);
  db.deals = db.deals.filter(x => x.contactId !== id);
  db.tasks = db.tasks.filter(x => x.contactId !== id);
  db.activities = db.activities.filter(x => x.contactId !== id);
  if (ui.drawer?.id === id) ui.drawer = null;
  commit(`${c.name} deleted`);
}
async function deleteCompany(id) {
  const co = byId('companies', id); if (!co) return;
  if (!await ask(`Delete ${co.name}? Its people stay, but are unlinked from the company.`)) return;
  db.companies = db.companies.filter(x => x.id !== id);
  db.contacts.forEach(c => { if (c.companyId === id) c.companyId = ''; });
  if (ui.drawer?.id === id) ui.drawer = null;
  commit(`${co.name} deleted`);
}

/* ============================== Global search ============================== */
let srSel = 0;
function searchAll(q) {
  q = norm(q.trim()); if (!q) return [];
  const out = [];
  db.contacts.forEach(c => { const co = companyOf(c); if (norm([c.name, c.email, c.phone, co?.name].join(' ')).includes(q)) out.push({ g: 'People', label: c.name, sub: TYPES[c.type].name + (co ? ` · ${co.name}` : ''), go: () => openDrawer('contact', c.id) }); });
  db.companies.forEach(c => { if (norm([c.name, c.city, c.industry].join(' ')).includes(q)) out.push({ g: 'Companies', label: c.name, sub: c.city || '', go: () => openDrawer('company', c.id) }); });
  db.deals.forEach(d => { const c = contactOfDeal(d); if (norm([d.title, c?.name].join(' ')).includes(q)) out.push({ g: 'Deals', label: d.title, sub: `${STAGE[d.stage].name} · ${money(d.value)}`, go: () => editDeal(d.id) }); });
  return out.slice(0, 12);
}
let srItems = [];
function renderSearch() {
  const box = $('#search-results'); const q = $('#global-search').value;
  srItems = searchAll(q);
  if (!q.trim()) { box.hidden = true; return; }
  srSel = Math.min(srSel, Math.max(0, srItems.length - 1));
  let g = '';
  box.innerHTML = srItems.length ? srItems.map((r, i) => {
    const head = r.g !== g ? `<div class="sr-group">${r.g}</div>` : ''; g = r.g;
    return `${head}<button class="sr-item ${i === srSel ? 'sel' : ''}" data-sr="${i}" role="option">${esc(r.label)}<small>${esc(r.sub)}</small></button>`;
  }).join('') : `<div class="sr-empty">No matches for “${esc(q)}”</div>`;
  box.hidden = false;
}
function pickSearch(i) {
  const r = srItems[i]; if (!r) return;
  $('#global-search').value = ''; $('#search-results').hidden = true; $('#global-search').blur();
  r.go();
}
$('#global-search').addEventListener('input', () => { srSel = 0; renderSearch(); });
$('#global-search').addEventListener('focus', renderSearch);
$('#global-search').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { srSel = Math.min(srSel + 1, srItems.length - 1); renderSearch(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { srSel = Math.max(srSel - 1, 0); renderSearch(); e.preventDefault(); }
  else if (e.key === 'Enter') { pickSearch(srSel); e.preventDefault(); }
  else if (e.key === 'Escape') { e.target.value = ''; $('#search-results').hidden = true; e.target.blur(); }
});
$('#search-results').addEventListener('mousedown', e => { const b = e.target.closest('[data-sr]'); if (b) { e.preventDefault(); pickSearch(+b.dataset.sr); } });
$('#global-search').addEventListener('blur', () => setTimeout(() => { $('#search-results').hidden = true; }, 120));

/* ============================== Toast ============================== */
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `${icon('check')}<span>${esc(msg)}</span>`;
  const box = $('#toasts'); box.appendChild(t);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => t.remove(), 3200);
}

/* ============================== Actions ============================== */
const actions = {
  'toggle-new': (el) => { const m = $('#new-menu'); m.hidden = !m.hidden; el.setAttribute('aria-expanded', String(!m.hidden)); },
  'new-contact': (el) => editContact(null, { type: el.dataset.type, company: el.dataset.company }),
  'new-company': () => editCompany(null),
  'new-deal': (el) => editDeal(null, { stage: el.dataset.stage, contact: el.dataset.contact || (ui.drawer?.kind === 'contact' ? ui.drawer.id : '') }),
  'edit-retainer': (el) => editRetainer(el.dataset.id),
  'new-deliverable': (el) => editDeliverable(el.dataset.id),
  'edit-deliverable': (el) => editDeliverable(el.dataset.id, el.dataset.d),
  'deliv-step': (el) => {
    const c = byId('contacts', el.dataset.id);
    const d = c?.deliverables?.find(x => x.id === el.dataset.d); if (!d) return;
    const k = monthKey();
    d.done = { ...(d.done || {}) };
    d.done[k] = Math.max(0, (d.done[k] || 0) + Number(el.dataset.step));
    if (!d.done[k]) delete d.done[k];
    commit();
  },
  'new-quote': (el) => newQuote(el.dataset.contact || ''),
  'open-quote': (el) => openQuote(el.dataset.id),
  'close-quote': () => { ui.quoteId = null; ui.quotes.tab = 'list'; render(); },
  'quotes-tab': (el) => { ui.quoteId = null; ui.quotes.tab = el.dataset.tab; if (location.hash !== '#quotes') location.hash = '#quotes'; else render(); },
  'quote-status-filter': (el) => { ui.quotes.status = el.dataset.status; render(); },
  'quote-lang': (el) => { const q = byId('quotes', ui.quoteId); if (!q || qLang(q) === el.dataset.lang) return; setQuoteLang(q, el.dataset.lang); commit(`Quote now in ${LANGS[q.lang]}`); },
  'quote-new-client': () => {
    const q = byId('quotes', ui.quoteId); if (!q) return;
    editContact(null, { type: 'client', quoteLang: qLang(q), onCreated: (nc) => { const qq = byId('quotes', q.id); if (qq) { qq.contactId = nc.id; if (nc.quoteLang) setQuoteLang(qq, nc.quoteLang); } } });
  },
  'load-services': () => { if (db.services.length) return; db.services = standardServices(); db.services.push(...standardPackages(db.services)); commit('Standard price list added. Change any price to suit you'); },
  'load-packages': () => { if (packagesList().length) return; const pk = standardPackages(plainServices()); if (!pk.length) { toast('Add reels and ads services first'); return; } db.services.push(...pk); commit('Standard monthly packages added'); },
  'new-package': () => editPackage(null),
  'edit-package': (el) => editPackage(el.dataset.id),
  'quote-retainer': (el) => { const q = byId('quotes', el.dataset.id); if (q) retainerFromQuote(q); },
  'new-service': () => editService(null),
  'edit-service': (el) => editService(el.dataset.id),
  'edit-business': () => editBusiness(),
  'quote-pdf': (el) => { const q = byId('quotes', el.dataset.id); if (q) downloadQuotePdf(q, el); },
  'quote-line-add': () => { const q = byId('quotes', ui.quoteId); if (!q) return; addQuoteLine(q); commit(); $(`#qi-name-${q.items[q.items.length - 1].id}`)?.focus(); },
  'quote-line-remove': (el) => { const q = byId('quotes', ui.quoteId); if (!q) return; q.items = q.items.filter(i => i.id !== el.dataset.id); commit(); },
  'quote-duplicate': (el) => {
    const q = byId('quotes', el.dataset.id); if (!q) return;
    const n = { ...JSON.parse(JSON.stringify(q)), id: uid(), number: nextQuoteNumber(), status: 'draft', date: today(), createdAt: today() };
    delete n.dealId; n.items = (n.items || []).map(i => ({ ...i, id: uid() }));
    db.quotes.push(n); ui.quoteId = n.id; commit(`Copied to ${n.number}`);
  },
  'quote-delete': async (el) => {
    const q = byId('quotes', el.dataset.id); if (!q) return;
    if (!await ask(`Delete quote ${q.number}?`)) return;
    db.quotes = db.quotes.filter(x => x.id !== q.id); ui.quoteId = null; commit(`${q.number} deleted`);
  },
  'quote-deal': (el) => {
    const q = byId('quotes', el.dataset.id); const c = q && byId('contacts', q.contactId);
    if (!c) { toast('Choose a client first'); return; }
    const won = q.status === 'accepted';
    const d = { id: uid(), title: q.title || `Quote ${q.number}`, contactId: c.id, value: quoteTotals(q).base, stage: won ? 'won' : 'proposal',
      expectedClose: won ? today() : quoteValidUntil(q), createdAt: today(), stageAt: today(), quoteId: q.id };
    if (won) d.closedAt = today();
    db.deals.push(d); q.dealId = d.id;
    logActivity(c.id, 'stage', `New deal “${d.title}” in ${STAGE[d.stage].name} (${money(d.value)}) from quote ${q.number}`);
    if (won && c.type === 'lead') c.type = 'client';
    commit(`Added to the pipeline in ${STAGE[d.stage].name}`);
  },
  'new-deal-company': (el) => { const p = contactsOfCompany(el.dataset.company)[0]; if (!p) { toast('Add a person to this company first'); return; } editDeal(null, { contact: p.id }); },
  'new-task': (el) => editTask(null, { contact: el.dataset.contact }),
  'edit-contact': (el) => editContact(el.dataset.id),
  'edit-company': (el) => editCompany(el.dataset.id),
  'edit-deal': (el) => editDeal(el.dataset.id),
  'edit-task': (el) => editTask(el.dataset.id),
  'delete-contact': (el) => deleteContact(el.dataset.id),
  'delete-company': (el) => deleteCompany(el.dataset.id),
  'open-contact': (el) => openDrawer('contact', el.dataset.id),
  'open-company': (el) => openDrawer('company', el.dataset.id),
  'close-drawer': () => closeDrawer(),
  'close-modal': () => $('#modal').close(),
  'modal-delete': () => { const h = formHandler; $('#modal').close(); h?.onDelete?.(); },
  'advance-deal': (el) => { const d = byId('deals', el.dataset.id); const i = STAGES.findIndex(s => s.id === d?.stage); if (d && STAGES[i + 1]) moveDeal(d.id, STAGES[i + 1].id); },
  'toggle-task': (el) => {
    const t = byId('tasks', el.dataset.id); if (!t) return;
    t.done = !t.done; t.doneAt = t.done ? today() : undefined;
    if (t.done && t.contactId) logActivity(t.contactId, t.kind === 'todo' ? 'note' : (ACTS[t.kind] ? t.kind : 'note'), `Completed: ${t.title}`);
    commit(t.done ? 'Task completed' : 'Task reopened');
  },
  'task-status': (el) => { ui.tasks.status = el.dataset.status; render(); },
  'composer-type': (el) => { ui.composerType = el.dataset.type; $$('#drawer .seg button').forEach(b => { const on = b.dataset.type === ui.composerType; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); },
  'compose': (el) => { actions['composer-type'](el); const ta = $('#composer-text'); ta?.scrollIntoView({ block: 'center', behavior: 'smooth' }); ta?.focus(); },
  'log-activity': (el) => {
    const ta = $('#composer-text'); const text = ta.value.trim();
    if (!text) { ta.focus(); toast('Write a short note first'); return; }
    const at = $('#composer-at').value || isoDateTime(new Date());
    logActivity(el.dataset.id, ui.composerType, text, at);
    ta.value = '';
    commit(`${ACTS[ui.composerType].name} logged`);
  },
  'delete-activity': (el) => { db.activities = db.activities.filter(a => a.id !== el.dataset.id); commit('Entry deleted'); },
  'convert': (el) => { const c = byId('contacts', el.dataset.id); c.type = 'client'; logActivity(c.id, 'note', 'Converted from lead to client'); commit(`${c.name} is now a client`); },
  'clear-filters': (el) => { const s = el.dataset.scope; Object.keys(ui[s]).forEach(k => { if (k !== 'sort' && k !== 'status') ui[s][k] = ''; }); render(); },
  'export': async () => {
    const json = JSON.stringify(db, null, 2);
    const filename = `silverback-crm-backup-${today()}.json`;
    if (hosted()) {
      let dl = null; try { dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
      if (dl) {
        try { await dl.save({ filename, data: json }); toast('Backup saved'); return; }
        catch (e) { if (e && e.code === 'declined') return; }
      }
      showBackupText(json); return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast('Backup downloaded');
  },
  'import': () => openImport(),
  'pick-file': () => $('#import-file').click(),
  'copy-backup': async (el) => {
    const ta = $('#backup-text');
    try { await navigator.clipboard.writeText(ta.value); el.textContent = 'Copied'; }
    catch (e) { ta.focus(); ta.select(); el.textContent = 'Press Ctrl+C / ⌘C to copy'; }
  },
  'load-sample': async () => {
    if (!ready) return;
    const has = db.contacts.length || db.companies.length || db.deals.length;
    if (has && !await ask('Replace everything with the sample data? Your current records will be removed.', 'Replace')) return;
    db = seed(); ui.drawer = null; commit('Sample data loaded');
  },
  'erase': async () => {
    if (!await ask('Erase ALL contacts, companies, deals, tasks, activity and quotes? This cannot be undone — export a backup first.', 'Erase everything')) return;
    db = emptyDb(); ui.drawer = null; commit('Everything erased — start fresh');
  },
};
document.addEventListener('click', e => {
  if (e.target.closest('#nav a[data-view="quotes"]')) { ui.quoteId = null; ui.quotes.tab = 'list'; if (location.hash === '#quotes') render(); }
  const el = e.target.closest('[data-action]');
  if (!$('#new-menu').hidden && !e.target.closest('.new-menu')) { $('#new-menu').hidden = true; $('#new-btn').setAttribute('aria-expanded', 'false'); }
  if (!el) return;
  if (el.closest('#new-menu')) $('#new-menu').hidden = true;
  const fn = actions[el.dataset.action];
  if (fn) { if (el.tagName === 'A' && el.getAttribute('href')?.startsWith('#') === false) return; e.preventDefault(); fn(el, e); }
});
document.addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Enter' && el.matches('tr[data-action], .mini-deal[data-action], .task-row[data-action], .ret-row[data-action]')) { actions[el.dataset.action]?.(el); return; }
  if (e.key === '/' && !el.closest('input,textarea,select,dialog')) { e.preventDefault(); $('#global-search').focus(); return; }
  if (e.key === 'Escape' && ui.drawer && !$('#modal').open && el !== $('#global-search')) closeDrawer();
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && el.id === 'composer-text') $('[data-action="log-activity"]')?.click();
});
$('#scrim').addEventListener('click', closeDrawer);

/* Filter inputs (delegated; re-render keeps focus + caret) */
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q-add-service') {
    const q = byId('quotes', ui.quoteId), sv = byId('services', t.value); if (!q || !sv) return;
    addQuoteLine(q, sv); commit(`${sv.name} added`); return;
  }
  if (t.dataset?.q || t.dataset?.qi) { updateQuoteField(t); return; }
  const key = t.dataset?.filter; if (!key) return;
  const [scope, field] = key.split('.');
  ui[scope][field] = e.target.value;
  const isText = e.target.tagName === 'INPUT';
  const pos = isText ? e.target.selectionStart : null;
  render();
  if (isText) { const n = $(`[data-filter="${key}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
});

async function importText(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { toast('That is not valid backup text'); return; }
  if (!data || !Array.isArray(data.contacts) || !Array.isArray(data.deals)) { toast('That is not a Silverback CRM backup'); return; }
  if (!await ask(`Import ${data.contacts.length} contacts and ${data.deals.length} deals? This replaces your current data.`, 'Import')) return;
  const clean = emptyDb();
  for (const c of COLLS) clean[c] = (Array.isArray(data[c]) ? data[c] : []).filter(x => x && typeof x === 'object' && typeof x.id === 'string' && /^[A-Za-z0-9_.~:@+-]{1,100}$/.test(x.id));
  db = clean; ui.drawer = null; commit('Backup imported');
}
function openImport() {
  openForm({
    title: 'Import a backup', submitLabel: 'Import',
    fields: [{ name: 'json', label: 'Paste the backup text here, or choose the backup file', type: 'textarea', required: true, span: 1, placeholder: '{ "contacts": [ … ] }' }],
    onSubmit: (v) => importText(v.json),
  });
  $('#modal-form .modal-body').insertAdjacentHTML('beforeend', `<div class="field span2"><button type="button" class="btn sm" data-action="pick-file">${icon('upload')}Choose backup file…</button></div>`);
}
function showBackupText(json) {
  openForm({
    title: 'Your backup', submitLabel: 'Done',
    fields: [{ name: 'backup', label: 'Copy this text and keep it somewhere safe. To restore it, use Import backup.', type: 'textarea', span: 1 }],
    values: { backup: json }, onSubmit: () => {},
  });
  const ta = $('#f-backup'); ta.id = 'backup-text'; ta.readOnly = true; ta.rows = 10;
  $('#modal-form .modal-body').insertAdjacentHTML('beforeend', `<div class="field span2"><button type="button" class="btn sm" data-action="copy-backup">Copy to clipboard</button></div>`);
}
$('#import-file').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  if ($('#modal').open) $('#modal').close();
  importText(await file.text());
});

window.addEventListener('hashchange', route);
window.addEventListener('storage', e => { if (mode === 'local' && e.key === STORE_KEY) { db = loadLocal() || emptyDb(); render(); } });

function hosted() { return !!(window.claude && typeof window.claude.use === 'function'); }
async function boot() {
  hydrateIcons();
  if (hosted()) {
    setLoading('Opening your CRM…');
    const slow = setTimeout(() => setLoading('Still connecting to your saved data…', true), 10000);
    let store = null;
    try { store = await window.claude.use('db'); } catch (e) { store = null; }
    clearTimeout(slow);
    if (store) { startCloud(store); route(); return; }
    setLoading(null);
  }
  mode = 'local'; ready = true;
  db = loadLocal() || emptyDb();
  route();
}
boot();

// Expose a tiny handle for debugging / automated tests.
window.SilverbackCRM = { get db() { return db; }, get mode() { return mode; }, get ready() { return ready; }, today, money };
})();
