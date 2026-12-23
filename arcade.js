/* Shared engine for the 3D arcade games in Concord (pond.js, tides.js, hop.js).
   Handles the screen, controls, frogs, effects, sounds and multiplayer. All art is made by code.

   Multiplayer: every player sends a small state about 4 times a second (host.push). It holds their
   position, a list of recent events (ev), and whatever the game adds. One player's browser, the
   "boss" (lowest id that is awake), moves the monsters and bots for everybody. */
(function(){
'use strict';
const ARC = window.ARC = { games:{} };
const num = ARC.num = (v, a, b, d = 0) => { v = +v; return v >= a && v <= b ? v : d; };
const clamp = ARC.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = ARC.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
ARC.rng = seed => { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const hash2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
ARC.noise = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), f = x - xi, g = y - yi, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

window.makeArcade = function(host){
  const T = THREE, V = T.Vector3, root = host.root, isTouch = matchMedia('(pointer:coarse)').matches;
  root.innerHTML = `<div class="a-view"></div><div class="a-top"><button class="a-b" data-x="exit">← Leave</button><b class="a-title"></b><span class="a-n"></span><i></i><button class="a-b a-own hide" data-x="own" aria-label="Owner powers">👑<span> Owner</span></button><button class="a-b" data-x="help">Help</button><button class="a-b" data-x="chat">Chat</button><button class="a-b" data-x="snd">Sound on</button></div>
    <div class="a-hud"></div><div class="a-feed" aria-live="polite"></div><div class="a-toast"></div><div class="a-hurt"></div><div class="a-cross"></div>
    <div class="a-stick"><i></i></div><div class="a-btns"></div><div class="a-click">Click to play</div><div class="a-panel hide" role="dialog"></div>
    <form class="a-chat hide"><input maxlength="160" placeholder="Say something, then press Enter" aria-label="Chat message" autocomplete="off"></form>`;
  const q = s => root.querySelector(s), view = q('.a-view'), hud = q('.a-hud'), panel = q('.a-panel'), chatF = q('.a-chat'), clickEl = q('.a-click');
  const rend = new T.WebGLRenderer({ antialias:!isTouch, powerPreference:'high-performance' }); rend.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.25 : 1.75)); view.appendChild(rend.domElement);
  const cv = rend.domElement; root.classList.toggle('touch', isTouch);
  let game = null, gid = '', scene = null, camera = null, raf = 0, last = 0, on = false, seq = 1, tick = 0, evs = [], pushT = 0, lastSt = '', lastPush = 0, sound = host.load('arcSnd', true), nolock = isTouch, K = null, lastSay = {};
  const remotes = new Map(), inp = { f:0, s:0, jump:false, fire:false, alt:false, run:false, keys:new Set(), yaw:0, pitch:0, sx:0, sy:0 };

  /* ---------- sound ---------- */
  let ac = null;
  function sfx(kind, vol = 1){ if (!sound || !on) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch (e) { return; }
    const t = ac.currentTime + .005, tone = (type, f0, f1, d, v, at = 0) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + at + d); g.gain.setValueAtTime(v * vol, t + at); g.gain.exponentialRampToValueAtTime(.0008, t + at + d); o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + d + .02); },
      hiss = (d, v, f, type = 'lowpass') => { const n = ac.createBufferSource(), b = ac.createBuffer(1, Math.ceil(ac.sampleRate * d), ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length); n.buffer = b; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = ac.createGain(); g.gain.value = v * vol; n.connect(fl).connect(g).connect(ac.destination); n.start(t); };
    ({ jump:() => tone('sine', 260, 520, .13, .12), step:() => hiss(.05, .08, 700), dig:() => hiss(.07, .22, 900), pop:() => { hiss(.1, .3, 1500); tone('triangle', 240, 90, .1, .18); }, place:() => tone('triangle', 170, 240, .08, .25), hit:() => { hiss(.08, .25, 2200); tone('square', 200, 120, .07, .08); }, hurt:() => tone('sawtooth', 220, 90, .2, .16),
      shot:() => { hiss(.11, .34, 2600); tone('square', 420, 110, .09, .09); }, boom:() => { hiss(.4, .5, 700); tone('sine', 120, 38, .4, .35); }, zap:() => tone('sawtooth', 1300, 180, .18, .1), whoosh:() => hiss(.28, .24, 1100, 'bandpass'), coin:() => { tone('square', 880, 880, .06, .07); tone('square', 1320, 1320, .12, .07, .07); }, level:() => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, .16, .14, i * .09)), chest:() => [392, 523, 659].forEach((f, i) => tone('triangle', f, f * 1.02, .13, .14, i * .07)), ribbit:() => { tone('sawtooth', 130, 210, .09, .14); tone('sawtooth', 150, 230, .12, .14, .12); }, win:() => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('square', f, f, .18, .09, i * .13)), die:() => [330, 262, 196].forEach((f, i) => tone('triangle', f, f * .92, .24, .18, i * .17)) }[kind] || (() => {}))(); }

  /* ---------- little helpers ---------- */
  const mats = {}; const mat = (c, o) => { const k = c + JSON.stringify(o || ''); return mats[k] || (mats[k] = new T.MeshLambertMaterial(Object.assign({ color:c }, o))); };
  const G = { ball:new T.SphereGeometry(1, 16, 12), lo:new T.SphereGeometry(1, 8, 6), box:new T.BoxGeometry(1, 1, 1), cyl:new T.CylinderGeometry(1, 1, 1, 14), cone:new T.ConeGeometry(1, 1, 12), ring:new T.RingGeometry(.86, 1, 40) };
  function part(to, geo, c, x, y, z, sx, sy, sz, o){ const m = new T.Mesh(G[geo], typeof c === 'string' ? mat(c, o) : c); m.position.set(x, y, z); m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); m.castShadow = true; to.add(m); return m; }
  function label(text, col = '#fff', size = 1){ const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = '700 40px Fredoka, Outfit, sans-serif'; const w = Math.min(500, Math.ceil(g.measureText(text).width) + 24); c.width = w; c.height = 56; g.font = '700 40px Fredoka, Outfit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#10201c'; g.strokeText(text, w / 2, 30, w - 14); g.fillStyle = col; g.fillText(text, w / 2, 30, w - 14); const s = new T.Sprite(new T.SpriteMaterial({ map:new T.CanvasTexture(c), depthWrite:false })); s.scale.set(w / 56 * .42 * size, .42 * size, 1); s.renderOrder = 5; return s; }
  const barTex = {}; function bar(w = 1.2, col = '#5fd35a'){ const g = new T.Group(), a = new T.Sprite(new T.SpriteMaterial({ color:'#14201d', depthWrite:false })), b = new T.Sprite(new T.SpriteMaterial({ color:col, depthWrite:false })); a.scale.set(w + .08, .17, 1); b.center.set(0, .5); b.scale.set(w, .1, 1); a.renderOrder = 4; b.renderOrder = 5; g.add(a, b); g.set = f => { b.scale.x = Math.max(.001, w * clamp(f, 0, 1)); b.center.set(w / 2 / b.scale.x, .5); }; g.set(1); return g; }

  /* ---------- frogs ---------- */
  // The Tallest Top Hat, for the owner and co-owners: 600 blocks, no fog, visible from anywhere
  function tallHat(to){ const H = 600, r = y => .3 + y / H * 1.5, add = (a, b, h, y, c) => { const m = new T.Mesh(new T.CylinderGeometry(a, b, h, 18), new T.MeshLambertMaterial({ color:c, fog:false })); m.position.y = .36 + y; to.add(m); };
    add(.52, .52, .07, 0, '#16171c'); add(r(H), r(0), H, H / 2, '#23252e'); for (let y = .1; y < H; y += y < 1 ? 14 : 28) add(r(y) + .02, r(y) + .02, y < 1 ? .12 : 3, y + (y < 1 ? 0 : 1.5), '#e5263a');
    const s = new T.Mesh(G.ball, new T.MeshBasicMaterial({ color:'#ffd23f', fog:false })); s.scale.setScalar(3); s.position.y = H + 2; to.add(s); }
  const isTall = (id, av) => !!host.tall && host.tall(id, av);
  function frog(col, scale = 1, tall){
    const g = new T.Group(), b = new T.Group(); g.add(b); const c = /^#[0-9a-f]{6}$/i.test(col) ? col : '#5fd35a', lt = '#' + new T.Color(c).lerp(new T.Color('#fffbe0'), .62).getHexString(), dk = '#' + new T.Color(c).multiplyScalar(.78).getHexString(), P = {};
    part(b, 'ball', c, 0, .62, 0, .36, .4, .32); part(b, 'ball', lt, 0, .6, .12, .27, .31, .24);
    const hd = P.hd = new T.Group(); hd.position.y = 1.02; b.add(hd); part(hd, 'ball', c, 0, .1, .02, .43, .29, .38); part(hd, 'ball', lt, 0, .02, .1, .36, .17, .32);
    for (const s of [-1, 1]) { part(hd, 'ball', c, s * .23, .36, .06, .17); part(hd, 'ball', '#ffffff', s * .24, .38, .14, .125); part(hd, 'ball', '#14201d', s * .245, .385, .225, .06); }
    part(hd, 'box', '#3a1626', 0, .035, .395, .34, .03, .05);
    P.legs = [-1, 1].map(s => { const l = new T.Group(); l.position.set(s * .22, .36, 0); part(l, 'ball', dk, 0, -.1, .02, .14, .2, .16); part(l, 'ball', c, 0, -.31, .1, .15, .06, .22); b.add(l); return l; });
    P.arms = [-1, 1].map(s => { const l = new T.Group(); l.position.set(s * .34, .82, .02); part(l, 'ball', dk, 0, -.16, .03, .09, .22, .09); part(l, 'ball', c, 0, -.36, .06, .1); b.add(l); return l; });
    P.hand = new T.Group(); P.hand.position.set(0, -.38, .1); P.arms[1].add(P.hand); P.b = b; if (tall) tallHat(hd); g.scale.setScalar(scale); g.userData.P = P; g.userData.ph = 0; g.userData.sw = 0; return g;
  }
  function moveFrog(g, speed, air, dt, aim){ const u = g.userData, P = u.P; if (!P) return; u.ph += dt * (4 + speed * 1.15); const k = Math.min(1, speed / 6), s = Math.sin(u.ph); P.legs[0].rotation.x = air ? .7 : s * k; P.legs[1].rotation.x = air ? .7 : -s * k; P.arms[0].rotation.x = air ? -2.2 : -s * k * .8; u.sw = Math.max(0, u.sw - dt * 4.2); P.arms[1].rotation.x = u.sw > 0 ? -2.5 + (1 - u.sw) * 2.2 : aim ? -1.5 : air ? -2.2 : s * k * .8; P.b.position.y = air ? 0 : Math.abs(s) * .09 * k; P.b.scale.y = air ? 1.06 : 1 + Math.sin(performance.now() / 420) * .012; }

  /* ---------- effects ---------- */
  let fx = [];
  function addFx(m, life, fn){ if (fx.length > (isTouch ? 150 : 320)) { scene.remove(m); return; } scene.add(m); fx.push({ m, t:0, life, fn }); }
  const bm = {}; const basic = c => bm[c] || (bm[c] = new T.MeshBasicMaterial({ color:c }));
  function burst(p, c, n = 10, sp = 5, size = .13, life = .55){ if (isTouch) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const m = new T.Mesh(G.box, basic(Array.isArray(c) ? c[i % c.length] : c)); m.position.copy(p); const v = new V(Math.random() - .5, Math.random() * .8, Math.random() - .5).normalize().multiplyScalar(sp * (.5 + Math.random() * .7)), s0 = size * (.6 + Math.random() * .8); addFx(m, life * (.7 + Math.random() * .5), (o, k, dt) => { v.y -= 9 * dt; o.position.addScaledVector(v, dt); o.rotation.x += dt * 7; o.scale.setScalar(Math.max(.001, s0 * (1 - k))); }); } }
  function ringFx(p, c, r, life = .5, up){ const m = new T.Mesh(G.ring, new T.MeshBasicMaterial({ color:c, transparent:true, side:T.DoubleSide, depthWrite:false })); m.position.copy(p); m.position.y += .15; if (!up) m.rotation.x = -Math.PI / 2; m.userData.own = 1; addFx(m, life, (o, k) => { o.scale.setScalar(Math.max(.01, r * Math.sqrt(k))); o.material.opacity = 1 - k; }); }
  function beam(a, b, c, w = .05, life = .13){ const d = new V().subVectors(b, a), L = d.length(); if (L < .01) return; const m = new T.Mesh(G.box, new T.MeshBasicMaterial({ color:c, transparent:true, depthWrite:false })); m.userData.own = 1; m.position.copy(a).addScaledVector(d, .5); m.lookAt(b); m.scale.set(w, w, L); addFx(m, life, (o, k) => { o.material.opacity = 1 - k; }); }
  function pop(text, p, col = '#fff', size = 1.3){ const s = label(String(text), col, size); s.material.depthTest = false; s.userData.own = 1; s.position.copy(p); s.position.x += (Math.random() - .5) * .6; addFx(s, .8, (o, k, dt) => { o.position.y += dt * 1.7; o.material.opacity = Math.min(1, (1 - k) * 2); }); }
  function runFx(dt){ for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; const k = f.t / f.life; if (k >= 1) { scene.remove(f.m); if (f.m.userData.own) { if (f.m.material.map) f.m.material.map.dispose(); f.m.material.dispose(); } fx.splice(i, 1); } else f.fn(f.m, k, dt); } }

  /* ---------- solid world for the two island games: ground height + boxes (some are ramps) ---------- */
  function makeSolids(groundAt){ const cell = 8, grid = new Map(), keys = b => { const o = []; for (let x = Math.floor(b.x0 / cell); x <= Math.floor(b.x1 / cell); x++) for (let z = Math.floor(b.z0 / cell); z <= Math.floor(b.z1 / cell); z++) o.push(x + ',' + z); return o; };
    const S = { groundAt, add(b){ for (const k of keys(b)) { if (!grid.has(k)) grid.set(k, new Set()); grid.get(k).add(b); } return b; }, del(b){ for (const k of keys(b)) grid.get(k) && grid.get(k).delete(b); },
      near(x, z, r = 1){ const o = new Set(); for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) { const c = grid.get(i + ',' + j); if (c) for (const b of c) o.add(b); } return o; },
      top(b, x, z){ if (b.ramp == null) return b.y1; const u = b.ramp === 0 ? (z - b.z0) / (b.z1 - b.z0) : b.ramp === 2 ? (b.z1 - z) / (b.z1 - b.z0) : b.ramp === 1 ? (x - b.x0) / (b.x1 - b.x0) : (b.x1 - x) / (b.x1 - b.x0); return b.y0 + clamp(u, 0, 1) * (b.y1 - b.y0); },
      floor(x, z, y, step = .65){ let h = groundAt(x, z); for (const b of S.near(x, z, .4)) { if (x < b.x0 - .3 || x > b.x1 + .3 || z < b.z0 - .3 || z > b.z1 + .3) continue; const t = S.top(b, x, z); if (t <= y + step && t > h) h = t; } return h; },
      move(p, v, dt, r = .38, tall = 1.5){ const n = Math.max(1, Math.ceil(Math.hypot(v.x, v.y, v.z) * dt / .25)), d = dt / n; let ground = false, wall = false;
        for (let i = 0; i < n; i++) { p.x += v.x * d; p.z += v.z * d;
          for (const b of S.near(p.x, p.z, r)) { if (b.ramp != null) continue; if (p.y + .6 >= b.y1 || p.y + tall <= b.y0) continue; const x0 = b.x0 - r, x1 = b.x1 + r, z0 = b.z0 - r, z1 = b.z1 + r; if (p.x <= x0 || p.x >= x1 || p.z <= z0 || p.z >= z1) continue; wall = true; const a = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z], m = Math.min(...a); if (m === a[0]) p.x = x0; else if (m === a[1]) p.x = x1; else if (m === a[2]) p.z = z0; else p.z = z1; }
          p.y += v.y * d; if (v.y > 0) for (const b of S.near(p.x, p.z, .3)) if (b.ramp == null && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y + tall > b.y0 && p.y < b.y0) { p.y = b.y0 - tall; v.y = 0; }
          const h = S.floor(p.x, p.z, p.y); if (p.y <= h + .02 && v.y <= .01) { p.y = h; v.y = 0; ground = true; } else if (v.y <= 0 && p.y - h < .4 && ground) p.y = h; }
        return { ground, wall }; },
      ray(o, d, max){ let best = max, hit = null; const step = .5; for (let t = 0; t < max; t += step * (1 + t * .02)) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < groundAt(x, z)) { best = t; break; } }
        const seen = new Set(); for (let t = 0; t <= best + cell; t += cell * .5) for (const b of S.near(o.x + d.x * t, o.z + d.z * t, .1)) { if (seen.has(b)) continue; seen.add(b); let a = 0, z = best, ok = true; for (const [oo, dd, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) { if (Math.abs(dd) < 1e-6) { if (oo < lo || oo > hi) { ok = false; break; } continue; } let t0 = (lo - oo) / dd, t1 = (hi - oo) / dd; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); z = Math.min(z, t1); if (a > z) { ok = false; break; } } if (!ok) continue; if (b.ramp != null) { let f = -1; for (let t2 = a; t2 <= z; t2 += .15) if (o.y + d.y * t2 < S.top(b, o.x + d.x * t2, o.z + d.z * t2)) { f = t2; break; } if (f < 0) continue; a = f; } if (a < best) { best = a; hit = b; } }
        return { t:best, hit }; } };
    return S; }
  function boxes(list, o){ const m = new T.InstancedMesh(G.box, new T.MeshLambertMaterial(Object.assign({ color:'#ffffff' }, o)), Math.max(1, list.length)), d = new T.Object3D(), c = new T.Color(); list.forEach((b, i) => { d.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2); d.scale.set(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(b.c || '#ffffff')); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; }
  function many(geo, col, list, o){ const m = new T.InstancedMesh(G[geo], mat(col, o), Math.max(1, list.length)), d = new T.Object3D(); list.forEach((a, i) => { d.position.set(a[0], a[1], a[2]); d.scale.set(a[3], a[4], a[5]); d.rotation.set(a[7] || 0, a[6] || 0, a[8] || 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; }
  function terrain(h, size, seg, colAt){ const g = new T.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new T.Color(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = h(x, z); p.setY(i, y); k.set(colAt(x, y, z)); c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors:true })); m.receiveShadow = true; scene.add(m); return m; }
  function light(sky, ground, sunC, shadowR){ const h = new T.HemisphereLight(sky, ground, .68), s = new T.DirectionalLight(sunC, .56); s.position.set(40, 70, 25); scene.add(h, s, s.target); if (shadowR && !isTouch) { rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap; s.castShadow = true; s.shadow.mapSize.set(1024, 1024); Object.assign(s.shadow.camera, { left:-shadowR, right:shadowR, top:shadowR, bottom:-shadowR, near:1, far:200 }); s.shadow.bias = -.0008; } return { h, s, follow(p){ s.position.set(p.x + 40, p.y + 70, p.z + 25); s.target.position.copy(p); } }; }

  /* ---------- hud ---------- */
  let toastT = 0; const toast = (a, b = '', ms = 2200) => { const e = q('.a-toast'); e.innerHTML = `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}`; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); };
  function feed(text, cls = ''){ const d = document.createElement('div'); d.className = cls; d.textContent = text; const f = q('.a-feed'); f.append(d); while (f.children.length > 6) f.firstChild.remove(); setTimeout(() => d.remove(), 7000); }
  let panelFn = null; function openPanel(html, fn){ panel.innerHTML = `<button class="a-x" data-close="1" aria-label="Close">✕</button>` + html; panel.classList.remove('hide'); panelFn = fn; inp.fire = inp.alt = false; inp.keys.clear(); resetTouch(); if (document.pointerLockElement) document.exitPointerLock(); }
  const closePanel = () => { panel.classList.add('hide'); panelFn = null; inp.keys.clear(); resetTouch(); const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); if (window.scrollY || window.scrollX) window.scrollTo(0, 0); showClick(); };
  panel.addEventListener('click', e => { if (e.target.closest('[data-close]')) return closePanel(); const b = e.target.closest('[data-p]'); if (b && panelFn) panelFn(b.dataset.p, b.dataset.v, b); });
  const showClick = () => { clickEl.style.display = !isTouch && !nolock && on && !document.pointerLockElement && panel.classList.contains('hide') && !(K && K.noClick) ? '' : 'none'; };
  const hurtFx = () => { const h = q('.a-hurt'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); sfx('hurt'); };

  /* ---------- controls ---------- */
  const busy = () => !on || !panel.classList.contains('hide') || !chatF.classList.contains('hide') || !!document.querySelector('.modal:not(.hide)');
  document.addEventListener('pointerlockchange', () => { if (!on) return; if (!document.pointerLockElement) { inp.fire = inp.alt = false; inp.keys.clear(); } showClick(); });
  const lock = () => { if (nolock || !cv.requestPointerLock) { nolock = true; showClick(); return; } try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { if (!document.pointerLockElement) { nolock = nolock || !document.hasFocus() || false; } }); } catch (e) { nolock = true; showClick(); } };
  document.addEventListener('pointerlockerror', () => { if (on) { nolock = true; showClick(); } });
  clickEl.onclick = lock;
  let drag = null, stick = null; const stEl = q('.a-stick');
  // forget any finger that was on the joystick or camera, so a lost 'finger up' can never leave you stuck
  function resetTouch(){ stick = null; drag = null; inp.sx = inp.sy = 0; inp.tj = false; stEl.classList.remove('on'); if (stEl.firstElementChild) stEl.firstElementChild.style.transform = ''; }
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { if (!on) return; e.preventDefault(); document.activeElement && document.activeElement.blur && document.activeElement.blur();
    if (e.pointerType === 'mouse') { if (busy()) return; if (!nolock && !document.pointerLockElement) { lock(); return; } if (e.button === 0) { inp.fire = true; game.tap && game.tap(0); } if (e.button === 2) { inp.alt = true; game.tap && game.tap(2); } if (nolock) drag = { id:e.pointerId, x:e.clientX, y:e.clientY }; return; }
    try { cv.setPointerCapture(e.pointerId); } catch (_) {} const r = cv.getBoundingClientRect(); if (e.clientX - r.left < r.width * .42 && (!stick || stick.id !== e.pointerId)) { stick = { id:e.pointerId, x:e.clientX, y:e.clientY }; stEl.style.left = e.clientX - r.left + 'px'; stEl.style.top = e.clientY - r.top + 'px'; stEl.classList.add('on'); } else if (!stick || stick.id !== e.pointerId) drag = { id:e.pointerId, x:e.clientX, y:e.clientY }; });
  addEventListener('pointermove', e => { if (!on) return; if (document.pointerLockElement === cv) { if (!busy()) look(e.movementX, e.movementY, .0023); return; }
    if (stick && e.pointerId === stick.id) { let x = (e.clientX - stick.x) / 46, y = (e.clientY - stick.y) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } inp.sx = x; inp.sy = -y; stEl.firstElementChild.style.transform = `translate(${x * 38}px,${y * 38}px)`; } else if (drag && e.pointerId === drag.id) { look(e.clientX - drag.x, e.clientY - drag.y, isTouch ? .0062 : .0045); drag.x = e.clientX; drag.y = e.clientY; } });
  const up = e => { if (stick && e.pointerId === stick.id) { stick = null; inp.sx = inp.sy = 0; stEl.classList.remove('on'); stEl.firstElementChild.style.transform = ''; } if (drag && e.pointerId === drag.id) drag = null; if (e.pointerType === 'mouse') { if (e.button === 0) inp.fire = false; if (e.button === 2) inp.alt = false; } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  function look(dx, dy, k){ const z = K && K.zoom || 1; inp.yaw -= clamp(dx, -300, 300) * k / z; inp.pitch = clamp(inp.pitch - clamp(dy, -300, 300) * k / z, -1.45, 1.45); }
  addEventListener('wheel', e => { if (on && !busy() && game.wheel) game.wheel(Math.sign(e.deltaY)); }, { passive:true });
  addEventListener('keydown', e => { if (!on || document.querySelector('.modal:not(.hide)')) return; if (!chatF.classList.contains('hide')) { if (e.key === 'Escape') { chatF.classList.add('hide'); e.stopImmediatePropagation(); } return; }
    if (!panel.classList.contains('hide')) { if (e.key === 'Escape' || (K.panelKey && e.code === K.panelKey)) { e.preventDefault(); e.stopImmediatePropagation(); closePanel(); } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.target.closest && root.contains(e.target) && e.target.closest('button') && (e.code === 'Space' || e.code === 'Enter') && !document.pointerLockElement) return;
    if (/^(Space|Arrow|Tab|Slash|Quote)/.test(e.code)) e.preventDefault(); if (e.code === 'Escape') return; e.stopImmediatePropagation(); if (e.code === 'Enter' || e.code === 'Slash') { e.preventDefault(); openChat(); return; } if (!e.repeat) { inp.keys.add(e.code); if (e.code === 'KeyO' && host.boss()) { ownPanel(); return; } gkey(e.code); } }, true);
  addEventListener('keyup', e => { inp.keys.delete(e.code); });
  addEventListener('blur', () => { inp.keys.clear(); inp.fire = inp.alt = false; });
  function readKeys(){ const k = inp.keys, b = busy(), h = (...a) => !b && a.some(x => k.has(x)); inp.f = clamp((h('KeyW', 'ArrowUp') ? 1 : 0) - (h('KeyS', 'ArrowDown') ? 1 : 0) + inp.sy, -1, 1); inp.s = clamp((h('KeyD', 'ArrowRight') ? 1 : 0) - (h('KeyA', 'ArrowLeft') ? 1 : 0) + inp.sx, -1, 1); inp.jump = h('Space') || !!inp.tj; inp.run = h('ShiftLeft', 'ShiftRight') || Math.hypot(inp.sx, inp.sy) > .93; if (pw.frozen) { inp.f = inp.s = 0; inp.jump = inp.fire = inp.alt = false; } }
  const gkey = c => { if (!pw.frozen && game.key) game.key(c); };
  const btns = q('.a-btns'); btns.addEventListener('contextmenu', e => e.preventDefault());
  const bdown = (e, v) => { const b = e.target.closest('[data-b]'); if (!b) return; e.preventDefault(); b.classList.toggle('on', v); const id = b.dataset.b; if (id === 'jump') inp.tj = v; else if (id === 'fire') { inp.fire = v; if (v && game.tap) game.tap(0); } else if (id === 'alt') { inp.alt = v; if (v && game.tap) game.tap(2); } else if (v) gkey(id); };
  btns.addEventListener('pointerdown', e => { const b = e.target.closest('[data-b]'); if (b) try { b.setPointerCapture(e.pointerId); } catch (_) {} bdown(e, true); }); btns.addEventListener('pointerup', e => bdown(e, false)); btns.addEventListener('pointercancel', e => bdown(e, false));
  hud.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { b.blur(); gkey(b.dataset.k); } });
  function openChat(){ if (document.pointerLockElement) document.exitPointerLock(); inp.keys.clear(); chatF.classList.remove('hide'); chatF.firstElementChild.focus(); }
  chatF.addEventListener('submit', e => { e.preventDefault(); const i = chatF.firstElementChild, t = i.value.trim(); i.value = ''; i.blur(); chatF.classList.add('hide'); if (t && host.chat(t)) feed(host.me().name + ': ' + t, 'say'); showClick(); });
  q('.a-top').addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; b.blur(); const x = b.dataset.x; if (x === 'exit') host.exit(); if (x === 'chat') openChat(); if (x === 'help') help(); if (x === 'own') ownPanel(); if (x === 'snd') { sound = !sound; host.save('arcSnd', sound); b.textContent = sound ? 'Sound on' : 'Sound off'; } });
  const help = () => openPanel(`<h2>${esc(game.title)}</h2>${isTouch ? game.helpTouch || game.help : game.help}<button class="a-go" data-close="1">Got it</button>`);

  /* ---------- owner powers ----------
     The owner and co-owners get a panel. Orders travel as events, and every player's own app checks that the
     sender really is the owner or a co-owner (host.isBoss) before it does anything. World settings live in the
     sender's state, so they last while someone in charge is in the game. */
  let pw = {}, myOw = { t:0 }, ow = { t:0 }, ownT = 'me', ownMsg = '', loneT = 0;
  const POWERS = { god:'Can’t be hurt', fly:'Fly', fast:'Super speed', strong:'Super strong', frozen:'Frozen' }, SOFT = ['say', 'heal'];
  const calcOw = () => { let b = host.boss() ? myOw : { t:0 }; for (const r of remotes.values()) { const o = r.g && r.g.ow; if (o && typeof o === 'object' && host.isBoss(r.uid) && num(o.t, 0, Date.now() + 60000) > b.t) b = o; } ow = b; };
  function setOw(k, v){ myOw = Object.assign({}, ow, { [k]:v, t:Math.max(Date.now(), (ow.t || 0) + 1) }); calcOw(); push(true); }
  function doOrder(a, v, e, who){ const o = game.own || {}; if (a === 'say') { const t = String(v).slice(0, 120); toast(t, who ? 'From ' + who : '', 6000); feed('📢 ' + t, 'say'); return; }
    if (a === 'kick') { host.exit(); host.kicked(who); return; }
    if (a === 'bring') { o.tp && o.tp(num(e.x, -2000, 2000), num(e.y, -50, 900), num(e.z, -2000, 2000), e); return; }
    if (a === 'launch') { if (o.v) o.v.set((Math.random() - .5) * 14, 30, (Math.random() - .5) * 14); if (o.launch) o.launch(); sfx('boom'); toast('WHEEEE!', '', 1200); return; }
    if (a === 'size') { pw.size = num(v, .3, 5, 1); return; }
    if (a === 'pw') { const k = v && v[0]; if (POWERS[k]) { pw[k] = !!v[1]; if (k !== 'frozen' || pw[k]) toast(pw[k] ? POWERS[k] : POWERS[k] + ': off', who ? 'From ' + who : '', 1500); } return; }
    if (o.act) o.act(a, v, e, who); }
  const order = (a, v, c, x) => send(Object.assign({ t:'own', c, a, v }, x));
  function command(a, v){ const o = game.own || {}, all = ownT === 'all', p = o.p; if (a === 'goto') { const r = remotes.get(ownT); if (r && o.tp) o.tp(r.tgt.x, r.tgt.y + .2, r.tgt.z + 1, { free:1 }); closePanel(); return; }
    if (ownT === 'me') { doOrder(a, v, {}, ''); return; } const x = a === 'bring' ? { x:+p.x.toFixed(1), y:+(p.y + .3).toFixed(1), z:+p.z.toFixed(1) } : null; order(a, v, all ? '*' : ownT, x); if (all && !['bring', 'kick', 'launch', 'pw', 'size'].includes(a)) doOrder(a, v, {}, ''); }
  function ownPanel(){ if (!host.boss()) return; const o = game.own || {}, r = remotes.get(ownT); if (!r && ownT !== 'all') ownT = 'me'; const me = ownT === 'me', y = panel.scrollTop, was = !panel.classList.contains('hide') && !!panel.querySelector('.o-p');
    const b = (p, v, l, on, c = '') => `<button data-p="${p}" data-v="${esc(v)}" class="${c}" ${on == null ? '' : `aria-pressed="${!!on}"`}>${l}</button>`, tg = (k, l) => me ? b('pw', k, l, pw[k]) : b('pw1', k, l + ' on') + b('pw0', k, l + ' off');
    openPanel(`<div class="o-p"><h2>👑 Owner powers</h2><form class="o-say"><input maxlength="120" placeholder="Big message to everyone" aria-label="Message to everyone" value="${esc(ownMsg)}"><button data-p="say">Send</button></form>
      <h3>Whole game</h3><div class="o-g">${b('ow', 'moon', 'Moon jumps', ow.moon)}${b('ow', 'fast', 'Everyone fast', ow.fast)}${(o.world || []).map(w => w[2] === 'do' ? b('all', w[0], w[1], null, w[3] || '') : b('ow', w[0] + (w[2] ? ':' + w[2] : ''), w[1], w[2] ? ow[w[0]] === w[2] : ow[w[0]])).join('')}</div>
      <h3>Who?</h3><div class="o-g o-who">${b('who', 'me', 'Me', me)}${b('who', 'all', 'Everyone', ownT === 'all')}${[...remotes.values()].map(q => b('who', q.id, esc(q.name), ownT === q.id)).join('')}</div>
      <h3>${me ? 'Give myself' : ownT === 'all' ? 'Do to everyone' : 'Do to ' + esc(r.name)}</h3><div class="o-g">${tg('god', 'Can’t be hurt')}${tg('fly', 'Fly')}${tg('fast', 'Super speed')}${tg('strong', 'Super strong')}${me ? b('iv', 1, 'Invisible', pw.iv) : ''}${b('do', 'heal', 'Heal')}${b('size', 3, 'Giant')}${b('size', .4, 'Tiny')}${b('size', 1, 'Normal size')}${(o.give || []).map((g, i) => g[0] === 'h' ? `</div><h3>${g[1]}</h3><div class="o-g">` : b('give', i, g[1])).join('')}</div>
      ${me ? '' : `<h3>Troll / control</h3><div class="o-g">${b('do', 'bring', 'Bring to me')}${ownT === 'all' ? '' : b('do', 'goto', 'Go to them')}${b('pw1', 'frozen', 'Freeze')}${b('pw0', 'frozen', 'Unfreeze')}${b('do', 'launch', 'Launch')}${b('do', 'kick', 'Kick out of game', null, 'red')}</div>`}</div>`, (p, v) => { if (!host.boss()) { closePanel(); return; }
        if (p === 'say') { const t = panel.querySelector('.o-say input').value.trim(); if (t) { ownMsg = ''; order('say', t, '*'); closePanel(); doOrder('say', t, {}, ''); } return; }
        if (p === 'who') { ownT = v; ownPanel(); return; }
        if (p === 'ow') { const [k, x] = v.split(':'); setOw(k, x ? (ow[k] === x ? '' : x) : !ow[k]); ownPanel(); return; }
        if (p === 'all') { closePanel(); order(v, 1, '*'); doOrder(v, 1, {}, ''); return; }
        if (p === 'iv') pw.iv = !pw.iv; if (p === 'pw') pw[v] = !pw[v]; if (p === 'pw1' || p === 'pw0') command('pw', [v, p === 'pw1']); if (p === 'size') command('size', +v); if (p === 'give') { const g = o.give[+v]; command(g[0], g[2] == null ? 1 : g[2]); } if (p === 'do') command(v, 1);
        if (panel.classList.contains('hide')) return; if (!me || p === 'give' || p === 'do' || p === 'size') feed('👑 Done'); ownPanel(); });
    if (was) panel.scrollTop = y; const f = panel.querySelector('.o-say'), i = f.firstElementChild; i.oninput = () => { ownMsg = i.value; }; f.onsubmit = e => { e.preventDefault(); if (e.submitter) return; panelFn && panelFn('say'); }; }
  // someone sent me an order: only listen to the owner and co-owners, and co-owners can't push the owner around
  function gotOrder(r, e){ if (!host.isBoss(r.uid) || (e.c !== '*' && e.c !== myCid())) return; const a = String(e.a); if (host.owner() && !host.isOwner(r.uid) && ['kick', 'bring', 'launch', 'size', 'pw'].includes(a)) return; doOrder(a, e.v, e, r.name); }

  /* ---------- multiplayer ---------- */
  const myCid = () => host.me().cid;
  const awake = r => performance.now() - r.fresh < 3500;
  let yieldT = 0; const runs = r => awake(r) && !(r.g && r.g.yl);   // someone who just arrived or came back listens first, so they don't bring back old monsters
  function boss(filter){ const c = myCid(), yl = performance.now() < yieldT; for (const r of remotes.values()) if (runs(r) && (yl || r.id < c) && (!filter || filter(r))) return false; return true; }   // am I the one who runs the monsters?
  const send = e => { e.n = seq++; e._t = performance.now(); evs.push(e); if (evs.length > 60) evs.shift(); pushT = Math.max(pushT, .12); };
  function push(force){ if (!on || document.hidden) return; const now = performance.now(); evs = evs.filter(e => now - e._t < 2600); const st = game.state(); st.k = gid; if (pw.size && pw.size !== 1) st.sz = pw.size; if (host.boss()) { if (pw.iv) st.iv = 1; if (myOw.t) st.ow = myOw; } if (now < yieldT) st.yl = 1; st.ev = evs.map(({ _t, ...e }) => e); const s = JSON.stringify(st); if (!force && s === lastSt && now - lastPush < 1000) return; lastSt = s; lastPush = now; st.n = ++tick; host.push(st); }
  function sync(list){ if (!on) return; const live = new Set();
    for (const p of list) { const s = p.s, g = s.g; if (s.where !== gid || !g || typeof g !== 'object' || g.k !== gid || !s.cid || s.cid === myCid()) continue; const id = String(s.cid); live.add(id); let r = remotes.get(id), first = false;
      if (!r) { first = true; const col = s.av && s.av.s; r = { id, uid:s.id, name:String(s.name || 'Frog').slice(0, 24), g:null, fresh:performance.now(), n:-1, seq:0, tgt:new V(num(g.x, -2000, 2000), num(g.y, -500, 900), num(g.z, -2000, 2000)), yaw:0, sp:0, mesh:frog(col, 1, isTall(s.id, s.av)), say:s.say && s.say.ts }; r.mesh.position.copy(r.tgt); r.tag = label(r.name); r.tag.position.y = 1.95; r.mesh.add(r.tag); scene.add(r.mesh); remotes.set(id, r); feed(r.name + ' joined'); }
      if (s.say && s.say.ts && s.say.ts !== r.say) { r.say = s.say.ts; if (host.okSay(s.say.t)) feed(r.name + ': ' + String(s.say.t).slice(0, 160), 'say'); }
      if (g.n === r.n) continue; r.n = g.n; r.fresh = performance.now(); r.g = g; r.tgt.set(num(g.x, -2000, 2000), num(g.y, -500, 900), num(g.z, -2000, 2000)); r.yaw = num(g.r, -100, 100); r.sp = num(g.a, 0, 60); r.air = !!g.j;
      const list2 = Array.isArray(g.ev) ? g.ev.slice(0, 60) : []; let mx = r.seq; for (const e of list2) { if (!e || !(+e.n > r.seq)) continue; mx = Math.max(mx, +e.n); if (!first && e.t === 'own') { try { gotOrder(r, e); } catch (err) { console.error(err); } if (!on) return; continue; } if (!first) try { game.onEv && game.onEv(r, e); } catch (err) { console.error(err); } } r.seq = mx; if (game.onPeer) try { game.onPeer(r, g, first); } catch (err) { console.error(err); } }
    for (const [id, r] of remotes) if (!live.has(id)) { scene.remove(r.mesh); remotes.delete(id); feed(r.name + ' left'); game.onLeave && game.onLeave(r); }
    calcOw(); const bs = host.boss(); q('.a-own').classList.toggle('hide', !bs); root.classList.toggle('boss', bs);
    q('.a-n').textContent = remotes.size ? remotes.size + 1 + ' playing' : 'Just you'; }
  function moveRemotes(dt){ for (const r of remotes.values()) { const m = r.mesh, far = m.position.distanceTo(r.tgt); if (far > 40) m.position.copy(r.tgt); else m.position.lerp(r.tgt, Math.min(1, dt * 7)); let d = r.yaw - m.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); m.rotation.y += d * Math.min(1, dt * 10); const sz = num(r.g && r.g.sz, .3, 5, 1); if (m.scale.x !== sz) m.scale.setScalar(sz); if (game.first) m.visible = m.position.distanceTo(camera.position) > 1.5 * sz; else if (gid === 'tides') m.visible = true; if (r.g && r.g.iv && host.isBoss(r.uid)) m.visible = false; if (!r.own) moveFrog(m, r.sp, r.air, dt, r.aim); } }

  /* monsters and bots: the boss simulates, everybody else follows along.
     o = { types:[{hp,build(mob),...}], think(mob,dt), ground(x,z,y), onDie(mob, mine) } */
  function makeMobs(o){ const map = new Map(); let nextId = 1;
    const M = { map, boss:() => boss(o.filter), mine:new Map(),
      spawn(type, x, y, z, extra){ const id = extra && extra.id || nextId++ + Math.floor(Math.random() * 1e6) * 100; return M.make(id, type, x, y, z, extra); },
      make(id, type, x, y, z, extra){ const t = o.types[type]; if (!t) return null; const m = Object.assign({ id, type, t, x, y, z, tx:x, ty:y, tz:z, r:0, hp:t.hp, max:t.hp, sp:0, cd:1, seen:performance.now() }, extra); m.mesh = t.build(m); m.mesh.position.set(x, y, z); m.bar = bar(t.w || 1.2, t.bar || '#ff5a5f'); m.bar.position.y = t.barY || 1.6; m.mesh.add(m.bar); scene.add(m.mesh); map.set(id, m); return m; },
      remove(m, died){ scene.remove(m.mesh); map.delete(m.id); if (died) { const got = M.mine.get(m.id) || 0; M.mine.delete(m.id); o.onDie && o.onDie(m, got); } },
      hit(m, d, extra){ d = Math.round(d); if (d <= 0) return; M.mine.set(m.id, (M.mine.get(m.id) || 0) + d); m.shown = Math.max(0, (m.shown == null ? m.hp : m.shown) - d); m.bar.set(m.shown / m.max); m.flash = .12; if (M.boss()) M.hurt(m, d, myCid(), extra); else send(Object.assign({ t:'h', m:m.id, d }, extra)); },
      hurt(m, d, by, extra){ if (m.hp <= 0) return; m.hp -= d; m.by = by; if (extra && extra.kx) { m.kx = num(extra.kx, -30, 30); m.kz = num(extra.kz, -30, 30); } if (extra && extra.sl) m.slow = 3; m.aggro = by; if (m.hp <= 0) { m.hp = 0; m.dead = performance.now(); M.gone(m); } },
      gone(m){ (M.dead = M.dead || []).push([m.id, performance.now()]); M.remove(m, true); },
      ev(r, e){ if (e.t === 'h' && M.boss()) { const m = map.get(+e.m); if (m) M.hurt(m, num(e.d, 0, o.maxHit || 5000), r.id, e); } },
      snap(){ if (!M.boss()) return undefined; const now = performance.now(); M.dead = (M.dead || []).filter(d => now - d[1] < 4000); return { l:[...map.values()].map(m => [m.id, m.type, Math.round(m.x * 10), Math.round(m.y * 10), Math.round(m.z * 10), Math.round(m.r * 100), Math.round(m.hp), Math.round(m.sp * 10)].concat(o.extra ? o.extra(m) : [])), d:M.dead.map(d => d[0]) }; },
      recv(r, s){ if (!s || !Array.isArray(s.l) || M.boss()) return; for (const o2 of remotes.values()) if (o2 !== r && runs(o2) && o2.id < r.id && (!o.filter || o.filter(o2))) return; const dead = new Set((Array.isArray(s.d) ? s.d : []).map(Number)), live = new Set();
        for (const a of s.l.slice(0, 60)) { if (!Array.isArray(a)) continue; const id = +a[0]; live.add(id); let m = map.get(id); const x = num(a[2], -20000, 20000) / 10, y = num(a[3], -5000, 9000) / 10, z = num(a[4], -20000, 20000) / 10; if (!m) m = M.make(id, +a[1], x, y, z); if (!m) continue; m.tx = x; m.ty = y; m.tz = z; m.tr = num(a[5], -1e4, 1e4) / 100; m.hp = num(a[6], 0, 1e7); m.shown = m.hp; m.sp = num(a[7], 0, 500) / 10; m.bar.set(m.hp / m.max); if (o.read) o.read(m, a); }
        for (const m of [...map.values()]) if (!live.has(m.id)) M.remove(m, dead.has(m.id)); },
      frame(dt){ const b = M.boss(); for (const m of [...map.values()]) { if (b) { o.think(m, dt); if (!map.has(m.id)) continue; m.tr = m.r; m.tx = m.x; m.ty = m.y; m.tz = m.z; m.mesh.position.set(m.x, m.y, m.z); m.shown = m.hp; m.bar.set(m.hp / m.max); } else { const p = m.mesh.position; p.lerp(new V(m.tx, m.ty, m.tz), Math.min(1, dt * 7)); m.x = p.x; m.y = p.y; m.z = p.z; m.r = m.tr || 0; } let d = (m.tr || 0) - m.mesh.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); m.mesh.rotation.y += d * Math.min(1, dt * 10); if (m.t.anim) m.t.anim(m, dt); m.bar.visible = m.hp < m.max || !!m.t.boss; } },
      clear(){ for (const m of [...map.values()]) M.remove(m, false); M.mine.clear(); M.dead = []; } };
    return M; }

  /* ---------- loop ---------- */
  function size(){ const w = root.clientWidth, h = root.clientHeight; if (!w || !h || !camera) return; rend.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  new ResizeObserver(() => on && size()).observe(root);
  function frame(now){ if (!on) return; raf = requestAnimationFrame(frame); if (now - last > 3000) yieldT = now + 2500; const dt = clamp((now - last) / 1000, 0, .05); last = now; readKeys(); game.frame(dt); moveRemotes(dt); if (game.own && game.own.mesh) game.own.mesh.scale.setScalar(pw.size || 1); if (!host.boss() && Object.keys(pw).length) { loneT = [...remotes.values()].some(r => host.isBoss(r.uid)) ? 0 : loneT + dt; if (loneT > 5) { pw = {}; loneT = 0; } } runFx(dt); rend.render(scene, camera); pushT += dt; if (pushT >= .25) { pushT = 0; push(); } }

  // turn: forward is where the camera looks
  const wish = sp => { sp *= (pw.fast ? 2.4 : 1) * (ow.fast ? 1.6 : 1) * (pw.fly ? 1.7 : 1); let f = inp.f, s = inp.s; const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; } const c = Math.cos(inp.yaw), n = Math.sin(inp.yaw); return { x:(-n * f + c * s) * sp, z:(-c * f - n * s) * sp, l:Math.min(1, l) }; };
  const aimDir = () => new V(-Math.sin(inp.yaw) * Math.cos(inp.pitch), Math.sin(inp.pitch), -Math.cos(inp.yaw) * Math.cos(inp.pitch));

  const flyV = (v, j, dt) => { v.y += ((j ? 11 : 0) + aimDir().y * inp.f * 17 * (pw.fast ? 2 : 1) - v.y) * Math.min(1, dt * 9); };   // flying: look up or down and go, or hold hop

  return {
    open(id){ if (on) this.close(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); gid = id; on = true; yieldT = performance.now() + 2500; scene = new T.Scene(); camera = new T.PerspectiveCamera(72, 1, .08, 900); rend.shadowMap.enabled = false; pw = {}; myOw = { t:0 }; ow = { t:0 }; ownT = 'me'; ownMsg = ''; loneT = 0; fx = []; remotes.clear(); evs = []; lastSt = ''; inp.yaw = 0; inp.pitch = 0; inp.keys.clear(); inp.fire = inp.alt = inp.tj = false; inp.sx = inp.sy = 0; hud.innerHTML = ''; q('.a-feed').innerHTML = ''; panel.classList.add('hide'); chatF.classList.add('hide'); root.className = 'g-' + id + (isTouch ? ' touch' : '');
      K = { T, V, G, scene, camera, rend, inp, hud, remotes, isTouch, q, part, mat, label, bar, frog, meFrog:() => { const m = host.me(); return frog(m.av && m.av.s, 1, isTall(m.id, m.av)); }, moveFrog, burst, ring:ringFx, beam, pop, addFx, basic, makeSolids, boxes, many, terrain, light, toast, feed, openPanel, closePanel, hurtFx, sfx, send, boss, awake, listen:ms => { yieldT = performance.now() + ms; }, makeMobs, wish, aimDir, flyV, get pw(){ return pw; }, get ow(){ return ow; }, get grav(){ return ow.moon ? .34 : 1; }, get size(){ return pw.size || 1; }, dmg:d => pw.strong ? d * 20 : d, isBoss:() => host.boss(), num, clamp, esc, busy, help, host, me:() => host.me(), myCid, load:host.load, save:(k, v) => { try { host.save(k, v); } catch (e) {} }, zoom:1, panelOpen:() => !panel.classList.contains('hide'), showClick, push:() => push(true) };
      game = ARC.games[id](K); q('.a-title').textContent = game.title; q('[data-x=snd]').textContent = sound ? 'Sound on' : 'Sound off'; btns.innerHTML = (game.btns || []).map(b => `<button data-b="${b[0]}" class="${b[2] || ''}">${b[1]}</button>`).join('');
      size(); game.start(); showClick(); if (!host.load('arcSeen-' + id, false)) { host.save('arcSeen-' + id, true); help(); } sync(host.peers()); last = performance.now(); raf = requestAnimationFrame(frame); },
    close(){ if (!on) return; try { game.stop && game.stop(); } catch (e) { console.error(e); } on = false; cancelAnimationFrame(raf); if (document.pointerLockElement) document.exitPointerLock(); scene.traverse(o => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); if (o.isSprite && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); remotes.clear(); fx = []; game = null; scene = null; rend.renderLists.dispose(); },
    sync, _t:{ get game(){ return game; }, get K(){ return K; }, inp, remotes, push:() => push(true), get pw(){ return pw; }, get ow(){ return ow; }, setOw, command, who:t => { ownT = t; }, order }
  };
};
})();
