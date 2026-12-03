import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, rulesFor, streak, bestStreak, xpOf, level, weekStats, canTighten, endedLate, RULES } from '../js/engine.js';
import { defaults, merge, migrate, seed } from '../js/store.js';
import { addDays, monday, today } from '../js/dates.js';
import { encrypt, decrypt } from '../js/sync.js';

const NOW = new Date(2026, 11, 3, 12, 0).getTime(); // Thu 3 Dec 2026, 12:00
const T = today(NOW);
const ALL = S => Object.fromEntries(S.settings.goals.map(g => [g.id, true]));

function state() { const S = defaults(); return migrate(S); }
function day(S, n, o = {}) {
  const k = addDays(T, -n);
  S.days[k] = { goals: {}, sessions: [], manual: 0, none: false, bonus: false, late: false, u: 0, ...o };
  return k;
}

test('each goal unlocks an equal share of the cap', () => {
  const S = state();
  day(S, 0, { goals: { study: true, gym: true } });
  const r = compute(S, { now: NOW })[T];
  assert.equal(r.ceil, 60);
  assert.equal(r.allowed, 24); // 2 of 5 goals
});

test('all goals unlock the full cap and a clean day is kept', () => {
  const S = state();
  const k = day(S, 1, { goals: ALL(S), sessions: [{ min: 55 }] });
  const R = compute(S, { now: NOW });
  assert.equal(R[k].allowed, 60);
  assert.equal(R[k].kept, true);
  assert.equal(R[T].notes.length, 0);
});

test('overrun comes off the next day and moves bedtime 30 min earlier', () => {
  const S = state();
  day(S, 1, { goals: ALL(S), sessions: [{ min: 80 }] });
  day(S, 0, { goals: ALL(S) });
  const r = compute(S, { now: NOW })[T];
  assert.equal(r.pen, 20);
  assert.equal(r.ceil, 40);
  assert.equal(r.shift, 30);
});

test('bonus block earns back half the penalty', () => {
  const S = state();
  day(S, 1, { goals: ALL(S), sessions: [{ min: 80 }] });
  day(S, 0, { goals: ALL(S), bonus: true });
  const r = compute(S, { now: NOW })[T];
  assert.equal(r.pen, 10);
  assert.equal(r.ceil, 50);
});

test('overrun of more than an hour moves bedtime 60 min, capped at 60 even when also late', () => {
  const S = state();
  day(S, 1, { goals: ALL(S), sessions: [{ min: 150, late: true }] });
  const r = compute(S, { now: NOW })[T];
  assert.equal(r.shift, 60);
});

test('3h+ in one day gives a cool-off day with no slot', () => {
  const S = state();
  day(S, 1, { goals: ALL(S), sessions: [{ min: 190 }] });
  day(S, 0, { goals: ALL(S) });
  const r = compute(S, { now: NOW })[T];
  assert.equal(r.cool, true);
  assert.equal(r.allowed, 0);
});

test('two overruns in 7 days start a reset week with a 45 min ceiling', () => {
  const S = state();
  day(S, 5, { goals: ALL(S), sessions: [{ min: 70 }] });
  day(S, 3, { goals: ALL(S), sessions: [{ min: 70 }] });
  day(S, 0, { goals: ALL(S) });
  const r = compute(S, { now: NOW })[T];
  assert.equal(r.ceil, 45);
});

test('sleep under 6 hours takes 15 minutes off', () => {
  const S = state();
  day(S, 0, { goals: ALL(S), morning: { sleep: 5 } });
  assert.equal(compute(S, { now: NOW })[T].ceil, 45);
});

test('a day that ended late is not kept', () => {
  const S = state();
  const k = day(S, 1, { goals: ALL(S), sessions: [{ min: 30, late: true }] });
  assert.equal(compute(S, { now: NOW })[k].kept, false);
});

test('unlogged days break the streak', () => {
  const S = state();
  day(S, 1, { goals: ALL(S), none: true });
  day(S, 2, { goals: ALL(S), none: true });
  day(S, 4, { goals: ALL(S), none: true });
  const R = compute(S, { now: NOW });
  assert.equal(streak(R, T), 2);
  assert.equal(bestStreak(R, T), 2);
});

test('live timer counts toward today', () => {
  const S = state();
  day(S, 0, { goals: ALL(S) });
  S.running = { start: new Date(NOW - 25 * 60000).toISOString() };
  assert.equal(compute(S, { now: NOW })[T].used, 25);
});

test('endedLate detects after slot end, after midnight and next-day ends', () => {
  assert.equal(endedLate('2026-12-02T20:30', '2026-12-02T21:20', '21:30'), false);
  assert.equal(endedLate('2026-12-02T20:30', '2026-12-02T21:45', '21:30'), true);
  assert.equal(endedLate('2026-12-02T23:30', '2026-12-03T00:30', '21:30'), true);
});

test('xp, level and week stats add up', () => {
  const S = state();
  day(S, 1, { goals: ALL(S), none: true, morning: { sleep: 7 } });
  S.urges.push({ id: 'a', k: addDays(T, -1), trig: 'Bored', out: 'passed' });
  const R = compute(S, { now: NOW });
  assert.equal(xpOf(S, R, T), 5 * 5 + 5 + 20 + 10);
  assert.equal(level(260).lv, 1);
  const w = weekStats(S, R, monday(T), T);
  assert.equal(w.kept, 1);
  assert.equal(w.top, 'Bored');
});

test('tighten is suggested only after two full weeks with 6+ kept', () => {
  const S = state();
  const R0 = compute(S, { now: NOW });
  assert.equal(canTighten(S, R0, T), false);
  for (let i = 1; i <= 21; i++) day(S, i, { goals: ALL(S), none: true });
  assert.equal(canTighten(S, compute(S, { now: NOW }), T), true);
});

test('merge keeps the newest version of each day and unites urges', () => {
  const a = state(), b = state();
  const k = addDays(T, -1);
  a.days[k] = { goals: {}, sessions: [{ min: 10 }], manual: 0, u: 100 };
  b.days[k] = { goals: {}, sessions: [{ min: 40 }], manual: 0, u: 200 };
  a.urges.push({ id: 'x', k, u: 1 }); b.urges.push({ id: 'y', k, u: 1 });
  const m = merge(a, b);
  assert.equal(m.days[k].sessions[0].min, 40);
  assert.equal(m.urges.length, 2);
});

test('seeded example data runs through the engine without errors', () => {
  const S = migrate(seed(defaults(), NOW));
  const R = compute(S, { now: NOW });
  assert.ok(Object.keys(R).length > 10);
  assert.ok(R[addDays(T, -5)].cool);
});

test('encryption round-trips and rejects a wrong passphrase', async () => {
  const blob = await encrypt({ hello: 'world' }, 'correct horse');
  assert.deepEqual(await decrypt(blob, 'correct horse'), { hello: 'world' });
  await assert.rejects(decrypt(blob, 'wrong'));
});

test('rules constants match the rulebook', () => {
  assert.equal(RULES.BIG_DAY, 180);
  assert.equal(RULES.RESET_CEIL, 45);
  assert.equal(rulesFor.length >= 3, true);
});
