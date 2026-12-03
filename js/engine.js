// The rules engine. Pure functions: state in, numbers out. No DOM, no storage.
// Every rule here is covered by tests/engine.test.js.
import { addDays, key, toMin, monday, today as todayKey } from './dates.js';

export const RULES = {
  BIG_DAY: 180,       // minutes in one day that trigger a cool-off day
  RESET_CEIL: 45,     // ceiling during a reset week
  RESET_OVERRUNS: 2,  // overruns within 7 days that trigger a reset week
  SLEEP_MIN: 6,       // hours of sleep below which the sleep guard applies
  SLEEP_CUT: 15,      // minutes taken off by the sleep guard
  BED_SHIFT: 30,      // earlier bedtime after a small overrun or a late end
  BED_SHIFT_BIG: 60,  // earlier bedtime after an overrun of more than an hour
  BED_SHIFT_MAX: 60,
  XP_PER_LEVEL: 250,
};

const EMPTY = Object.freeze({ goals: {}, sessions: [], manual: 0, none: false, bonus: false, late: false });
export const dayOf = (S, k) => S.days[k] || EMPTY;

export function liveMin(S, k, now) {
  if (!S.running) return 0;
  const st = new Date(S.running.start);
  if (key(st) !== k) return 0;
  return Math.max(0, Math.floor((now - st.getTime()) / 60000));
}

export const usedOf = (S, k, now) => {
  const d = dayOf(S, k);
  return d.sessions.reduce((a, s) => a + (+s.min || 0), 0) + (+d.manual || 0) + liveMin(S, k, now);
};

export function isLogged(S, k) {
  const d = S.days[k];
  return !!d && (d.sessions.length > 0 || d.manual > 0 || !!d.none || !!d.morning || Object.values(d.goals).some(Boolean));
}

/** Did a session that ran from start to end finish after the slot? */
export function endedLate(start, end, slotEnd) {
  const e = new Date(end), s = new Date(start);
  const m = e.getHours() * 60 + e.getMinutes();
  return m > toMin(slotEnd) || e.getHours() < 5 || key(e) !== key(s);
}

/** Rules for day k, given the already-computed previous days in R. */
export function rulesFor(S, k, R, now = Date.now()) {
  const set = S.settings, d = dayOf(S, k), base = +set.baseCap, notes = [];
  const p = R[addDays(k, -1)];
  const pUsed = p ? p.used : 0, pOver = p ? p.over : 0, pLate = p ? p.late : false;
  let ceil = base, cool = false, pen = 0;

  if (pUsed >= RULES.BIG_DAY) {
    cool = true;
    notes.push({ id: 'cool', bad: true, t: 'Cool-off day', d: `Yesterday ran ${pUsed} min (3h+). No slot today. Use the evening to reset.` });
  }

  let ov = 0;
  for (let i = 1; i <= 7; i++) { const r = R[addDays(k, -i)]; if (r && r.over > 0) ov++; }
  if (!cool && ov >= RULES.RESET_OVERRUNS && ceil > RULES.RESET_CEIL) {
    ceil = RULES.RESET_CEIL;
    notes.push({ id: 'reset', bad: true, t: 'Reset week', d: `${ov} overruns in the last 7 days, so the ceiling is ${RULES.RESET_CEIL} min.` });
  }

  if (!cool && pOver > 0) {
    pen = pOver;
    if (d.bonus) {
      pen = Math.ceil(pOver / 2);
      notes.push({ id: 'earn', t: 'Earned back', d: 'Bonus block done, so half the penalty is returned.' });
    }
    notes.push({ id: 'short', bad: true, t: 'Shorter slot', d: `Yesterday went ${pOver} min over, so ${pen} min comes off today.` });
  }

  const sl = d.morning && d.morning.sleep;
  if (!cool && sl != null && sl !== '' && +sl < RULES.SLEEP_MIN) {
    ceil -= RULES.SLEEP_CUT;
    notes.push({ id: 'sleep', bad: true, t: 'Sleep guard', d: `Under ${RULES.SLEEP_MIN} hours of sleep, so ${RULES.SLEEP_CUT} min less tonight.` });
  }

  ceil = cool ? 0 : Math.max(0, ceil - pen);
  const goals = set.goals, done = goals.filter(g => d.goals[g.id]).length;
  const allowed = goals.length ? Math.round((ceil * done) / goals.length) : ceil;

  let shift = 0;
  if (pOver > 0) shift += pOver > 60 ? RULES.BED_SHIFT_BIG : RULES.BED_SHIFT;
  if (pLate) shift += RULES.BED_SHIFT;
  shift = Math.min(shift, RULES.BED_SHIFT_MAX);
  if (shift) notes.push({ id: 'bed', bad: true, t: 'Earlier bedtime', d: `Bed ${shift} min earlier because of yesterday.` });

  const used = usedOf(S, k, now);
  const late = !!d.late || d.sessions.some(s => s.late);
  const over = Math.max(0, used - allowed);
  const logged = isLogged(S, k);
  return { k, ceil, allowed, done, tot: goals.length, pen, cool, notes, bed: toMin(set.bedtime) - shift, shift, used, late, over, logged, kept: logged && used <= allowed && !late };
}

/** Compute rules for every day from the first record (or `from`) to tomorrow. */
export function compute(S, { now = Date.now(), from } = {}) {
  const t = todayKey(now), ks = Object.keys(S.days).sort();
  let f = ks.length && ks[0] < t ? ks[0] : t;
  if (from && from < f) f = from;
  const R = {}, end = addDays(t, 1);
  for (let k = addDays(f, -1); k <= end; k = addDays(k, 1)) R[k] = rulesFor(S, k, R, now);
  return R;
}

export function streak(R, t) {
  let n = 0;
  for (let k = addDays(t, -1); R[k] && R[k].kept; k = addDays(k, -1)) n++;
  return n;
}

export function bestStreak(R, t) {
  let best = 0, cur = 0;
  for (const k of Object.keys(R).sort()) {
    if (k >= t) break;
    if (R[k].kept) { cur++; best = Math.max(best, cur); } else cur = 0;
  }
  return best;
}

export function xpOf(S, R, t) {
  let x = 0;
  for (const k in R) {
    if (k > t || !S.days[k]) continue;
    const r = R[k];
    x += r.done * 5;
    if (S.days[k].morning) x += 5;
    if (k < t && r.kept) x += 20;
  }
  x += S.urges.filter(u => u.out === 'passed').length * 10;
  x += Object.keys(S.reviews).length * 30;
  return x;
}

export const LEVELS = ['Starter', 'Steady hand', 'Focused', 'Grounded', 'In control', 'Master of the evening'];
export function level(xp) {
  const lv = Math.floor(xp / RULES.XP_PER_LEVEL);
  return { lv, name: LEVELS[Math.min(lv, LEVELS.length - 1)], into: xp % RULES.XP_PER_LEVEL, next: RULES.XP_PER_LEVEL - (xp % RULES.XP_PER_LEVEL) };
}

export function weekStats(S, R, wk, t) {
  let kept = 0, days = 0, mins = 0, over = 0; const sl = [];
  for (let i = 0; i < 7; i++) {
    const k = addDays(wk, i);
    if (k >= t) break;
    days++;
    const r = R[k];
    if (!r) continue;
    if (r.kept) kept++;
    mins += r.used;
    if (r.over > 0) over++;
    const m = dayOf(S, k).morning;
    if (m && m.sleep != null && m.sleep !== '') sl.push(+m.sleep);
  }
  const end = addDays(wk, 7);
  const us = S.urges.filter(u => u.k >= wk && u.k < end);
  const tc = {};
  us.forEach(u => { tc[u.trig] = (tc[u.trig] || 0) + 1; });
  const top = Object.entries(tc).sort((a, b) => b[1] - a[1])[0];
  return {
    kept, days, mins, over,
    sleep: sl.length ? +(sl.reduce((a, b) => a + b, 0) / sl.length).toFixed(1) : null,
    urges: us.length, passed: us.filter(u => u.out === 'passed').length, top: top ? top[0] : null,
  };
}

/** True when the last two full weeks both had 6+ kept days. */
export function canTighten(S, R, t) {
  if (S.settings.baseCap <= 15) return false;
  return [1, 2].every(n => {
    const w = weekStats(S, R, monday(addDays(t, -7 * n)), t);
    return w.days === 7 && w.kept >= 6;
  });
}

export function badges(S, R, t) {
  const best = bestStreak(R, t), passed = S.urges.filter(u => u.out === 'passed').length;
  const weeks = [1, 2, 3, 4].map(n => weekStats(S, R, monday(addDays(t, -7 * n)), t));
  const goodSleep = Object.values(S.days).filter(d => d.morning && +d.morning.sleep >= 7).length;
  const lv = level(xpOf(S, R, t)).lv;
  return [
    ['First kept day', best >= 1], ['3-day streak', best >= 3], ['7-day streak', best >= 7],
    ['14-day streak', best >= 14], ['30-day streak', best >= 30],
    ['5 urges ridden out', passed >= 5], ['20 urges ridden out', passed >= 20],
    ['First Sunday review', Object.keys(S.reviews).length >= 1],
    ['Perfect week', weeks.some(w => w.days === 7 && w.kept === 7)],
    ['Level 3', lv >= 2], ['7 good nights', goodSleep >= 7],
  ].map(([name, got]) => ({ name, got }));
}
