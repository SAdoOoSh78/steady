// Optional phone <-> laptop sync through your own Supabase project.
// Everything is encrypted on the device with your passphrase (AES-GCM, PBKDF2)
// before upload, so the server only ever stores an unreadable blob.
import { merge } from './store.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const CFG = 'steady.sync';

async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encrypt(obj, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await deriveKey(pass, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj)));
  return { v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

export async function decrypt(blob, pass) {
  const k = await deriveKey(pass, unb64(blob.salt));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, k, unb64(blob.ct));
  return JSON.parse(dec.decode(pt));
}

export class Sync {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    try { this.cfg = JSON.parse(storage.getItem(CFG)) || {}; } catch (e) { this.cfg = {}; }
  }
  persist() { try { this.storage.setItem(CFG, JSON.stringify(this.cfg)); } catch (e) { /* storage unavailable */ } }
  get configured() { return !!(this.cfg.url && this.cfg.anon); }
  get signedIn() { return !!(this.cfg.session && this.cfg.session.access_token); }
  get email() { return this.cfg.email || ''; }
  get lastSync() { return this.cfg.last || 0; }

  setProject(url, anon) { this.cfg.url = url.replace(/\/+$/, ''); this.cfg.anon = anon.trim(); this.persist(); }
  signOut() { delete this.cfg.session; delete this.cfg.pass; this.persist(); }
  rememberPass(pass) { this.cfg.pass = pass; this.persist(); }
  get savedPass() { return this.cfg.pass || ''; }

  async req(path, opts = {}) {
    const headers = { apikey: this.cfg.anon, 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (this.cfg.session && !opts.noAuth) headers.Authorization = 'Bearer ' + this.cfg.session.access_token;
    const r = await fetch(this.cfg.url + path, { ...opts, headers });
    const txt = await r.text();
    const body = txt ? JSON.parse(txt) : null;
    if (!r.ok) throw new Error((body && (body.msg || body.message || body.error_description)) || 'Request failed (' + r.status + ')');
    return body;
  }

  async sendCode(email) {
    this.cfg.email = email; this.persist();
    await this.req('/auth/v1/otp', { method: 'POST', noAuth: true, body: JSON.stringify({ email, create_user: true }) });
  }

  async verify(code) {
    const s = await this.req('/auth/v1/verify', { method: 'POST', noAuth: true, body: JSON.stringify({ type: 'email', email: this.cfg.email, token: code.trim() }) });
    this.cfg.session = { access_token: s.access_token, refresh_token: s.refresh_token, expires: Date.now() + s.expires_in * 1000, user: s.user.id };
    this.persist();
  }

  async refresh() {
    if (!this.cfg.session || Date.now() < this.cfg.session.expires - 60000) return;
    const s = await this.req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', noAuth: true, body: JSON.stringify({ refresh_token: this.cfg.session.refresh_token }) });
    this.cfg.session = { ...this.cfg.session, access_token: s.access_token, refresh_token: s.refresh_token, expires: Date.now() + s.expires_in * 1000 };
    this.persist();
  }

  /** Pull, merge with local, push back. Returns the merged state. */
  async syncNow(local, pass) {
    await this.refresh();
    const uidv = this.cfg.session.user;
    const rows = await this.req('/rest/v1/steady_vault?select=blob,updated_at&user_id=eq.' + uidv);
    let merged = local;
    if (rows && rows[0]) {
      let remote;
      try { remote = await decrypt(rows[0].blob, pass); } catch (e) { throw new Error('Wrong passphrase for the synced data.'); }
      merged = merge(local, remote);
    }
    const blob = await encrypt({ ...merged, settings: { ...merged.settings, pinHash: merged.settings.pinHash } }, pass);
    await this.req('/rest/v1/steady_vault?on_conflict=user_id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: uidv, blob, updated_at: new Date().toISOString() }),
    });
    this.cfg.last = Date.now(); this.persist();
    return merged;
  }
}
