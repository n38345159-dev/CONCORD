/* Concord web backend.
   On claude.ai the artifact runtime provides `claude.use('db' | 'room' | 'user')`.
   On a plain website (GitHub Pages) this file provides the same API on top of
   Nostr: a free, public network of relays that needs no account or server.
   - db:   documents are signed Nostr events (kind 30078), kept by the relays and
           cached in this browser.
   - room: live presence (who's online, typing, Bloxro positions) uses ephemeral
           events (kind 21078) that relays pass on but don't store.
   - user: your account is a secret key kept in this browser (back it up from
           Settings → My account).
   Anything sent to relays is public, except DMs, which are end-to-end encrypted. */
(function(){
  if (typeof window.claude !== 'undefined' || typeof NostrTools === 'undefined') return;
  const N = NostrTools;

  /* ---------- config ---------- */
  const NS = 'concord-gh-n3w8q5';            // unique name for this Concord server
  const DEPLOY_TS = 1797638400;              // ownership claims older than this are ignored
  const KIND = 30078, EPH = 21078;
  const qs = new URLSearchParams(location.search);
  const RELAYS = qs.get('relays') ? qs.get('relays').split(',') : [
    'wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net',
    'wss://offchain.pub', 'wss://relay.nostr.net'
  ];
  const LSK = 'concord:nostr:';
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  const unhex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
  const now = () => Math.floor(Date.now() / 1000);

  /* ---------- identity ---------- */
  let skHex = localStorage.getItem(LSK + 'sk');
  if (!/^[0-9a-f]{64}$/.test(skHex || '')) { skHex = hex(N.generateSecretKey()); localStorage.setItem(LSK + 'sk', skHex); }
  const SK = unhex(skHex), PK = N.getPublicKey(SK);
  const sign = t => N.finalizeEvent(t, SK);

  /* ---------- relay pool ---------- */
  const subs = new Map(); let subN = 0;
  const conns = RELAYS.map(url => ({ url, ws: null, open: false, wait: 1000, q: [] }));
  function connect(c){
    let ws; try { ws = new WebSocket(c.url); } catch (e) { return retry(c); }
    c.ws = ws;
    ws.onopen = () => { c.open = true; c.wait = 1000; for (const [id, s] of subs) ws.send(JSON.stringify(['REQ', id, ...s.filters])); c.q.splice(0).forEach(m => ws.send(m)); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      const s = subs.get(m[1]); if (!s) return;
      if (m[0] === 'EVENT' && m[2]) s.onevent(m[2]);
      else if (m[0] === 'EOSE') s.eose(c.url);
    };
    ws.onclose = () => { c.open = false; c.ws = null; retry(c); };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  }
  function retry(c){ setTimeout(() => connect(c), c.wait); c.wait = Math.min(c.wait * 2, 30000); }
  function send(msg){ const s = JSON.stringify(msg); for (const c of conns) { if (c.open) { try { c.ws.send(s); } catch (_) {} } else if (c.q.length < 200) c.q.push(s); } }
  function subscribe(filters, onevent, oneose){
    const id = 'c' + (++subN); const seen = new Set(); let done = false;
    const finish = () => { if (!done) { done = true; oneose && oneose(); } };
    const timer = setTimeout(finish, 5000);
    subs.set(id, { filters, eose: () => { clearTimeout(timer); finish(); }, onevent: ev => {
      if (seen.has(ev.id)) return; seen.add(ev.id); if (seen.size > 5000) seen.clear();
      if (!N.verifyEvent(ev)) return; onevent(ev);
    } });
    for (const c of conns) if (c.open) c.ws.send(JSON.stringify(['REQ', id, ...filters]));
    return () => { subs.delete(id); send(['CLOSE', id]); };
  }
  const connected = () => conns.some(c => c.open);
  conns.forEach(connect);

  /* ---------- document store ---------- */
  const raw = new Map();        // path -> Map(author -> {ev, body})
  const lastCreated = {};       // d-tag -> last created_at we used (keeps edits in order)
  let ownerPk = null, claims = [];
  const listeners = new Set();
  const pathOf = ev => { const d = (ev.tags.find(t => t[0] === 'd') || [])[1] || ''; return d.startsWith(NS + ':') ? d.slice(NS.length + 1) : null; };
  const tagVal = (ev, k) => (ev.tags.find(t => t[0] === k) || [])[1];

  function readBody(ev, path){
    try {
      if (path.startsWith('dms/')) {
        const peer = ev.pubkey === PK ? tagVal(ev, 'p') : ev.pubkey;
        if (ev.pubkey !== PK && tagVal(ev, 'p') !== PK) return null;
        if (!/^[0-9a-f]{64}$/.test(peer || '')) return null;
        return JSON.parse(N.nip44.decrypt(ev.content, N.nip44.getConversationKey(SK, peer)));
      }
      return JSON.parse(ev.content);
    } catch (e) { return null; }
  }
  function ingest(ev, fromCache){
    if (ev.kind !== KIND) return;
    const path = pathOf(ev); if (!path) return;
    if (path === 'owner/claim') {
      if (ev.created_at < DEPLOY_TS || claims.some(c => c.id === ev.id)) return;
      claims.push(ev); claims.sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : 1));
      if (ownerPk !== claims[0].pubkey) { ownerPk = claims[0].pubkey; notifyAll(); }
      if (!fromCache) persist(ev);
      return;
    }
    if (path.startsWith('img/')) return ingestImg(ev, path);
    const body = readBody(ev, path); if (!body || typeof body !== 'object') return;
    let m = raw.get(path); if (!m) raw.set(path, m = new Map());
    const old = m.get(ev.pubkey);
    if (old && (old.ev.created_at > ev.created_at || (old.ev.created_at === ev.created_at && (old.body.t || 0) >= (body.t || 0)))) return;
    m.set(ev.pubkey, { ev, body });
    if (ev.pubkey === PK) { const d = tagVal(ev, 'd'); lastCreated[d] = Math.max(lastCreated[d] || 0, ev.created_at); }
    if (!fromCache) persist(ev);
    if (path === 'server/main') notifyAll(); else notify(path);
  }
  // who may write a document at this path
  function allowed(path, author, body, m){
    const seg = path.split('/');
    if (seg[0] === 'profiles' || seg[0] === 'social' || seg[0] === 'dms' || seg[0] === 'mod' || seg[0] === 'approve' || seg[0] === 'emoji') return author === seg[1];
    if (seg[0] === 'server') return author === ownerPk;
    if (seg[0].startsWith('c-')) {
      if (body.del && (author === ownerPk || canDelete(author))) return true;
      if (!body.v || body.v.a !== author) return false;
      let first = null; for (const [a, x] of m) if (x.body.v && x.body.v.a === a && (!first || x.ev.created_at < first.ev.created_at)) first = x;
      return !first || first.ev.pubkey === author;
    }
    return false;
  }
  function canDelete(pk){
    const srv = resolve('server/main'); if (!srv) return false;
    const ids = (srv.members && srv.members[pk]) || [];
    return (srv.roles || []).some(r => ids.includes(r.id) && r.perms && r.perms.del);
  }
  function resolve(path){
    const m = raw.get(path); if (!m) return null;
    let best = null;
    for (const [a, x] of m) if (allowed(path, a, x.body, m) && (!best || x.ev.created_at > best.ev.created_at || (x.ev.created_at === best.ev.created_at && (x.body.t || 0) > (best.body.t || 0)))) best = x;
    return best && !best.body.del ? best.body.v : null;
  }

  /* cache events in this browser so the app opens instantly and keeps working offline */
  let cacheEvs = []; try { cacheEvs = JSON.parse(localStorage.getItem(LSK + NS) || '[]'); } catch (e) {}
  let saveT = 0;
  function persist(ev){ cacheEvs.push(ev); clearTimeout(saveT); saveT = setTimeout(saveCache, 800); }
  function saveCache(){
    const keep = new Map();
    for (const ev of cacheEvs) { const k = ev.pubkey + tagVal(ev, 'd'); const o = keep.get(k); if (!o || o.created_at <= ev.created_at) keep.set(k, ev); }
    cacheEvs = [...keep.values()].sort((a, b) => a.created_at - b.created_at).slice(-3000);
    for (let n = cacheEvs.length; n > 0; n = Math.floor(n * 0.7)) { try { localStorage.setItem(LSK + NS, JSON.stringify(cacheEvs.slice(-n))); break; } catch (e) {} }
  }

  /* ---------- listeners & snapshots ---------- */
  let pending = new Set(), flushT = 0;
  function notify(path){ pending.add(path); if (!flushT) flushT = setTimeout(flush, 40); }
  function notifyAll(){ pending.add('*'); if (!flushT) flushT = setTimeout(flush, 40); }
  function flush(){ flushT = 0; const p = pending; pending = new Set(); for (const l of listeners) if (p.has('*') || [...p].some(l.match)) l.fire(); }

  const mkDoc = (id, v) => ({ id, exists: true, data: () => JSON.parse(JSON.stringify(v)) });

  function docRef(path){
    const seg = path.split('/'), coll = seg.slice(0, -1).join('/');
    const d = NS + ':' + path;
    async function write(body){
      body.t = Date.now();
      const created_at = Math.max(now(), (lastCreated[d] || 0) + 1); lastCreated[d] = created_at;
      const tags = [['d', d], ['t', NS + ':' + coll]];
      let content = JSON.stringify(body);
      if (path.startsWith('dms/')) {
        const peer = body.v ? body.v.to : (resolve(path) || {}).to;
        if (!peer) throw new Error('Unknown DM recipient');
        tags.push(['p', peer]);
        content = N.nip44.encrypt(content, N.nip44.getConversationKey(SK, peer));
      }
      const ev = sign({ kind: KIND, created_at, tags, content });
      ingest(ev, false); send(['EVENT', ev]);
    }
    return {
      id: seg[seg.length - 1],
      set: v => write({ v: JSON.parse(JSON.stringify(v)) }),
      update: v => { const cur = resolve(path); if (!cur) return Promise.reject(new Error('Not found')); return write({ v: { ...cur, ...JSON.parse(JSON.stringify(v)) } }); },
      delete: () => { const cur = resolve(path) || {}; return write({ del: 1, v: path.startsWith('c-') ? { a: PK } : { to: cur.to } }); },
      onSnapshot(cb){
        let fresh = false;
        const fire = () => { const v = resolve(path); try { cb({ exists: !!v, id: seg[seg.length - 1], data: () => v ? JSON.parse(JSON.stringify(v)) : undefined, metadata: { fromCache: !fresh } }); } catch (e) { console.error(e); } };
        const l = { match: p => p === path, fire }; listeners.add(l);
        const unsub = subscribe([{ kinds: [KIND], '#d': [d] }], ev => ingest(ev, false), () => { fresh = connected(); fire(); });
        if (raw.has(path)) setTimeout(fire, 0);
        return () => { listeners.delete(l); unsub(); };
      }
    };
  }

  function query(coll, opts){
    const q = { where: (f, op, val) => query(coll, { ...opts, where: [...(opts.where || []), [f, val]] }),
      orderBy: (f, dir) => query(coll, { ...opts, order: [f, dir] }),
      limit: n => query(coll, { ...opts, limit: n }),
      doc: id => docRef(coll + '/' + id),
      onSnapshot(cb){
        let fresh = false;
        const prefix = coll + '/';
        const fire = () => {
          let docs = [];
          for (const path of raw.keys()) if (path.startsWith(prefix) && !path.slice(prefix.length).includes('/')) { const v = resolve(path); if (v) docs.push(mkDoc(path.slice(prefix.length), v)); }
          for (const [f, val] of opts.where || []) docs = docs.filter(x => x.data()[f] === val);
          if (opts.order) { const [f, dir] = opts.order, s = dir === 'desc' ? -1 : 1; docs.sort((a, b) => ((a.data()[f] || 0) - (b.data()[f] || 0)) * s); }
          if (opts.limit) docs = docs.slice(0, opts.limit);
          try { cb({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: !fresh } }); } catch (e) { console.error(e); }
        };
        const l = { match: p => p === '*' || (p.startsWith(prefix) && !p.slice(prefix.length).includes('/')), fire }; listeners.add(l);
        const filter = { kinds: [KIND], '#t': [NS + ':' + coll], limit: Math.min(500, (opts.limit || 200) * 2) };
        const seg = coll.split('/'); if (seg[0] === 'dms') filter.authors = [seg[1]];
        // DMs sent TO me all arrive on one shared inbox subscription (so anyone can reach me without one sub per person)
        const inbox = seg[0] === 'dms' && seg[1] !== PK && (opts.where || []).some(w => w[0] === 'to');
        const unsub = inbox ? (inboxReady.then(() => { fresh = connected(); fire(); }), () => {}) : subscribe([filter], ev => ingest(ev, false), () => { fresh = connected(); fire(); });
        setTimeout(fire, 0);
        return () => { listeners.delete(l); unsub(); };
      } };
    return q;
  }
  cacheEvs.forEach(ev => ingest(ev, true));
  const inboxReady = new Promise(res => subscribe([{ kinds: [KIND], '#p': [PK], limit: 500 }], ev => ingest(ev, false), res));
  const db = { doc: docRef, collection: c => query(c, {}) };

  /* ---------- ownership: first claim on this server wins ---------- */
  let ownerReady = null;
  function whenOwnerKnown(){
    if (!ownerReady) ownerReady = new Promise(res => {
      subscribe([{ kinds: [KIND], '#d': [NS + ':owner/claim'] }], ev => ingest(ev, false), () => {
        if (ownerPk) return res(ownerPk === PK);
        if (!connected()) return res(false);            // can't check right now; don't claim blindly
        docRef('owner/claim').set({ owner: PK });        // nobody owns this server yet: it's yours
        res(true);
      });
    });
    return ownerReady;
  }

  /* ---------- voice call signals: tiny encrypted messages that only the receiver can read ---------- */
  const SIG = 21079, sigCbs = new Set();
  subscribe([{ kinds: [SIG], '#p': [PK], since: now() - 20 }], ev => {
    if (ev.pubkey === PK) return;
    let m; try { m = JSON.parse(N.nip44.decrypt(ev.content, N.nip44.getConversationKey(SK, ev.pubkey))); } catch (e) { return; }
    if (!m || m.ns !== NS) return;
    sigCbs.forEach(cb => { try { cb(ev.pubkey, m); } catch (e) { console.error(e); } });
  });
  const signal = {
    send(to, data){
      if (!/^[0-9a-f]{64}$/.test(to || '')) return;
      const content = N.nip44.encrypt(JSON.stringify({ ...data, ns: NS }), N.nip44.getConversationKey(SK, to));
      send(['EVENT', sign({ kind: SIG, created_at: now(), tags: [['p', to], ['t', NS + ':sig']], content })]);
    },
    on(cb){ sigCbs.add(cb); return () => sigCbs.delete(cb); }
  };

  /* ---------- room (live presence) ---------- */
  const peers = new Map(); let peerCb = null, mine = null, lastSent = 0, sendT = 0;
  const emitPeers = () => { if (!peerCb) return; const list = [...peers.values()].map(p => ({ state: p.state, you: false })); if (mine) list.push({ state: mine, you: true }); try { peerCb(list); } catch (e) { console.error(e); } };
  function sendPresence(){ lastSent = Date.now(); if (!mine) return; send(['EVENT', sign({ kind: EPH, created_at: now(), tags: [['t', NS + ':room']], content: JSON.stringify(mine) })]); }
  subscribe([{ kinds: [EPH], '#t': [NS + ':room'], since: now() - 10 }], ev => {
    if (ev.pubkey === PK) return;
    let s; try { s = JSON.parse(ev.content); } catch (e) { return; }
    if (s && s._bye) { peers.delete(ev.pubkey); emitPeers(); return; }
    if (!s || s.id !== ev.pubkey) return;
    const old = peers.get(ev.pubkey); if (old && old.at > ev.created_at + 2) return;
    peers.set(ev.pubkey, { state: s, at: ev.created_at, seen: Date.now() }); emitPeers();
    if (!old) setTimeout(sendPresence, 200 + Math.random() * 600);   // say hi back so newcomers see us right away
  });
  setInterval(() => { let ch = false; for (const [k, p] of peers) if (Date.now() - p.seen > 45000) { peers.delete(k); ch = true; } if (ch) emitPeers(); if (Date.now() - lastSent > 15000) sendPresence(); }, 5000);
  addEventListener('pagehide', () => send(['EVENT', sign({ kind: EPH, created_at: now(), tags: [['t', NS + ':room']], content: '{"_bye":1}' })]));
  const room = {
    presence(obj){ mine = obj; emitPeers(); const wait = 250 - (Date.now() - lastSent); clearTimeout(sendT); if (wait <= 0) sendPresence(); else sendT = setTimeout(sendPresence, wait); },
    onPeers(cb){ peerCb = cb; emitPeers(); }
  };

  const user = { id: async () => PK, isOwner: whenOwnerKnown };

  /* ---------- pictures ----------
     Small pictures are stored inline (data: URL). Bigger ones (banners, GIFs)
     are split into chunks, each its own event at img/<pubkey>/<id>_<i>.     */
  const SAFE_MIME = /^(image\/(jpeg|png|gif|webp)|video\/(mp4|webm|quicktime|ogg)|audio\/(mpeg|mp3|mp4|x-m4a|m4a|aac|ogg|wav|x-wav|wave|webm|flac|x-flac))$/;
  const CHUNK = 48000, imgParts = new Map(), imgUrls = new Map(), imgLoading = new Set();
  const b64 = async blob => { const buf = new Uint8Array(await blob.arrayBuffer()); let s2 = ''; for (let i = 0; i < buf.length; i += 0x8000) s2 += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s2); };
  function parseRef(ref){ const m = /^nimg_([0-9a-f]{64})_([a-z0-9]+)_(\d+)$/.exec(ref || ''); return m && { pk: m[1], id: m[2], n: +m[3] }; }
  function ingestImg(ev, path){
    const seg = path.split('/'); if (seg.length !== 3 || seg[1] !== ev.pubkey) return;
    const m = /^([a-z0-9]+)_(\d+)$/.exec(seg[2]); if (!m) return;
    let body; try { body = JSON.parse(ev.content); } catch (e) { return; }
    if (!body || !body.v || typeof body.v.d !== 'string') return;
    addPart(ev.pubkey, m[1], +m[2], body.v);
  }
  function addPart(pk, id, i, v){
    const key = pk + '_' + id; let parts = imgParts.get(key); if (!parts) imgParts.set(key, parts = {});
    parts[i] = v; const n = v.n;
    if (imgUrls.has(key) || !n) return;
    for (let k = 0; k < n; k++) if (!parts[k]) return;
    let all = ''; for (let k = 0; k < n; k++) all += parts[k].d;
    try { const bin = atob(all), u8 = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
      imgUrls.set(key, URL.createObjectURL(new Blob([u8], { type: SAFE_MIME.test(v.mime || '') ? v.mime : 'image/jpeg' }))); dispatchEvent(new Event('concord-img')); } catch (e) {}
  }
  function imgUrl(ref){
    const r = parseRef(ref); if (!r) return ''; const key = r.pk + '_' + r.id;
    if (imgUrls.has(key)) return imgUrls.get(key);
    if (!imgLoading.has(key) && r.n > 0 && r.n <= 300) { imgLoading.add(key);
      const ds = []; for (let k = 0; k < r.n; k++) ds.push(NS + ':img/' + r.pk + '/' + r.id + '_' + k);
      subscribe([{ kinds: [KIND], authors: [r.pk], '#d': ds }], ev => ingest(ev, false)); }
    return '';
  }
  async function shrink(blob, w, h, maxLen){
    const bmp = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); const sc = Math.max(w / bmp.width, h / bmp.height), sw = w / sc, sh = h / sc;
    g.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, w, h);
    let q = 0.82, url = c.toDataURL('image/jpeg', q);
    while (url.length > maxLen && q > 0.3) { q -= 0.12; url = c.toDataURL('image/jpeg', q); }
    return url;
  }
  const assets = { async upload(blob, opts){
    opts = opts || {};
    let mime, data;
    if (/^(audio|video)\//.test(blob.type)) {
      const max = Math.min(10 * 1048576, opts.maxGif || 1048576);
      if (blob.size > max) throw new Error('That file is too big. Pick one under ' + Math.round(max / 1048576) + ' MB.');
      mime = blob.type; data = await b64(blob);
    } else if (blob.type === 'image/gif') {
      const max = Math.min(10 * 1048576, opts.maxGif || 1048576);
      if (blob.size > max) throw new Error('That GIF is too big. Pick one under ' + Math.round(max / 1048576) + ' MB.');
      mime = 'image/gif'; data = await b64(blob);
    } else {
      const url = await shrink(blob, opts.w || 128, opts.h || 128, opts.w > 200 ? 90000 : 24000);
      if (url.length <= 24000) return { id: url };
      mime = 'image/jpeg'; data = url.split(',')[1];
    }
    const id = Math.random().toString(36).slice(2, 10), n = Math.ceil(data.length / CHUNK);
    for (let i = 0; i < n; i++) {
      const v = { d: data.slice(i * CHUNK, (i + 1) * CHUNK), n, mime };
      addPart(PK, id, i, v);
      const d = NS + ':img/' + PK + '/' + id + '_' + i;
      send(['EVENT', sign({ kind: KIND, created_at: now(), tags: [['d', d], ['t', NS + ':img']], content: JSON.stringify({ v }) })]);
      if (n > 1) { try { opts.onProgress && opts.onProgress(Math.round((i + 1) / n * 100)); } catch (e) {} await new Promise(r => setTimeout(r, 150)); }
    }
    return { id: 'nimg_' + PK + '_' + id + '_' + n };
  } };

  window.claude = { web: true, use: async name => {
    if (name === 'db') return db;
    if (name === 'room') return room;
    if (name === 'user') return user;
    if (name === 'assets') return assets;
    throw new Error(name + ' is not available on the website');
  } };

  /* account helpers for Settings → My account */
  window.concordWeb = {
    total: RELAYS.length,
    relays: () => conns.filter(c => c.open).length,
    imgUrl,
    owner: () => ownerPk,
    signal,
    key: () => N.nip19.nsecEncode(SK),
    login(k){
      k = String(k || '').trim();
      let h = null;
      try { if (k.startsWith('nsec')) h = hex(N.nip19.decode(k).data); else if (/^[0-9a-f]{64}$/i.test(k)) h = k.toLowerCase(); } catch (e) {}
      if (!h) return false;
      localStorage.setItem(LSK + 'sk', h); localStorage.removeItem('concord:me'); location.reload(); return true;
    }
  };
})();
