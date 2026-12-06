// Local demo backend (development only).
//
// When NEXT_PUBLIC_DEMO=1 in `next dev`, the Supabase client sends its REST
// calls here instead of the network. It implements the small part of PostgREST
// the app uses (filters, order, limit, single, one embedded relation, insert,
// upsert, update, delete, two RPCs) over an in-memory database persisted in
// localStorage, seeded with realistic sample data. It exists so the interface
// can be reviewed and every interaction tested end-to-end without a real
// account. It is never active in a production build (see supabase/client.ts).

import defaults from "./schema-defaults.json";
import { buildSeed, DEMO_USER_ID } from "./seed";

type Row = Record<string, unknown>;
type DB = Record<string, Row[]>;

const KEY = "steady-demo-db-v1";
const UNIQUE: Record<string, string[][]> = {
  st_session_outcomes: [["session_id"]],
  st_daily_checkins: [["user_id", "checkin_date"]],
  st_reminders: [["user_id", "reminder_type"]],
  st_user_preferences: [["user_id"]],
  st_profiles: [["id"]],
  st_activities: [["recurrence_rule_id", "occurrence_date"]],
  st_daily_schedule_summaries: [["user_id", "summary_date"]],
  st_weekly_schedule_summaries: [["user_id", "week_start"]],
};
const TIME_COLS = /(^|_)(time|bedtime|wake|start|end)$/;

let db: DB | null = null;

function load(): DB {
  if (db) return db;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) db = JSON.parse(raw) as DB;
  } catch { /* ignore */ }
  if (!db) { db = buildSeed(); save(); }
  return db;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* quota: keep in memory */ }
}
export function resetDemo() {
  db = buildSeed();
  save();
}

function uuid() {
  return crypto.randomUUID();
}

function normalise(table: string, row: Row): Row {
  for (const [k, v] of Object.entries(row)) {
    if (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) && TIME_COLS.test(k)) row[k] = `${v}:00`;
  }
  if (table === "st_sessions" && typeof row.start_time === "string" && typeof row.end_time === "string") {
    const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const a = m(row.start_time), b = m(row.end_time);
    row.duration_minutes = b > a ? b - a : b - a + 1440;
  }
  if (table === "st_activities" && typeof row.start_datetime === "string" && typeof row.end_datetime === "string") {
    row.planned_duration = Math.round((Date.parse(row.end_datetime) - Date.parse(row.start_datetime)) / 60000);
  }
  return row;
}

function withDefaults(table: string, row: Row): Row {
  const now = new Date().toISOString();
  const d = (defaults as Record<string, Row>)[table] ?? {};
  const out: Row = {};
  for (const [k, v] of Object.entries(d)) out[k] = v === "__now__" ? now : v === "__today__" ? now.slice(0, 10) : structuredClone(v);
  Object.assign(out, row);
  if (table !== "st_profiles") out.user_id ??= DEMO_USER_ID;
  out.id ??= table === "st_profiles" ? DEMO_USER_ID : uuid();
  out.created_at ??= now;
  out.updated_at ??= now;
  return normalise(table, out);
}

// ---- Filters ----------------------------------------------------------------

function cmp(a: unknown, b: string): number {
  if (a == null) return NaN;
  if (typeof a === "number") return a - Number(b);
  const s = String(a);
  if (s.includes("T") && b.includes("T") && !Number.isNaN(Date.parse(s)) && !Number.isNaN(Date.parse(b))) return Date.parse(s) - Date.parse(b);
  return s < b ? -1 : s > b ? 1 : 0;
}

function unquote(v: string) {
  return v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v;
}

function test(row: Row, col: string, expr: string): boolean {
  let negate = false;
  if (expr.startsWith("not.")) { negate = true; expr = expr.slice(4); }
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot), val = expr.slice(dot + 1);
  const v = row[col];
  let r: boolean;
  switch (op) {
    case "eq": r = v != null && (typeof v === "boolean" ? String(v) === val : cmp(v, val) === 0); break;
    case "neq": r = v == null || !(typeof v === "boolean" ? String(v) === val : cmp(v, val) === 0); break;
    case "gt": r = cmp(v, val) > 0; break;
    case "gte": r = cmp(v, val) >= 0; break;
    case "lt": r = cmp(v, val) < 0; break;
    case "lte": r = cmp(v, val) <= 0; break;
    case "is": r = val === "null" ? v == null : String(v) === val; break;
    case "in": r = val.replace(/^\(|\)$/g, "").split(",").map(unquote).some((x) => cmp(v, x) === 0 || String(v) === x); break;
    case "cs": { const want = val.replace(/^\{|\}$/g, "").split(",").filter(Boolean); r = Array.isArray(v) && want.every((w) => (v as unknown[]).map(String).includes(w)); break; }
    default: r = true;
  }
  return negate ? !r : r;
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

function applyQuery(rows: Row[], params: URLSearchParams): Row[] {
  let out = rows.filter((row) => [...params.entries()].every(([k, v]) => RESERVED.has(k) || test(row, k, v)));
  const order = params.get("order");
  if (order) {
    const keys = order.split(",").map((o) => { const [col, dir, nulls] = o.split("."); return { col, desc: dir === "desc", nullsFirst: nulls === "nullsfirst" }; });
    out = [...out].sort((a, b) => {
      for (const k of keys) {
        const x = a[k.col], y = b[k.col];
        if (x == null && y == null) continue;
        if (x == null) return k.nullsFirst ? -1 : 1;
        if (y == null) return k.nullsFirst ? 1 : -1;
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0;
        if (c) return k.desc ? -c : c;
      }
      return 0;
    });
  }
  const offset = Number(params.get("offset") ?? 0);
  const limit = params.get("limit");
  if (offset) out = out.slice(offset);
  if (limit) out = out.slice(0, Number(limit));
  return out;
}

function embed(table: string, rows: Row[], select: string | null): Row[] {
  if (!select) return rows;
  const m = [...select.matchAll(/(\w+):(\w+)\(\*\)/g)];
  if (!m.length) return rows;
  const d = load();
  return rows.map((r) => {
    const o = { ...r };
    for (const [, alias, rel] of m) {
      if (table === "st_sessions" && rel === "st_session_outcomes") o[alias] = (d[rel] ?? []).find((x) => x.session_id === r.id) ?? null;
    }
    return o;
  });
}

// ---- Responses ----------------------------------------------------------------

function json(body: unknown, status = 200) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
function error(status: number, code: string, message: string) {
  return json({ code, message, details: null, hint: null }, status);
}

function conflictOn(table: string, row: Row, cols: string[] | null): Row | null {
  const sets = cols ? [cols] : UNIQUE[table] ?? [];
  for (const set of sets) {
    if (set.some((c) => row[c] == null)) continue;
    const hit = load()[table]?.find((x) => x.id !== row.id && set.every((c) => String(x[c]) === String(row[c])));
    if (hit) return hit;
  }
  if (row.id != null) return load()[table]?.find((x) => x.id === row.id) ?? null;
  return null;
}

function respond(rows: Row[], headers: Headers, status: number, table: string, select: string | null, prefer: string) {
  const wantsObject = (headers.get("accept") ?? "").includes("vnd.pgrst.object");
  if (!prefer.includes("return=representation") && status !== 200) return new Response(null, { status: 201 });
  const out = embed(table, rows, select);
  if (wantsObject) {
    if (out.length !== 1) return error(406, "PGRST116", `JSON object requested, multiple (or no) rows returned (${out.length})`);
    return json(out[0], status);
  }
  return json(out, status);
}

export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const d = load();

  if (path.startsWith("/rest/v1/rpc/")) {
    const fn = path.split("/").pop();
    if (fn === "st_delete_all_my_data") { for (const k of Object.keys(d)) d[k] = []; save(); }
    return new Response(null, { status: 204 });
  }
  if (!path.startsWith("/rest/v1/")) return error(404, "DEMO404", `Demo backend does not handle ${path}`);

  const table = path.slice("/rest/v1/".length);
  d[table] ??= [];
  const params = url.searchParams;
  const select = params.get("select");
  const prefer = req.headers.get("prefer") ?? "";
  await new Promise((r) => setTimeout(r, 60)); // make loading states visible, as on a real network

  if (method === "GET" || method === "HEAD") {
    return respond(applyQuery(d[table], params), req.headers, 200, table, select, "return=representation");
  }

  if (method === "POST") {
    const body = await req.json();
    const list: Row[] = Array.isArray(body) ? body : [body];
    const upsert = prefer.includes("resolution=");
    const ignore = prefer.includes("resolution=ignore-duplicates");
    const onConflict = params.get("on_conflict")?.split(",") ?? null;
    const out: Row[] = [];
    for (const raw of list) {
      const existing = conflictOn(table, raw.id ? raw : { ...raw, id: undefined }, upsert ? onConflict : null);
      if (existing) {
        if (!upsert) return error(409, "23505", `duplicate key value violates unique constraint on ${table}`);
        if (ignore) continue;
        Object.assign(existing, normalise(table, { ...raw, id: existing.id, updated_at: new Date().toISOString() }));
        out.push(existing);
      } else {
        const row = withDefaults(table, { ...raw });
        d[table].push(row);
        out.push(row);
      }
    }
    save();
    return respond(out, req.headers, 201, table, select, prefer);
  }

  if (method === "PATCH") {
    const body = (await req.json()) as Row;
    const hits = applyQuery(d[table], params);
    for (const r of hits) Object.assign(r, normalise(table, { ...r, ...body, updated_at: new Date().toISOString() }));
    save();
    return respond(hits, req.headers, 200, table, select, prefer || "return=minimal");
  }

  if (method === "DELETE") {
    const hits = new Set(applyQuery(d[table], params));
    d[table] = d[table].filter((r) => !hits.has(r));
    if (table === "st_sessions") {
      const ids = new Set([...hits].map((r) => r.id));
      d.st_session_outcomes = (d.st_session_outcomes ?? []).filter((o) => !ids.has(o.session_id));
      for (const a of d.st_activities ?? []) if (ids.has(a.related_session_id)) a.related_session_id = null;
    }
    if (table === "st_recurring_rules") {
      const ids = new Set([...hits].map((r) => r.id));
      d.st_activities = (d.st_activities ?? []).filter((a) => !ids.has(a.recurrence_rule_id));
    }
    save();
    return respond([...hits], req.headers, 200, table, select, prefer || "return=minimal");
  }

  return error(405, "DEMO405", `Method ${method} not supported`);
}
