import * as store from './store.js';
import { ANIMATIONS, figureSVG, placeholderSVG } from './figures.js';
import { DEFAULT_LISTS, DEFAULT_PAIN, programme } from './seed.js';
import { lineChart, barChart, heatmap } from './charts.js';

const APP_VERSION = '1.3.0';

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pkey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const todayKey = () => dkey(new Date());
const addDays = (k, n) => { const d = pkey(k); d.setDate(d.getDate() + n); return dkey(d); };
const diffDays = (a, b) => Math.round((pkey(b) - pkey(a)) / 86400000);
const wd = k => (pkey(k).getDay() + 6) % 7; // 0 = Monday
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmt = (k, o) => pkey(k).toLocaleDateString('en-GB', o);
const fmtShort = k => fmt(k, { day: 'numeric', month: 'short' });
const fmtLong = k => fmt(k, { weekday: 'long', day: 'numeric', month: 'long' });
const EFFORT = ['Very easy', 'Easy', 'Moderate', 'Hard', 'Very hard'];
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
const round1 = v => v == null ? null : Math.round(v * 10) / 10;

/* ---------- state ---------- */
// Data model
//   lists:     series of exercises, done as rounds. { id, name, order, rounds, schedule }
//   exercises: { id, listId, name, metric: reps|time, perSide, useKg, goal: { sets, reps, secs, kg }, anim, texts..., order, deleted }
//   day:YYYY-MM-DD: { date, sessions: [{ id, listId, at, log: { exId: { done, sets: [{reps|secs, kg}], effort } } }],
//                     plan: { listId: rounds }, skipped: { listId: n }, pain: { areaId: 0..10 }, note }
let S = null; // { exercises, lists, pain, settings, days }
const ui = { tab: 'today', date: todayKey(), open: null, exList: 'all', range: 30, showSession: new Set() };
const dirty = new Set();
let saveTimer = null;

function markDirty(k) {
  dirty.add(k);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 350);
}
async function flush() {
  clearTimeout(saveTimer);
  if (!S || !dirty.size || !store.isUnlocked()) return;
  const entries = [...dirty].map(k => [k, k.startsWith('day:') ? S.days[k.slice(4)] : S[k]]);
  dirty.clear();
  try { await store.putMany(entries); } catch (e) { console.error(e); toast('Could not save. Try again.'); }
}

function allData() {
  const out = { exercises: S.exercises, lists: S.lists, pain: S.pain, settings: S.settings };
  for (const [k, v] of Object.entries(S.days)) out['day:' + k] = v;
  return out;
}

async function loadState() {
  const d = await store.loadAll();
  S = { exercises: d.exercises, lists: d.lists, pain: d.pain, settings: d.settings || {}, days: {} };
  for (const [k, v] of Object.entries(d)) if (k.startsWith('day:')) S.days[k.slice(4)] = v;
  if (!S.lists) {
    const t = todayKey();
    S.lists = DEFAULT_LISTS.map(l => ({ ...l, schedule: { ...l.schedule, start: t } }));
    S.pain = DEFAULT_PAIN; S.exercises = programme(t);
    S.settings = { created: t };
    await store.putMany([['lists', S.lists], ['pain', S.pain], ['exercises', S.exercises], ['settings', S.settings]]);
  }
  migrate();
}

// Version 1.0 stored one log per day; 1.1 stores rounds (sessions) per series.
function migrate() {
  for (const l of S.lists) {
    if (!l.schedule) { l.schedule = { type: 'daily', days: [], every: 2, start: S.settings.created || todayKey() }; l.rounds = 1; markDirty('lists'); }
  }
  for (const [k, d] of Object.entries(S.days)) {
    if (!d.log) continue;
    const by = {};
    for (const [id, e] of Object.entries(d.log)) {
      const lid = exById(id)?.listId || 'other';
      (by[lid] ||= { id: uid(), listId: lid, at: k, log: {} }).log[id] = e;
    }
    d.sessions = Object.values(by);
    delete d.log; delete d.planned;
    markDirty('day:' + k);
  }
  addMissingExercises();
  moveHipExercises();
}

// 1.3: the two 90/90 exercises move to right after the seated knee drops. Runs once, so a later
// change of order in the app is kept.
function moveHipExercises() {
  if (S.settings.moved9090) return;
  S.settings.moved9090 = true;
  markDirty('settings');
  const prev = exById('m-knee-drops');
  const moving = ['m-9090-lean', 'm-9090-ankle'].map(exById).filter(e => e && e.listId === prev?.listId);
  if (!moving.length) return;
  const sorted = [...S.exercises].sort((a, b) => a.order - b.order).filter(e => !moving.includes(e));
  sorted.splice(sorted.indexOf(prev) + 1, 0, ...moving);
  sorted.forEach((x, n) => { x.order = n; });
  S.exercises = sorted;
  markDirty('exercises');
}

// Exercises added to the programme after the first install: insert them once, after the exercise they follow.
// An exercise the user deleted stays deleted (its record is kept with deleted: true).
const ADDED_EXERCISES = [
  { id: 'm-knee-drops', after: 'm-knee-chest' },
  { id: 's-clamshell', after: 's-bear-band' },
];
function addMissingExercises() {
  let changed = false;
  const base = programme(todayKey());
  for (const { id, after } of ADDED_EXERCISES) {
    if (exById(id)) continue;
    const e = base.find(x => x.id === id);
    const prev = exById(after);
    if (!e || !listById(e.listId)) continue;
    const sorted = [...S.exercises].sort((a, b) => a.order - b.order);
    const i = prev ? sorted.indexOf(prev) + 1 : sorted.length;
    sorted.splice(i, 0, e);
    sorted.forEach((x, n) => { x.order = n; });
    S.exercises = sorted;
    changed = true;
  }
  if (changed) markDirty('exercises');
}

/* ---------- domain logic ---------- */
const liveEx = () => S.exercises.filter(e => !e.deleted).sort((a, b) => a.order - b.order);
const exById = id => S.exercises.find(e => e.id === id);
const listById = id => S.lists.find(l => l.id === id);
const listsSorted = () => [...S.lists].sort((a, b) => a.order - b.order);
const listEx = lid => liveEx().filter(e => e.listId === lid);
// The series as it applies to day k: without exercises that were added to the app after that day.
const listExOn = (lid, k) => listEx(lid).filter(e => !(e.createdAt > k && e.createdAt > (S.settings.created || '')));
const painSorted = () => S.pain.filter(p => !p.deleted).sort((a, b) => a.order - b.order);

function scheduledOn(list, k) {
  const s = list.schedule || { type: 'daily' };
  if (s.start && s.type !== 'interval' && k < s.start) return false;
  switch (s.type) {
    case 'daily': return true;
    case 'weekdays': return (s.days || []).includes(wd(k));
    case 'interval': {
      const d = diffDays(s.start || k, k);
      return d >= 0 && d % Math.max(1, s.every || 1) === 0;
    }
    default: return false;
  }
}
function computePlan(k) {
  const plan = {};
  for (const l of S.lists) if (scheduledOn(l, k) && listEx(l.id).length) plan[l.id] = l.rounds || 1;
  return plan;
}
// Suggested rounds per series. Past days keep the plan that was saved with them.
function planOn(k) {
  const d = S.days[k];
  if (d?.plan && k < todayKey()) return d.plan;
  return computePlan(k);
}
function wantedRounds(k, lid) {
  const d = S.days[k];
  return Math.max(0, (planOn(k)[lid] || 0) - (d?.skipped?.[lid] || 0));
}

function getDay(k, create = false) {
  let d = S.days[k];
  if (!d && create) d = S.days[k] = { date: k, sessions: [], pain: {}, note: '' };
  if (d) d.sessions ||= [];
  return d;
}
function touchDay(k) {
  const d = getDay(k, true);
  if (k >= todayKey() || !d.plan) d.plan = computePlan(k);
  markDirty('day:' + k);
}

// Fraction of a round on day k that is done (0..1). An exercise that was added to the series after
// that day doesn't count, so rounds finished earlier stay complete.
function sessionFrac(s, k) {
  const ids = Object.keys(s.log || {}).filter(id => exById(id));
  const listIds = listExOn(s.listId, k).map(e => e.id);
  const total = new Set([...listIds, ...ids]).size || 1;
  const done = ids.filter(id => s.log[id]?.done).length;
  return Math.min(1, done / total);
}

function dayStats(k) {
  const d = S.days[k];
  const sessions = d?.sessions || [];
  let planned = 0, done = 0, full = 0, extra = 0;
  const lids = new Set([...Object.keys(planOn(k)), ...sessions.map(s => s.listId)]);
  for (const lid of lids) {
    const want = wantedRounds(k, lid);
    const fr = sessions.filter(s => s.listId === lid).map(s => sessionFrac(s, k)).sort((a, b) => b - a);
    planned += want;
    fr.forEach((f, i) => {
      if (i < want) done += f; else if (f > 0) extra++;
      if (f >= 1) full++;
    });
  }
  return { planned, done, full, extra, any: sessions.some(s => sessionFrac(s, k) > 0) };
}

function goalText(ex) {
  const g = ex.goal || {};
  const side = ex.perSide ? ' each side' : '';
  const kg = ex.useKg && g.kg ? ` · ${g.kg} kg` : '';
  if (ex.metric === 'time') return `${g.sets || 1} × ${g.secs || 30}s${side}${kg}`;
  return `${g.sets || 1} × ${g.reps || 10}${side}${kg}`;
}
function scheduleText(l) {
  const s = l.schedule || {};
  const r = (l.rounds || 1) > 1 ? ` · ${l.rounds} rounds` : '';
  if (s.type === 'daily') return 'Every day' + r;
  if (s.type === 'weekdays') return ((s.days || []).length ? [...s.days].sort().map(i => WD[i]).join(', ') : 'No days picked') + r;
  if (s.type === 'interval') return (s.every === 2 ? 'Every other day' : `Every ${s.every} days`) + r;
  return 'No fixed days';
}
function lastKg(ex) {
  const keys = Object.keys(S.days).sort().reverse();
  for (const k of keys) for (const s of S.days[k].sessions || []) {
    const e = s.log?.[ex.id];
    const kg = e?.done && e.sets?.find(x => x.kg)?.kg;
    if (kg) return kg;
  }
  return ex.goal?.kg || 0;
}
function goalSets(ex) {
  const g = ex.goal || {};
  const kg = ex.useKg ? lastKg(ex) : undefined;
  return Array.from({ length: g.sets || 1 }, () => {
    const s = ex.metric === 'time' ? { secs: g.secs || 30 } : { reps: g.reps || 10 };
    if (ex.useKg) s.kg = kg;
    return s;
  });
}
const setVal = (ex, s) => ex.metric === 'time' ? (s.secs ?? 0) : (s.reps ?? 0);

// Every logged exercise entry, oldest first: { k, session, e }
function allEntries(exId) {
  const out = [];
  for (const k of Object.keys(S.days).sort()) for (const s of S.days[k].sessions || []) {
    const e = s.log?.[exId];
    if (e?.done) out.push({ k, s, e });
  }
  return out;
}

/* ---------- toast & sheets ---------- */
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false; t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.hidden = true, 250); }, 2200);
}

let sheetResolve = null;
function openSheet(html, { full = false } = {}) {
  const root = $('#sheet');
  root.innerHTML = `<div class="scrim" data-act="close-sheet"></div><div class="panel ${full ? 'full' : ''}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('open'));
}
// Swipe down to close: drag the sheet when its content is scrolled to the top (or from the grab bar).
function initSheetSwipe() {
  const root = $('#sheet');
  let drag = null;
  root.addEventListener('touchstart', e => {
    const panel = e.target.closest('.panel');
    if (!panel || e.touches.length !== 1 || !root.classList.contains('open')) return;
    const fromGrab = e.target.classList.contains('grab') || e.touches[0].clientY - panel.getBoundingClientRect().top < 40;
    if (panel.scrollTop > 0 && !fromGrab) return;
    drag = { panel, fromGrab, y0: e.touches[0].clientY, t0: Date.now(), dy: 0, active: false };
  }, { passive: true });
  root.addEventListener('touchmove', e => {
    if (!drag) return;
    const dy = e.touches[0].clientY - drag.y0;
    if (!drag.active) {
      if (dy < -4 || (drag.panel.scrollTop > 0 && dy > 0 && !drag.fromGrab)) { drag = null; return; }
      if (dy < 8) return;
      drag.active = true;
      drag.panel.style.transition = 'none';
    }
    e.preventDefault();
    drag.dy = Math.max(0, dy);
    drag.panel.style.transform = `translateY(${drag.dy}px)`;
  }, { passive: false });
  const end = () => {
    if (!drag) return;
    const { panel, dy, t0, active } = drag;
    drag = null;
    if (!active) return;
    panel.style.transition = '';
    const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.5;
    if (dy > Math.min(140, panel.offsetHeight * 0.25) || fast) {
      panel.style.transform = '';
      closeSheet();
    } else {
      panel.style.transform = '';
    }
  };
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);
}

function closeSheet(result) {
  const root = $('#sheet');
  root.classList.remove('open');
  setTimeout(() => { if (!root.classList.contains('open')) { root.hidden = true; root.innerHTML = ''; } }, 250);
  if (sheetResolve) { const r = sheetResolve; sheetResolve = null; r(result); }
}
function confirmSheet(title, body, ok = 'OK', danger = false) {
  openSheet(`<h2>${esc(title)}</h2><p class="muted">${body}</p>
    <div class="row-btns"><button class="btn ghost" data-act="sheet-no">Cancel</button>
    <button class="btn ${danger ? 'danger' : 'primary'}" data-act="sheet-yes">${esc(ok)}</button></div>`);
  return new Promise(r => { sheetResolve = r; });
}
function promptSheet(title, body, { value = '', type = 'text', ok = 'OK', placeholder = '' } = {}) {
  openSheet(`<h2>${esc(title)}</h2>${body ? `<p class="muted">${body}</p>` : ''}
    <form data-form="prompt"><input class="input" name="v" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" ${type === 'password' ? 'inputmode="numeric"' : ''}>
    <div class="row-btns"><button type="button" class="btn ghost" data-act="sheet-no">Cancel</button>
    <button class="btn primary">${esc(ok)}</button></div></form>`);
  setTimeout(() => $('#sheet input')?.focus(), 300);
  return new Promise(r => { sheetResolve = r; });
}

/* ---------- PIN screen (first setup, or when the key isn't remembered yet) ---------- */
const lockUI = { mode: 'unlock', pin: '', first: '', len: 0, busy: false, msg: '' };

async function showLock() {
  document.body.classList.add('locked');
  $('#app').hidden = true;
  const has = await store.hasPin();
  lockUI.mode = has ? 'unlock' : 'setup';
  lockUI.len = has ? await store.pinLength() : 0;
  lockUI.pin = ''; lockUI.first = ''; lockUI.msg = '';
  renderLock();
}

function renderLock() {
  const L = lockUI;
  const title = { unlock: 'Enter your PIN', setup: 'Choose a PIN', confirm: 'Repeat your PIN' }[L.mode];
  const sub = L.msg || {
    unlock: 'After this, the app opens directly on this phone. Keep your PIN for encrypted backups.',
    setup: '4 to 6 digits. It encrypts your data. You only need it again for encrypted backups.',
    confirm: 'Enter the same PIN again.',
  }[L.mode];
  const dots = L.mode === 'unlock' && L.len ? L.len : Math.max(4, L.pin.length);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', L.mode === 'unlock' ? 'forgot' : 'ok', '0', 'del'];
  $('#lock').innerHTML = `
    <div class="lock-inner">
      <div class="lock-logo">${logoSVG()}</div>
      <h1>${title}</h1>
      <p class="lock-sub ${L.msg ? 'err' : ''}">${esc(sub)}</p>
      <div class="pin-dots ${L.busy ? 'busy' : ''}">${Array.from({ length: dots }, (_, i) => `<span class="${i < L.pin.length ? 'on' : ''}"></span>`).join('')}</div>
      <div class="keypad">${keys.map(k => {
        if (k === 'del') return `<button class="key fn" data-key="del" aria-label="Delete">⌫</button>`;
        if (k === 'ok') return `<button class="key fn ok" data-key="ok" ${L.pin.length < 4 ? 'disabled' : ''}>Next</button>`;
        if (k === 'forgot') return `<button class="key fn small" data-key="forgot">Forgot?</button>`;
        return `<button class="key" data-key="${k}">${k}</button>`;
      }).join('')}</div>
    </div>`;
  document.getElementById('lock').hidden = false;
}

function lockedOutFor() {
  const until = Number(localStorage.getItem('lockout-until') || 0);
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

async function onKey(k) {
  const L = lockUI;
  if (L.busy) return;
  if (k === 'forgot') return forgotPin();
  if (k === 'del') { L.pin = L.pin.slice(0, -1); L.msg = ''; return renderLock(); }
  if (k === 'ok') {
    if (L.mode === 'setup' && L.pin.length >= 4) { L.first = L.pin; L.pin = ''; L.mode = 'confirm'; return renderLock(); }
    if (L.mode === 'confirm') return finishSetup();
    return;
  }
  if (L.pin.length >= 6) return;
  const wait = lockedOutFor();
  if (L.mode === 'unlock' && wait) { L.msg = `Too many tries. Wait ${wait}s.`; return renderLock(); }
  L.pin += k; L.msg = '';
  renderLock();
  if (L.mode === 'unlock' && L.pin.length === L.len) return tryUnlock();
  if (L.mode === 'confirm' && L.pin.length === L.first.length) return finishSetup();
}

async function tryUnlock() {
  const L = lockUI;
  L.busy = true; renderLock();
  const ok = await store.unlock(L.pin).catch(() => false);
  L.busy = false;
  if (!ok) {
    const fails = Number(localStorage.getItem('pin-fails') || 0) + 1;
    localStorage.setItem('pin-fails', fails);
    if (fails >= 5) localStorage.setItem('lockout-until', Date.now() + 30000 * 2 ** Math.min(fails - 5, 6));
    L.pin = ''; L.msg = 'Wrong PIN';
    renderLock();
    const d = $('.pin-dots'); d?.classList.add('shake');
    return;
  }
  localStorage.removeItem('pin-fails'); localStorage.removeItem('lockout-until');
  await afterUnlock();
}

async function finishSetup() {
  const L = lockUI;
  if (L.pin !== L.first) { L.mode = 'setup'; L.pin = ''; L.first = ''; L.msg = "PINs didn't match. Try again."; return renderLock(); }
  L.busy = true; renderLock();
  await store.createPin(L.pin);
  L.busy = false;
  await afterUnlock();
}

async function afterUnlock() {
  await loadState();
  lockUI.pin = '';
  $('#lock').hidden = true; $('#lock').innerHTML = '';
  document.body.classList.remove('locked');
  $('#app').hidden = false;
  ui.date = todayKey(); ui.tab = 'today'; ui.open = null;
  render();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}

async function forgotPin() {
  const ok = await confirmSheet('Forgot your PIN?',
    'Your data is encrypted with the PIN, so it cannot be recovered without it. You can erase everything on this phone and start again, then restore a backup file (an encrypted backup needs the PIN it was made with).',
    'Erase all data', true);
  if (!ok) return;
  const typed = await promptSheet('Type ERASE to confirm', 'This deletes all exercises, logs and pain scores on this phone.', { ok: 'Erase' });
  if ((typed || '').trim().toUpperCase() !== 'ERASE') return;
  await store.wipe();
  localStorage.removeItem('pin-fails'); localStorage.removeItem('lockout-until');
  showLock();
}

/* ---------- rendering ---------- */
function render() {
  if (!S) return;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  const v = $('#view');
  v.innerHTML = ({ today: viewToday, exercises: viewExercises, progress: viewProgress, settings: viewSettings })[ui.tab]();
}

function logoSVG() {
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="var(--accent)"/>
  <path d="M18 40c6-14 22-14 28 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="21" r="5.5" fill="#fff"/></svg>`;
}

function ring(done, total, size = 52) {
  const r = (size - 6) / 2, c = 2 * Math.PI * r, f = total ? Math.min(1, done / total) : 0;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
  </svg>`;
}

function installHint() {
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (standalone || localStorage.getItem('hide-install')) return '';
  return `<div class="card hint"><div><strong>Add to Home Screen</strong><br><span class="muted">In Safari, tap Share, then "Add to Home Screen". It then opens full-screen and works offline.</span></div>
    <button class="icon-btn" data-act="hide-install" aria-label="Dismiss">✕</button></div>`;
}

function backupHint() {
  const last = S.settings.lastBackup;
  const days = last ? diffDays(last.slice(0, 10), todayKey()) : null;
  const logged = Object.keys(S.days).length;
  if (logged < 3 || (days != null && days < 14)) return '';
  return `<div class="card hint warn"><div><strong>${last ? `Last backup ${days} days ago` : 'No backup yet'}</strong><br><span class="muted">Your data only lives on this phone. Save a backup to iCloud Drive now and then.</span></div>
    <button class="btn small" data-act="export">Back up</button></div>`;
}

/* Today */
// Rounds shown for a series on a day: the real ones, then placeholders for suggested rounds not started yet.
function roundsFor(k, lid) {
  const real = (S.days[k]?.sessions || []).filter(s => s.listId === lid);
  const want = wantedRounds(k, lid);
  const virtual = Array.from({ length: Math.max(0, want - real.length) }, (_, i) => ({ id: `v:${lid}:${i}`, listId: lid, log: {}, virtual: true }));
  return { real, all: [...real, ...virtual], want };
}

function viewToday() {
  const k = ui.date, t = todayKey();
  const day = S.days[k] || { sessions: [], pain: {}, note: '' };
  const st = dayStats(k);
  const monday = addDays(k, -wd(k));
  const strip = Array.from({ length: 7 }, (_, i) => {
    const dk = addDays(monday, i), s = dayStats(dk);
    const frac = s.planned ? s.done / s.planned : (s.any ? 1 : 0);
    const cls = [dk === k ? 'sel' : '', dk === t ? 'today' : '', dk > t ? 'future' : ''].join(' ');
    return `<button class="wday ${cls}" data-act="goto-date" data-date="${dk}">
      <span class="wd">${WD[i][0]}</span><span class="dn">${pkey(dk).getDate()}</span>
      <span class="bar"><i style="width:${Math.round(Math.min(1, frac) * 100)}%"></i></span></button>`;
  }).join('');

  const blocks = listsSorted().map(l => {
    const { all, want } = roundsFor(k, l.id);
    if (!all.length) return '';
    const skipped = day.skipped?.[l.id] || 0;
    return `<div class="series">
      <h3 class="sec">${esc(l.name)} <span class="muted">${want ? `· suggested ${want} round${want > 1 ? 's' : ''}` : '· extra'}</span></h3>
      ${all.map((s, i) => sessionCard(l, s, i, all.length, k)).join('')}
      ${skipped ? `<button class="link small-link" data-act="unskip" data-lid="${l.id}">Undo skip</button>` : ''}
    </div>`;
  }).join('');
  const skippedOnly = listsSorted().filter(l => !roundsFor(k, l.id).all.length && day.skipped?.[l.id]).map(l =>
    `<p class="muted small pad">${esc(l.name)} skipped. <button class="link" data-act="unskip" data-lid="${l.id}">Undo</button></p>`).join('');

  const title = k === t ? 'Today' : k === addDays(t, -1) ? 'Yesterday' : k === addDays(t, 1) ? 'Tomorrow' : fmt(k, { weekday: 'long' });
  const ringTxt = st.planned ? `${Math.floor(st.done + 1e-9)}/${st.planned}` : `${st.full}`;
  return `
  <header class="top">
    <div>
      <p class="eyebrow">${fmtLong(k)}</p>
      <h1>${title}</h1>
    </div>
    <div class="top-ring" aria-label="${ringTxt} rounds done">${ring(st.planned ? st.done : st.full, st.planned || Math.max(1, st.full))}<span>${ringTxt}</span></div>
  </header>
  <nav class="week">
    <button class="icon-btn" data-act="shift-week" data-n="-7" aria-label="Previous week">‹</button>
    <div class="days">${strip}</div>
    <button class="icon-btn" data-act="shift-week" data-n="7" aria-label="Next week">›</button>
  </nav>
  ${k !== t ? `<button class="link center" data-act="goto-date" data-date="${t}">Back to today</button>` : ''}
  ${installHint()}${backupHint()}
  <section>
    ${blocks || `<div class="empty"><p>No series suggested${k === t ? ' today' : ''}.</p><p class="muted">Rest day, or start one below.</p></div>`}
    ${skippedOnly}
    <div class="start-row"><span class="muted small">Start a round</span>
      ${listsSorted().filter(l => listEx(l.id).length).map(l => `<button class="btn ghost" data-act="start-round" data-lid="${l.id}">+ ${esc(l.name)}</button>`).join('')}</div>
  </section>
  <section class="card pain">
    <div class="card-head"><h2>How does it feel?</h2><span class="muted small">0 = nothing, 10 = worst</span></div>
    ${painSorted().map(p => painRow(p, day.pain?.[p.id])).join('')}
    <label class="lbl" for="note">Notes</label>
    <textarea id="note" class="input" rows="3" data-input="note" placeholder="Sleep, activities, what helped or hurt…">${esc(day.note || '')}</textarea>
  </section>`;
}

function sessionCard(l, s, i, n, k) {
  const exs = listExOn(l.id, k);
  // also show exercises logged in this round that were later removed from the series
  const extraIds = Object.keys(s.log || {}).filter(id => exById(id) && !exs.some(e => e.id === id));
  const items = [...exs, ...extraIds.map(exById)];
  const done = items.filter(e => s.log?.[e.id]?.done).length;
  const complete = items.length && done === items.length;
  const collapsed = complete && !ui.showSession.has(s.id);
  return `<article class="round ${complete ? 'complete' : ''} ${s.virtual ? 'virtual' : ''}">
    <header class="round-head">
      <button class="round-title" data-act="toggle-round" data-sid="${s.id}">
        <span class="mini-ring">${ring(done, items.length || 1, 30)}</span>
        <span><strong>Round ${i + 1}${n > 1 ? ` of ${n}` : ''}</strong><span class="muted small"> · ${done}/${items.length} done</span></span>
      </button>
      ${s.virtual
        ? `<button class="link small-link" data-act="skip-round" data-lid="${l.id}">Skip</button>`
        : `<button class="link small-link" data-act="all-done" data-sid="${s.id}">${complete ? '' : 'All done'}</button><button class="icon-btn small" data-act="delete-round" data-sid="${s.id}" aria-label="Remove round">✕</button>`}
    </header>
    ${collapsed ? '' : items.map(ex => exRow(ex, s)).join('')}
  </article>`;
}

function painRow(p, v) {
  const btns = Array.from({ length: 11 }, (_, i) =>
    `<button class="pv p${i} ${v === i ? 'on' : ''} ${v != null && i <= v && v > 0 ? 'fill' : ''}" style="--i:${i}" data-act="pain" data-cat="${p.id}" data-v="${i}" aria-label="${esc(p.name)} ${i}">${i}</button>`).join('');
  return `<div class="pain-row"><div class="pain-name"><span>${esc(p.name)}</span><strong>${v == null ? '–' : v}</strong></div><div class="pscale">${btns}</div></div>`;
}

function setText(ex, s) {
  return setVal(ex, s) + (ex.metric === 'time' ? 's' : '') + (ex.useKg && s.kg ? ` @ ${s.kg}kg` : '');
}

function exRow(ex, s) {
  const e = s.log?.[ex.id];
  const done = !!e?.done;
  const key = `${s.id}|${ex.id}`;
  const open = ui.open === key;
  const sets = e?.sets || [];
  const summary = done && sets.length
    ? sets.map(x => setText(ex, x)).join(' · ') + (ex.perSide ? ' each side' : '') + (e.effort ? ` · ${EFFORT[e.effort - 1]}` : '')
    : goalText(ex) + (ex.metric === 'time' ? ' hold' : '');
  return `<div class="ex ${done ? 'done' : ''} ${open ? 'open' : ''}">
    <div class="ex-main">
      <button class="check" data-act="toggle-done" data-sid="${s.id}" data-id="${ex.id}" aria-label="${done ? 'Mark not done' : 'Mark done'}">
        <svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></button>
      <button class="ex-body" data-act="toggle-open" data-sid="${s.id}" data-id="${ex.id}">
        <span class="ex-thumb">${ex.anim ? figureSVG(ex.anim, { still: true }) : placeholderSVG()}</span>
        <span class="ex-text"><span class="ex-name">${esc(ex.name)}</span><span class="ex-sub">${esc(summary)}</span></span>
        <span class="chev">›</span>
      </button>
    </div>
    ${open ? exLogPanel(ex, e, s) : ''}
  </div>`;
}

function exLogPanel(ex, e, s) {
  const sets = e?.sets?.length ? e.sets : goalSets(ex);
  const unit = ex.metric === 'time' ? 's' : 'reps';
  const a = `data-sid="${s.id}" data-id="${ex.id}"`;
  return `<div class="ex-log">
    <div class="ex-anim">${ex.anim ? figureSVG(ex.anim) : ''}</div>
    ${ex.perSide ? '<p class="muted small">Numbers are per side.</p>' : ''}
    <div class="sets">${sets.map((x, i) => `
      <div class="set"><span class="muted">Set ${i + 1}</span>
        <div class="set-steppers">
        <div class="stepper"><button data-act="set-step" ${a} data-i="${i}" data-d="-1" aria-label="Less">−</button>
        <span><strong>${setVal(ex, x)}</strong> ${unit}</span>
        <button data-act="set-step" ${a} data-i="${i}" data-d="1" aria-label="More">+</button></div>
        ${ex.useKg ? `<div class="stepper kg"><button data-act="kg-step" ${a} data-i="${i}" data-d="-1" aria-label="Lighter">−</button>
        <span><strong>${x.kg || 0}</strong> kg</span>
        <button data-act="kg-step" ${a} data-i="${i}" data-d="1" aria-label="Heavier">+</button></div>` : ''}
        </div></div>`).join('')}
      <div class="set-btns"><button class="link" data-act="set-add" ${a}>+ Set</button>${sets.length > 1 ? `<button class="link" data-act="set-remove" ${a}>− Set</button>` : ''}</div>
    </div>
    <p class="lbl">Effort</p>
    <div class="chips">${EFFORT.map((l, i) => `<button class="chip ${e?.effort === i + 1 ? 'on' : ''}" data-act="effort" ${a} data-v="${i + 1}">${l}</button>`).join('')}</div>
    <div class="row-btns">
      <button class="btn ghost" data-act="detail" data-id="${ex.id}">How to</button>
      <button class="btn ${e?.done ? 'ghost' : 'primary'}" data-act="toggle-done" ${a}>${e?.done ? 'Undo' : 'Done'}</button>
    </div>
  </div>`;
}

/* Exercises */
function viewExercises() {
  const lists = listsSorted();
  const filter = ui.exList;
  const shown = filter === 'all' ? lists : [listById(filter)].filter(Boolean);
  const orphan = liveEx().filter(e => !listById(e.listId));
  return `
  <header class="top"><div><p class="eyebrow">${liveEx().length} exercises</p><h1>Exercises</h1></div>
    <button class="btn primary round-btn" data-act="edit-ex" aria-label="New exercise">+</button></header>
  <div class="seg">${[['all', 'All'], ...lists.map(l => [l.id, l.name])].map(([id, n]) =>
    `<button class="${filter === id ? 'on' : ''}" data-act="ex-filter" data-id="${id}">${esc(n)}</button>`).join('')}</div>
  ${shown.map(l => {
    const xs = listEx(l.id);
    return `<div class="list-head"><div><h3 class="sec">${esc(l.name)} <span class="muted">${xs.length}</span></h3>
      <p class="muted small">${esc(scheduleText(l))}</p></div><button class="link" data-act="edit-list" data-id="${l.id}">Edit series</button></div>
    ${xs.length ? `<div class="grid">${xs.map(exCard).join('')}</div>` : `<p class="muted pad">No exercises in this series yet.</p>`}`;
  }).join('')}
  ${orphan.length && filter === 'all' ? `<h3 class="sec">Other</h3><div class="grid">${orphan.map(exCard).join('')}</div>` : ''}
  <button class="btn ghost wide" data-act="edit-list">+ New series</button>`;
}

function exCard(ex) {
  return `<button class="excard" data-act="detail" data-id="${ex.id}">
    <span class="fig-wrap">${ex.anim ? figureSVG(ex.anim, { still: true }) : placeholderSVG()}</span>
    <span class="excard-name">${esc(ex.name)}</span>
    <span class="muted small">${esc(goalText(ex))}</span>
  </button>`;
}

function exHistory(ex, n = 20) {
  return allEntries(ex.id).slice(-n).map(({ k, e }) => {
    const total = (e.sets || []).reduce((s, x) => s + setVal(ex, x), 0);
    const kg = ex.useKg ? Math.max(0, ...(e.sets || []).map(x => x.kg || 0)) : 0;
    return { label: fmtShort(k), value: total, sub: `${(e.sets || []).length} sets${kg ? ` · ${kg} kg` : ''}${e.effort ? ' · ' + EFFORT[e.effort - 1] : ''}` };
  });
}

function detailSheet(id) {
  const ex = exById(id);
  if (!ex) return;
  const hist = exHistory(ex);
  const unit = ex.metric === 'time' ? 's' : '';
  const siblings = listEx(ex.listId), pos = siblings.findIndex(e => e.id === ex.id);
  openSheet(`
    <div class="detail-fig">${ex.anim ? figureSVG(ex.anim, { size: 'big' }) : `<div class="nofig">${placeholderSVG()}<span class="muted small">No animation</span></div>`}</div>
    <p class="eyebrow">${esc(listById(ex.listId)?.name || '')}${pos >= 0 ? ` · ${pos + 1} of ${siblings.length}` : ''}</p>
    <h2>${esc(ex.name)}</h2>
    <div class="facts"><span><b>${esc(goalText(ex))}</b>${ex.metric === 'time' ? ' hold' : ''}</span>${ex.useKg ? `<span>Last weight ${lastKg(ex) || '–'} kg</span>` : ''}</div>
    ${ex.summary ? `<p>${esc(ex.summary)}</p>` : ''}
    ${ex.steps?.length ? `<h3>How to</h3><ol class="steps">${ex.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${ex.easier || ex.harder ? `<div class="variants">
      ${ex.easier ? `<div class="var easier"><h4>Easier</h4><p>${esc(ex.easier)}</p></div>` : ''}
      ${ex.harder ? `<div class="var harder"><h4>Harder</h4><p>${esc(ex.harder)}</p></div>` : ''}</div>` : ''}
    ${ex.notes ? `<h3>My notes</h3><p class="pre">${esc(ex.notes)}</p>` : ''}
    <h3>History</h3>
    ${hist.length ? `<p class="muted small">Total ${ex.metric === 'time' ? 'seconds' : 'reps'} per round${ex.perSide ? ' (per side)' : ''}, last ${hist.length}</p>${barChart(hist, { unit })}` : `<p class="muted">Not logged yet.</p>`}
    <div class="row-btns">
      <button class="btn ghost" data-act="move-ex" data-id="${ex.id}" data-d="-1" ${pos <= 0 ? 'disabled' : ''} aria-label="Move up in series">↑</button>
      <button class="btn ghost" data-act="move-ex" data-id="${ex.id}" data-d="1" ${pos >= siblings.length - 1 ? 'disabled' : ''} aria-label="Move down in series">↓</button>
      <button class="btn ghost danger-text" data-act="delete-ex" data-id="${ex.id}">Delete</button>
      <button class="btn primary" data-act="edit-ex" data-id="${ex.id}">Edit</button>
    </div>`, { full: true });
}

function editSheet(id) {
  const ex = id ? exById(id) : null;
  const e = ex || {
    name: '', listId: ui.exList !== 'all' ? ui.exList : listsSorted()[0]?.id, metric: 'reps', perSide: false, useKg: false,
    goal: { sets: 1, reps: 10, secs: 30 }, anim: '', summary: '', steps: [], easier: '', harder: '', notes: '',
  };
  openSheet(`
    <h2>${ex ? 'Edit exercise' : 'New exercise'}</h2>
    <form data-form="exercise" data-id="${ex?.id || ''}">
      <label class="lbl">Name</label>
      <input class="input" name="name" required value="${esc(e.name)}" placeholder="e.g. Glute bridge">
      <label class="lbl">Series</label>
      <select class="input" name="listId">${listsSorted().map(l => `<option value="${l.id}" ${l.id === e.listId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
      <label class="lbl">Goal</label>
      <div class="seg small">
        <label><input type="radio" name="metric" value="reps" ${e.metric !== 'time' ? 'checked' : ''}><span>Repetitions</span></label>
        <label><input type="radio" name="metric" value="time" ${e.metric === 'time' ? 'checked' : ''}><span>Hold time</span></label>
      </div>
      <div class="inline">
        <label>Sets<input class="input" name="sets" type="number" min="1" max="20" inputmode="numeric" value="${e.goal?.sets || 1}"></label>
        <label class="m-reps">Reps<input class="input" name="reps" type="number" min="1" max="200" inputmode="numeric" value="${e.goal?.reps || 10}"></label>
        <label class="m-time">Seconds<input class="input" name="secs" type="number" min="1" max="600" inputmode="numeric" value="${e.goal?.secs || 30}"></label>
      </div>
      <label class="toggle"><input type="checkbox" name="perSide" ${e.perSide ? 'checked' : ''}><span>Each side (left and right)</span></label>
      <label class="toggle"><input type="checkbox" name="useKg" ${e.useKg ? 'checked' : ''}><span>Log weight (kg)</span></label>
      <label class="lbl">Animation</label>
      <div class="anim-pick">
        <select class="input" name="anim"><option value="">None</option>${Object.entries(ANIMATIONS).map(([k, a]) => `<option value="${k}" ${k === e.anim ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</select>
        <div class="anim-preview">${e.anim ? figureSVG(e.anim) : placeholderSVG()}</div>
      </div>
      <label class="lbl">Short description</label>
      <textarea class="input" name="summary" rows="2">${esc(e.summary)}</textarea>
      <label class="lbl">Steps <span class="muted small">(one per line)</span></label>
      <textarea class="input" name="steps" rows="4">${esc((e.steps || []).join('\n'))}</textarea>
      <label class="lbl">Easier variant</label>
      <textarea class="input" name="easier" rows="2">${esc(e.easier)}</textarea>
      <label class="lbl">Harder variant</label>
      <textarea class="input" name="harder" rows="2">${esc(e.harder)}</textarea>
      <label class="lbl">My notes <span class="muted small">(e.g. tips from the physio)</span></label>
      <textarea class="input" name="notes" rows="2">${esc(e.notes)}</textarea>
      <div class="row-btns sticky"><button type="button" class="btn ghost" data-act="close-sheet">Cancel</button><button class="btn primary">Save</button></div>
    </form>`, { full: true });
  syncEditForm();
}

function listSheet(id) {
  const l = id ? listById(id) : null;
  const e = l || { name: '', rounds: 1, schedule: { type: 'daily', days: [], every: 2, start: todayKey() } };
  const s = e.schedule || {};
  openSheet(`
    <h2>${l ? 'Edit series' : 'New series'}</h2>
    <p class="muted small">A series is a set of exercises you do in one go. The plan below only suggests it on the Today screen; you can always start any series, on any day, as often as you like.</p>
    <form data-form="list" data-id="${l?.id || ''}">
      <label class="lbl">Name</label>
      <input class="input" name="name" required value="${esc(e.name)}" placeholder="e.g. Strength, or later Push / Pull / Legs">
      <label class="lbl">Suggest it</label>
      <select class="input" name="stype">
        <option value="daily" ${s.type === 'daily' ? 'selected' : ''}>Every day</option>
        <option value="weekdays" ${s.type === 'weekdays' ? 'selected' : ''}>On specific days</option>
        <option value="interval" ${s.type === 'interval' ? 'selected' : ''}>Every few days</option>
        <option value="none" ${s.type === 'none' ? 'selected' : ''}>Never (only when I start it)</option>
      </select>
      <div class="sched sched-weekdays"><div class="daypick">${WD.map((d, i) => `<label><input type="checkbox" name="day" value="${i}" ${(s.days || []).includes(i) ? 'checked' : ''}><span>${d.slice(0, 2)}</span></label>`).join('')}</div></div>
      <div class="sched sched-interval inline">
        <label>Every<input class="input" name="every" type="number" min="2" max="30" inputmode="numeric" value="${s.every || 2}"></label>
        <label>Starting<input class="input" name="start" type="date" value="${s.start || todayKey()}"></label>
      </div>
      <label class="lbl">Rounds per day</label>
      <input class="input" name="rounds" type="number" min="1" max="10" inputmode="numeric" value="${e.rounds || 1}">
      <div class="row-btns">
        ${l ? `<button type="button" class="btn ghost danger-text" data-act="delete-list" data-id="${l.id}">Delete</button>` : `<button type="button" class="btn ghost" data-act="close-sheet">Cancel</button>`}
        <button class="btn primary">Save</button></div>
    </form>`);
  syncEditForm();
}

function syncEditForm() {
  const f = document.querySelector('#sheet form');
  if (!f) return;
  if (f.metric) {
    const metric = f.metric.value;
    f.querySelector('.m-reps').hidden = metric === 'time';
    f.querySelector('.m-time').hidden = metric !== 'time';
  }
  if (f.stype) f.querySelectorAll('.sched').forEach(el => { el.hidden = !el.classList.contains('sched-' + f.stype.value); });
}

const num = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : d; };

function saveExerciseForm(f) {
  const id = f.dataset.id;
  const data = {
    name: f.name.value.trim() || 'Untitled exercise',
    listId: f.listId.value,
    metric: f.metric.value,
    perSide: f.perSide.checked,
    useKg: f.useKg.checked,
    anim: f.anim.value,
    summary: f.summary.value.trim(),
    steps: f.steps.value.split('\n').map(s => s.trim()).filter(Boolean),
    easier: f.easier.value.trim(),
    harder: f.harder.value.trim(),
    notes: f.notes.value.trim(),
  };
  const goal = { sets: num(f.sets.value, 1), reps: num(f.reps.value, 10), secs: num(f.secs.value, 30) };
  if (id) {
    const ex = exById(id);
    if (ex.listId !== data.listId) ex.order = Math.max(-1, ...listEx(data.listId).map(e => e.order)) + 1;
    Object.assign(ex, data, { goal: { ...ex.goal, ...goal } });
  } else {
    const order = Math.max(-1, ...listEx(data.listId).map(e => e.order)) + 1;
    S.exercises.push({ id: uid(), ...data, goal, deleted: false, createdAt: todayKey(), order });
  }
  normaliseOrder();
  if (S.days[todayKey()]) touchDay(todayKey());
  markDirty('exercises');
  closeSheet();
  render();
  toast('Saved');
}

function saveListForm(f) {
  const id = f.dataset.id;
  const data = {
    name: f.name.value.trim() || 'Series',
    rounds: Math.min(10, num(f.rounds.value, 1)),
    schedule: {
      type: f.stype.value,
      days: [...f.querySelectorAll('input[name=day]:checked')].map(i => Number(i.value)),
      every: num(f.every.value, 2),
      start: f.start.value || todayKey(),
    },
  };
  if (id) Object.assign(listById(id), data);
  else S.lists.push({ id: uid(), ...data, order: S.lists.length });
  if (S.days[todayKey()]) touchDay(todayKey());
  markDirty('lists'); closeSheet(); render(); toast('Saved');
}

// Keep a global order that follows series order, then position within the series.
function normaliseOrder() {
  const byList = listsSorted().flatMap(l => S.exercises.filter(e => e.listId === l.id).sort((a, b) => a.order - b.order));
  const rest = S.exercises.filter(e => !byList.includes(e));
  [...byList, ...rest].forEach((e, i) => e.order = i);
}

/* Progress */
function rangeDays(n) {
  const t = todayKey();
  return Array.from({ length: n }, (_, i) => addDays(t, i - n + 1));
}

function computeSummary(keys) {
  let planned = 0, done = 0, active = 0, rounds = 0;
  const perEx = {}, perList = {};
  for (const k of keys) {
    const st = dayStats(k);
    planned += st.planned; done += st.done; rounds += st.full;
    if (st.any) active++;
    for (const l of S.lists) {
      const want = wantedRounds(k, l.id);
      const sess = (S.days[k]?.sessions || []).filter(s => s.listId === l.id);
      if (!want && !sess.length) continue;
      const r = perList[l.id] ??= { planned: 0, full: 0, started: 0 };
      r.planned += want;
      r.full += sess.filter(s => sessionFrac(s, k) >= 1).length;
      r.started += sess.filter(s => sessionFrac(s, k) > 0).length;
    }
    for (const s of S.days[k]?.sessions || []) {
      for (const [id, e] of Object.entries(s.log || {})) {
        if (!e?.done) continue;
        const ex = exById(id);
        const r = perEx[id] ??= { done: 0, vals: [], efforts: [], kg: [] };
        r.done++;
        if (ex) r.vals.push((e.sets || []).reduce((a, x) => a + setVal(ex, x), 0) / Math.max(1, (e.sets || []).length));
        if (e.effort) r.efforts.push(e.effort);
        const kg = Math.max(0, ...(e.sets || []).map(x => x.kg || 0));
        if (kg) r.kg.push(kg);
      }
    }
  }
  const pain = {};
  for (const c of painSorted()) {
    const vals = keys.map(k => S.days[k]?.pain?.[c.id]).filter(v => v != null);
    const half = Math.floor(keys.length / 2);
    const a = keys.slice(0, half).map(k => S.days[k]?.pain?.[c.id]).filter(v => v != null);
    const b = keys.slice(half).map(k => S.days[k]?.pain?.[c.id]).filter(v => v != null);
    pain[c.id] = { avg: round1(avg(vals)), first: round1(avg(a)), second: round1(avg(b)), n: vals.length, max: vals.length ? Math.max(...vals) : null };
  }
  return { planned, done, active, rounds, perEx, perList, pain, pct: planned ? Math.round((done / planned) * 100) : null };
}

function streak() {
  let k = todayKey(), n = 0;
  const s0 = dayStats(k);
  if (!(s0.planned && s0.done >= s0.planned - 1e-9)) k = addDays(k, -1); // today still in progress
  for (let i = 0; i < 730; i++, k = addDays(k, -1)) {
    if (S.settings.created && k < S.settings.created) break;
    const s = dayStats(k);
    if (!s.planned) { if (s.any) n++; continue; }
    if (s.done >= s.planned - 1e-9) n++; else break;
  }
  return n;
}

function trendWord(p) {
  if (p.first == null || p.second == null) return '';
  const d = p.second - p.first;
  if (Math.abs(d) < 0.5) return '<span class="trend flat">→ stable</span>';
  return d < 0 ? `<span class="trend down">↓ ${Math.abs(round1(d))} lower</span>` : `<span class="trend up">↑ ${round1(d)} higher</span>`;
}

function exTableRows(sum, withGoal = false) {
  return listsSorted().map(l => {
    const rows = listEx(l.id).map(ex => {
      const r = sum.perEx[ex.id];
      if (!r) return '';
      const kg = r.kg.length ? ` · ${Math.max(...r.kg)}kg` : '';
      return `<tr data-act="detail" data-id="${ex.id}"><td>${esc(ex.name)}${withGoal ? `<br><span class="muted small">goal ${esc(goalText(ex))}</span>` : ''}</td><td>${r.done}×</td><td>${r.vals.length ? Math.round(avg(r.vals)) + (ex.metric === 'time' ? 's' : '') : '–'}${kg}</td><td>${r.efforts.length ? EFFORT[Math.round(avg(r.efforts)) - 1] : '–'}</td></tr>`;
    }).join('');
    return rows ? `<tr class="group"><td colspan="4">${esc(l.name)}</td></tr>${rows}` : '';
  }).join('');
}

function seriesTiles(sum) {
  return listsSorted().map(l => {
    const r = sum.perList[l.id];
    if (!r) return '';
    return `<div class="tile"><span class="muted small">${esc(l.name)} rounds</span><strong>${r.full}</strong><span class="muted small">${r.planned ? `suggested ${r.planned}` : 'none suggested'}</span></div>`;
  }).join('');
}

function viewProgress() {
  const n = ui.range;
  const keys = rangeDays(n);
  const sum = computeSummary(keys);
  const t = todayKey();
  const weeksN = n > 90 ? 53 : 12;
  const start = addDays(t, -wd(t) - (weeksN - 1) * 7);
  const weeks = Array.from({ length: weeksN }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const k = addDays(start, w * 7 + d);
    if (k > t) return null;
    const s = dayStats(k);
    let level = -1;
    if (s.planned) { const f = s.done / s.planned; level = f === 0 ? 0 : f < 0.5 ? 1 : f < 1 - 1e-9 ? 2 : 3; }
    else if (s.any) level = 3;
    const txt = s.planned ? `${round1(s.done)} of ${s.planned} rounds` : s.any ? `${s.full} extra round${s.full === 1 ? '' : 's'}` : 'rest day';
    return { key: k, level, today: k === t, text: `${fmt(k, { weekday: 'short', day: 'numeric', month: 'short' })}: ${txt}` };
  }));
  const painCharts = painSorted().map(c => {
    const pts = keys.map(k => ({ label: fmtShort(k), value: S.days[k]?.pain?.[c.id] ?? null }));
    const p = sum.pain[c.id];
    return `<div class="pchart"><div class="pchart-head"><strong>${esc(c.name)}</strong><span class="muted small">${p.avg == null ? 'no scores' : `avg ${p.avg}`} ${trendWord(p)}</span></div>${lineChart(pts)}</div>`;
  }).join('');
  const exRows = exTableRows(sum);
  const notes = keys.filter(k => S.days[k]?.note?.trim()).reverse().slice(0, 10);
  return `
  <header class="top"><div><p class="eyebrow">Last ${n} days</p><h1>Progress</h1></div>
    <button class="btn small" data-act="report">Physio summary</button></header>
  <div class="seg">${[[14, '2 wk'], [30, '1 mo'], [90, '3 mo'], [365, '1 yr']].map(([v, l]) => `<button class="${n === v ? 'on' : ''}" data-act="range" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="tiles">
    <div class="tile"><span class="muted small">Plan followed</span><strong>${sum.pct == null ? '–' : sum.pct + '%'}</strong><span class="muted small">of suggested rounds</span></div>
    <div class="tile"><span class="muted small">Active days</span><strong>${sum.active}</strong><span class="muted small">of ${n}</span></div>
    <div class="tile"><span class="muted small">Streak</span><strong>${streak()}</strong><span class="muted small">days on plan</span></div>
    ${seriesTiles(sum)}
  </div>
  <section class="card"><div class="card-head"><h2>Consistency</h2><span class="muted small">last ${weeksN} weeks</span></div>
    ${heatmap(weeks)}
    <div class="legend"><span><i class="cell lv-1"></i>rest</span><span><i class="cell lv0"></i>none</span><span><i class="cell lv1"></i>some</span><span><i class="cell lv2"></i>most</span><span><i class="cell lv3"></i>all</span></div>
    <p class="muted small">Tap a day to open it.</p>
  </section>
  <section class="card"><div class="card-head"><h2>Pain</h2><span class="muted small">0–10 per day</span></div>${painCharts || '<p class="muted">No pain areas.</p>'}</section>
  <section class="card"><div class="card-head"><h2>Exercises</h2></div>
    ${exRows ? `<table class="tbl"><thead><tr><th>Exercise</th><th>Done</th><th>Avg/set</th><th>Effort</th></tr></thead><tbody>${exRows}</tbody></table>` : '<p class="muted">Nothing logged in this period.</p>'}
  </section>
  ${notes.length ? `<section class="card"><div class="card-head"><h2>Notes</h2></div>${notes.map(k => `<div class="note"><span class="muted small">${fmtShort(k)}</span><p class="pre">${esc(S.days[k].note)}</p></div>`).join('')}</section>` : ''}`;
}

function reportData(n) {
  const keys = rangeDays(n);
  const sum = computeSummary(keys);
  return { keys, sum, from: keys[0], to: keys[keys.length - 1] };
}

function reportText(n) {
  const { keys, sum, from, to } = reportData(n);
  const L = [`Physio summary ${fmtShort(from)} – ${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}`, ''];
  L.push(`Plan followed: ${sum.pct == null ? '–' : sum.pct + '%'} of suggested rounds. Active on ${sum.active} of ${n} days.`);
  for (const l of listsSorted()) { const r = sum.perList[l.id]; if (r) L.push(`- ${l.name}: ${r.full} full rounds (suggested ${r.planned})`); }
  L.push('', 'Pain (0–10), average, first half → second half:');
  for (const c of painSorted()) { const p = sum.pain[c.id]; L.push(`- ${c.name}: ${p.avg ?? '–'} (${p.first ?? '–'} → ${p.second ?? '–'}), max ${p.max ?? '–'}`); }
  for (const l of listsSorted()) {
    const lines = listEx(l.id).map(ex => {
      const r = sum.perEx[ex.id]; if (!r) return null;
      return `- ${ex.name} (goal ${goalText(ex)}): done ${r.done}×${r.vals.length ? `, avg ${Math.round(avg(r.vals))}${ex.metric === 'time' ? 's' : ' reps'}/set` : ''}${r.kg.length ? `, up to ${Math.max(...r.kg)} kg` : ''}${r.efforts.length ? `, effort ${EFFORT[Math.round(avg(r.efforts)) - 1].toLowerCase()}` : ''}`;
    }).filter(Boolean);
    if (lines.length) L.push('', `${l.name}:`, ...lines);
  }
  const notes = keys.filter(k => S.days[k]?.note?.trim());
  if (notes.length) { L.push('', 'Notes:'); for (const k of notes) L.push(`- ${fmtShort(k)}: ${S.days[k].note.trim().replace(/\n+/g, ' ')}`); }
  return L.join('\n');
}

function reportSheet(n = ui.range) {
  const { keys, sum, from, to } = reportData(n);
  const exRows = exTableRows(sum, true);
  const notes = keys.filter(k => S.days[k]?.note?.trim());
  openSheet(`<div class="report">
    <div class="seg small no-print">${[[14, '2 weeks'], [30, '1 month'], [90, '3 months']].map(([v, l]) => `<button class="${n === v ? 'on' : ''}" data-act="report-range" data-v="${v}">${l}</button>`).join('')}</div>
    <p class="eyebrow">Physio summary</p>
    <h2>${fmt(from, { day: 'numeric', month: 'long' })} – ${fmt(to, { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
    <div class="tiles">
      <div class="tile"><span class="muted small">Plan followed</span><strong>${sum.pct == null ? '–' : sum.pct + '%'}</strong><span class="muted small">of suggested rounds</span></div>
      <div class="tile"><span class="muted small">Active days</span><strong>${sum.active}</strong><span class="muted small">of ${n}</span></div>
      ${seriesTiles(sum)}
    </div>
    <h3>Pain (0–10)</h3>
    <table class="tbl"><thead><tr><th>Area</th><th>Avg</th><th>Max</th><th>Trend</th></tr></thead><tbody>
    ${painSorted().map(c => { const p = sum.pain[c.id]; return `<tr><td>${esc(c.name)}</td><td>${p.avg ?? '–'}</td><td>${p.max ?? '–'}</td><td>${p.first ?? '–'} → ${p.second ?? '–'}</td></tr>`; }).join('')}
    </tbody></table>
    ${painSorted().map(c => `<div class="pchart"><div class="pchart-head"><strong>${esc(c.name)}</strong></div>${lineChart(keys.map(k => ({ label: fmtShort(k), value: S.days[k]?.pain?.[c.id] ?? null })), { height: 80 })}</div>`).join('')}
    <h3>Exercises</h3>
    ${exRows ? `<table class="tbl"><thead><tr><th>Exercise</th><th>Done</th><th>Avg/set</th><th>Effort</th></tr></thead><tbody>${exRows}</tbody></table>` : '<p class="muted">Nothing logged.</p>'}
    ${notes.length ? `<h3>Notes</h3>${notes.map(k => `<div class="note"><span class="muted small">${fmtShort(k)}</span><p class="pre">${esc(S.days[k].note)}</p></div>`).join('')}` : ''}
    <div class="row-btns no-print"><button class="btn ghost" data-act="report-share" data-v="${n}">Share as text</button><button class="btn primary" data-act="print">Print / PDF</button></div>
  </div>`, { full: true });
}

/* Settings */
function viewSettings() {
  const last = S.settings.lastBackup;
  return `
  <header class="top"><div><p class="eyebrow">Private · on this phone only</p><h1>Settings</h1></div></header>
  <section class="card"><div class="card-head"><h2>Backup</h2></div>
    <p class="muted small">${last ? `Last backup: ${fmtLong(last.slice(0, 10))}.` : 'No backup made yet.'} Your data is stored only on this phone. Save a backup file to iCloud Drive or Files regularly.</p>
    <div class="row-btns"><button class="btn ghost" data-act="import">Restore backup</button><button class="btn primary" data-act="export">Back up now</button></div>
    <input type="file" id="importFile" accept=".json,application/json" hidden>
  </section>
  <section class="card"><div class="card-head"><h2>Series</h2><button class="link" data-act="edit-list">+ Add</button></div>
    ${listsSorted().map(l => `<div class="li"><span>${esc(l.name)}<br><span class="muted small">${esc(scheduleText(l))} · ${listEx(l.id).length} exercises</span></span>
      <button class="link" data-act="edit-list" data-id="${l.id}">Edit</button></div>`).join('')}
  </section>
  <section class="card"><div class="card-head"><h2>Pain areas</h2><button class="link" data-act="add-pain">+ Add</button></div>
    ${painSorted().map((p, i, a) => `<div class="li"><span>${esc(p.name)}</span>
      <button class="link" data-act="move-pain" data-id="${p.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
      <button class="link" data-act="move-pain" data-id="${p.id}" data-d="1" ${i === a.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
      <button class="link" data-act="rename-pain" data-id="${p.id}">Rename</button><button class="link danger-text" data-act="delete-pain" data-id="${p.id}">Remove</button></div>`).join('')}
    <p class="muted small">Removing an area hides it; its past scores are kept.</p>
  </section>
  <section class="card"><div class="card-head"><h2>Appearance</h2></div>
    <div class="seg">${[['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button class="${(localStorage.getItem('theme') || 'system') === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`).join('')}</div>
    <p class="muted small">Automatic follows your iPhone's light or dark setting.</p>
  </section>
  <section class="card"><div class="card-head"><h2>Security</h2></div>
    <p class="muted small">The app opens without a PIN, so your iPhone's own lock protects it. All data is stored encrypted on this phone (AES-256), and the app's files online contain no personal data.</p>
    <p class="muted small">You need your PIN for encrypted backups. Forgotten it? Set a new one here. Older backups still need the PIN they were made with.</p>
    <div class="row-btns"><button class="btn ghost" data-act="change-pin">Set new PIN</button></div>
  </section>
  <section class="card"><div class="card-head"><h2>Danger zone</h2></div>
    <button class="btn ghost wide danger-text" data-act="erase">Erase all data on this phone</button></section>
  <p class="muted small center pad">Physio v${APP_VERSION} · <span id="persist"></span></p>`;
}

/* ---------- actions ---------- */
// Find a round on the current day; a placeholder round becomes a real one on first use.
function sessionFor(sid, create = true) {
  const d = getDay(ui.date, create);
  if (!d) return null;
  if (sid.startsWith('v:')) {
    if (!create) return null;
    const lid = sid.split(':')[1];
    const s = { id: uid(), listId: lid, at: new Date().toISOString(), log: {} };
    d.sessions.push(s);
    if (ui.open?.startsWith(sid + '|')) ui.open = s.id + ui.open.slice(sid.length);
    return s;
  }
  return d.sessions.find(s => s.id === sid);
}
function entryFor(el) {
  const s = sessionFor(el.dataset.sid);
  const ex = exById(el.dataset.id);
  s.log ||= {};
  const e = s.log[ex.id] ||= { done: false, sets: [] };
  if (!e.sets?.length) e.sets = goalSets(ex);
  return { s, ex, e };
}

const actions = {
  'close-sheet': () => closeSheet(),
  'sheet-no': () => closeSheet(false),
  'sheet-yes': () => closeSheet(true),
  'hide-install': () => { localStorage.setItem('hide-install', '1'); render(); },
  'goto-date': el => { ui.date = el.dataset.date; ui.open = null; render(); },
  'shift-week': el => { ui.date = addDays(ui.date, Number(el.dataset.n)); ui.open = null; render(); },
  'toggle-open': el => { const key = `${el.dataset.sid}|${el.dataset.id}`; ui.open = ui.open === key ? null : key; render(); },
  'toggle-round': el => {
    const id = el.dataset.sid;
    if (ui.showSession.has(id)) ui.showSession.delete(id); else ui.showSession.add(id);
    render();
  },
  'toggle-done': el => {
    const { s, ex, e } = entryFor(el);
    e.done = !e.done;
    if (e.done && navigator.vibrate) navigator.vibrate(10);
    if (e.done && ui.open === `${s.id}|${ex.id}`) ui.open = null;
    touchDay(ui.date); render();
  },
  'all-done': el => {
    const s = sessionFor(el.dataset.sid);
    for (const ex of listExOn(s.listId, ui.date)) { const e = s.log[ex.id] ||= { done: false, sets: [] }; if (!e.sets?.length) e.sets = goalSets(ex); e.done = true; }
    touchDay(ui.date); render();
  },
  'set-step': el => {
    const { ex, e } = entryFor(el);
    const x = e.sets[Number(el.dataset.i)], d = Number(el.dataset.d);
    if (ex.metric === 'time') x.secs = Math.max(0, (x.secs || 0) + d * 5); else x.reps = Math.max(0, (x.reps || 0) + d);
    touchDay(ui.date); render();
  },
  'kg-step': el => {
    const { e } = entryFor(el);
    const i = Number(el.dataset.i), d = Number(el.dataset.d);
    const v = Math.max(0, Math.round(((e.sets[i].kg || 0) + d * 0.5) * 10) / 10);
    // changing the weight of a set also updates the sets after it, which is usually what you want
    e.sets.forEach((x, j) => { if (j >= i) x.kg = v; });
    touchDay(ui.date); render();
  },
  'set-add': el => { const { e } = entryFor(el); e.sets.push({ ...e.sets[e.sets.length - 1] }); touchDay(ui.date); render(); },
  'set-remove': el => { const { e } = entryFor(el); if (e.sets.length > 1) e.sets.pop(); touchDay(ui.date); render(); },
  'effort': el => {
    const { e } = entryFor(el), v = Number(el.dataset.v);
    e.effort = e.effort === v ? null : v;
    touchDay(ui.date); render();
  },
  'start-round': el => {
    const d = getDay(ui.date, true);
    const lid = el.dataset.lid;
    // fill a suggested placeholder first, otherwise add an extra round
    const { real, want } = roundsFor(ui.date, lid);
    const s = { id: uid(), listId: lid, at: new Date().toISOString(), log: {} };
    d.sessions.push(s);
    touchDay(ui.date); render();
    toast(real.length < want ? `${listById(lid).name}: round ${real.length + 1} started` : `Extra ${listById(lid).name} round added`);
  },
  'delete-round': async el => {
    const d = getDay(ui.date);
    const s = d.sessions.find(x => x.id === el.dataset.sid);
    const has = Object.values(s.log || {}).some(e => e.done);
    if (has && !(await confirmSheet('Remove this round?', 'What you logged in it will be deleted.', 'Remove', true))) return;
    d.sessions = d.sessions.filter(x => x.id !== s.id);
    touchDay(ui.date); render();
  },
  'skip-round': el => {
    const d = getDay(ui.date, true);
    d.skipped ||= {};
    d.skipped[el.dataset.lid] = (d.skipped[el.dataset.lid] || 0) + 1;
    touchDay(ui.date); render();
  },
  'unskip': el => {
    const d = getDay(ui.date);
    if (d?.skipped) delete d.skipped[el.dataset.lid];
    touchDay(ui.date); render();
  },
  'pain': el => {
    const d = getDay(ui.date, true), v = Number(el.dataset.v);
    d.pain ||= {};
    if (d.pain[el.dataset.cat] === v) delete d.pain[el.dataset.cat]; else d.pain[el.dataset.cat] = v;
    touchDay(ui.date);
    const row = el.closest('.pain-row');
    const p = S.pain.find(x => x.id === el.dataset.cat);
    row.outerHTML = painRow(p, d.pain[p.id]);
  },
  'detail': el => detailSheet(el.dataset.id),
  'edit-ex': el => editSheet(el.dataset.id),
  'edit-list': el => listSheet(el.dataset.id),
  'move-ex': el => {
    const ex = exById(el.dataset.id), sib = listEx(ex.listId), i = sib.indexOf(ex), j = i + Number(el.dataset.d);
    if (j < 0 || j >= sib.length) return;
    [sib[i].order, sib[j].order] = [sib[j].order, sib[i].order];
    markDirty('exercises'); render(); detailSheet(ex.id);
  },
  'delete-ex': async el => {
    const ex = exById(el.dataset.id);
    const ok = await confirmSheet(`Delete ${ex.name}?`, 'It disappears from its series. Past logs stay in your history.', 'Delete', true);
    if (!ok) return;
    ex.deleted = true;
    markDirty('exercises');
    if (S.days[todayKey()]) touchDay(todayKey());
    render(); toast('Deleted');
  },
  'delete-list': async el => {
    const l = listById(el.dataset.id);
    if (listEx(l.id).length) { closeSheet(); return toast('Move or delete its exercises first'); }
    if (S.lists.length <= 1) { closeSheet(); return toast('Keep at least one series'); }
    const ok = await confirmSheet(`Delete series "${l.name}"?`, '', 'Delete', true);
    if (!ok) return;
    S.lists = S.lists.filter(x => x.id !== l.id);
    if (ui.exList === l.id) ui.exList = 'all';
    markDirty('lists'); render();
  },
  'ex-filter': el => { ui.exList = el.dataset.id; render(); },
  'range': el => { ui.range = Number(el.dataset.v); render(); },
  'report': () => reportSheet(ui.range > 90 ? 90 : ui.range),
  'report-range': el => reportSheet(Number(el.dataset.v)),
  'report-share': async el => {
    const text = reportText(Number(el.dataset.v));
    try {
      if (navigator.share) await navigator.share({ title: 'Physio summary', text });
      else { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
    } catch (e) { if (e.name !== 'AbortError') toast('Could not share'); }
  },
  'print': () => { document.body.classList.add('printing'); window.print(); setTimeout(() => document.body.classList.remove('printing'), 500); },
  'export': () => exportBackup(),
  'import': () => $('#importFile').click(),
  'change-pin': () => changePin(),
  'erase': async () => {
    const ok = await confirmSheet('Erase all data?', 'This deletes all exercises, logs, pain scores and your PIN from this phone. Make a backup first if you want to keep anything.', 'Erase', true);
    if (!ok) return;
    const typed = await promptSheet('Type ERASE to confirm', '', { ok: 'Erase' });
    if ((typed || '').trim().toUpperCase() !== 'ERASE') return;
    await store.wipe(); S = null; showLock();
  },
  'theme': el => { localStorage.setItem('theme', el.dataset.v); applyTheme(); render(); },
  'add-pain': async () => {
    const name = await promptSheet('New pain area', 'For example "Neck" or "Numbness in foot".', { ok: 'Add' });
    if (!name?.trim()) return;
    S.pain.push({ id: uid(), name: name.trim(), order: S.pain.length }); markDirty('pain'); render();
  },
  'rename-pain': async el => {
    const p = S.pain.find(x => x.id === el.dataset.id);
    const name = await promptSheet('Rename pain area', '', { value: p.name, ok: 'Save' });
    if (!name?.trim()) return;
    p.name = name.trim(); markDirty('pain'); render();
  },
  'delete-pain': async el => {
    const p = S.pain.find(x => x.id === el.dataset.id);
    const ok = await confirmSheet(`Remove "${p.name}"?`, 'It is hidden from the daily view and charts. Past scores are kept in your data.', 'Remove', true);
    if (!ok) return;
    p.deleted = true; markDirty('pain'); render();
  },
  'move-pain': el => {
    const arr = painSorted(), i = arr.findIndex(p => p.id === el.dataset.id), j = i + Number(el.dataset.d);
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    arr.forEach((p, n) => p.order = n);
    markDirty('pain'); render();
  },
};

/* ---------- backup ---------- */
async function exportBackup() {
  openSheet(`<h2>Back up</h2>
    <p class="muted">Creates one file with everything. Save it to iCloud Drive or Files.</p>
    <label class="opt"><input type="radio" name="bk" value="enc" checked><span><strong>Encrypted</strong> with your current PIN (recommended)</span></label>
    <label class="opt"><input type="radio" name="bk" value="plain"><span><strong>Readable</strong> JSON file, not protected</span></label>
    <div class="row-btns"><button class="btn ghost" data-act="sheet-no">Cancel</button><button class="btn primary" data-act="sheet-yes">Create file</button></div>`);
  // closeSheet resolves before the sheet's markup is cleared, so the radio can still be read
  const mode = await new Promise(r => {
    sheetResolve = ok => r(ok ? document.querySelector('input[name=bk]:checked')?.value : null);
  });
  if (!mode) return;
  await flush();
  const data = allData();
  let file;
  if (mode === 'enc') {
    const pin = await promptSheet('Confirm your PIN', 'The backup is encrypted with it. You need this PIN to restore it.', { type: 'password', ok: 'Encrypt' });
    if (!pin) return;
    // verify it is the current PIN so the backup is never locked with a typo
    if (!(await store.unlock(pin))) return toast('Wrong PIN. You can set a new one under Security.');
    file = await store.encryptBackup(pin, { app: 'physio', version: 1, exported: new Date().toISOString(), data });
  } else {
    file = { format: 'physio-backup', version: 1, encrypted: false, exported: new Date().toISOString(), data };
  }
  const name = `physio-backup-${todayKey()}.json`;
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const f = new File([blob], name, { type: 'application/json' });
  let done = false;
  try {
    if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: name }); done = true; }
  } catch (e) { if (e.name === 'AbortError') return; }
  if (!done) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  S.settings.lastBackup = new Date().toISOString();
  markDirty('settings'); render(); toast('Backup created');
}

async function importBackup(file) {
  let json;
  try { json = JSON.parse(await file.text()); } catch { return toast('That is not a backup file'); }
  if (json.format !== 'physio-backup') return toast('That is not a backup file');
  let data;
  if (json.encrypted) {
    const pin = await promptSheet('Backup PIN', 'Enter the PIN that was active when this backup was made.', { type: 'password', ok: 'Unlock' });
    if (!pin) return;
    try { data = (await store.decryptBackup(pin, json)).data; } catch { return toast('Wrong PIN for this backup'); }
  } else data = json.data;
  if (!data?.exercises || !data?.lists) return toast('Backup is incomplete');
  const days = Object.keys(data).filter(k => k.startsWith('day:')).length;
  const ok = await confirmSheet('Restore this backup?', `From ${esc(fmtLong((json.exported || '').slice(0, 10) || todayKey()))}, with ${data.exercises.filter(e => !e.deleted).length} exercises and ${days} logged days. It replaces everything currently in the app.`, 'Restore', true);
  if (!ok) return;
  await store.replaceAll(data);
  await loadState();
  ui.date = todayKey(); render(); toast('Backup restored');
}

async function changePin() {
  const a = await promptSheet('New PIN', '4 to 6 digits.', { type: 'password', ok: 'Next' });
  if (!a) return;
  if (!/^\d{4,6}$/.test(a)) return toast('Use 4 to 6 digits');
  const b = await promptSheet('Repeat new PIN', '', { type: 'password', ok: 'Save' });
  if (a !== b) return toast("PINs didn't match");
  await flush();
  await store.changePin(a, allData());
  toast('PIN changed');
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const key = e.target.closest('[data-key]');
  if (key && !$('#lock').hidden) { onKey(key.dataset.key); return; }
  const tab = e.target.closest('#tabs [data-tab]');
  if (tab) {
    ui.tab = tab.dataset.tab; ui.open = null;
    if (ui.tab === 'today') ui.date = ui.date || todayKey();
    render(); window.scrollTo(0, 0); return;
  }
  const cell = e.target.closest('rect.cell[data-key]');
  if (cell) { ui.date = cell.dataset.key; ui.tab = 'today'; ui.open = null; render(); window.scrollTo(0, 0); return; }
  const el = e.target.closest('[data-act]');
  if (el && actions[el.dataset.act] && !el.disabled) { e.preventDefault(); actions[el.dataset.act](el); }
});

document.addEventListener('submit', e => {
  const f = e.target;
  e.preventDefault();
  if (f.dataset.form === 'exercise') saveExerciseForm(f);
  if (f.dataset.form === 'list') saveListForm(f);
  if (f.dataset.form === 'prompt') closeSheet(f.v.value);
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.input === 'note') { const d = getDay(ui.date, true); d.note = t.value; touchDay(ui.date); }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.closest('#sheet form')) {
    syncEditForm();
    if (t.name === 'anim') t.closest('.anim-pick').querySelector('.anim-preview').innerHTML = t.value ? figureSVG(t.value) : placeholderSVG();
  }
  if (t.id === 'importFile' && t.files[0]) { importBackup(t.files[0]); t.value = ''; }
});

// Physical keyboard for the PIN pad (useful on desktop)
document.addEventListener('keydown', e => {
  if ($('#lock').hidden) return;
  if (/^\d$/.test(e.key)) onKey(e.key);
  else if (e.key === 'Backspace') onKey('del');
  else if (e.key === 'Enter') onKey('ok');
});

// Chart tooltips
function chartTip(e) {
  const chart = e.target.closest?.('.chart');
  document.querySelectorAll('.chart .tip:not([hidden])').forEach(t => { if (!chart || !chart.contains(t)) t.hidden = true; });
  if (!chart) return;
  const tip = chart.querySelector('.tip');
  const box = chart.getBoundingClientRect();
  const kind = chart.dataset.kind;
  if (kind === 'heat') {
    const c = e.target.closest('rect.cell');
    if (!c) { tip.hidden = true; return; }
    const r = c.getBoundingClientRect();
    tip.textContent = c.dataset.tip;
    place(tip, r.left + r.width / 2 - box.left, r.top - box.top);
    return;
  }
  const pts = JSON.parse(chart.dataset.points);
  const W = Number(chart.dataset.w), sx = box.width / W;
  const x = (e.clientX - box.left) / sx;
  let i;
  if (kind === 'line') {
    const L = Number(chart.dataset.l), R = Number(chart.dataset.r);
    i = Math.round(((x - L) / (W - L - R)) * (pts.length - 1));
  } else i = Math.floor(x / (W / Number(chart.dataset.n)));
  i = Math.max(0, Math.min(pts.length - 1, i));
  const p = pts[i];
  const unit = chart.dataset.unit || '';
  tip.innerHTML = `<b>${esc(p[0])}</b> ${p[1] == null ? 'no score' : esc(p[1] + unit)}${p[2] ? `<br><span>${esc(p[2])}</span>` : ''}`;
  if (kind === 'line') {
    const L = Number(chart.dataset.l), R = Number(chart.dataset.r);
    const cx = L + (pts.length <= 1 ? 0 : (i * (W - L - R)) / (pts.length - 1));
    const cross = chart.querySelector('.cross');
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.style.display = '';
    place(tip, cx * sx, 0);
  } else place(tip, (i + 0.5) * (W / pts.length) * sx, 0);
}
function place(tip, x, y) {
  tip.hidden = false;
  const w = tip.offsetWidth, pw = tip.parentElement.offsetWidth;
  tip.style.left = Math.max(0, Math.min(pw - w, x - w / 2)) + 'px';
  tip.style.top = (y - tip.offsetHeight - 6) + 'px';
}
document.addEventListener('pointermove', chartTip);
document.addEventListener('pointerdown', chartTip);
document.addEventListener('pointerleave', () => document.querySelectorAll('.chart .tip').forEach(t => t.hidden = true));

// Save when the app goes to the background
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); flush(); return; }
  if (!S) return;
  // Back on a new day: move on to today
  if (ui.date !== todayKey() && hiddenAt && dkey(new Date(hiddenAt)) !== todayKey()) { ui.date = todayKey(); render(); }
});
window.addEventListener('pagehide', flush);

/* ---------- service worker ---------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Update installed. It applies next time you open the app.');
      });
    });
  }).catch(() => {});
}

// Theme is kept outside the encrypted store so the lock screen can use it too.
function applyTheme() {
  const t = localStorage.getItem('theme') || 'system';
  if (t === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.remove());
  document.head.insertAdjacentHTML('beforeend', `<meta name="theme-color" content="${dark ? '#0f1312' : '#f3f5f3'}">`);
}
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

initSheetSwipe();
if (await store.openRemembered()) await afterUnlock();
else await showLock();

// Show whether the browser promised to keep our storage
setInterval(async () => {
  const el = document.getElementById('persist');
  if (el && !el.textContent && navigator.storage?.persisted) el.textContent = (await navigator.storage.persisted()) ? 'storage: persistent' : 'storage: standard';
}, 1000);
