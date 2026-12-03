// History views: calendar heatmap, trend charts and the trigger matrix.
import { addDays, monday, parseKey, dayName, weekday } from './dates.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** State of one day for colouring. */
export function dayState(r, k, t) {
  if (k > t) return 'future';
  if (k === t) return 'today';
  if (!r || !r.logged) return 'none';
  if (r.cool && !r.used) return 'cool';
  if (r.kept) return 'kept';
  if (r.over >= 60) return 'over2';
  if (r.over > 0) return 'over1';
  return 'late';
}

const LABEL = { kept: 'kept', over1: 'over', over2: 'over by 1h+', late: 'ended late', cool: 'cool-off kept', none: 'not logged', today: 'today', future: '' };

/** Calendar heatmap: columns are weeks, rows are Monday..Sunday. */
export function heatmap(R, t, weeks = 16) {
  const start = monday(addDays(t, -7 * (weeks - 1)));
  let cols = '', months = '', lastM = -1;
  for (let w = 0; w < weeks; w++) {
    const wk = addDays(start, 7 * w), m = parseKey(wk).getMonth();
    months += `<span style="grid-column:${w + 2}">${m !== lastM ? parseKey(wk).toLocaleDateString('en-GB', { month: 'short' }) : ''}</span>`;
    lastM = m;
    for (let d = 0; d < 7; d++) {
      const k = addDays(wk, d), st = dayState(R[k], k, t), r = R[k];
      const tip = st === 'future' ? '' : `${dayName(k)}: ${LABEL[st]}${r && r.used ? ', ' + r.used + ' of ' + r.allowed + ' min' : ''}`;
      cols += `<button class="cell ${st}" style="grid-column:${w + 2};grid-row:${d + 2}" ${st === 'future' ? 'disabled' : `data-a="openDay" data-k="${k}"`} title="${esc(tip)}" aria-label="${esc(tip)}"></button>`;
    }
  }
  const rows = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((d, i) => `<span class="wd" style="grid-row:${i + 2}">${d}</span>`).join('');
  return `<div class="scroll"><div class="heat" style="grid-template-columns:2.4em repeat(${weeks},minmax(14px,1fr))"><div class="months">${months}</div>${rows}${cols}</div></div>
  <div class="legend"><span><i class="cell kept"></i>kept</span><span><i class="cell over1"></i>over</span><span><i class="cell over2"></i>over by 1h+</span><span><i class="cell late"></i>ended late</span><span><i class="cell cool"></i>cool-off</span><span><i class="cell none"></i>not logged</span></div>`;
}

/** Data series for the last n days. */
export function series(S, R, t, n = 30) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(t, -i), r = R[k], m = S.days[k] && S.days[k].morning;
    out.push({ k, used: r ? r.used : 0, allowed: r ? r.allowed : 0, kept: r ? r.kept : false, logged: r ? r.logged : false, sleep: m && m.sleep != null && m.sleep !== '' ? +m.sleep : null });
  }
  return out;
}

/** Bars for minutes used with a step line for minutes allowed. Redraws on resize. */
export function minutesChart(el, data) {
  const draw = () => {
    const W = el.clientWidth, H = el.clientHeight, L = 34, Rm = 8, Tm = 12, B = 26;
    if (W < 60 || H < 60) return; // hidden tab: draw when it becomes visible
    const max = Math.max(60, ...data.map(d => Math.max(d.used, d.allowed)));
    const top = Math.ceil(max / 30) * 30, x = i => L + (i * (W - L - Rm)) / data.length, bw = Math.max(2, (W - L - Rm) / data.length - 3);
    const y = v => Tm + (H - Tm - B) * (1 - v / top);
    let s = '';
    for (let v = 0; v <= top; v += top > 180 ? 60 : 30) s += `<line x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${v}</text>`;
    data.forEach((d, i) => {
      if (d.used) s += `<rect x="${x(i) + 1}" y="${y(d.used)}" width="${bw}" height="${y(0) - y(d.used)}" rx="2" class="${d.used > d.allowed ? 'b-over' : 'b-ok'}"><title>${dayName(d.k)}: ${d.used} of ${d.allowed} min</title></rect>`;
    });
    let p = '';
    data.forEach((d, i) => { p += `${i ? 'L' : 'M'}${x(i)} ${y(d.allowed)}H${x(i + 1)}`; });
    s += `<path d="${p}" class="allowed"/>`;
    const step = W < 520 ? 7 : 5;
    data.forEach((d, i) => { if ((data.length - 1 - i) % step === 0) s += `<text x="${x(i) + bw / 2}" y="${H - 8}" text-anchor="middle" class="ax">${parseKey(d.k).getDate()}/${parseKey(d.k).getMonth() + 1}</text>`; });
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Minutes used per day versus minutes allowed">${s}</svg>`;
  };
  const ro = new ResizeObserver(draw); ro.observe(el); return ro;
}

/** Sleep hours with the 7 to 8 hour target band. */
export function sleepChart(el, data) {
  const draw = () => {
    const W = el.clientWidth, H = el.clientHeight, L = 34, Rm = 8, Tm = 10, B = 26, top = 10;
    if (W < 60 || H < 60) return; // hidden tab: draw when it becomes visible
    const x = i => L + ((i + 0.5) * (W - L - Rm)) / data.length, y = v => Tm + (H - Tm - B) * (1 - v / top);
    let s = `<rect x="${L}" width="${W - L - Rm}" y="${y(8)}" height="${y(7) - y(8)}" class="band7"/>`;
    for (let v = 0; v <= top; v += 2) s += `<line x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${v}h</text>`;
    let p = '', on = false;
    data.forEach((d, i) => { if (d.sleep == null) { on = false; return; } p += `${on ? 'L' : 'M'}${x(i)} ${y(d.sleep)}`; on = true; });
    s += `<path d="${p}" class="sleepline"/>`;
    data.forEach((d, i) => { if (d.sleep != null) s += `<circle cx="${x(i)}" cy="${y(d.sleep)}" r="3.5" class="${d.sleep < 6 ? 'dot-bad' : 'dot'}"><title>${dayName(d.k)}: ${d.sleep}h</title></circle>`; });
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Hours of sleep per night">${s}</svg>`;
  };
  const ro = new ResizeObserver(draw); ro.observe(el); return ro;
}

const SLOTS = [['Morning', h => h < 12], ['Afternoon', h => h >= 12 && h < 17], ['Evening', h => h >= 17 && h < 21], ['Late', h => h >= 21 || h < 5]];

/** Which triggers show up at which time of day. */
export function triggerMatrix(urges) {
  const withH = urges.filter(u => u.h != null);
  if (!urges.length) return '<p class="muted">No urges logged yet.</p>';
  const trigs = [...new Set(urges.map(u => u.trig))];
  const count = (t, f) => withH.filter(u => u.trig === t && f(u.h)).length;
  const max = Math.max(1, ...trigs.flatMap(t => SLOTS.map(([, f]) => count(t, f))));
  const rows = trigs.map(t => `<tr><th>${esc(t)}</th>${SLOTS.map(([, f]) => { const c = count(t, f); return `<td><span class="mx${c / max > 0.5 ? ' hi' : ''}" style="--a:${c / max}">${c || ''}</span></td>`; }).join('')}<td class="num">${urges.filter(u => u.trig === t).length}</td></tr>`).join('');
  const byDay = [0, 0, 0, 0, 0, 0, 0]; urges.forEach(u => { byDay[weekday(u.k)]++; });
  const top = byDay.indexOf(Math.max(...byDay));
  return `<div class="scroll"><table class="matrix"><thead><tr><th></th>${SLOTS.map(([n]) => `<th>${n}</th>`).join('')}<th>Total</th></tr></thead><tbody>${rows}</tbody></table></div>
  <p class="muted">Busiest day for urges: <b>${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][top]}</b>. Plan something with people for that evening.</p>`;
}
