/* Concord notification helper (a Cloudflare Worker).

   Concord itself is just a web page, so nothing is awake to tell your iPad
   "you got a DM" once Concord is closed. This helper is that always-awake part:

   - Each device that turns on notifications sends its "push address" here (/sub).
   - When someone sends a DM or @mentions people, their Concord asks this helper
     to notify those people (/notify). The helper then sends a real push
     notification through Apple, Google or Mozilla, like Discord does.

   Every request is signed with the sender's Concord key, so nobody can sign up
   someone else's device or send notifications pretending to be someone else.
   DMs stay private: Concord only sends "sent you a message", never the DM text.

   The helper makes its own push keys (VAPID) the first time it runs and keeps
   them in its storage, so there's nothing secret to copy or paste. */

import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';

const MAX_DEVICES = 5;        // push addresses kept per person
const MAX_TO = 25;            // people one notification can go to
const PER_MIN = 20;           // notifications one person can send per minute
const PER_DAY = 600;          // ...and per day
const MAX_AGE = 300;          // signed requests older than 5 minutes are refused
const SUBJECT = 'https://n38345159-dev.github.io/CONCORD/';
// Only real push services, so the helper can't be used to call random websites.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

const enc = new TextEncoder();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...cors } });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return new Response('✅ Concord notification helper is running. Copy this page\'s link into Concord → Settings → 👑 Owner settings.', { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...cors } });
    if (!['/vapid', '/sub', '/unsub', '/notify'].includes(url.pathname)) return json({ error: 'not found' }, 404);
    const stub = env.PUSH.get(env.PUSH.idFromName('main'));
    return stub.fetch(req);
  }
};

/* All the helper's data lives in one Durable Object, so rate limits are exact. */
export class PushStore {
  constructor(state) { this.storage = state.storage; this.rate = new Map(); this.seen = new Map(); }

  async fetch(req) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/vapid') return json({ key: (await this.vapid()).pub });
      if (req.method !== 'POST') return json({ error: 'use POST' }, 405);
      const body = await req.json().catch(() => null);
      const ev = body && body.ev;
      const kind = { '/sub': 'concord-push-sub', '/unsub': 'concord-push-unsub', '/notify': 'concord-push-notify' }[url.pathname];
      const bad = checkEvent(ev, kind);
      if (bad) return json({ error: bad }, 401);
      if (this.seen.has(ev.id)) return json({ error: 'already used' }, 409);
      this.seen.set(ev.id, ev.created_at); if (this.seen.size > 5000) for (const [k, t] of this.seen) if (t < now() - MAX_AGE) this.seen.delete(k);
      const c = JSON.parse(ev.content);
      if (url.pathname === '/sub') return this.sub(ev.pubkey, c.sub);
      if (url.pathname === '/unsub') return this.unsub(ev.pubkey, c.endpoint);
      return this.notify(ev.pubkey, c);
    } catch (e) {
      return json({ error: 'helper error: ' + (e && e.message || e) }, 500);
    }
  }

  async sub(pk, s) {
    if (!validSub(s)) return json({ error: 'that isn’t a push address' }, 400);
    const list = ((await this.storage.get('s:' + pk)) || []).filter(x => x.endpoint !== s.endpoint);
    list.unshift({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, at: Date.now() });
    await this.storage.put('s:' + pk, list.slice(0, MAX_DEVICES));
    return json({ ok: true, devices: Math.min(list.length, MAX_DEVICES) });
  }

  async unsub(pk, endpoint) {
    const list = (await this.storage.get('s:' + pk)) || [];
    const left = list.filter(x => x.endpoint !== endpoint);
    if (left.length) await this.storage.put('s:' + pk, left); else await this.storage.delete('s:' + pk);
    return json({ ok: true });
  }

  async notify(from, c) {
    const to = [...new Set((Array.isArray(c.to) ? c.to : []).filter(x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x) && x !== from))].slice(0, MAX_TO);
    if (!to.length) return json({ ok: true, sent: 0 });
    if (!this.allow(from, to.length)) return json({ error: 'slow down: too many notifications' }, 429);
    const msg = JSON.stringify({ t: clean(c.t, 80) || 'Concord', b: clean(c.b, 160), g: clean(c.g, 140), tag: clean(c.tag, 60) || undefined, f: from });
    const keys = await this.vapid();
    let sent = 0;
    await Promise.all(to.map(async pk => {
      const list = (await this.storage.get('s:' + pk)) || [];
      if (!list.length) return;
      const dead = [];
      await Promise.all(list.map(async s => {
        try {
          const r = await sendPush(s, msg, keys);
          if (r.status === 404 || r.status === 410) dead.push(s.endpoint); else if (r.ok) sent++;
        } catch (e) { /* that device is unreachable right now */ }
      }));
      if (dead.length) { const left = list.filter(x => !dead.includes(x.endpoint)); if (left.length) await this.storage.put('s:' + pk, left); else await this.storage.delete('s:' + pk); }
    }));
    return json({ ok: true, sent });
  }

  allow(pk, n) {
    const t = Date.now(), r = this.rate.get(pk) || { m: t, mc: 0, d: t, dc: 0 };
    if (t - r.m > 60000) { r.m = t; r.mc = 0; }
    if (t - r.d > 86400000) { r.d = t; r.dc = 0; }
    if (r.mc + 1 > PER_MIN || r.dc + n > PER_DAY) { this.rate.set(pk, r); return false; }
    r.mc += 1; r.dc += n; this.rate.set(pk, r); return true;
  }

  /* The helper's own VAPID key pair, made once and then kept. */
  async vapid() {
    if (this._v) return this._v;
    let v = await this.storage.get('vapid');
    if (!v) {
      const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
      const pub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
      v = { jwk, pub };
      await this.storage.put('vapid', v);
    }
    const key = await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    this._v = { pub: v.pub, key };
    return this._v;
  }
}

/* ---------- checking Concord's signed requests (Nostr events) ---------- */
export function checkEvent(ev, kind) {
  if (!ev || typeof ev !== 'object') return 'missing request';
  if (typeof ev.pubkey !== 'string' || !/^[0-9a-f]{64}$/.test(ev.pubkey)) return 'bad key';
  if (typeof ev.id !== 'string' || typeof ev.sig !== 'string' || typeof ev.content !== 'string' || !Array.isArray(ev.tags)) return 'bad request';
  if (ev.content.length > 4000) return 'too big';
  if (!ev.tags.some(t => Array.isArray(t) && t[0] === 't' && t[1] === kind)) return 'wrong request type';
  if (Math.abs(now() - ev.created_at) > MAX_AGE) return 'request too old. Check your device’s clock';
  const id = bytesToHex(sha256(enc.encode(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]))));
  if (id !== ev.id) return 'bad request id';
  try { if (!schnorr.verify(ev.sig, ev.id, ev.pubkey)) return 'bad signature'; } catch (e) { return 'bad signature'; }
  try { JSON.parse(ev.content); } catch (e) { return 'bad request'; }
  return '';
}

function validSub(s) {
  if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 1000 || !s.keys) return false;
  let u; try { u = new URL(s.endpoint); } catch (e) { return false; }
  if (u.protocol !== 'https:' || !PUSH_HOSTS.some(r => r.test(u.hostname))) return false;
  try { return unb64u(s.keys.p256dh).length === 65 && unb64u(s.keys.auth).length === 16; } catch (e) { return false; }
}

/* ---------- sending one Web Push message (RFC 8291 encryption + VAPID) ---------- */
export async function sendPush(s, text, keys) {
  const body = await encryptPayload(enc.encode(text), unb64u(s.keys.p256dh), unb64u(s.keys.auth));
  const aud = new URL(s.endpoint).origin;
  const jwt = await vapidJwt(aud, keys.key);
  return fetch(s.endpoint, {
    method: 'POST',
    headers: { 'Authorization': `vapid t=${jwt}, k=${keys.pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'TTL': '86400', 'Urgency': 'high' },
    body
  });
}

export async function vapidJwt(aud, key) {
  const h = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const p = b64u(enc.encode(JSON.stringify({ aud, exp: now() + 12 * 3600, sub: SUBJECT })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(h + '.' + p)));
  return h + '.' + p + '.' + b64u(sig);
}

export async function encryptPayload(plain, uaPub, auth) {
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(auth, shared);
  const ikm = (await hmac(prkKey, cat(enc.encode('WebPush: info\0'), uaPub, asPub, [1]))).slice(0, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), [1]))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), [1]))).slice(0, 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, cat(plain, [2])));
  const head = new Uint8Array(21); head.set(salt, 0); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
  return cat(head, asPub, ct);
}

async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
function cat(...parts) { const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; }
export function b64u(b) { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export function unb64u(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
function clean(s, n) { return typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : ''; }
function now() { return Math.floor(Date.now() / 1000); }
