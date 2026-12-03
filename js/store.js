// State shape, defaults, persistence, migration and merging (for sync).
import { addDays, monday, today } from './dates.js';

export const KEY = 'steady.v1';
export const VERSION = 2;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const defaults = () => ({
  version: VERSION,
  settings: {
    baseCap: 60, slotStart: '20:30', slotEnd: '21:30', bedtime: '23:00',
    goals: [
      { id: 'study', name: 'Study: Cyber Security' },
      { id: 'gym', name: 'Gym or football' },
      { id: 'dutch', name: 'Dutch practice' },
      { id: 'islam', name: 'Islamic studies and prayer' },
      { id: 'forex', name: 'Forex practice' },
    ],
    treat: 'Dinner out with a friend',
    reasons: ['Sharp focus for my studies and work', 'Full nights of sleep', 'Being in control, not controlled', 'Energy for my goals and the people around me'],
    pinHash: null, notify: false, u: 0,
  },
  days: {}, urges: [], reviews: {}, demo: false, running: null,
  meta: { updated: 0, device: uid() },
});

/** Bring older saved data up to the current shape. */
export function migrate(S) {
  const D = defaults();
  S.settings = { ...D.settings, ...(S.settings || {}) };
  S.days = S.days || {}; S.urges = S.urges || []; S.reviews = S.reviews || {};
  S.meta = { ...D.meta, ...(S.meta || {}) };
  for (const k in S.days) {
    const d = S.days[k];
    d.goals = d.goals || {}; d.sessions = d.sessions || []; d.manual = +d.manual || 0;
    d.u = d.u || 0;
  }
  S.urges.forEach(u => { if (!u.id) u.id = uid(); u.u = u.u || 0; });
  for (const k in S.reviews) S.reviews[k].u = S.reviews[k].u || 0;
  S.version = VERSION;
  return S;
}

export function load(storage = globalThis.localStorage) {
  let S = null;
  try { S = JSON.parse(storage.getItem(KEY)); } catch (e) { S = null; }
  if (!S) { S = defaults(); seed(S); }
  return migrate(S);
}

export function save(S, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { return false; }
}

/** Get a day for editing; stamps it so sync knows it changed. */
export function edit(S, k) {
  if (!S.days[k]) S.days[k] = { goals: {}, sessions: [], manual: 0, none: false, bonus: false, late: false, u: 0 };
  S.days[k].u = Date.now();
  S.meta.updated = Date.now();
  return S.days[k];
}

/** Example data so a first-time user sees the rules working. */
export function seed(S, now = Date.now()) {
  const t = today(now);
  // [days ago, goals done, minutes, sleep, ended late, bonus block]
  const plan = [[13, 5, 50, 7.5, 0, 0], [12, 5, 45, 7, 0, 0], [11, 5, 55, 7, 0, 0], [10, 4, 40, 6.5, 0, 0], [9, 5, 95, 6.5, 0, 0], [8, 5, 20, 7, 0, 1], [7, 5, 40, 7.5, 0, 0], [6, 5, 190, 4.5, 1, 0], [5, 4, 0, 6.5, 0, 0], [4, 5, 30, 7.5, 0, 1], [3, 5, 40, 7, 0, 0], [2, 5, 45, 8, 0, 0], [1, 4, 35, 7, 0, 0]];
  plan.forEach(([n, g, m, sl, late, bonus]) => {
    const k = addDays(t, -n);
    const d = S.days[k] = { goals: {}, sessions: [], manual: 0, none: false, bonus: !!bonus, late: false, u: 0 };
    S.settings.goals.slice(0, g).forEach(x => { d.goals[x.id] = true; });
    if (m) d.sessions.push({ min: m, late: !!late }); else d.none = true;
    d.morning = { sleep: sl, mood: sl < 6 ? 2 : 4, energy: sl < 6 ? 2 : 4 };
  });
  [[6, 'Late night', 'slipped', 23], [5, 'Lonely', 'passed', 19], [4, 'Bored', 'passed', 16], [2, 'Stressed', 'passed', 22], [1, 'Tired', 'passed', 23], [9, 'Lonely', 'passed', 20], [10, 'Bored', 'slipped', 15]]
    .forEach(([n, trig, out, h]) => S.urges.push({ id: uid(), k: addDays(t, -n), h, trig, mood: 3, out, u: 0 }));
  S.reviews[monday(addDays(t, -7))] = { good: 'Kept most evenings and slept better.', hard: 'The 3+ hour night after a lonely day.', change: 'Leave the laptop in the living room after 21:30.', ctrl: 3, u: 0 };
  S.demo = true;
  return S;
}

/**
 * Merge two copies of the state (this device and the cloud).
 * Newest wins per day, per review and for settings; urges are united by id.
 */
export function merge(a, b) {
  const out = JSON.parse(JSON.stringify((a.settings.u || 0) >= (b.settings.u || 0) ? a : b));
  out.settings = JSON.parse(JSON.stringify((a.settings.u || 0) >= (b.settings.u || 0) ? a.settings : b.settings));
  const pick = (x, y) => (!x ? y : !y ? x : (x.u || 0) >= (y.u || 0) ? x : y);
  out.days = {};
  for (const k of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) out.days[k] = JSON.parse(JSON.stringify(pick(a.days[k], b.days[k])));
  out.reviews = {};
  for (const k of new Set([...Object.keys(a.reviews), ...Object.keys(b.reviews)])) out.reviews[k] = JSON.parse(JSON.stringify(pick(a.reviews[k], b.reviews[k])));
  const urges = new Map();
  [...a.urges, ...b.urges].forEach(u => { const o = urges.get(u.id); urges.set(u.id, pick(o, u)); });
  out.urges = [...urges.values()].sort((x, y) => (x.k < y.k ? -1 : 1));
  const aNewer = (a.meta.updated || 0) >= (b.meta.updated || 0);
  out.running = aNewer ? a.running : b.running;
  out.demo = a.demo && b.demo;
  out.meta = { ...a.meta, updated: Math.max(a.meta.updated || 0, b.meta.updated || 0) };
  return out;
}
