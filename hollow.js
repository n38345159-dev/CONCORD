/* HOLLOW NIGHT: one player is the Hollow, everyone else is a frog lost in the dark swamp.
   Frogs light 5 lanterns to open the old gate and escape, or just survive until sunrise.
   The Hollow tries to catch them all first. Bots fill in when there aren't enough players.
   An original game for Concord.

   A "night" is run by one player (the lowest id that is awake). They send {id, time, who is the Hollow}
   in their state, and everyone else follows it. Lantern progress only goes up, so everyone keeps the
   highest number they have seen. */
ARC.games.hollow = function(K){
  'use strict';
  const { T, V, scene, camera, inp, num, clamp, esc, part } = K, n2 = ARC.noise;
  const R = 62, LOBBY = 14, PLAY = 150, AFTER = 9, WAKE = 5, NL = 5, FILL = 5, BLEED = 20;
  const BOTN = ['Pip', 'Mossy', 'Dot', 'Bean', 'Twig', 'Puddle'], BOTC = ['#7fd37a', '#ffd23f', '#8fd8ff', '#ff9ecb', '#c79cff', '#ffb46b'];
  const hAt = (x, z) => (n2(x / 18, z / 18, 41) - .5) * 1.1 + (n2(x / 6, z / 6, 42) - .5) * .25;
  const my = () => K.myCid();

  /* ---------- the swamp at night ---------- */
  scene.background = new T.Color('#070a14'); scene.fog = new T.Fog('#070a14', 5, 34);
  const hemi = new T.HemisphereLight('#3a4a7a', '#06060c', .42), moon = new T.DirectionalLight('#9fb0ff', .22); moon.position.set(-30, 60, 20); scene.add(hemi, moon);
  const S = K.makeSolids(hAt), boxes = [], trunks = [], leaves = [], bushes = [], rocks = [], r0 = ARC.rng(1313);
  K.terrain(hAt, 220, K.isTouch ? 70 : 110, (x, y, z) => { const q = n2(x / 5, z / 5, 7), d = Math.hypot(x, z); return d > R + 2 ? '#0d1410' : d < 7 ? '#3a2e25' : q > .62 ? '#26402c' : q > .35 ? '#1f3727' : '#1a2e22'; });
  const bx = (x, y, z, w, h, d, c, solid = true) => { const b = { x0:x - w / 2, x1:x + w / 2, y0:y, y1:y + h, z0:z - d / 2, z1:z + d / 2, c }; boxes.push(b); if (solid) S.add(b); return b; };
  const tree = (x, z, s) => { const y = hAt(x, z); S.add({ x0:x - .35 * s, x1:x + .35 * s, y0:y - 1, y1:y + 7 * s, z0:z - .35 * s, z1:z + .35 * s }); trunks.push([x, y + 2.6 * s, z, .32 * s, 5.4 * s, .32 * s, r0() * 6, (r0() - .5) * .12, (r0() - .5) * .12]); for (let i = 0; i < 3; i++) leaves.push([x + (r0() - .5) * 2 * s, y + (4.6 + i * .9) * s, z + (r0() - .5) * 2 * s, (2 - i * .45) * s, (1.3 - i * .2) * s, (2 - i * .45) * s, 0, 0, 0]); };
  // dead trees all around the edge, and some inside
  for (let a = 0; a < 6.28; a += .16) { const d = R + 1 + r0() * 6; if (Math.abs(a - 4.712) < .14) continue; tree(Math.cos(a) * d, Math.sin(a) * d, 1 + r0() * .5); }
  for (let k = 0, n = 0; k < 400 && n < 46; k++) { const a = r0() * 6.28, d = 10 + r0() * (R - 14), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 6 && z < -R + 14) continue; n++; tree(x, z, .8 + r0() * .5); }
  // bushes: hide in them
  for (let k = 0; k < 22; k++) { const a = r0() * 6.28, d = 12 + r0() * (R - 16), x = Math.cos(a) * d, z = Math.sin(a) * d, s = 1.3 + r0() * .5; bushes.push({ x, z, s }); leaves.push([x, hAt(x, z) + s * .55, z, s * 1.15, s * .8, s * 1.15, 0, 0, 0]); }
  for (let k = 0; k < 30; k++) { const a = r0() * 6.28, d = 8 + r0() * (R - 10), x = Math.cos(a) * d, z = Math.sin(a) * d, s = .4 + r0() * .9; rocks.push([x, hAt(x, z) + s * .2, z, s, s * .6, s * .8, r0() * 6]); }
  // old ruined cabins and fences to break the Hollow's view
  const cabin = (x, z, rot) => { const y = hAt(x, z) - .2, c = '#3b2c22', w = 7, d = 6, h = 3; const P = [[0, -d / 2, w, .4], [-w / 2, 0, .4, d], [w / 2, -1.2, .4, d - 2.4]]; for (const [ox, oz, ww, dd] of P) { const rx = rot ? oz : ox, rz = rot ? ox : oz; bx(x + rx, y, z + rz, rot ? dd : ww, h, rot ? ww : dd, c); } bx(x + (rot ? 0 : -1.5), y, z + (rot ? -1.5 : d / 2), rot ? .4 : 4, h * .6, rot ? 4 : .4, '#2f231b'); bx(x, y + h, z, w + 1, .3, d + 1, '#241a14', false); };
  cabin(-26, 14, 0); cabin(30, -10, 1); cabin(6, 34, 0); cabin(-20, -30, 1);
  for (let i = 0; i < 9; i++) { const a = 2.2 + i * .14, x = Math.cos(a) * 44, z = Math.sin(a) * 44; if (i % 3 !== 2) bx(x, hAt(x, z), z, 2.4, 1.3, .25, '#4a3a2c'); }
  for (let i = 0; i < 7; i++) { const a = 5.4 + i * .14, x = Math.cos(a) * 24, z = Math.sin(a) * 24; if (i % 3 !== 1) bx(x, hAt(x, z), z, .25, 1.3, 2.4, '#4a3a2c'); }
  K.many('cyl', '#2a2018', trunks); K.many('ball', '#1c2a1e', leaves); K.many('ball', '#3a3f48', rocks); K.boxes(boxes);
  // fireflies
  const flyM = K.many('ball', '#d9ff7a', Array.from({ length:40 }, () => [(r0() - .5) * 110, 1 + r0() * 3, (r0() - .5) * 110, .06, .06, .06]), { emissive:'#d9ff7a' });
  // the campfire in the middle
  const fireY = hAt(0, 0); for (let i = 0; i < 8; i++) { const a = i * .785; part(scene, 'box', '#5a4636', Math.cos(a) * 1.2, fireY + .1, Math.sin(a) * 1.2, .5, .25, .5); }
  const flame = new T.Group(); part(flame, 'cone', K.basic('#ff7a2c'), 0, .5, 0, .55, 1.1, .55); part(flame, 'cone', K.basic('#ffd23f'), 0, .4, 0, .3, .7, .3); flame.position.set(0, fireY, 0); scene.add(flame);
  const fireL = new T.PointLight('#ff8a3c', 1.3, 16, 1.4); fireL.position.set(0, fireY + 1.5, 0); scene.add(fireL);
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + .5; part(scene, 'box', '#4a3628', Math.cos(a) * 4, fireY + .25, Math.sin(a) * 4, 1.6, .5, .5).rotation.y = -a; }
  // lanterns
  const LAN = Array.from({ length:NL }, (_, i) => { const a = i / NL * 6.28 + .45, d = 30 + (i % 2) * 12, x = Math.cos(a) * d, z = Math.sin(a) * d, y = hAt(x, z), g = new T.Group(); g.position.set(x, y, z);
    part(g, 'cyl', '#2b2b30', 0, 1.6, 0, .12, 3.2, .12); part(g, 'box', '#2b2b30', .4, 3.15, 0, .9, .1, .1); const glass = part(g, 'box', '#3a3a40', .8, 2.7, 0, .5, .7, .5); part(g, 'box', '#1d1d22', .8, 3.1, 0, .6, .12, .6);
    const ring = new T.Mesh(K.G.ring, new T.MeshBasicMaterial({ color:'#ffcc66', transparent:true, opacity:.5, side:T.DoubleSide, depthWrite:false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .12; ring.scale.setScalar(.01); g.add(ring);
    S.add({ x0:x - .2, x1:x + .2, y0:y, y1:y + 3.3, z0:z - .2, z1:z + .2 }); scene.add(g); const l = K.label('Lantern ' + (i + 1), '#ffe0a0', 1.1); l.position.set(.8, 3.7, 0); g.add(l); return { x, z, y, g, glass, ring, light:null, lit:false }; });
  // the gate out
  const GZ = -R - .5, gate = new T.Group(); gate.position.set(0, hAt(0, GZ), GZ); for (const s of [-1, 1]) { part(gate, 'box', '#2a2a2e', s * 3.4, 2.2, 0, .7, 4.4, .7); S.add({ x0:s * 3.4 - .35, x1:s * 3.4 + .35, y0:-2, y1:5, z0:GZ - .35, z1:GZ + .35 }); } part(gate, 'box', '#2a2a2e', 0, 4.5, 0, 7.6, .5, .6);
  const bars = new T.Group(); for (let i = -2; i <= 2; i++) part(bars, 'box', '#55555c', i * 1.15, 2, 0, .14, 4, .14); part(bars, 'box', '#55555c', 0, 3.4, 0, 6, .14, .14); part(bars, 'box', '#55555c', 0, .7, 0, 6, .14, .14); gate.add(bars); scene.add(gate);
  const gateL = new T.PointLight('#9fffb0', 0, 14, 1.4); gateL.position.set(0, gate.position.y + 3, GZ + 2); scene.add(gateL); { const l = K.label('EXIT', '#9fffb0', 2); l.position.set(0, 5.4, 0); gate.add(l); }

  /* ---------- the Hollow ---------- */
  function costume(){ const g = new T.Group(); part(g, 'cone', '#110c18', 0, .95, 0, .75, 2.1, .7); part(g, 'ball', '#1a1222', 0, 1.75, 0, .55, .5, .5); const hd = new T.Group(); hd.position.set(0, 2.15, .05); g.add(hd);
    part(hd, 'ball', '#d9d2c2', 0, 0, 0, .42, .5, .4); for (const s of [-1, 1]) { part(hd, 'ball', '#000000', s * .15, .08, .3, .11, .14, .08); part(hd, 'ball', K.basic('#ff2a2a'), s * .15, .08, .36, .045); part(hd, 'cone', '#3a2a2a', s * .32, .45, -.05, .07, .5, .07).rotation.z = -s * .5; } part(hd, 'box', '#000000', 0, -.22, .34, .22, .05, .04);
    for (const s of [-1, 1]) { const a = new T.Group(); a.position.set(s * .55, 1.6, .05); part(a, 'cyl', '#110c18', 0, -.55, 0, .1, 1.1, .1); for (let k = -1; k <= 1; k++) part(a, 'cone', '#cfc8b8', k * .06, -1.2, .05, .03, .28, .03).rotation.x = Math.PI; a.rotation.x = -.35; g.add(a); g.userData['arm' + s] = a; }
    const eye = new T.PointLight('#ff2a2a', .9, 6, 2); eye.position.set(0, 2.2, .6); g.add(eye); return g; }
  const dress = (mesh, on) => { const u = mesh.userData; if (!!u.hol === !!on) return; if (on) { u.hol = costume(); mesh.add(u.hol); if (u.P) u.P.b.visible = false; } else { mesh.remove(u.hol); u.hol = null; if (u.P) u.P.b.visible = true; } };

  /* ---------- the night ---------- */
  let rnd = null, myRid = '', lastK = '', wantK = false, nightN = 0;
  const peers = () => [...K.remotes.values()].filter(r => K.awake(r) && r.g);
  const amAuth = () => !peers().some(r => r.id < my());
  const tNow = () => rnd ? (performance.now() - rnd.t0) / 1000 : 0;
  const phase = () => { if (!rnd) return 'wait'; const t = tNow(); if (rnd.ed) return 'end'; return t < LOBBY ? 'lobby' : t < LOBBY + PLAY ? 'play' : 'end'; };
  const left = () => rnd ? Math.max(0, LOBBY + PLAY - tNow()) : 0;
  const inRound = () => rnd && myRid === rnd.id;
  const role = () => !inRound() ? 'x' : rnd.kl === my() ? 'k' : 's';
  function newNight(){ const c = [my(), ...peers().map(r => r.id)], want = peers().filter(r => r.g.wk).map(r => r.id); if (wantK) want.unshift(my()); let kl = 'b';
    if (c.length >= 2) { let pool = want.length ? want : c.filter(x => x !== lastK); if (!pool.length) pool = c; kl = pool[Math.floor(Math.random() * pool.length)]; }
    lastK = kl; nightN++; adopt({ id:Math.random().toString(36).slice(2, 9), te:0, kl, ed:0, n:nightN }); }
  function adopt(A){ const t0 = performance.now() - num(A.te, 0, 9999) * 1000;
    if (!rnd || rnd.id !== A.id) { rnd = { id:String(A.id).slice(0, 12), t0, kl:String(A.kl || 'b').slice(0, 40), ed:num(A.ed, 0, 9999), n:num(A.n, 0, 1e6, 1) }; nightN = Math.max(nightN, rnd.n); lastK = rnd.kl; resetNight(); const t = tNow(); if (t < LOBBY + 12) { myRid = rnd.id; toLobby(); } else { myRid = ''; spectate(); K.toast('A night is going on', 'Watch until the next one starts', 2600); } return; }
    if (Math.abs(rnd.t0 - t0) > 1500) rnd.t0 = t0; rnd.kl = String(A.kl || 'b').slice(0, 40); if (A.ed && !rnd.ed) rnd.ed = num(A.ed, 0, 9999); }
  const stateA = () => rnd && { id:rnd.id, te:+tNow().toFixed(1), kl:rnd.kl, ed:rnd.ed, n:rnd.n };

  /* ---------- me ---------- */
  const p = new V(0, hAt(0, 6) + .2, 6), v = new V(); const me = K.meFrog(); scene.add(me);
  const myL = new T.PointLight('#ffd99a', 1.2, 13, 1.5); myL.position.set(0, 1.8, .3); me.add(myL);
  let hp = 2, st = 0 /* 0 up, 1 down, 2 caught, 3 escaped */, bleed = 0, boost = 0, stam = 1, tired = false, ground = false, wasJ = false, cd = 0, swingT = 0, stun = 0, hitCd = 0, fixT = 0, rv = null, faceR = 0, faceT = 0, howl = 0, spect = false, lp = new Array(NL).fill(0), lpOld = new Array(NL).fill(0), sent = '', result = null, hbT = 0, pingT = 0, hidden = false, botHitT = 0;
  function resetNight(){ lp = new Array(NL).fill(0); lpOld = new Array(NL).fill(0); result = null; hp = 2; st = 0; bleed = 0; boost = 0; stam = 1; cd = 0; stun = 0; rv = null; howl = 0; LAN.forEach(L => setLit(L, false)); bars.position.y = 0; gateL.intensity = 0; if (mobs.boss()) mobs.clear(); }
  function toLobby(){ spect = false; const a = Math.random() * 6.28; p.set(Math.cos(a) * 4.5, hAt(Math.cos(a) * 4.5, Math.sin(a) * 4.5) + .3, Math.sin(a) * 4.5); v.set(0, 0, 0); inp.yaw = Math.atan2(p.x, p.z); }
  function spectate(){ spect = true; p.y = Math.max(p.y, hAt(p.x, p.z) + 6); }
  function startPlay(){ if (!inRound()) return; if (role() === 'k') { p.set(0, fireY + .3, 0); K.toast('You are the HOLLOW', 'Catch every frog before sunrise. You wake up in ' + WAKE + ' seconds…', 4200); }
    else { const r = ARC.rng([...my()].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7) + rnd.n), a = r() * 6.28, d = 22 + r() * 22, x = Math.cos(a) * d, z = Math.sin(a) * d; p.set(x, hAt(x, z) + .3, z); inp.yaw = Math.atan2(x, z) + Math.PI; K.toast('RUN AND HIDE', 'Light all ' + NL + ' lanterns to open the gate, or survive until sunrise.', 4200); } v.set(0, 0, 0); K.sfx('boom', .6); }
  const alive = () => role() === 's' && st < 2 && !spect;
  function getHit(by){ if (!alive() || K.pw.god) return; K.hurtFx(); K.sfx('hurt'); if (st === 1) { caught(by); return; } hp--; if (hp <= 0) { st = 1; bleed = BLEED; K.toast('You’re down!', 'Crawl to a friend so they can help you up. ' + BLEED + ' seconds…', 2600); K.send({ t:'dn' }); } else { boost = 2.4; K.toast('You got hit!', 'RUN! One more hit and you’re down.', 1800); } hud(); }
  function caught(by){ st = 2; K.sfx('die'); K.toast('You were caught', (by ? by + ' got you. ' : '') + 'You can watch the rest of the night.', 3000); K.send({ t:'c' }); spectate(); hud(); }
  function setLit(L, on){ if (L.lit === on) return; L.lit = on; L.glass.material = on ? K.basic('#ffcc66') : K.mat('#3a3a40'); if (on) { L.light = new T.PointLight('#ffb84d', 1.4, 18, 1.4); L.light.position.set(L.x + .8, L.y + 2.7, L.z); scene.add(L.light); K.burst(new V(L.x + .8, L.y + 2.7, L.z), ['#ffcc66', '#fff2c4'], 24, 6); K.sfx('level', .6); } else if (L.light) { scene.remove(L.light); L.light = null; } }
  const gateOpen = () => lp.every(x => x >= 1);

  /* ---------- bots (run by one player) ---------- */
  const botM = (i) => { const f = K.frog(BOTC[i % BOTC.length], 1); const l = K.label('🤖 ' + BOTN[i % BOTN.length], '#cfe8ff', 1); l.position.y = 1.95; f.add(l); return f; };
  const mobs = K.makeMobs({ maxHit:2, types:[
    { hp:999, w:1, barY:3, build:() => { const f = K.frog('#222222', 1); dress(f, true); const l = K.label('THE HOLLOW', '#ff6a6a', 1.2); l.position.y = 3; f.add(l); return f; }, anim(m, dt){ K.moveFrog(m.mesh, m.sp, false, dt); m.mesh.userData.hol.rotation.z = m.st ? Math.sin(performance.now() / 60) * .2 : 0; } },
    { hp:2, w:1, barY:1.7, bar:'#ff5a5f', build:m => botM(m.bi || 0), anim(m, dt){ K.moveFrog(m.mesh, m.sp, false, dt); m.mesh.visible = m.st !== 4; } }],
    extra:m => [m.st | 0, m.bi | 0], read(m, a){ m.st = a[8] | 0; if (m.bi !== (a[9] | 0)) m.bi = a[9] | 0; },
    think(m, dt){ if (m.type === 0) killerBot(m, dt); else survivorBot(m, dt); },
    onDie(m){ if (m.type === 1) { K.feed('🤖 ' + BOTN[(m.bi || 0) % BOTN.length] + ' was caught', 'say'); K.burst(new V(m.x, m.y + 1, m.z), ['#ff3a3a', '#000'], 16, 5); } } });
  const step = (m, ang, sp, dt) => { const q = new V(m.x, m.y + .05, m.z), w = new V(Math.sin(ang) * sp, -6, Math.cos(ang) * sp); S.move(q, w, dt); const moved = Math.hypot(q.x - m.x, q.z - m.z); if (sp > 1 && moved < sp * dt * .3) { m.stuck = (m.stuck || 0) + dt; if (m.stuck > .4) { m.det = (Math.random() < .5 ? 1 : -1) * (1 + Math.random()); m.detT = 1.1; m.stuck = 0; } } const d = Math.hypot(q.x, q.z); if (d > R - 1.5 && !(m.type === 1 && gateOpen() && Math.abs(q.x) < 3)) { q.x *= (R - 1.5) / d; q.z *= (R - 1.5) / d; } m.x = q.x; m.z = q.z; m.y = hAt(m.x, m.z); m.r = ang; m.sp = sp; };
  const steer = (m, ang, dt) => { if (m.detT > 0) { m.detT -= dt; return ang + m.det; } return ang; };
  function targets(){ const l = []; if (alive() && !(hidden && st === 0)) l.push({ x:p.x, z:p.z, me:1, dn:st === 1 }); for (const r of peers()) { const g = r.g; if (g.rid === rnd.id && g.ro === 's' && (g.st | 0) < 2 && !g.hd) l.push({ x:r.mesh.position.x, z:r.mesh.position.z, r, dn:g.st === 1 }); } for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4) l.push({ x:m.x, z:m.z, m }); return l; }
  function killerBot(m, dt){ if (phase() !== 'play') { m.sp = 0; return; } const t = tNow() - LOBBY; if (t < WAKE) { m.sp = 0; return; } if (m.stun > 0) { m.stun -= dt; m.st = 1; m.sp = 0; return; } m.st = 0; m.cd = (m.cd || 0) - dt;
    let best = null, bd = K.ow.bright ? 40 : 26; for (const q of targets()) { const d = Math.hypot(q.x - m.x, q.z - m.z); if (d < bd) { bd = d; best = q; } }
    if (best) { const a = Math.atan2(best.x - m.x, best.z - m.z); if (bd > 1.3) step(m, steer(m, a, dt), (K.ow.slow ? 4.8 : 7.3), dt); else { m.sp = 0; m.r = a; } if (bd < 1.7 && m.cd <= 0 && best.m) { m.cd = 1.6; mobs.hurt(best.m, 1, ''); K.sfx('hit', .6); } return; }
    // nobody in sight: walk toward the loudest lantern, or wander
    let goal = m.goal; const busy = LAN.findIndex((L, i) => lp[i] > lpOld[i] && lp[i] < 1); if (busy >= 0 && Math.random() < dt) goal = m.goal = [LAN[busy].x, LAN[busy].z]; if (!goal || Math.hypot(goal[0] - m.x, goal[1] - m.z) < 3) { const a = Math.random() * 6.28, d = Math.random() * (R - 10); goal = m.goal = [Math.cos(a) * d, Math.sin(a) * d]; }
    step(m, steer(m, Math.atan2(goal[0] - m.x, goal[1] - m.z), dt), 5.4, dt); }
  function killerPos(){ if (!rnd) return null; if (rnd.kl === 'b') { for (const m of mobs.map.values()) if (m.type === 0) return { x:m.x, z:m.z, m, stun:m.st }; return null; } if (rnd.kl === my()) return inRound() ? { x:p.x, z:p.z, me:1 } : null; const r = K.remotes.get(rnd.kl); return r && r.g && r.g.rid === rnd.id ? { x:r.mesh.position.x, z:r.mesh.position.z, r } : null; }
  function survivorBot(m, dt){ if (m.st === 4) { m.sp = 0; return; } if (phase() !== 'play') { m.sp = 0; return; } m.st = m.hp < 2 ? 1 : 0; const k = killerPos(), kd = k ? Math.hypot(k.x - m.x, k.z - m.z) : 99;
    if (k && kd < 13) { const a = Math.atan2(m.x - k.x, m.z - k.z) + Math.sin(performance.now() / 700 + m.id) * .5; step(m, steer(m, a, dt), m.hp < 2 ? 8.2 : 7.2, dt); return; }
    if (gateOpen()) { const tx = 0, tz = GZ - 3; if (Math.hypot(m.x - tx, m.z - tz) < 3 || (m.z < GZ + 1 && Math.abs(m.x) < 3.2)) { m.st = 4; K.feed('🤖 ' + BOTN[(m.bi || 0) % BOTN.length] + ' escaped!', 'say'); return; } step(m, steer(m, Math.atan2((m.z > GZ + 6 ? 0 : tx) - m.x, (m.z > GZ + 6 ? GZ + 4 : tz) - m.z), dt), 6.4, dt); return; }
    let bi = -1, bd = 1e9; LAN.forEach((L, i) => { if (lp[i] >= 1) return; const d = Math.hypot(L.x - m.x, L.z - m.z); if (d < bd) { bd = d; bi = i; } }); if (bi < 0) { m.sp = 0; return; }
    const L = LAN[bi]; if (bd > 2.2) step(m, steer(m, Math.atan2(L.x + .8 - m.x, L.z - m.z), dt), 5.6, dt); else { m.sp = 0; m.r = Math.atan2(L.x - m.x, L.z - m.z); lp[bi] = Math.min(1, lp[bi] + dt / 26); } }
  function spawnBots(){ if (!mobs.boss() || phase() !== 'play' || !rnd) return; for (const m of [...mobs.map.values()]) if (m.rid && m.rid !== rnd.id) mobs.remove(m, false);
    const have = [...mobs.map.values()]; if (rnd.kl === 'b' && !have.some(m => m.type === 0) && !rnd.kb) { rnd.kb = 1; const m = mobs.spawn(0, 0, fireY, 0, { rid:rnd.id }); m.st = 0; }
    if (!rnd.bots) { rnd.bots = 1; const players = 1 + peers().filter(r => r.g.rid === rnd.id).length - (rnd.kl === 'b' ? 0 : 1); const n = Math.max(0, FILL - players); for (let i = 0; i < n; i++) { const a = i / Math.max(1, n) * 6.28 + 1, d = 26 + i * 3, x = Math.cos(a) * d, z = Math.sin(a) * d; mobs.spawn(1, x, hAt(x, z), z, { rid:rnd.id, bi:(rnd.n + i) % BOTN.length }); } } }

  /* ---------- acting ---------- */
  function swing(){ if (role() !== 'k' || swingT > 0 || stun > 0 || tNow() - LOBBY < WAKE || phase() !== 'play') return; swingT = 1.05; faceT = .4; const d = K.aimDir(), l = Math.hypot(d.x, d.z) || 1, x = d.x / l, z = d.z / l; faceR = Math.atan2(x, z); v.x += x * 9; v.z += z * 9; K.sfx('whoosh', .7); K.send({ t:'sw' }); const a = me.userData.hol && me.userData.hol.userData; if (a) { a['arm1'].rotation.x = -2.2; a['arm-1'].rotation.x = -2.2; }
    let hit = 0; const ok = (qx, qz) => { const a2 = qx - p.x, b = qz - p.z, r = Math.hypot(a2, b); return r < 2.7 && (r < .9 || (a2 * x + b * z) / r > .25); };
    for (const r of peers()) { const g = r.g; if (g.rid === rnd.id && g.ro === 's' && (g.st | 0) < 2 && ok(r.mesh.position.x, r.mesh.position.z)) { K.send({ t:'hit', c:r.id }); hit++; K.burst(new V(r.mesh.position.x, r.mesh.position.y + 1, r.mesh.position.z), ['#ff3a3a', '#300'], 14, 5); } }
    for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4 && ok(m.x, m.z)) { mobs.hit(m, 1); hit++; K.burst(new V(m.x, m.y + 1, m.z), ['#ff3a3a', '#300'], 14, 5); }
    if (hit) { K.sfx('hit'); swingT = 2; } }
  function power(){ if (phase() !== 'play' || !inRound() || cd > 0) return; if (role() === 'k') { if (tNow() - LOBBY < WAKE || stun > 0) return; cd = 25; howl = 4; K.sfx('zap'); K.ring(p, '#ff3a3a', 30, 1.2); K.send({ t:'hw' }); K.toast('HOWL', 'Every frog shows up for 4 seconds', 1500); hud(); return; }
    if (!alive() || st === 1) return; cd = 35; const d = K.aimDir(), l = Math.hypot(d.x, d.z) || 1, x = d.x / l, z = d.z / l, f = new V(p.x + x, p.y + 1.2, p.z + z); K.burst(f, ['#ffffff', '#fff7c4', '#d9ff7a'], 30, 9, .16); K.ring(new V(p.x, p.y, p.z), '#fffbe0', 7, .5); K.sfx('zap'); K.send({ t:'fl', x:+p.x.toFixed(1), z:+p.z.toFixed(1) });
    const k = killerPos(); if (k && !k.me) { const a = k.x - p.x, b = k.z - p.z, r = Math.hypot(a, b); if (r < 8 && (a * x + b * z) / (r || 1) > .3) { if (k.m) { if (mobs.boss()) k.m.stun = 2.4; else K.send({ t:'stb' }); } else K.send({ t:'stun', c:rnd.kl }); K.toast('FLASH!', 'The Hollow is stunned. RUN!', 1500); } } hud(); }

  /* ---------- screen ---------- */
  let hs = ''; function hud(){ const ph = phase(), ro = role(), t = tNow(), mm = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'), lit = lp.filter(x => x >= 1).length;
    let top = ''; if (ph === 'lobby') top = `<b>Night ${rnd.n}</b><span>starts in ${Math.ceil(LOBBY - t)}</span>`; else if (ph === 'play') top = `<b>${mm(left())}</b><span>until sunrise</span>`; else if (ph === 'end') top = `<b>Night over</b><span>next night soon…</span>`; else top = '<b>Waiting…</b>';
    const lan = `<div class="hn-lan">${lp.map(x => `<i class="${x >= 1 ? 'on' : ''}"><u style="height:${Math.round(Math.min(1, x) * 100)}%"></u></i>`).join('')}${gateOpen() ? '<em>GATE OPEN!</em>' : ''}</div>`;
    let card = ''; if (ro === 'k') card = `<div class="hn-card k"><b>👹 You are the Hollow</b><small>${ph === 'play' && t - LOBBY < WAKE ? 'Waking up in ' + Math.ceil(WAKE - (t - LOBBY)) + '…' : stun > 0 ? '😵 Stunned!' : 'Catch the frogs'}</small>${cdBar('Howl (Q)')}</div>`;
    else if (ro === 's') card = `<div class="hn-card"><b>${st === 3 ? '🎉 You escaped!' : st === 2 ? '👻 Caught' : st === 1 ? '🩸 Down! ' + Math.ceil(bleed) + 's' : '🐸 Survivor'}</b>${st < 2 ? `<span class="hn-hp">${'❤️'.repeat(Math.max(0, hp))}${'🖤'.repeat(2 - Math.max(0, hp))}</span><div class="hn-st"><i style="width:${stam * 100}%" class="${tired ? 'tired' : ''}"></i></div>${cdBar('Flash (Q)')}${hidden ? '<small>🌿 Hidden in a bush</small>' : ''}` : '<small>Watching…</small>'}</div>`;
    else card = `<div class="hn-card"><b>👀 Watching</b><small>You’ll play in the next night</small></div>`;
    const res = result ? `<div class="hn-res ${result.w}"><b>${result.w === 'k' ? 'THE HOLLOW WINS' : 'THE FROGS WIN'}</b><span>${esc(result.t)}</span></div>` : '';
    const h = `<div class="hn-top">${top}</div>${ph === 'play' || ph === 'end' ? lan : ''}${card}${res}<div class="hn-tip"></div><div class="hn-red"></div>`; if (h !== hs) { hs = h; K.hud.innerHTML = h; } }
  const cdBar = n => `<div class="hn-cd"><i style="width:${cd > 0 ? (1 - cd / (role() === 'k' ? 25 : 35)) * 100 : 100}%"></i><span>${n}${cd > 0 ? ' ' + Math.ceil(cd) + 's' : ' ready'}</span></div>`;
  const tip = s => { const e = K.hud.querySelector('.hn-tip'); if (e && e.innerHTML !== s) e.innerHTML = s; };
  function setBtns(){ const ro = role(), f = K.q('[data-b=fire]'), a = K.q('[data-b=alt]'); if (f) f.style.display = ro === 'k' ? '' : 'none'; if (a) a.style.display = ro === 's' ? '' : 'none'; }
  function decide(){ // only the night runner: is it over?
    const ph = phase(); if (ph !== 'play' || rnd.ed) return; const t = tNow(); if (t - LOBBY < 6) return; let up = 0, out = 0, esc2 = 0;
    const count = (s) => { if (s === 3) esc2++; else if (s === 2) out++; else up++; };
    if (role() === 's') count(st); for (const r of peers()) if (r.g.rid === rnd.id && r.g.ro === 's') count(r.g.st | 0); for (const m of mobs.map.values()) if (m.type === 1) count(m.st === 4 ? 3 : 0); out += Math.max(0, (rnd.botsN || 0) - [...mobs.map.values()].filter(m => m.type === 1).length);
    const kGone = rnd.kl !== 'b' && rnd.kl !== my() && !K.remotes.get(rnd.kl); if (!up || kGone) rnd.ed = +t.toFixed(1); }
  function finish(){ let up = 0, out = 0, es = 0; const count = s => { if (s === 3) es++; else if (s === 2) out++; else if (s !== undefined) up++; };
    if (role() === 's') count(st); for (const r of peers()) if (r.g.rid === rnd.id && r.g.ro === 's') count(r.g.st | 0); for (const m of mobs.map.values()) if (m.type === 1) count(m.st === 4 ? 3 : 0);
    const won = up + es; result = won ? { w:'s', t:(es ? es + ' escaped' : '') + (es && up ? ', ' : '') + (up ? up + ' made it to sunrise' : '') } : { w:'k', t:'Every frog was caught' };
    if (role() === 's') { if (st === 3 || st < 2) { K.sfx('win'); } else K.sfx('die'); } else if (role() === 'k') K.sfx(won ? 'die' : 'win');
    if (inRound()) { const sv = K.load('hollow', { w:0, n:0, k:0 }); sv.n++; if ((role() === 's' && (st === 3 || st < 2)) || (role() === 'k' && !won)) sv.w++; if (role() === 'k') sv.k++; K.save('hollow', sv); } }

  return {
    own:{ p, v, mesh:me, tp(x, y, z){ p.set(x, Math.max(y, hAt(x, z) + .2), z); v.set(0, 0, 0); }, launch(){ ground = false; },
      world:[['bright', 'Brighter night'], ['slow', 'Slow Hollow'], ['newnight', 'Start a new night', 'do'], ['lightall', 'Light every lantern', 'do']],
      give:[['mek', 'Be the Hollow next night']],
      act(a){ if (a === 'heal') { hp = 2; if (st === 1) st = 0; stam = 1; cd = 0; } if (a === 'mek') { wantK = true; K.toast('👹 You’ll be the Hollow next night'); } if (a === 'newnight' && amAuth()) { if (mobs.boss()) mobs.clear(); newNight(); } if (a === 'lightall') { lp = lp.map(() => 1); } hud(); } },
    title:'HOLLOW NIGHT', first:false, btns:[['jump', 'Hop', 'big'], ['fire', 'Attack', 'big'], ['alt', 'Fix', 'big'], ['KeyQ', 'Power', 'sk']],
    help:'<p>One player is <b>the Hollow</b>. Everyone else is a frog lost in the dark swamp. Bots join when there aren’t enough players.</p><ul><li><b>Frogs:</b> hold <b>E</b> (or right click) by a lantern to light it. Light all 5 to open the gate and escape, or hide until sunrise.</li><li>Two hits and you’re down. Friends can hold <b>E</b> next to you to help you up.</li><li><b>Q</b> Flash: stuns the Hollow if it’s close and in front of you.</li><li>Hide inside bushes. <b>Shift</b> runs but tires you out.</li><li><b>The Hollow:</b> click to attack, <b>Q</b> to howl and see every frog for a moment.</li></ul>',
    helpTouch:'<p>One player is <b>the Hollow</b>. Everyone else is a frog lost in the dark swamp.</p><ul><li><b>Frogs:</b> hold <b>Fix</b> by a lantern. Light all 5 to open the gate, or hide until sunrise.</li><li>Two hits and you’re down. Friends hold <b>Fix</b> next to you to help you up.</li><li><b>Power</b>: Flash stuns the Hollow if it’s close and in front of you.</li><li>Hide inside bushes. Push the stick all the way to run.</li><li><b>The Hollow:</b> <b>Attack</b> grabs frogs, <b>Power</b> howls to see everyone.</li></ul>',
    start(){ if (amAuth()) newNight(); hud(); setBtns(); },
    frame(dt){
      const now = performance.now();
      // follow the night runner, or run it
      if (amAuth()) { if (!rnd) newNight(); else { const t = tNow(); decide(); const end = rnd.ed || (LOBBY + PLAY); if (t > end + AFTER) { if (mobs.boss()) mobs.clear(); newNight(); } } }
      else { let best = null; for (const r of peers()) if (r.g.A && (!best || r.id < best.id)) best = r; if (best) adopt(best.g.A); }
      if (!rnd) return;
      for (const r of peers()) if (r.g.rid === rnd.id && Array.isArray(r.g.lp)) r.g.lp.slice(0, NL).forEach((x, i) => { lp[i] = Math.max(lp[i], num(x, 0, 1)); });
      const ph = phase(), t = tNow(), ro = role(); if (ph !== this._ph) { const was = this._ph; this._ph = ph; if (ph === 'play' && was === 'lobby') startPlay(); if (ph === 'lobby') { if (inRound()) toLobby(); } if (ph === 'end' && was === 'play') finish(); setBtns(); }
      if (ro !== this._ro) { this._ro = ro; setBtns(); dress(me, ro === 'k'); myL.color.set(ro === 'k' ? '#ff4040' : '#ffd99a'); myL.distance = ro === 'k' ? 9 : 13; }
      LAN.forEach((L, i) => { setLit(L, lp[i] >= 1); L.ring.scale.setScalar(lp[i] > 0 && lp[i] < 1 ? .3 + lp[i] * 2.2 : .01); });
      if (gateOpen()) { bars.position.y = Math.min(4.2, bars.position.y + dt * 2); gateL.intensity = 1.2; }
      // timers
      cd = Math.max(0, cd - dt); swingT -= dt; faceT -= dt; stun = Math.max(0, stun - dt); boost -= dt; howl -= dt; hitCd -= dt; botHitT -= dt;
      if (st === 1 && ph === 'play') { bleed -= dt; if (bleed <= 0) caught(''); }
      // moving
      const frozen = ph === 'play' && ro === 'k' && (t - LOBBY < WAKE || stun > 0);
      const running = inp.run && !tired && ro === 's' && st === 0 && (inp.f || inp.s); if (running) { stam -= dt / 4; if (stam <= 0) { stam = 0; tired = true; } } else { stam = Math.min(1, stam + dt / 6); if (tired && stam > .35) tired = false; }
      let sp = spect ? 16 : ro === 'k' ? (K.ow.slow ? 5 : 7.6) : st === 1 ? 1.4 : (running ? 9.4 : 6.2) * (boost > 0 ? 1.45 : 1); if (frozen) sp = 0; const working = (inp.alt || inp.keys.has('KeyE')) && ro === 's' && st === 0 && ph === 'play'; if (working) sp = 0;
      const w = K.wish(sp), j = inp.jump && !frozen && st !== 1; const ac = Math.min(1, dt * (ground ? 12 : 4)); v.x += (w.x - v.x) * ac; v.z += (w.z - v.z) * ac;
      if (spect || K.pw.fly) { K.flyV(v, j, dt); p.addScaledVector(v, dt); p.y = clamp(p.y, hAt(p.x, p.z) + .5, 40); p.x = clamp(p.x, -90, 90); p.z = clamp(p.z, -90, 90); }
      else { v.y = Math.max(-40, v.y - 26 * K.grav * dt); if (j && !wasJ && ground) { v.y = 8.5; ground = false; K.sfx('jump', .4); } const r = S.move(p, v, dt); ground = r.ground;
        const d = Math.hypot(p.x, p.z), gap = gateOpen() && Math.abs(p.x) < 3 && ro === 's'; if (d > R - 1 && !gap) { p.x *= (R - 1) / d; p.z *= (R - 1) / d; } if (p.y < hAt(p.x, p.z) - 2) p.y = hAt(p.x, p.z) + .5;
        if (gap && p.z < GZ - 1.5 && st === 0 && ph === 'play') { st = 3; K.sfx('win'); K.toast('YOU ESCAPED!', 'You got out of the swamp. Nice!', 3000); K.send({ t:'es' }); spectate(); } }
      wasJ = j;
      // hiding
      hidden = ro === 's' && st === 0 && !running && bushes.some(b => Math.hypot(b.x - p.x, b.z - p.z) < b.s * .95);
      // using: lanterns and helping friends up
      let tp = ''; if (ro === 's' && st === 0 && ph === 'play') { let li = -1; LAN.forEach((L, i) => { if (lp[i] < 1 && Math.hypot(L.x - p.x, L.z - p.z) < 2.6) li = i; });
        let down = null; for (const r of peers()) if (r.g.rid === rnd.id && r.g.st === 1 && r.mesh.position.distanceTo(p) < 2.4) down = r;
        if (down) { if (working) { if (!rv || rv.id !== down.id) rv = { id:down.id, t:0 }; rv.t += dt; if (rv.t >= 3) { K.send({ t:'rv', c:down.id }); K.feed('You helped ' + down.name + ' up!', 'say'); rv = null; K.sfx('level', .5); } } else rv = null; tp = `<b>${K.isTouch ? 'Hold Fix' : 'Hold E'} to help ${esc(down.name)} up</b>${rv ? `<div class="hn-pb"><i style="width:${rv.t / 3 * 100}%"></i></div>` : ''}`; }
        else if (li >= 0) { if (working) { lp[li] = Math.min(1, lp[li] + dt / 16); fixT += dt; if (fixT > .5) { fixT = 0; K.sfx('step', .4); } me.userData.sw = 1; } tp = `<b>${working ? 'Lighting lantern ' + (li + 1) + '…' : (K.isTouch ? 'Hold Fix' : 'Hold E') + ' to light lantern ' + (li + 1)}</b><div class="hn-pb"><i style="width:${lp[li] * 100}%"></i></div>`; }
        else if (gateOpen()) tp = '<b>The gate is open! Run to the EXIT!</b>'; }
      else if (ro === 'k' && ph === 'play' && t - LOBBY < WAKE) tp = `<b>Waking up in ${Math.ceil(WAKE - (t - LOBBY))}…</b>`;
      else if (ph === 'lobby') tp = ro === 'k' ? '<b>👹 You will be the Hollow!</b>' : ro === 's' ? `<b>${rnd.kl === 'b' ? 'A bot Hollow is coming…' : esc((K.remotes.get(rnd.kl) || { name:'Someone' }).name) + ' is the Hollow!'}</b>` : '';
      // the Hollow hits frogs: player swings, bot walks into you
      if (inp.fire && !K.busy()) swing();
      const k = killerPos(); if (k && k.m && alive() && !k.stun && ph === 'play' && t - LOBBY > WAKE && botHitT <= 0 && Math.hypot(k.x - p.x, k.z - p.z) < 1.6 && !(hidden && Math.hypot(k.x - p.x, k.z - p.z) > 1.2)) { botHitT = 1.8; getHit('The Hollow'); }
      // heartbeat when the Hollow is near
      const red = K.hud.querySelector('.hn-red'); if (alive() && k && !k.me) { const d = Math.hypot(k.x - p.x, k.z - p.z); if (d < 24) { hbT -= dt; if (hbT <= 0) { hbT = .32 + d / 24 * .9; K.sfx('boom', .1 + (1 - d / 24) * .28); } if (red) red.style.opacity = String(clamp((24 - d) / 24, 0, 1) * .55); } else if (red) red.style.opacity = '0'; } else if (red) red.style.opacity = '0';
      // the Hollow hears lanterns being lit
      pingT -= dt; if (ro === 'k' && pingT <= 0) { pingT = 2; LAN.forEach((L, i) => { if (lp[i] > lpOld[i] + .005 && lp[i] < 1) { K.ring(new V(L.x, L.y + .1, L.z), '#ff3a3a', 5, 1); K.pop('!', new V(L.x, L.y + 4.4, L.z), '#ff5a5a', 2); } }); lpOld = lp.slice(); } else if (ro !== 'k' && pingT <= 0) { pingT = 2; lpOld = lp.slice(); }
      // me
      me.visible = !spect; me.position.copy(p); const spd = Math.hypot(v.x, v.z), want = faceT > 0 ? faceR : spd > .6 ? Math.atan2(v.x, v.z) : me.rotation.y; let dr = want - me.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); me.rotation.y += dr * Math.min(1, dt * 12); me.rotation.z = st === 1 ? 1.4 : 0; K.moveFrog(me, spd, !ground, dt);
      if (me.userData.hol) { const a = me.userData.hol.userData; for (const s of [1, -1]) a['arm' + s].rotation.x += (-.35 - a['arm' + s].rotation.x) * Math.min(1, dt * 6); me.userData.hol.rotation.z = stun > 0 ? Math.sin(now / 60) * .2 : 0; }
      // remote players: the Hollow's costume, downed frogs, hidden frogs
      for (const r of K.remotes.values()) { const g = r.g || {}, mine = g.rid === rnd.id, kk = mine && g.ro === 'k'; dress(r.mesh, kk); const gone = !mine || g.ro === 'x' || (g.st | 0) >= 2; const hid = g.hd && ro === 'k' && howl <= 0 && r.mesh.position.distanceTo(p) > 2.5; r.mesh.visible = !gone && !hid; r.mesh.rotation.z = g.st === 1 ? 1.4 : 0; if (r.tag) r.tag.visible = !kk || ro !== 's' || r.mesh.position.distanceTo(p) < 14; if (howl > 0 && g.ro === 's' && !gone && Math.random() < dt * 3) K.beam(r.mesh.position.clone(), r.mesh.position.clone().setY(r.mesh.position.y + 14), '#ff3a3a', .12, .4); }
      if (howl > 0 && Math.random() < dt * 3) for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4) K.beam(new V(m.x, m.y, m.z), new V(m.x, m.y + 14, m.z), '#ff3a3a', .12, .4);
      spawnBots(); if (mobs.boss() && rnd && !rnd.botsN && rnd.bots) rnd.botsN = [...mobs.map.values()].filter(m => m.type === 1).length; mobs.frame(dt);
      // camera behind you (spectators look around freely)
      const ad = K.aimDir(), o = new V(p.x, p.y + (ro === 'k' ? 2.6 : 1.8), p.z), q = spect ? 2 : ro === 'k' ? 6 : 5.5; let tt = q; for (let i = .6; i < q; i += .4) if (o.y - ad.y * i < hAt(o.x - ad.x * i, o.z - ad.z * i) + .35) { tt = Math.max(1, i - .4); break; } camera.position.lerp(new V().copy(o).addScaledVector(ad, -tt), Math.min(1, dt * 20)); camera.lookAt(camera.position.clone().add(ad));
      // night look
      const br = K.ow.bright; scene.fog.far = br ? 70 : ro === 'k' ? 30 : 34; hemi.intensity = br ? .9 : ro === 'k' ? .5 : .42; flame.scale.y = 1 + Math.sin(now / 90) * .12; fireL.intensity = 1.2 + Math.sin(now / 70) * .2; flyM.position.y = Math.sin(now / 1500) * .6; flyM.rotation.y = now / 20000;
      tip(tp); if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) hud();
    },
    key(c){ if (c === 'KeyQ') power(); if (c === 'KeyE' && phase() === 'lobby') K.toast('Get ready!', 'Light lanterns when the night starts', 1200); },
    tap(b){ if (b === 0) swing(); },
    state(){ const s = { x:+p.x.toFixed(2), y:+p.y.toFixed(2), z:+p.z.toFixed(2), r:+me.rotation.y.toFixed(2), a:+Math.hypot(v.x, v.z).toFixed(1), j:ground ? 0 : 1, rid:inRound() ? rnd.id : '', ro:role(), st, hp, hd:hidden ? 1 : 0, lp:lp.map(x => +x.toFixed(3)), mb:mobs.snap() }; if (amAuth() && rnd) s.A = stateA(); if (wantK) s.wk = 1; return s; },
    onPeer(r, s){ mobs.recv(r, s.mb); },
    onEv(r, e){ mobs.ev(r, e); if (!rnd) return; const g = r.g || {};
      if (e.t === 'hit' && e.c === my() && g.ro === 'k' && g.rid === rnd.id) getHit(r.name);
      if (e.t === 'rv' && e.c === my() && st === 1) { st = 0; hp = 1; K.toast('You’re back up!', r.name + ' helped you. Keep going!', 1800); K.sfx('level', .6); hud(); }
      if (e.t === 'stun' && e.c === my() && role() === 'k') { stun = 2.4; K.toast('😵 FLASHED!', r.name + ' stunned you', 1500); K.sfx('zap'); }
      if (e.t === 'stb' && mobs.boss()) for (const m of mobs.map.values()) if (m.type === 0) m.stun = 2.4;
      if (e.t === 'fl') K.burst(new V(num(e.x, -200, 200), (r.mesh.position.y || 0) + 1.2, num(e.z, -200, 200)), ['#ffffff', '#fff7c4'], 20, 8, .16);
      if (e.t === 'hw') { K.feed('👹 The Hollow howled!', 'say'); if (role() === 's') K.sfx('zap', .6); }
      if (e.t === 'sw') { const h = r.mesh.userData.hol; if (h) { h.userData['arm1'].rotation.x = -2.2; h.userData['arm-1'].rotation.x = -2.2; } K.sfx('whoosh', .4); }
      if (e.t === 'dn') K.feed('🩸 ' + r.name + ' is down! Help them up!', 'say');
      if (e.t === 'c') K.feed('👻 ' + r.name + ' was caught', 'say');
      if (e.t === 'es') K.feed('🎉 ' + r.name + ' escaped!', 'say'); },
    onLeave(r){ dress(r.mesh, false); },
    stop(){}, _t:{ p, v, LAN, mobs, hAt, get rnd(){ return rnd; }, set lp(x){ lp = x; }, get lp(){ return lp; }, get st(){ return st; }, get hp(){ return hp; }, role, phase, tNow, newNight, swing, power, getHit, skip(s){ if (rnd) rnd.t0 -= s * 1000; }, bushes, killerPos, mk(){ wantK = true; } }
  };
};
