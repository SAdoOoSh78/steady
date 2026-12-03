// UI: renders the five tabs and handles every tap.
import { addDays, today, fromMin, hm, pad, dayName, monday, toMin } from './dates.js';
import { compute, streak, bestStreak, xpOf, level, weekStats, canTighten, badges, endedLate } from './engine.js';
import { load, save as persist, edit, defaults, migrate, merge, uid } from './store.js';
import { Sync } from './sync.js';
import { heatmap, series, minutesChart, sleepChart, triggerMatrix } from './charts.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ALTS = ['Walk outside for 10 minutes', '20 push-ups or a short workout', 'Call or message a friend or family member', 'Take a shower', 'Do one Dutch lesson', 'Pray or recite', 'Leave the room, phone out of reach'];
const TRIGS = ['Bored', 'Lonely', 'Stressed', 'Tired', 'Late night', 'Saw something', 'Other'];
const TABS = ['today', 'urge', 'progress', 'review', 'settings'];

let S = load();
const sync = new Sync();
let V = today(), TAB = 'today', M = {}, U = { trig: null, mood: null, end: 0 }, WK = monday(today());
let warned = { ten: false, up: false }, actx = null, installEvt = null, observers = [], syncTimer = null, syncMsg = '';

function save() { S.meta.updated = Date.now(); persist(S); scheduleSync(); }

/* ---------- Today ---------- */
function ring(r) {
  const cx = 160, cy = 160, R0 = 126, n = r.tot || 1, gap = 5, seg = 360 / n;
  const pt = (a, rr) => [cx + rr * Math.sin((a * Math.PI) / 180), cy - rr * Math.cos((a * Math.PI) / 180)];
  const arc = (a0, a1, rr) => { const [x0, y0] = pt(a0, rr), [x1, y1] = pt(a1, rr); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${rr} ${rr} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const d = S.days[r.k] || { goals: {} };
  let s = '';
  S.settings.goals.forEach((g, i) => { s += `<path d="${arc(i * seg + gap / 2, (i + 1) * seg - gap / 2, R0)}" stroke="${d.goals[g.id] ? 'var(--lime)' : 'rgba(255,255,255,.16)'}" stroke-width="28" fill="none"/>`; });
  const f = Math.min(r.used / Math.max(r.allowed, 1), 1), over = r.used > r.allowed;
  s += `<circle cx="${cx}" cy="${cy}" r="98" stroke="rgba(255,255,255,.12)" stroke-width="8" fill="none"/>`;
  if (r.used > 0) s += f >= 1 ? `<circle cx="${cx}" cy="${cy}" r="98" stroke="${over ? 'var(--coral)' : '#fff'}" stroke-width="8" fill="none"/>` : `<path d="${arc(0, f * 360, 98)}" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  s += `<text x="160" y="160" text-anchor="middle" fill="#fff" font-family="Outfit" font-weight="700" font-size="64">${r.cool ? 0 : r.allowed}</text>
  <text x="160" y="188" text-anchor="middle" fill="#fff" opacity=".85" font-size="15">${r.cool ? 'cool-off day' : 'min unlocked tonight'}</text>
  <text x="160" y="210" text-anchor="middle" fill="#fff" opacity=".65" font-size="13">${r.done} of ${r.tot} goals · ceiling ${r.ceil} min</text>`;
  return `<svg viewBox="0 0 320 320" role="img" aria-label="${r.allowed} minutes unlocked tonight">${s}</svg>`;
}

function renderToday(R) {
  const t = today(), r = R[V], d = S.days[V] || { goals: {}, sessions: [] }, isT = V === t, tm = R[addDays(t, 1)], mo = d.morning || {};
  if (M.k !== V) M = { k: V, mood: mo.mood, energy: mo.energy };
  const pct = r.allowed ? Math.min(100, (r.used / r.allowed) * 100) : r.used ? 100 : 0;
  let timer = '';
  if (isT) {
    const run = S.running, el = run ? Math.floor((Date.now() - new Date(run.start)) / 1000) : 0;
    timer = `<div class="panel"><h3>Evening slot ${esc(S.settings.slotStart)}–${esc(S.settings.slotEnd)}</h3>
    <div class="clock" id="clock">${run ? pad(Math.floor(el / 60)) + ':' + pad(el % 60) : hm(r.used)}</div>
    <div class="muted">${run ? 'Running. Allowed today: ' + r.allowed + ' min' : 'Used ' + hm(r.used) + ' of ' + r.allowed + ' min'}</div>
    <div class="track"><i id="tbar" class="${r.used > r.allowed ? 'over' : ''}" style="width:${pct}%"></i></div><div id="tup"></div>
    ${r.allowed === 0 && !run ? '<p class="muted">Nothing unlocked yet. Any minutes now count fully as overrun.</p>' : ''}
    <div class="row">${run ? '<button class="btn coral" data-a="stop">Stop and log</button>' : '<button class="btn" data-a="start">Start slot timer</button>'}</div></div>`;
  }
  const sess = (d.sessions || []).map((s, i) => `<div class="row between line"><span>${hm(s.min)}${s.late ? ' · ended late' : ''}</span><button class="chip" data-a="delS" data-i="${i}">Remove</button></div>`).join('');
  const notes = r.notes.length ? r.notes.map(n => `<div class="note ${n.bad ? 'bad' : ''}"><b>${esc(n.t)}</b>${esc(n.d)}</div>`).join('') : `<div class="note"><b>Clean slate</b>No penalties from yesterday. Full ${S.settings.baseCap} min ceiling.</div>`;
  const prev = isT && tm ? `<div class="panel mt"><h3>If you stop now, tomorrow looks like</h3><p class="m0">Ceiling <b>${tm.cool ? '0 (cool-off)' : tm.ceil + ' min'}</b> · bedtime <b>${fromMin(tm.bed)}</b>${tm.notes.length ? '<br><span class="muted">' + tm.notes.map(n => esc(n.t)).join(' · ') + '</span>' : ''}</p></div>` : '';
  const chips = (a, cur) => [1, 2, 3, 4, 5].map(n => `<button class="chip ${cur == n ? 'on' : ''}" data-a="${a}" data-n="${n}">${n}</button>`).join('');
  $('#v-today').innerHTML = `
  <div class="band hero"><div class="wrap heroGrid">
   <div class="fig">${ring(r)}</div>
   <div>
    <div class="datenav"><button data-a="prev" aria-label="Previous day">‹</button><h2 class="dh">${isT ? 'Today' : esc(dayName(V))}</h2><button data-a="next" ${isT ? 'disabled' : ''} aria-label="Next day">›</button>${isT ? '' : '<button class="chip" data-a="goToday">Today</button>'}</div>
    <p class="aff">A habit I'm learning to control and manage. Not who I am.</p>
    <div class="facts">
     <div class="fact"><b>${r.allowed} min</b><span>allowed tonight</span></div>
     <div class="fact"><b>${hm(r.used)}</b><span>used${r.over ? ' · ' + r.over + ' over' : ''}</span></div>
     <div class="fact"><b>${fromMin(r.bed)}</b><span>lights out</span></div>
    </div>
    <div class="panel"><h3>Morning check-in</h3>
     <div class="row end"><div><label for="sleep">Hours slept</label><input id="sleep" type="number" step="0.5" min="0" max="14" style="width:110px" value="${mo.sleep ?? ''}"></div>
     <div><label>Mood</label><div class="chips">${chips('mood', M.mood)}</div></div></div>
     <div class="row end mt-s"><div><label>Energy</label><div class="chips">${chips('energy', M.energy)}</div></div><button class="btn lime" data-a="saveM">${d.morning ? 'Update' : 'Save'}</button></div>
    </div>
   </div>
  </div></div>
  <div class="band"><div class="wrap grid2">
   <div><h2>Goals unlock the slot</h2>
    ${S.settings.goals.map(g => `<button class="goal ${d.goals[g.id] ? 'done' : ''}" data-a="goal" data-id="${esc(g.id)}"><span class="tick">${d.goals[g.id] ? '✓' : ''}</span>${esc(g.name)}<small>+${Math.round(r.ceil / (r.tot || 1))} min</small></button>`).join('')}
    <button class="goal ${d.bonus ? 'done' : ''}" data-a="bonus"><span class="tick">${d.bonus ? '✓' : ''}</span>Bonus block: extra study or workout<small>earns back half</small></button>
    <h3 class="mt-l">How tonight was set</h3>${notes}
   </div>
   <div>${timer}
    <div class="panel mt"><h3>Log minutes</h3>
     <div class="row"><input id="man" type="number" min="1" max="720" placeholder="Minutes" style="width:130px"><label class="check"><input id="manLate" type="checkbox"> Ended after ${esc(S.settings.slotEnd)}</label><button class="btn" data-a="addMan">Add</button></div>
     ${sess}
     <button class="goal mt-s ${d.none ? 'done' : ''}" data-a="none"><span class="tick">${d.none ? '✓' : ''}</span>No session today</button>
     <label for="dayNote" class="mt-s">Note for this day</label><textarea id="dayNote" data-a="noop" placeholder="Anything worth remembering about today">${esc(d.note || '')}</textarea>
     <button class="btn ghost mt-s" data-a="saveNote">Save note</button>
    </div>${prev}
   </div>
  </div></div>`;
}

/* ---------- Urge ---------- */
function renderUrge() {
  const left = Math.max(0, U.end - Date.now()), run = U.end && left > 0, s = Math.ceil(left / 1000);
  const tc = {}; S.urges.forEach(u => { tc[u.trig] = (tc[u.trig] || 0) + 1; });
  const mx = Math.max(1, ...Object.values(tc));
  $('#v-urge').innerHTML = `<div class="band hero"><div class="wrap heroGrid">
   <div class="center"><div class="clock xl" id="uclock">${run ? pad(Math.floor(s / 60)) + ':' + pad(s % 60) : '10:00'}</div>
   <p class="aff mx-auto">Urges peak and then fade. Ride it out for ten minutes before deciding anything.</p>
   <button class="btn lime" data-a="uStart">${run ? 'Restart timer' : 'Start 10-minute timer'}</button></div>
   <div class="panel"><h3>My reasons</h3>${S.settings.reasons.map(x => `<p class="reason">${esc(x)}</p>`).join('')}</div>
  </div></div>
  <div class="band"><div class="wrap grid2">
   <div><h2>Do one of these now</h2>${ALTS.map(a => `<div class="note">${a}</div>`).join('')}</div>
   <div class="panel"><h3>Log this urge</h3>
    <label>What triggered it?</label><div class="chips">${TRIGS.map(t => `<button class="chip ${U.trig === t ? 'on' : ''}" data-a="uTrig" data-t="${t}">${t}</button>`).join('')}</div>
    <label class="mt-s">Mood</label><div class="chips">${[1, 2, 3, 4, 5].map(n => `<button class="chip ${U.mood == n ? 'on' : ''}" data-a="uMood" data-n="${n}">${n}</button>`).join('')}</div>
    <div class="row mt"><button class="btn lime" data-a="uOut" data-o="passed">It passed (+10 XP)</button><button class="btn ghost" data-a="uOut" data-o="slipped">I gave in</button></div>
    <h3 class="mt-l">Your triggers so far</h3>
    ${Object.keys(tc).length ? Object.entries(tc).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<div class="drow tr"><span>${esc(t)}</span><div class="dbar"><div class="u" style="width:${(n / mx) * 100}%"></div></div><span class="st">${n}</span></div>`).join('') : '<p class="muted">No urges logged yet.</p>'}
   </div>
  </div></div>`;
}

/* ---------- Progress + history ---------- */
function renderProgress(R) {
  const t = today(), x = xpOf(S, R, t), L = level(x), st = streak(R, t), best = bestStreak(R, t), wk = weekStats(S, R, monday(t), t);
  const passed = S.urges.filter(u => u.out === 'passed').length, data = series(S, R, t, 30);
  const loggedDays = data.filter(d => d.logged && d.k < t), keptPct = loggedDays.length ? Math.round((loggedDays.filter(d => d.kept).length / loggedDays.length) * 100) : 0;
  const avgUsed = loggedDays.length ? Math.round(loggedDays.reduce((a, d) => a + d.used, 0) / loggedDays.length) : 0;
  $('#v-progress').innerHTML = `<div class="band"><div class="wrap">
   <h2 class="title">${st ? st + ' kept days in a row' : 'Every kept day counts'}</h2>
   <div class="tiles">
    <div class="tile"><b>${st}</b>current streak · best ${best}</div>
    <div class="tile"><b>${wk.kept}/${wk.days}</b>kept this week</div>
    <div class="tile"><b>${keptPct}%</b>days kept, last 30</div>
    <div class="tile"><b>${avgUsed} min</b>average per day, last 30</div>
    <div class="tile"><b>${wk.sleep ?? '–'}h</b>average sleep this week</div>
    <div class="tile"><b>${passed}</b>urges ridden out</div>
   </div>
   <div class="grid2">
    <div><h3>Minutes per day, last 30 days</h3><p class="muted m0">Bars are minutes used, coral when over. The line is what was allowed.</p><div class="chart" id="chMin"></div></div>
    <div><h3>Sleep, last 30 days</h3><p class="muted m0">The shaded band is the 7 to 8 hour target.</p><div class="chart" id="chSleep"></div></div>
   </div>
   <h3 class="mt-l">Calendar</h3><p class="muted m0">Tap a day to open it.</p>${heatmap(R, t, 16)}
   <div class="grid2 mt-l">
    <div><h3>When urges hit</h3>${triggerMatrix(S.urges)}</div>
    <div>
     <div class="panel"><h3>Level ${L.lv + 1}: ${L.name}</h3><div class="xpbar"><i style="width:${(L.into / 250) * 100}%"></i></div><p class="muted">${x} XP · ${L.next} to next level. Kept day +20, goal +5, check-in +5, urge ridden out +10, review +30.</p></div>
     <div class="panel mt"><h3>Weekly treat</h3><p class="m0">${wk.kept >= 6 ? 'Unlocked: <b>' + esc(S.settings.treat) + '</b>. Enjoy it.' : 'Keep 6 of 7 days this week to unlock <b>' + esc(S.settings.treat) + '</b>. ' + Math.max(0, 6 - wk.kept) + ' to go.'}</p></div>
     ${canTighten(S, R, t) ? `<div class="panel mt hl"><h3>Ready to tighten?</h3><p>Two full weeks with 6+ kept days. You could lower your cap from ${S.settings.baseCap} to ${S.settings.baseCap - 15} min. Only if you want to.</p><button class="btn lime" data-a="tighten">Lower to ${S.settings.baseCap - 15} min</button></div>` : ''}
    </div>
   </div>
   <h3 class="mt-l">Badges</h3><div class="badges">${badges(S, R, t).map(b => `<div class="badge ${b.got ? 'got' : ''}"><b>${b.name}</b><span class="muted">${b.got ? 'Earned' : 'Locked'}</span></div>`).join('')}</div>
  </div></div>`;
  observers.push(minutesChart($('#chMin'), data), sleepChart($('#chSleep'), data));
}

/* ---------- Review ---------- */
function renderReview(R) {
  const t = today(), w = weekStats(S, R, WK, t), rv = S.reviews[WK] || {}, cur = WK === monday(t);
  const qs = [['good', 'What went well this week?'], ['hard', 'What was the hardest moment, and what triggered it?'], ['change', 'One change for next week']];
  const ctrl = M.ctrlWk === WK ? M.ctrl : rv.ctrl;
  $('#v-review').innerHTML = `<div class="band"><div class="wrap">
   <div class="datenav"><button class="dark" data-a="wPrev" aria-label="Previous week">‹</button><h2 class="m0">Week of ${esc(dayName(WK))}</h2><button class="dark" data-a="wNext" ${cur ? 'disabled' : ''} aria-label="Next week">›</button></div>
   <p class="muted">Best done on Sunday evening, before the slot. Five minutes, honest answers.</p>
   <div class="tiles">
    <div class="tile"><b>${w.kept}/${w.days}</b>days kept</div><div class="tile"><b>${hm(w.mins)}</b>total minutes</div>
    <div class="tile"><b>${w.over}</b>overrun days</div><div class="tile"><b>${w.sleep ?? '–'}h</b>average sleep</div>
    <div class="tile"><b>${w.passed}/${w.urges}</b>urges ridden out · top: ${esc(w.top || '–')}</div>
   </div>
   <div class="grid2"><div class="panel">
    ${qs.map(([id, q]) => `<label for="q_${id}" class="q">${q}</label><textarea id="q_${id}">${esc(rv[id] || '')}</textarea>`).join('')}
    <label class="q">How in control did I feel? (1 to 5)</label><div class="chips">${[1, 2, 3, 4, 5].map(n => `<button class="chip ${ctrl == n ? 'on' : ''}" data-a="ctrl" data-n="${n}">${n}</button>`).join('')}</div>
    <p><button class="btn lime" data-a="saveR">${rv.good != null ? 'Update review' : 'Save review (+30 XP)'}</button></p>
   </div>
   <div><h3>What the numbers say</h3>
    <div class="note ${w.kept >= 6 ? '' : 'bad'}"><b>${w.kept >= 6 ? 'Strong week' : 'Room to grow'}</b>${w.kept >= 6 ? 'The cap held. That is control, proven day by day.' : 'Look at your top trigger (' + esc(w.top || 'none logged') + ') and plan the hour before it.'}</div>
    <div class="note ${w.over ? 'bad' : ''}"><b>Overruns: ${w.over}</b>${w.over >= 2 ? 'Two or more overruns triggers a reset week (45 min ceiling).' : 'Each overrun shortens the next day and moves bedtime earlier.'}</div>
    <div class="note ${w.sleep != null && w.sleep < 6.5 ? 'bad' : ''}"><b>Sleep: ${w.sleep ?? '–'}h</b>Sleep is what brings your focus back. Aim for 7 to 8.</div>
    <h3 class="mt-l">Past reviews</h3>
    ${Object.keys(S.reviews).sort().reverse().slice(0, 8).map(k => `<button class="note linkish" data-a="openWk" data-k="${k}"><b>${esc(dayName(k))} · control ${esc(S.reviews[k].ctrl ?? '–')}/5</b>${esc(S.reviews[k].change || '')}</button>`).join('') || '<p class="muted">None yet.</p>'}
   </div></div>
  </div></div>`;
}

/* ---------- Settings ---------- */
function renderSettings() {
  const s = S.settings, isIOS = /iphone|ipad/i.test(navigator.userAgent);
  const syncBlock = !sync.configured ? `
    <p class="muted m0">Connect your own free Supabase project (see README). Data is encrypted on this device before upload.</p>
    <label for="sbUrl" class="mt-s">Project URL</label><input id="sbUrl" class="full" placeholder="https://xxxx.supabase.co">
    <label for="sbKey" class="mt-s">Anon public key</label><input id="sbKey" class="full">
    <button class="btn mt-s" data-a="sbSave">Save project</button>`
    : !sync.signedIn ? `
    <label for="sbEmail">Email</label><div class="row"><input id="sbEmail" type="email" value="${esc(sync.email)}" class="grow"><button class="btn" data-a="sbCode">Send code</button></div>
    <label for="sbOtp" class="mt-s">Code from the email</label><div class="row"><input id="sbOtp" inputmode="numeric" class="grow"><button class="btn lime" data-a="sbVerify">Sign in</button></div>
    <button class="chip mt-s" data-a="sbReset">Change project</button>`
    : `
    <p class="m0">Signed in as <b>${esc(sync.email)}</b>. ${sync.lastSync ? 'Last sync ' + new Date(sync.lastSync).toLocaleString('en-GB') + '.' : 'Not synced yet.'}</p>
    <label for="sbPass" class="mt-s">Encryption passphrase (same on every device)</label><input id="sbPass" type="password" class="full" value="${esc(sync.savedPass)}">
    <label class="check mt-s"><input id="sbRemember" type="checkbox" ${sync.savedPass ? 'checked' : ''}> Remember on this device (auto-sync)</label>
    <div class="row mt-s"><button class="btn lime" data-a="sbSync">Sync now</button><button class="btn ghost" data-a="sbOut">Sign out</button></div>`;
  $('#v-settings').innerHTML = `<div class="band"><div class="wrap grid2">
   <div>
   <div class="panel"><h2>Settings</h2>
    <div class="row end"><div><label for="sCap">Daily cap</label><select id="sCap">${[60, 45, 30, 20, 15].map(n => `<option ${n == s.baseCap ? 'selected' : ''} value="${n}">${n} min</option>`).join('')}</select></div>
    <div><label for="sStart">Slot start</label><input id="sStart" type="time" value="${esc(s.slotStart)}"></div>
    <div><label for="sEnd">Slot end</label><input id="sEnd" type="time" value="${esc(s.slotEnd)}"></div>
    <div><label for="sBed">Bedtime</label><input id="sBed" type="time" value="${esc(s.bedtime)}"></div></div>
    <h3 class="mt">Goals</h3>${s.goals.map((g, i) => `<input id="g${i}" value="${esc(g.name)}" class="full mb-s">`).join('')}
    <label for="sTreat" class="mt-s">Weekly treat</label><input id="sTreat" value="${esc(s.treat)}" class="full">
    <label for="sReasons" class="mt-s">My reasons (one per line)</label><textarea id="sReasons">${esc(s.reasons.join('\n'))}</textarea>
    <p><button class="btn lime" data-a="saveS">Save settings</button> <span id="sMsg" class="muted"></span></p>
   </div>
   <div class="panel mt"><h2>Phone app</h2>
    ${installEvt ? '<p class="m0">Install Steady on this device for a home-screen icon and offline use.</p><button class="btn lime mt-s" data-a="install">Install app</button>' : `<p class="m0">${isIOS ? 'On iPhone: open this page in Safari, tap Share, then Add to Home Screen.' : 'Use your browser menu and choose Install app or Add to Home screen. Already installed? You are set.'}</p>`}
    <label class="check mt"><input id="notifyOn" type="checkbox" ${s.notify ? 'checked' : ''} data-a="notify"> Notify me 10 minutes before and when the slot ends</label>
    <p class="muted">Notifications work while Steady is open or in the background on most phones. They are not a server push.</p>
   </div>
   </div>
   <div>
   <div class="panel"><h2>Sync phone and laptop</h2>${syncBlock}<p class="muted" id="syncMsg">${esc(syncMsg)}</p></div>
   <div class="panel mt"><h2>Privacy</h2>
    <h3>PIN lock</h3><p class="muted m0">Hides the app from people around you. It is a screen lock, not encryption.</p>
    <div class="row mt-s"><input id="newPin" type="password" inputmode="numeric" maxlength="8" placeholder="4 to 8 digits" style="width:160px"><button class="btn" data-a="setPin">${s.pinHash ? 'Change PIN' : 'Set PIN'}</button>${s.pinHash ? '<button class="btn ghost" data-a="rmPin">Remove</button>' : ''}</div>
    <h3 class="mt">Backup</h3><div class="row"><button class="btn ghost" data-a="exp">Copy backup</button><span id="expMsg" class="muted"></span></div>
    <textarea id="imp" placeholder="Paste a backup here" class="mt-s"></textarea>
    <div class="row"><button class="btn ghost" data-a="imp">Load backup</button><button class="btn ghost" data-a="fresh">Clear all logs</button></div>
   </div>
   <div class="panel mt"><h2>The rulebook</h2><ol class="rules">
    <li><b>Partial unlock.</b> Each goal done unlocks an equal share of tonight's cap.</li>
    <li><b>Overrun.</b> Minutes over the allowed time come off tomorrow's slot.</li>
    <li><b>Earn back.</b> A bonus block the next day returns half of that penalty.</li>
    <li><b>Earlier bedtime.</b> After an overrun, bed is 30 min earlier (60 if over by 1h+). Ending after the slot end adds 30 more. Maximum 60.</li>
    <li><b>Cool-off.</b> 3 hours or more in one day means the next day has no slot.</li>
    <li><b>Reset week.</b> Two overruns within 7 days set the ceiling to 45 min until the week is clean.</li>
    <li><b>Sleep guard.</b> Under 6 hours of sleep takes 15 min off that evening.</li>
    <li><b>Kept day.</b> Within the allowed time and ended on time. Builds your streak and +20 XP.</li>
    <li><b>Weekly treat.</b> 6 of 7 kept days unlocks your treat.</li>
    <li><b>Tighten.</b> Two full weeks with 6+ kept days: the app suggests a lower cap. You decide.</li>
   </ol></div>
   </div>
  </div></div>`;
}

function render() {
  observers.forEach(o => o && o.disconnect()); observers = [];
  const R = compute(S, { from: V < WK ? V : WK });
  renderToday(R); renderUrge(); renderProgress(R); renderReview(R); renderSettings();
  $('#demoBar').hidden = !S.demo;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === TAB));
  TABS.forEach(v => { $('#v-' + v).hidden = v !== TAB; });
}

/* ---------- Helpers ---------- */
async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('steady:' + t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function beep() { try { if (!actx) return; const o = actx.createOscillator(), g = actx.createGain(); o.connect(g); g.connect(actx.destination); o.frequency.value = 660; g.gain.value = 0.15; o.start(); o.stop(actx.currentTime + 0.6); } catch (e) { /* audio blocked */ } }
async function notify(body) {
  if (!S.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { const reg = await navigator.serviceWorker?.ready; if (reg) reg.showNotification('Steady', { body, icon: 'icons/icon-192.png', tag: 'slot' }); else new Notification('Steady', { body }); } catch (e) { /* notifications unavailable */ }
}
function scheduleSync() {
  if (!sync.signedIn || !sync.savedPass) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(() => runSync(sync.savedPass, true), 4000);
}
async function runSync(pass, quiet) {
  try { S = migrate(await sync.syncNow(S, pass)); persist(S); syncMsg = 'Synced ' + new Date().toLocaleTimeString('en-GB'); }
  catch (e) { syncMsg = e.message; }
  if (!quiet || TAB === 'settings') render(); else { const m = $('#syncMsg'); if (m) m.textContent = syncMsg; }
}

/* ---------- Events ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, t = today();
  if (a === 'noop') return;
  if (a === 'tab') { TAB = b.dataset.v; render(); scrollTo(0, 0); return; }
  if (a === 'unlock') { const h = await sha($('#pinIn').value); if (h === S.settings.pinHash) { $('#lock').hidden = true; $('#pinIn').value = ''; } else $('#pinErr').textContent = 'Wrong PIN'; return; }
  switch (a) {
    case 'prev': V = addDays(V, -1); break;
    case 'next': if (V < t) V = addDays(V, 1); break;
    case 'goToday': V = t; break;
    case 'openDay': V = b.dataset.k; TAB = 'today'; render(); scrollTo(0, 0); return;
    case 'goal': { const d = edit(S, V); d.goals[b.dataset.id] = !d.goals[b.dataset.id]; break; }
    case 'bonus': { const d = edit(S, V); d.bonus = !d.bonus; break; }
    case 'none': { const d = edit(S, V); d.none = !d.none; break; }
    case 'mood': case 'energy': M[a] = +b.dataset.n; render(); return;
    case 'saveM': { const d = edit(S, V), v = $('#sleep').value; d.morning = { sleep: v === '' ? null : +v, mood: M.mood ?? null, energy: M.energy ?? null }; break; }
    case 'saveNote': edit(S, V).note = $('#dayNote').value; break;
    case 'start':
      try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (x) { /* no audio */ }
      S.running = { start: new Date().toISOString() }; warned = { ten: false, up: false }; break;
    case 'stop': {
      const st = new Date(S.running.start), now = new Date(), m = Math.max(1, Math.round((now - st) / 60000));
      edit(S, today(st.getTime())).sessions.push({ min: m, late: endedLate(st, now, S.settings.slotEnd) }); S.running = null; break;
    }
    case 'addMan': { const m = +$('#man').value; if (!(m > 0)) return; edit(S, V).sessions.push({ min: Math.round(m), late: $('#manLate').checked }); break; }
    case 'delS': edit(S, V).sessions.splice(+b.dataset.i, 1); break;
    case 'uStart': try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (x) { /* no audio */ } U.end = Date.now() + 600000; break;
    case 'uTrig': U.trig = b.dataset.t; render(); return;
    case 'uMood': U.mood = +b.dataset.n; render(); return;
    case 'uOut': S.urges.push({ id: uid(), k: t, h: new Date().getHours(), trig: U.trig || 'Other', mood: U.mood, out: b.dataset.o, u: Date.now() }); U = { trig: null, mood: null, end: 0 }; break;
    case 'wPrev': WK = addDays(WK, -7); break;
    case 'wNext': if (WK < monday(t)) WK = addDays(WK, 7); break;
    case 'openWk': WK = b.dataset.k; break;
    case 'ctrl': M.ctrl = +b.dataset.n; M.ctrlWk = WK; render(); return;
    case 'saveR': S.reviews[WK] = { good: $('#q_good').value, hard: $('#q_hard').value, change: $('#q_change').value, ctrl: (M.ctrlWk === WK ? M.ctrl : (S.reviews[WK] || {}).ctrl) ?? null, u: Date.now() }; break;
    case 'tighten': S.settings.baseCap = Math.max(15, S.settings.baseCap - 15); S.settings.u = Date.now(); break;
    case 'saveS': {
      const s = S.settings;
      s.baseCap = +$('#sCap').value; s.slotStart = $('#sStart').value || s.slotStart; s.slotEnd = $('#sEnd').value || s.slotEnd; s.bedtime = $('#sBed').value || s.bedtime;
      s.goals.forEach((g, i) => { const v = $('#g' + i).value.trim(); if (v) g.name = v; });
      s.treat = $('#sTreat').value.trim() || s.treat; s.reasons = $('#sReasons').value.split('\n').map(x => x.trim()).filter(Boolean); s.u = Date.now();
      save(); render(); $('#sMsg').textContent = 'Saved'; return;
    }
    case 'notify': {
      if (b.checked && 'Notification' in window && Notification.permission !== 'granted') { const p = await Notification.requestPermission(); b.checked = p === 'granted'; }
      S.settings.notify = b.checked; S.settings.u = Date.now(); save(); return;
    }
    case 'install': if (installEvt) { installEvt.prompt(); installEvt = null; } break;
    case 'setPin': { const p = $('#newPin').value; if (!/^\d{4,8}$/.test(p)) return; S.settings.pinHash = await sha(p); S.settings.u = Date.now(); break; }
    case 'rmPin': S.settings.pinHash = null; S.settings.u = Date.now(); break;
    case 'exp': try { await navigator.clipboard.writeText(JSON.stringify(S)); $('#expMsg').textContent = 'Copied'; } catch (x) { $('#imp').value = JSON.stringify(S); $('#expMsg').textContent = 'Copy it from the box below'; } return;
    case 'imp': try { const n = JSON.parse($('#imp').value); if (!n.settings || !n.days) throw new Error('bad'); S = merge(migrate(S), migrate(n)); } catch (x) { $('#imp').value = 'That backup could not be read.'; return; } break;
    case 'fresh': S.days = {}; S.urges = []; S.reviews = {}; S.demo = false; S.running = null; V = t; break;
    case 'sbSave': { const u = $('#sbUrl').value.trim(), k = $('#sbKey').value.trim(); if (!/^https:\/\//.test(u) || !k) { syncMsg = 'Enter the project URL and anon key.'; render(); return; } sync.setProject(u, k); syncMsg = ''; render(); return; }
    case 'sbReset': sync.cfg = {}; sync.persist(); render(); return;
    case 'sbCode': try { await sync.sendCode($('#sbEmail').value.trim()); syncMsg = 'Code sent. Check your email.'; } catch (x) { syncMsg = x.message; } render(); return;
    case 'sbVerify': try { await sync.verify($('#sbOtp').value); syncMsg = 'Signed in. Choose a passphrase and sync.'; } catch (x) { syncMsg = x.message; } render(); return;
    case 'sbSync': { const p = $('#sbPass').value; if (p.length < 8) { syncMsg = 'Use a passphrase of at least 8 characters.'; render(); return; } if ($('#sbRemember').checked) sync.rememberPass(p); else { delete sync.cfg.pass; sync.persist(); } syncMsg = 'Syncing…'; render(); await runSync(p, false); return; }
    case 'sbOut': sync.signOut(); syncMsg = 'Signed out.'; render(); return;
    default: return;
  }
  save(); render();
});

/* ---------- Ticking clocks ---------- */
setInterval(() => {
  if (S.running) {
    const el = Math.floor((Date.now() - new Date(S.running.start)) / 1000), R = compute(S), r = R[today()];
    if (r) {
      if (!warned.ten && r.allowed - el / 60 <= 10 && r.allowed - el / 60 > 0) { warned.ten = true; notify('10 minutes left in your evening slot.'); }
      if (!warned.up && el / 60 >= r.allowed) { warned.up = true; beep(); notify('Time is up. Stop now and log it.'); }
    }
    if (TAB === 'today' && V === today() && r) {
      const c = $('#clock'); if (c) c.textContent = pad(Math.floor(el / 60)) + ':' + pad(el % 60);
      const bar = $('#tbar'); if (bar) { bar.style.width = (r.allowed ? Math.min(100, ((el / 60) / r.allowed) * 100) : 100) + '%'; bar.classList.toggle('over', el / 60 > r.allowed); }
      const u = $('#tup'); if (u && el / 60 >= r.allowed && !u.innerHTML) u.innerHTML = '<div class="alert">Time is up. Stop now and log it. That is how control is built.</div>';
    }
  }
  if (U.end) {
    const left = Math.max(0, U.end - Date.now()), s = Math.ceil(left / 1000), c = $('#uclock');
    if (c && TAB === 'urge') c.textContent = left ? pad(Math.floor(s / 60)) + ':' + pad(s % 60) : 'Done';
    if (!left) { U.end = 0; beep(); notify('Ten minutes passed. How is the urge now?'); }
  }
}, 1000);

/* ---------- Boot ---------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (TAB === 'settings') render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (today() !== M.today) { M.today = today(); render(); } if (sync.signedIn && sync.savedPass) runSync(sync.savedPass, true); } });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
const hash = location.hash.slice(1); if (TABS.includes(hash)) TAB = hash;
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.includes(h)) { TAB = h; render(); } });
if (S.settings.pinHash) $('#lock').hidden = false;
M.today = today();
persist(S); render();
if (sync.signedIn && sync.savedPass) runSync(sync.savedPass, true);
export { defaults };
