/* HOLLOW NIGHT: one player is the killer, everyone else is a frog lost in the dark.
   Frogs light 5 lanterns to open the old gate and escape, or just survive until sunrise.
   The killer tries to catch them all first. Bots fill in when there aren't enough players.
   An original game for Concord.

   4 maps, 5 killers and 6 survivors. Everyone has HP numbers. Items lie around the map, and the owner
   can hand out the Admin Blaster, which hurts the killer. Killers that run out of HP are knocked out
   for a while. Hollow Points (💀) buy new killers and survivors: you only get them after staying in the
   night for at least 15 seconds and actually playing, so standing still or leaving early earns nothing.

   A "night" is run by one player (the lowest id that is awake). They send {id, time, killer, map, bot killer}
   in their state, and everyone else follows it. Lantern progress only goes up, so everyone keeps the
   highest number they have seen (except right after a Lantern Eater snuffs one). */
ARC.games.hollow = function(K){
  'use strict';
  const { T, V, scene, camera, inp, num, clamp, esc, part } = K, n2 = ARC.noise;
  const R = 62, LOBBY = 14, PLAY = 150, AFTER = 10, WAKE = 5, NL = 5, FILL = 5, BLEED = 20, KO = 15, ITN = 9, MINT = 15;
  const BOTN = ['Pip', 'Mossy', 'Dot', 'Bean', 'Twig', 'Puddle'], BOTC = ['#7fd37a', '#ffd23f', '#8fd8ff', '#ff9ecb', '#c79cff', '#ffb46b'];
  const my = () => K.myCid();

  /* ---------- who you can be ---------- */
  const SURV = [
    { id:'frog', n:'Frog', e:'🐸', hp:100, sp:6.2, p:0, pw:'flash', cd:35, d:'Flash: stuns the killer if it’s close and in front of you.' },
    { id:'medic', n:'Medic Newt', e:'🩹', hp:90, sp:6.2, p:120, pw:'heal', cd:30, rv:1.5, d:'Heal: +40 HP for you and friends close by. Helps friends up twice as fast.' },
    { id:'sprint', n:'Sprinter Toad', e:'👟', hp:80, sp:6.8, p:150, pw:'burst', cd:25, stam:1.7, d:'Burst: a huge speed boost for 3 seconds. Can run for longer.' },
    { id:'tinker', n:'Tinker Frog', e:'🔧', hp:100, sp:6.2, p:200, pw:'decoy', cd:30, fix:1.5, d:'Lights lanterns 50% faster. Decoy: drops a fake frog that fools the killer.' },
    { id:'tank', n:'Bullfrog', e:'🛡️', hp:160, sp:5.8, p:250, pw:'shield', cd:30, d:'Lots of HP. Shield: blocks every hit for 4 seconds.' },
    { id:'shadow', n:'Shadow Frog', e:'🌑', hp:90, sp:6.3, p:300, pw:'vanish', cd:30, d:'Vanish: turns invisible for 5 seconds.' }];
  const KILL = [
    { id:'hollow', n:'The Hollow', e:'👹', hp:1000, sp:7.6, dmg:50, p:0, pw:'howl', cd:25, d:'Howl: every frog shows up for 4 seconds.' },
    { id:'witch', n:'Mire Witch', e:'🧙', hp:800, sp:7.3, dmg:45, p:150, pw:'trap', cd:12, d:'Bog Trap: drops a trap. Frogs that step in get stuck and show up.' },
    { id:'eater', n:'Lantern Eater', e:'🏮', hp:1200, sp:7.0, dmg:50, p:250, pw:'snuff', cd:22, d:'Snuff: eats the light out of the nearest lantern and blinds frogs near it.' },
    { id:'skitter', n:'Skitter', e:'🕷️', hp:600, sp:8.2, dmg:40, p:300, pw:'dash', cd:9, d:'Fast but fragile. Dash: lunges forward and grabs whoever it hits.' },
    { id:'giant', n:'Gloom Giant', e:'🗿', hp:1600, sp:6.6, dmg:60, p:450, pw:'stomp', cd:18, d:'Huge and tough. Stomp: hits every frog close by.' }];
  const ITEMS = { band:{ n:'Bandage', e:'🩹', d:'+40 HP' }, soda:{ n:'Energy Soda', e:'🥤', d:'Full stamina and a speed boost' }, bomb:{ n:'Flash Bomb', e:'💥', d:'Stuns the killer if it’s near you' }, charm:{ n:'Lucky Charm', e:'🍀', d:'Blocks the next hit' }, sling:{ n:'Slingshot', e:'🎯', d:'Shoots the killer for 60 damage' } };
  const ITK = ['band', 'band', 'soda', 'soda', 'bomb', 'charm', 'sling', 'sling'];
  const sByI = id => SURV.find(c => c.id === id) || SURV[0], kByI = id => KILL.find(c => c.id === id) || KILL[0];

  /* ---------- your save: Hollow Points and what you own ---------- */
  const sv = Object.assign({ w:0, n:0, k:0, pts:0, own:[], sc:'frog', kc:'hollow', day:'', dp:0 }, K.load('hollow', {}) || {});
  if (!Array.isArray(sv.own)) sv.own = []; sv.pts = num(sv.pts, 0, 1e7, 0);
  const save = () => K.save('hollow', sv);
  const owns = c => !c.p || K.isBoss() || sv.own.includes(c.id);
  if (!owns(sByI(sv.sc))) sv.sc = 'frog'; if (!owns(kByI(sv.kc))) sv.kc = 'hollow';

  /* ---------- maps ---------- */
  const MAPS = [
    { n:'Hollow Swamp', seed:1313, bg:'#070a14', hemi:['#3a4a7a', '#06060c'], gc:['#0d1410', '#3a2e25', '#26402c', '#1f3727', '#1a2e22'], hill:1.1, trunk:'#2a2018', leaf:'#1c2a1e', rock:'#3a3f48', fire:['#ff7a2c', '#ffd23f', '#ff8a3c'], fly:'#d9ff7a', edge:'dead', inner:'dead', build:'cabin' },
    { n:'Moonlit Graveyard', seed:2727, bg:'#090b18', hemi:['#5a6aa0', '#08080e'], gc:['#10121a', '#3a3a44', '#2a3238', '#232b30', '#1d2428'], hill:.6, trunk:'#26221f', leaf:'#1e2a26', rock:'#55596a', fire:['#3ab0ff', '#bff0ff', '#5ac8ff'], fly:'#bfe0ff', edge:'fence', inner:'graves', build:'crypt' },
    { n:'Frostbite Woods', seed:4141, bg:'#0b1222', hemi:['#8aa8d8', '#10141c'], gc:['#b8c8d8', '#6a5a4a', '#dfe8f0', '#cdd9e4', '#c0cedb'], hill:1.4, trunk:'#3a2a1e', leaf:'#1f3a32', rock:'#a9c6e0', fire:['#ff7a2c', '#ffd23f', '#ff8a3c'], fly:'#ffffff', edge:'pine', inner:'pine', build:'logs' },
    { n:'Rustbucket Junkyard', seed:5959, bg:'#120c08', hemi:['#7a5a3a', '#0a0604'], gc:['#1a120c', '#3a2a1e', '#4a3826', '#3e2e20', '#33261a'], hill:.5, trunk:'#2a2018', leaf:'#3a2a1e', rock:'#5a4a3e', fire:['#ff5a1c', '#ffb43f', '#ff7a2c'], fly:'#ffb46b', edge:'junk', inner:'junk', build:'cars' }];

  scene.background = new T.Color('#070a14'); scene.fog = new T.Fog('#070a14', 5, 34);
  const hemi = new T.HemisphereLight('#3a4a7a', '#06060c', .42), moon = new T.DirectionalLight('#9fb0ff', .22); moon.position.set(-30, 60, 20); scene.add(hemi, moon);
  let M = null, hAt = () => 0, S = null, LAN = [], bushes = [], bars = null, gateL = null, fireY = 0, flame = null, fireL = null, flyM = null;
  const GZ = -R - .5;

  function buildMap(i){ const C = MAPS[i]; if (C.g) return C; const before = new Set(scene.children), r0 = ARC.rng(C.seed);
    const h = (x, z) => (n2(x / 18, z / 18, C.seed % 97) - .5) * C.hill + (n2(x / 6, z / 6, C.seed % 89 + 1) - .5) * .25; C.hAt = h;
    const SS = K.makeSolids(h); C.S = SS; const boxes = [], trunks = [], leaves = [], cones = [], rocks = [], tires = [], hide = [];
    K.terrain(h, 220, K.isTouch ? 70 : 110, (x, y, z) => { const q = n2(x / 5, z / 5, 7), d = Math.hypot(x, z), g = C.gc; return d > R + 2 ? g[0] : d < 7 ? g[1] : q > .62 ? g[2] : q > .35 ? g[3] : g[4]; });
    const bx = (x, y, z, w, hh, d, c, solid = true) => { const b = { x0:x - w / 2, x1:x + w / 2, y0:y, y1:y + hh, z0:z - d / 2, z1:z + d / 2, c }; boxes.push(b); if (solid) SS.add(b); return b; };
    const dead = (x, z, s) => { const y = h(x, z); SS.add({ x0:x - .35 * s, x1:x + .35 * s, y0:y - 1, y1:y + 7 * s, z0:z - .35 * s, z1:z + .35 * s }); trunks.push([x, y + 2.6 * s, z, .32 * s, 5.4 * s, .32 * s, r0() * 6, (r0() - .5) * .12, (r0() - .5) * .12]); for (let k = 0; k < 3; k++) leaves.push([x + (r0() - .5) * 2 * s, y + (4.6 + k * .9) * s, z + (r0() - .5) * 2 * s, (2 - k * .45) * s, (1.3 - k * .2) * s, (2 - k * .45) * s, 0, 0, 0]); };
    const pine = (x, z, s) => { const y = h(x, z); SS.add({ x0:x - .35 * s, x1:x + .35 * s, y0:y - 1, y1:y + 7 * s, z0:z - .35 * s, z1:z + .35 * s }); trunks.push([x, y + 1.2 * s, z, .28 * s, 2.4 * s, .28 * s, 0, 0, 0]); for (let k = 0; k < 3; k++) cones.push([x, y + (2.6 + k * 1.5) * s, z, (2.2 - k * .55) * s, (2.4 - k * .3) * s, (2.2 - k * .55) * s, r0() * 6]); };
    const pile = (x, z) => { const y = h(x, z), n = 2 + (r0() * 2 | 0); for (let k = 0; k < n; k++) { const w = 3.6 + r0(), c = ['#6a3a2a', '#3a4a5a', '#5a5a3a', '#7a2a2a', '#3a5a4a', '#4a4a52'][r0() * 6 | 0]; bx(x + (r0() - .5) * .6, y + k * 1.4, z + (r0() - .5) * .6, k % 2 ? 1.9 : w, 1.4, k % 2 ? w : 1.9, c); } };
    const tree = { dead, pine }[C.edge === 'pine' || C.inner === 'pine' ? 'pine' : 'dead'];
    // the edge of the map
    if (C.edge === 'fence') { for (let a = 0; a < 6.28; a += .045) { if (Math.abs(a - 4.712) < .07) continue; const x = Math.cos(a) * (R + .6), z = Math.sin(a) * (R + .6); bx(x, h(x, z), z, .18, 2.4, .18, '#2a2a30'); } for (let a = 0; a < 6.28; a += .2) { const d = R + 4 + r0() * 6; dead(Math.cos(a) * d, Math.sin(a) * d, 1 + r0() * .5); } }
    else if (C.edge === 'junk') { for (let a = 0; a < 6.28; a += .075) { if (Math.abs(a - 4.712) < .09) continue; const x = Math.cos(a) * (R + 2), z = Math.sin(a) * (R + 2); bx(x, h(x, z) - .2, z, 5, 3 + r0() * 3, 5, ['#4a2e22', '#2e3a44', '#5a4a2a', '#3a3a3e'][r0() * 4 | 0]); } }
    else for (let a = 0; a < 6.28; a += .16) { const d = R + 1 + r0() * 6; if (Math.abs(a - 4.712) < .14) continue; tree(Math.cos(a) * d, Math.sin(a) * d, 1 + r0() * .5); }
    // the inside
    const free = (x, z) => !(Math.abs(x) < 6 && z < -R + 14) && Math.hypot(x, z) > 9;
    if (C.inner === 'graves') { for (let k = 0, n = 0; k < 600 && n < 90; k++) { const x = (r0() - .5) * 2 * (R - 8), z = (r0() - .5) * 2 * (R - 8); if (Math.hypot(x, z) > R - 6 || !free(x, z)) continue; n++; const t = r0(); if (t < .7) bx(x, h(x, z) - .1, z, .9, 1 + r0() * .5, .28, ['#6a6e78', '#5a5e68', '#7a7e88'][r0() * 3 | 0]); else { bx(x, h(x, z) - .1, z, .22, 2, .22, '#5a5e68'); bx(x, h(x, z) + 1.3, z, 1, .22, .22, '#5a5e68', false); } } for (let k = 0; k < 14; k++) { const a = r0() * 6.28, d = 12 + r0() * (R - 16); dead(Math.cos(a) * d, Math.sin(a) * d, .8 + r0() * .4); } }
    else if (C.inner === 'junk') { for (let k = 0, n = 0; k < 400 && n < 26; k++) { const a = r0() * 6.28, d = 11 + r0() * (R - 15), x = Math.cos(a) * d, z = Math.sin(a) * d; if (!free(x, z)) continue; n++; pile(x, z); } for (let k = 0; k < 24; k++) { const a = r0() * 6.28, d = 9 + r0() * (R - 12), x = Math.cos(a) * d, z = Math.sin(a) * d; for (let j = 0; j < 3; j++) tires.push([x, h(x, z) + .2 + j * .38, z, .7, .36, .7, r0()]); } }
    else for (let k = 0, n = 0; k < 400 && n < 46; k++) { const a = r0() * 6.28, d = 10 + r0() * (R - 14), x = Math.cos(a) * d, z = Math.sin(a) * d; if (!free(x, z)) continue; n++; tree(x, z, .8 + r0() * .5); }
    // hiding spots: bushes, snowy shrubs, hedges or scrap heaps
    for (let k = 0; k < 22; k++) { const a = r0() * 6.28, d = 12 + r0() * (R - 16), x = Math.cos(a) * d, z = Math.sin(a) * d, s = 1.3 + r0() * .5; hide.push({ x, z, s }); leaves.push([x, h(x, z) + s * .55, z, s * 1.15, s * .8, s * 1.15, 0, 0, 0]); }
    for (let k = 0; k < 30; k++) { const a = r0() * 6.28, d = 8 + r0() * (R - 10), x = Math.cos(a) * d, z = Math.sin(a) * d, s = .4 + r0() * .9; rocks.push([x, h(x, z) + s * .2, z, s, s * .6, s * .8, r0() * 6]); }
    // buildings that block the killer's view
    const house = (x, z, rot, c, roof, w = 7, d = 6, hh = 3) => { const y = h(x, z) - .2; const P = [[0, -d / 2, w, .4], [-w / 2, 0, .4, d], [w / 2, -1.2, .4, d - 2.4]]; for (const [ox, oz, ww, dd] of P) { const rx = rot ? oz : ox, rz = rot ? ox : oz; bx(x + rx, y, z + rz, rot ? dd : ww, hh, rot ? ww : dd, c); } bx(x + (rot ? 0 : -1.5), y, z + (rot ? -1.5 : d / 2), rot ? .4 : 4, hh * .6, rot ? 4 : .4, c); bx(x, y + hh, z, w + 1, .35, d + 1, roof, false); };
    const SP = [[-26, 14, 0], [30, -10, 1], [6, 34, 0], [-20, -30, 1]];
    if (C.build === 'cabin') SP.forEach(([x, z, r]) => house(x, z, r, '#3b2c22', '#241a14'));
    if (C.build === 'crypt') SP.forEach(([x, z, r]) => { house(x, z, r, '#4a4c56', '#33343c', 6, 6, 3.6); const y = h(x, z) + 3.6; bx(x, y + .35, z, 1.2, 1.4, 1.2, '#3a3b44', false); bx(x, y + 1.5, z, .3, 1.2, .3, '#6a6e78', false); bx(x, y + 1.9, z, .9, .3, .3, '#6a6e78', false); });
    if (C.build === 'logs') SP.forEach(([x, z, r]) => house(x, z, r, '#5a3c28', '#e8f0f6'));
    if (C.build === 'cars') SP.forEach(([x, z, r]) => { house(x, z, r, '#5a4a3e', '#3a2e24', 8, 6, 3.2); pile(x + (r ? 7 : 0), z + (r ? 0 : 7)); });
    for (let k = 0; k < 9; k++) { const a = 2.2 + k * .14, x = Math.cos(a) * 44, z = Math.sin(a) * 44; if (k % 3 !== 2) bx(x, h(x, z), z, 2.4, 1.3, .25, C.build === 'crypt' ? '#2a2a30' : '#4a3a2c'); }
    for (let k = 0; k < 7; k++) { const a = 5.4 + k * .14, x = Math.cos(a) * 24, z = Math.sin(a) * 24; if (k % 3 !== 1) bx(x, h(x, z), z, .25, 1.3, 2.4, C.build === 'crypt' ? '#2a2a30' : '#4a3a2c'); }
    K.many('cyl', C.trunk, trunks); K.many('ball', C.leaf, leaves); K.many('ball', C.rock, rocks); if (cones.length) K.many('cone', C.leaf, cones); if (tires.length) K.many('cyl', '#18181a', tires); K.boxes(boxes);
    if (C.edge === 'pine') K.many('cone', '#eef4fa', cones.map(a => [a[0], a[1] + a[4] * .32, a[2], a[3] * .55, a[4] * .4, a[5] * .55, a[6]]));
    // fireflies, ghost lights, snow or sparks
    C.flyM = K.many('ball', C.fly, Array.from({ length:C.edge === 'pine' ? 90 : 40 }, () => [(r0() - .5) * 110, 1 + r0() * (C.edge === 'pine' ? 9 : 3), (r0() - .5) * 110, .06, .06, .06]), { emissive:C.fly });
    // the fire in the middle
    const fy = C.fireY = h(0, 0);
    if (C.build === 'cars') { part(scene, 'cyl', '#3a3a40', 0, fy + .6, 0, .9, 1.2, .9); } else for (let k = 0; k < 8; k++) { const a = k * .785; part(scene, 'box', C.build === 'crypt' ? '#4a4c56' : '#5a4636', Math.cos(a) * 1.2, fy + .1, Math.sin(a) * 1.2, .5, .25, .5); }
    const fl = new T.Group(); part(fl, 'cone', K.basic(C.fire[0]), 0, .5, 0, .55, 1.1, .55); part(fl, 'cone', K.basic(C.fire[1]), 0, .4, 0, .3, .7, .3); fl.position.set(0, fy + (C.build === 'cars' ? 1.2 : 0), 0); scene.add(fl); C.flame = fl;
    const fL = new T.PointLight(C.fire[2], 1.3, 16, 1.4); fL.position.set(0, fy + 1.5, 0); scene.add(fL); C.fireL = fL;
    for (let k = 0; k < 6; k++) { const a = k * 1.047 + .5; part(scene, 'box', C.build === 'crypt' ? '#3a3b44' : '#4a3628', Math.cos(a) * 4, fy + .25, Math.sin(a) * 4, 1.6, .5, .5).rotation.y = -a; }
    // lanterns
    C.LAN = Array.from({ length:NL }, (_, k) => { const a = k / NL * 6.28 + .45, d = 30 + (k % 2) * 12, x = Math.cos(a) * d, z = Math.sin(a) * d, y = h(x, z), g = new T.Group(); g.position.set(x, y, z);
      part(g, 'cyl', '#2b2b30', 0, 1.6, 0, .12, 3.2, .12); part(g, 'box', '#2b2b30', .4, 3.15, 0, .9, .1, .1); const glass = part(g, 'box', '#3a3a40', .8, 2.7, 0, .5, .7, .5); part(g, 'box', '#1d1d22', .8, 3.1, 0, .6, .12, .6);
      const ring = new T.Mesh(K.G.ring, new T.MeshBasicMaterial({ color:'#ffcc66', transparent:true, opacity:.5, side:T.DoubleSide, depthWrite:false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .12; ring.scale.setScalar(.01); g.add(ring);
      SS.add({ x0:x - .2, x1:x + .2, y0:y, y1:y + 3.3, z0:z - .2, z1:z + .2 }); scene.add(g); const l = K.label('Lantern ' + (k + 1), '#ffe0a0', 1.1); l.position.set(.8, 3.7, 0); g.add(l); return { x, z, y, g, glass, ring, light:null, lit:false }; });
    // the gate out
    const gate = new T.Group(); gate.position.set(0, h(0, GZ), GZ); for (const s of [-1, 1]) { part(gate, 'box', '#2a2a2e', s * 3.4, 2.2, 0, .7, 4.4, .7); SS.add({ x0:s * 3.4 - .35, x1:s * 3.4 + .35, y0:-2, y1:5, z0:GZ - .35, z1:GZ + .35 }); } part(gate, 'box', '#2a2a2e', 0, 4.5, 0, 7.6, .5, .6);
    const br = new T.Group(); for (let k = -2; k <= 2; k++) part(br, 'box', '#55555c', k * 1.15, 2, 0, .14, 4, .14); part(br, 'box', '#55555c', 0, 3.4, 0, 6, .14, .14); part(br, 'box', '#55555c', 0, .7, 0, 6, .14, .14); gate.add(br); scene.add(gate); C.bars = br;
    const gL = new T.PointLight('#9fffb0', 0, 14, 1.4); gL.position.set(0, gate.position.y + 3, GZ + 2); scene.add(gL); C.gateL = gL; { const l = K.label('EXIT', '#9fffb0', 2); l.position.set(0, 5.4, 0); gate.add(l); }
    C.bushes = hide;
    // put it all in one group so the map can be hidden
    const grp = new T.Group(); for (const c of [...scene.children]) if (!before.has(c)) grp.add(c); scene.add(grp); C.g = grp; return C; }
  function useMap(i){ i = (i | 0) % MAPS.length; const C = buildMap(i); if (M === C) return; M = C; hAt = C.hAt; S = C.S; LAN = C.LAN; bushes = C.bushes; bars = C.bars; gateL = C.gateL; fireY = C.fireY; flame = C.flame; fireL = C.fireL; flyM = C.flyM;
    MAPS.forEach(x => { if (x.g) x.g.visible = x === C; }); scene.background.set(C.bg); scene.fog.color.set(C.bg); hemi.color.set(C.hemi[0]); hemi.groundColor.set(C.hemi[1]); }
  useMap(0);

  /* ---------- how killers and survivors look ---------- */
  function costume(kid){ const g = new T.Group(), arm = (s, col, claw, y = 1.6, len = 1.1) => { const a = new T.Group(); a.position.set(s * .55, y, .05); part(a, 'cyl', col, 0, -len / 2, 0, .1, len, .1); for (let k = -1; k <= 1; k++) part(a, 'cone', claw, k * .06, -len - .1, .05, .03, .28, .03).rotation.x = Math.PI; a.rotation.x = -.35; g.add(a); g.userData['arm' + s] = a; };
    let eye = '#ff2a2a';
    if (kid === 'witch') { part(g, 'cone', '#16240f', 0, .95, 0, .8, 2.1, .75); const hd = new T.Group(); hd.position.set(0, 2.05, .05); g.add(hd); part(hd, 'ball', '#7fae5a', 0, 0, 0, .38, .44, .38); part(hd, 'cone', '#7fae5a', 0, -.05, .42, .07, .3, .07).rotation.x = 1.4; part(hd, 'cyl', '#101a0c', 0, .3, 0, .75, .06, .75); part(hd, 'cone', '#101a0c', .05, .85, -.05, .36, 1.1, .36).rotation.z = -.15; for (const s of [-1, 1]) part(hd, 'ball', K.basic('#e8ff3a'), s * .14, .06, .32, .06); eye = '#b6ff3a'; [-1, 1].forEach(s => arm(s, '#16240f', '#7fae5a')); }
    else if (kid === 'eater') { part(g, 'ball', '#2a1a10', 0, 1.1, 0, .95, 1.05, .85); part(g, 'ball', K.basic('#ffb84d'), 0, 1.0, .62, .38, .42, .3); const hd = new T.Group(); hd.position.set(0, 2.2, .05); g.add(hd); part(hd, 'ball', '#3a2a20', 0, 0, 0, .5, .45, .45); part(hd, 'box', '#000000', 0, -.12, .38, .5, .14, .06); for (let k = -2; k <= 2; k++) part(hd, 'cone', '#f0e6c8', k * .09, -.05, .42, .03, .1, .03).rotation.x = Math.PI; for (const s of [-1, 1]) part(hd, 'ball', K.basic('#ffcc33'), s * .18, .1, .38, .07); eye = '#ffb84d'; [-1, 1].forEach(s => arm(s, '#2a1a10', '#d8c8a8', 1.7)); }
    else if (kid === 'skitter') { part(g, 'ball', '#0e0e12', 0, 1.0, 0, .5, .45, .75); const hd = new T.Group(); hd.position.set(0, 1.35, .7); g.add(hd); part(hd, 'ball', '#16161c', 0, 0, 0, .34, .3, .34); for (let k = 0; k < 6; k++) part(hd, 'ball', K.basic('#ff2a2a'), (k % 3 - 1) * .12, .08 + (k > 2 ? .1 : 0), .3, .04);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const l = new T.Group(); l.position.set(s * .4, 1.05, (k - 1) * .4); part(l, 'cyl', '#0e0e12', s * .45, .2, 0, .06, 1, .06).rotation.z = -s * 1; part(l, 'cyl', '#0e0e12', s * .9, -.45, 0, .05, 1, .05).rotation.z = s * .35; g.add(l); } [-1, 1].forEach(s => arm(s, '#0e0e12', '#cfc8b8', 1.2, .9)); }
    else if (kid === 'giant') { part(g, 'box', '#4a4a52', 0, 1.1, 0, 1.4, 1.8, .9); part(g, 'box', '#3a3a42', 0, .25, 0, 1.1, .6, .8); const hd = new T.Group(); hd.position.set(0, 2.35, .05); g.add(hd); part(hd, 'box', '#55555e', 0, 0, 0, .8, .8, .7); part(hd, 'box', '#2a2a30', 0, .32, 0, .9, .2, .8); for (const s of [-1, 1]) part(hd, 'box', K.basic('#b46bff'), s * .2, .05, .36, .16, .08, .04); eye = '#b46bff'; [-1, 1].forEach(s => arm(s * 1.4, '#4a4a52', '#2a2a30', 1.9, 1.5)); g.userData.arm1 = g.userData['arm1.4']; g.userData['arm-1'] = g.userData['arm-1.4']; g.scale.setScalar(1.4); }
    else { part(g, 'cone', '#110c18', 0, .95, 0, .75, 2.1, .7); part(g, 'ball', '#1a1222', 0, 1.75, 0, .55, .5, .5); const hd = new T.Group(); hd.position.set(0, 2.15, .05); g.add(hd);
      part(hd, 'ball', '#d9d2c2', 0, 0, 0, .42, .5, .4); for (const s of [-1, 1]) { part(hd, 'ball', '#000000', s * .15, .08, .3, .11, .14, .08); part(hd, 'ball', K.basic('#ff2a2a'), s * .15, .08, .36, .045); part(hd, 'cone', '#3a2a2a', s * .32, .45, -.05, .07, .5, .07).rotation.z = -s * .5; } part(hd, 'box', '#000000', 0, -.22, .34, .22, .05, .04); [-1, 1].forEach(s => arm(s, '#110c18', '#cfc8b8')); }
    const l = new T.PointLight(eye, .9, 6, 2); l.position.set(0, 2.2, .6); g.add(l); return g; }
  const dress = (mesh, kid) => { const u = mesh.userData; kid = kid || ''; if ((u.holK || '') === kid) return; if (u.hol) { mesh.remove(u.hol); u.hol = null; } u.holK = kid; if (kid) { u.hol = costume(kid); mesh.add(u.hol); if (u.P) u.P.b.visible = false; } else if (u.P) u.P.b.visible = true; };
  function accFor(sid){ const g = new T.Group();
    if (sid === 'medic') { part(g, 'box', '#ffffff', 0, .2, 0, .84, .1, .74); part(g, 'box', K.basic('#ff2a2a'), 0, .2, .38, .16, .05, .02); part(g, 'box', K.basic('#ff2a2a'), 0, .2, .38, .05, .16, .02); }
    else if (sid === 'sprint') { part(g, 'box', '#ff3a3a', 0, .2, 0, .86, .1, .76); part(g, 'box', '#ff3a3a', -.1, .16, -.42, .08, .22, .04).rotation.z = .5; }
    else if (sid === 'tinker') { for (const s of [-1, 1]) { part(g, 'cyl', '#c9a227', s * .24, .38, .2, .13, .08, .13).rotation.x = Math.PI / 2; part(g, 'cyl', K.basic('#9fe8ff'), s * .24, .38, .25, .09, .02, .09).rotation.x = Math.PI / 2; } part(g, 'box', '#3a2a1e', 0, .38, 0, .9, .06, .8); }
    else if (sid === 'tank') { part(g, 'ball', '#6b7a5a', 0, .25, 0, .48, .32, .44); part(g, 'box', '#55624a', 0, .14, .3, .7, .06, .2); }
    else if (sid === 'shadow') { part(g, 'cone', '#2a1a3a', 0, .32, -.05, .55, .7, .5); }
    return g; }
  const wear = (mesh, sid) => { const u = mesh.userData; sid = sid || ''; if ((u.accK || '') === sid) return; if (u.acc && u.acc.parent) u.acc.parent.remove(u.acc); u.acc = null; u.accK = sid; if (sid && sid !== 'frog' && u.P && u.P.hd) { u.acc = accFor(sid); u.P.hd.add(u.acc); } };

  /* ---------- the night ---------- */
  let rnd = null, myRid = '', lastK = '', wantK = false, nightN = 0, lastMp = 0;
  const peers = () => [...K.remotes.values()].filter(r => K.awake(r) && r.g);
  const amAuth = () => !peers().some(r => r.id < my());
  const tNow = () => rnd ? (performance.now() - rnd.t0) / 1000 : 0;
  const phase = () => { if (!rnd) return 'wait'; const t = tNow(); if (rnd.ed) return 'end'; return t < LOBBY ? 'lobby' : t < LOBBY + PLAY ? 'play' : 'end'; };
  const left = () => rnd ? Math.max(0, LOBBY + PLAY - tNow()) : 0;
  const inRound = () => rnd && myRid === rnd.id;
  const role = () => !inRound() ? 'x' : rnd.kl === my() ? 'k' : 's';
  let forceMp = -1;
  function newNight(){ const c = [my(), ...peers().map(r => r.id)], want = peers().filter(r => r.g.wk).map(r => r.id); if (wantK) want.unshift(my()); let kl = 'b';
    if (c.length >= 2) { let pool = want.length ? want : c.filter(x => x !== lastK); if (!pool.length) pool = c; kl = pool[Math.floor(Math.random() * pool.length)]; }
    let mp = forceMp >= 0 ? forceMp : Math.floor(Math.random() * MAPS.length); if (forceMp < 0 && mp === lastMp && nightN) mp = (mp + 1) % MAPS.length; forceMp = -1;
    lastK = kl; nightN++; adopt({ id:Math.random().toString(36).slice(2, 9), te:0, kl, ed:0, n:nightN, mp, bk:Math.floor(Math.random() * KILL.length) }); }
  function adopt(A){ const t0 = performance.now() - num(A.te, 0, 9999) * 1000;
    if (!rnd || rnd.id !== A.id) { rnd = { id:String(A.id).slice(0, 12), t0, kl:String(A.kl || 'b').slice(0, 40), ed:num(A.ed, 0, 9999), n:num(A.n, 0, 1e6, 1), mp:num(A.mp, 0, MAPS.length - 1, 0) | 0, bk:num(A.bk, 0, KILL.length - 1, 0) | 0 }; nightN = Math.max(nightN, rnd.n); lastK = rnd.kl; lastMp = rnd.mp; useMap(rnd.mp); resetNight(); const t = tNow(); if (t < LOBBY + 12) { myRid = rnd.id; toLobby(); } else { myRid = ''; spectate(); K.toast('A night is going on', 'Watch until the next one starts', 2600); } return; }
    if (Math.abs(rnd.t0 - t0) > 1500) rnd.t0 = t0; rnd.kl = String(A.kl || 'b').slice(0, 40); if (A.ed && !rnd.ed) rnd.ed = num(A.ed, 0, 9999); }
  const stateA = () => rnd && { id:rnd.id, te:+tNow().toFixed(1), kl:rnd.kl, ed:rnd.ed, n:rnd.n, mp:rnd.mp, bk:rnd.bk };

  /* ---------- me ---------- */
  const p = new V(0, hAt(0, 6) + .2, 6), v = new V(); const me = K.meFrog(); scene.add(me);
  const myL = new T.PointLight('#ffd99a', 1.2, 13, 1.5); myL.position.set(0, 1.8, .3); me.add(myL);
  const bub = new T.Mesh(new T.SphereGeometry(1.1, 16, 12), new T.MeshBasicMaterial({ color:'#8fd8ff', transparent:true, opacity:.25, depthWrite:false })); bub.position.y = .8; bub.visible = false; me.add(bub);
  let cS = sByI(sv.sc), cK = kByI(sv.kc), hp = 100, mhp = 100, st = 0 /* 0 up, 1 down, 2 caught, 3 escaped */, bleed = 0, boost = 0, stam = 1, tired = false, ground = false, wasJ = false, cd = 0, swingT = 0, stun = 0, hitCd = 0, fixT = 0, rv = null, faceR = 0, faceT = 0, howl = 0, spect = false, lp = new Array(NL).fill(0), lpOld = new Array(NL).fill(0), snT = new Array(NL).fill(0), result = null, hbT = 0, pingT = 0, hidden = false, botHitT = 0;
  let kh = 1000, ko = 0, shield = 0, vanish = 0, root = 0, dark = 0, dashT = 0, dashHit = new Set(), item = '', charm = false, gun = false, gunCd = 0, taken = new Set(), itemsG = null, itemSp = [], traps = [], decoys = [];
  let aliveT = 0, moved = 0, lastIn = 0, bonus = { lit:0, rv:0, hit:0, catch:0, stun:0 };
  function resetNight(){ lp = new Array(NL).fill(0); lpOld = new Array(NL).fill(0); snT = new Array(NL).fill(0); result = null; cS = sByI(sv.sc); cK = kByI(sv.kc); mhp = cS.hp; hp = mhp; st = 0; bleed = 0; boost = 0; stam = 1; cd = 0; stun = 0; rv = null; howl = 0; kh = cK.hp; ko = 0; shield = 0; vanish = 0; root = 0; dark = 0; dashT = 0; item = ''; charm = false;
    aliveT = 0; moved = 0; bonus = { lit:0, rv:0, hit:0, catch:0, stun:0 }; LAN.forEach(L => setLit(L, false)); bars.position.y = 0; gateL.intensity = 0; if (mobs.boss()) mobs.clear(); traps.forEach(t => scene.remove(t.mesh)); traps = []; decoys.forEach(d => scene.remove(d.mesh)); decoys = []; makeItems(); }
  function toLobby(){ spect = false; const a = Math.random() * 6.28; p.set(Math.cos(a) * 4.5, hAt(Math.cos(a) * 4.5, Math.sin(a) * 4.5) + .3, Math.sin(a) * 4.5); v.set(0, 0, 0); inp.yaw = Math.atan2(p.x, p.z); }
  function spectate(){ spect = true; p.y = Math.max(p.y, hAt(p.x, p.z) + 6); }
  function startPlay(){ if (!inRound()) return; cS = sByI(sv.sc); cK = kByI(sv.kc); mhp = cS.hp; hp = mhp; kh = cK.hp;
    if (role() === 'k') { p.set(0, fireY + .3, 0); K.toast('You are ' + cK.n.toUpperCase(), cK.e + ' ' + kh + ' HP. Catch every frog before sunrise. You wake up in ' + WAKE + ' seconds…', 4200); }
    else { const r = ARC.rng([...my()].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7) + rnd.n), a = r() * 6.28, d = 22 + r() * 22, x = Math.cos(a) * d, z = Math.sin(a) * d; p.set(x, hAt(x, z) + .3, z); inp.yaw = Math.atan2(x, z) + Math.PI; K.toast('RUN AND HIDE', cS.e + ' ' + cS.n + ' · ' + hp + ' HP. Light all ' + NL + ' lanterns to open the gate, or survive until sunrise.', 4200); } v.set(0, 0, 0); K.sfx('boom', .6); }
  const alive = () => role() === 's' && st < 2 && !spect;
  function getHit(by, dmg){ if (!alive() || K.pw.god) return; if (shield > 0) { K.sfx('zap', .5); K.pop('BLOCKED', new V(p.x, p.y + 2.2, p.z), '#8fd8ff', 1.6); return; } if (charm) { charm = false; K.sfx('zap', .5); K.toast('🍀 Lucky!', 'Your charm blocked the hit', 1500); return; }
    dmg = Math.round(dmg || 50); K.hurtFx(); K.sfx('hurt'); if (st === 1) { caught(by); return; } hp -= dmg; K.pop('-' + dmg, new V(p.x, p.y + 2.2, p.z), '#ff5a5a', 1.8);
    if (hp <= 0) { hp = 0; st = 1; bleed = BLEED; K.toast('You’re down!', 'Crawl to a friend so they can help you up. ' + BLEED + ' seconds…', 2600); K.send({ t:'dn' }); } else { boost = 2.4; K.toast('You got hit! -' + dmg, 'RUN! ' + hp + ' HP left.', 1800); } hud(); }
  function caught(by){ st = 2; K.sfx('die'); K.toast('You were caught', (by ? by + ' got you. ' : '') + 'You can watch the rest of the night.', 3000); K.send({ t:'c' }); spectate(); hud(); }
  function setLit(L, on){ if (L.lit === on) return; L.lit = on; L.glass.material = on ? K.basic('#ffcc66') : K.mat('#3a3a40'); if (on) { L.light = new T.PointLight('#ffb84d', 1.4, 18, 1.4); L.light.position.set(.8, 2.7, 0); L.g.add(L.light); K.burst(new V(L.x + .8, L.y + 2.7, L.z), ['#ffcc66', '#fff2c4'], 24, 6); K.sfx('level', .6); } else if (L.light) { L.g.remove(L.light); L.light = null; } }
  const gateOpen = () => lp.every(x => x >= 1);

  /* ---------- items on the ground ---------- */
  function makeItems(){ if (itemsG) scene.remove(itemsG); itemsG = new T.Group(); scene.add(itemsG); taken = new Set(); itemSp = []; if (!rnd) return; const r = ARC.rng([...rnd.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 3));
    for (let i = 0; i < ITN; i++) { const a = r() * 6.28, d = 10 + r() * (R - 14), x = Math.cos(a) * d, z = Math.sin(a) * d, k = ITK[Math.floor(r() * ITK.length)], g = new T.Group(); g.position.set(x, hAt(x, z) + .6, z);
      part(g, 'box', K.basic('#fff2c4'), 0, 0, 0, .5, .5, .5); const l = K.label(ITEMS[k].e, '#ffffff', 1.3); l.position.y = .9; g.add(l); const lt = new T.PointLight('#fff2c4', .6, 4, 2); g.add(lt); itemsG.add(g); itemSp.push({ x, z, k, g }); } }
  function takeItem(i, mine){ const it = itemSp[i]; if (!it || taken.has(i)) return; taken.add(i); it.g.visible = false; if (mine) { item = it.k; K.sfx('coin', .6); K.toast(ITEMS[it.k].e + ' ' + ITEMS[it.k].n, ITEMS[it.k].d + '. Press ' + (K.isTouch ? 'Item' : 'F') + ' to use it.', 2200); K.send({ t:'pk', i }); hud(); } }
  function useItem(){ if (!item || !alive() || st === 1 || phase() !== 'play') return; const k = item; item = '';
    if (k === 'band') { hp = Math.min(mhp, hp + 40); K.sfx('level', .5); K.pop('+40', new V(p.x, p.y + 2.2, p.z), '#7fff7a', 1.8); }
    if (k === 'soda') { stam = 1; tired = false; boost = 4; K.sfx('jump', .5); }
    if (k === 'bomb') { K.burst(new V(p.x, p.y + 1.2, p.z), ['#ffffff', '#fff7c4'], 40, 10, .18); K.ring(new V(p.x, p.y, p.z), '#fffbe0', 9, .5); K.sfx('zap'); K.send({ t:'fl', x:+p.x.toFixed(1), z:+p.z.toFixed(1) }); const kp = killerPos(); if (kp && !kp.me && Math.hypot(kp.x - p.x, kp.z - p.z) < 9) { stunKiller(kp); bonus.stun++; } }
    if (k === 'charm') { charm = true; K.sfx('coin', .5); }
    if (k === 'sling') shoot(60, 30, .93, '#ffd23f');
    hud(); }

  /* ---------- hurting the killer ---------- */
  function stunKiller(kp){ if (kp.m) { if (mobs.boss()) kp.m.stun = 2.4; else K.send({ t:'stb' }); } else K.send({ t:'stun', c:rnd.kl }); K.toast('FLASH!', 'The killer is stunned. RUN!', 1500); }
  function shoot(dmg, range, cone, col){ const d = K.aimDir(), o = new V(p.x, p.y + 1.3, p.z), kp = killerPos(); let end = o.clone().addScaledVector(d, range);
    if (kp && !kp.me) { const ky = (kp.y != null ? kp.y : hAt(kp.x, kp.z)) + 1.4, a = new V(kp.x - o.x, ky - o.y, kp.z - o.z), r = a.length(); if (r < range && a.dot(d) / (r || 1) > cone) { end = new V(kp.x, ky, kp.z); hurtKiller(kp, dmg); K.burst(end, [col, '#ffffff'], 16, 6); } }
    K.beam(o, end, col, .1, .25); K.sfx('zap', .5); K.send({ t:'gs', x:+o.x.toFixed(1), y:+o.y.toFixed(1), z:+o.z.toFixed(1), a:+end.x.toFixed(1), b:+end.y.toFixed(1), c2:+end.z.toFixed(1), col }); }
  function hurtKiller(kp, n){ K.pop('-' + n, new V(kp.x, (kp.y || hAt(kp.x, kp.z)) + 3.4, kp.z), '#ffd23f', 2); if (kp.m) { if (mobs.boss()) hurtBot(kp.m, n, K.me().name); else K.send({ t:'dkb', dm:n }); } else if (kp.r) K.send({ t:'dk', c:rnd.kl, dm:n }); }
  function hurtBot(m, n, by){ if (m.ko > 0) return; m.kh = Math.max(0, (m.kh || 0) - n); if (m.kh <= 0) { m.ko = KO; K.send({ t:'ko', by }); koMsg(by, 'The bot killer'); } }
  function hurtMe(n, by){ if (role() !== 'k' || ko > 0 || phase() !== 'play') return; kh = Math.max(0, kh - n); K.hurtFx(); if (kh <= 0) { ko = KO; K.toast('💫 KNOCKED OUT', by + ' knocked you out! Back up in ' + KO + ' seconds.', 3000); K.send({ t:'ko', by }); K.sfx('die'); } hud(); }
  const koMsg = (by, who) => { K.feed('💫 ' + (by ? by + ' knocked out ' : '') + who + '!', 'say'); K.sfx('boom', .6); };

  /* ---------- bots (run by one player) ---------- */
  const botM = (i) => { const f = K.frog(BOTC[i % BOTC.length], 1); const l = K.label('🤖 ' + BOTN[i % BOTN.length], '#cfe8ff', 1); l.position.y = 1.95; f.add(l); wear(f, SURV[i % SURV.length].id); return f; };
  const kLabel = (m) => { const u = m.mesh.userData; if (u.lb) m.mesh.remove(u.lb); const c = KILL[m.kt | 0]; u.lb = K.label('🤖 ' + c.n.toUpperCase(), '#ff6a6a', 1.2); u.lb.position.y = c.id === 'giant' ? 4.2 : 3; m.mesh.add(u.lb); dress(m.mesh, c.id); };
  const mobs = K.makeMobs({ maxHit:2, types:[
    { hp:999, w:1.6, barY:3.4, bar:'#ffd23f', build:m => { const f = K.frog('#222222', 1); m.mesh = f; kLabel(m); return f; }, anim(m, dt){ K.moveFrog(m.mesh, m.sp, false, dt); const h = m.mesh.userData.hol; if (h) h.rotation.z = (m.st || m.ko > 0) ? Math.sin(performance.now() / 60) * .2 : 0; m.bar.set((m.kh || 0) / KILL[m.kt | 0].hp); } },
    { hp:2, w:1, barY:1.7, bar:'#ff5a5f', build:m => botM(m.bi || 0), anim(m, dt){ K.moveFrog(m.mesh, m.sp, false, dt); m.mesh.visible = m.st !== 4; } }],
    extra:m => [m.st | 0, m.bi | 0, m.kt | 0, Math.round(m.kh || 0), m.ko > 0 ? 1 : 0], read(m, a){ m.st = a[8] | 0; if (m.bi !== (a[9] | 0)) m.bi = a[9] | 0; if (m.type === 0) { const kt = num(a[10], 0, KILL.length - 1, 0) | 0; if (kt !== (m.kt | 0) || !m.mesh.userData.lb) { m.kt = kt; kLabel(m); } m.kh = num(a[11], 0, 1e5, 0); m.ko = a[12] ? 1 : 0; } },
    think(m, dt){ if (m.type === 0) killerBot(m, dt); else survivorBot(m, dt); },
    onDie(m){ if (m.type === 1) { K.feed('🤖 ' + BOTN[(m.bi || 0) % BOTN.length] + ' was caught', 'say'); K.burst(new V(m.x, m.y + 1, m.z), ['#ff3a3a', '#000'], 16, 5); } } });
  const step = (m, ang, sp, dt) => { const q = new V(m.x, m.y + .05, m.z), w = new V(Math.sin(ang) * sp, -6, Math.cos(ang) * sp); S.move(q, w, dt); const mv = Math.hypot(q.x - m.x, q.z - m.z); if (sp > 1 && mv < sp * dt * .3) { m.stuck = (m.stuck || 0) + dt; if (m.stuck > .4) { m.det = (Math.random() < .5 ? 1 : -1) * (1 + Math.random()); m.detT = 1.1; m.stuck = 0; } } const d = Math.hypot(q.x, q.z); if (d > R - 1.5 && !(m.type === 1 && gateOpen() && Math.abs(q.x) < 3)) { q.x *= (R - 1.5) / d; q.z *= (R - 1.5) / d; } m.x = q.x; m.z = q.z; m.y = hAt(m.x, m.z); m.r = ang; m.sp = sp; };
  const steer = (m, ang, dt) => { if (m.detT > 0) { m.detT -= dt; return ang + m.det; } return ang; };
  function targets(){ const l = []; if (alive() && !(hidden && st === 0)) l.push({ x:p.x, z:p.z, me:1, dn:st === 1 }); for (const r of peers()) { const g = r.g; if (g.rid === rnd.id && g.ro === 's' && (g.st | 0) < 2 && !g.hd) l.push({ x:r.mesh.position.x, z:r.mesh.position.z, r, dn:g.st === 1 }); } for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4) l.push({ x:m.x, z:m.z, m }); for (const d of decoys) l.push({ x:d.x, z:d.z, dc:d }); return l; }
  function killerBot(m, dt){ const c = KILL[m.kt | 0]; if (phase() !== 'play') { m.sp = 0; return; } const t = tNow() - LOBBY; if (t < WAKE) { m.sp = 0; return; }
    if (m.ko > 0) { m.ko -= dt; m.sp = 0; m.st = 1; if (m.ko <= 0) { m.ko = 0; m.kh = Math.round(c.hp / 2); K.feed('👹 The killer got back up!', 'say'); } return; }
    if (m.stun > 0) { m.stun -= dt; m.st = 1; m.sp = 0; return; } m.st = 0; m.cd = (m.cd || 0) - dt; m.pc = (m.pc == null ? 6 : m.pc) - dt;
    let best = null, bd = K.ow.bright ? 40 : 26; for (const q of targets()) { const d = Math.hypot(q.x - m.x, q.z - m.z); if (d < bd) { bd = d; best = q; } }
    const spd = c.sp * (K.ow.slow ? .65 : 1) * .96;
    if (m.dash > 0) { m.dash -= dt; step(m, m.r, 20, dt); for (const q of targets()) if (q.m && Math.hypot(q.x - m.x, q.z - m.z) < 1.8 && !q.m.dh) { q.m.dh = 1; mobs.hurt(q.m, 1, ''); } if (m.dash <= 0) for (const mm of mobs.map.values()) mm.dh = 0; return; }
    // powers
    if (m.pc <= 0) { if (c.pw === 'trap') { m.pc = c.cd; const id = Math.random().toString(36).slice(2, 7); addTrap(m.x, m.z, id); K.send({ t:'tr', x:+m.x.toFixed(1), z:+m.z.toFixed(1), id }); }
      else if (c.pw === 'snuff') { const i = LAN.findIndex((L, k) => lp[k] > .15 && lp[k] < 1 && Math.hypot(L.x - m.x, L.z - m.z) < 30); if (i >= 0) { m.pc = c.cd; snuff(i); K.send({ t:'sn', i }); } }
      else if (c.pw === 'dash' && best && bd < 10 && bd > 2) { m.pc = c.cd; m.r = Math.atan2(best.x - m.x, best.z - m.z); m.dash = .45; K.sfx('whoosh', .5); K.send({ t:'dsh' }); }
      else if (c.pw === 'stomp' && best && bd < 5) { m.pc = c.cd; stomp(m.x, m.z, c.dmg); K.send({ t:'stp', x:+m.x.toFixed(1), z:+m.z.toFixed(1), dm:c.dmg }); }
      else if (c.pw === 'howl' && !best) { m.pc = c.cd; K.ring(new V(m.x, m.y, m.z), '#ff3a3a', 30, 1.2); K.send({ t:'hw' }); K.feed('👹 The killer howled!', 'say'); } }
    if (best) { const a = Math.atan2(best.x - m.x, best.z - m.z); if (bd > 1.3) step(m, steer(m, a, dt), spd, dt); else { m.sp = 0; m.r = a; }
      if (best.dc && bd < 1.6) { popDecoy(best.dc); K.send({ t:'dcx', id:best.dc.id }); }
      if (bd < 1.7 && m.cd <= 0 && best.m) { m.cd = 1.6; mobs.hurt(best.m, 1, ''); K.sfx('hit', .6); } return; }
    // nobody in sight: walk toward a lantern someone is lighting, or wander
    let goal = m.goal; const busy = LAN.findIndex((L, i) => lp[i] > lpOld[i] && lp[i] < 1); if (busy >= 0 && Math.random() < dt) goal = m.goal = [LAN[busy].x, LAN[busy].z]; if (!goal || Math.hypot(goal[0] - m.x, goal[1] - m.z) < 3) { const a = Math.random() * 6.28, d = Math.random() * (R - 10); goal = m.goal = [Math.cos(a) * d, Math.sin(a) * d]; }
    step(m, steer(m, Math.atan2(goal[0] - m.x, goal[1] - m.z), dt), spd * .72, dt); }
  function killerPos(){ if (!rnd) return null; if (rnd.kl === 'b') { for (const m of mobs.map.values()) if (m.type === 0) return { x:m.x, y:m.y, z:m.z, m, stun:m.st || m.ko > 0, c:KILL[m.kt | 0], kh:m.kh, ko:m.ko > 0 }; return null; }
    if (rnd.kl === my()) return inRound() ? { x:p.x, y:p.y, z:p.z, me:1, c:cK, kh, ko:ko > 0 } : null; const r = K.remotes.get(rnd.kl); return r && r.g && r.g.rid === rnd.id ? { x:r.mesh.position.x, y:r.mesh.position.y, z:r.mesh.position.z, r, c:kByI(r.g.kc), kh:num(r.g.kh, 0, 1e5, 0), ko:!!r.g.ko, stun:!!r.g.ko } : null; }
  function survivorBot(m, dt){ if (m.st === 4) { m.sp = 0; return; } if (phase() !== 'play') { m.sp = 0; return; } if (m.root > 0) { m.root -= dt; m.sp = 0; return; } m.st = m.hp < 2 ? 1 : 0; const k = killerPos(), kd = k ? Math.hypot(k.x - m.x, k.z - m.z) : 99;
    for (const tr of traps) if (Math.hypot(tr.x - m.x, tr.z - m.z) < .9) { m.root = 2.5; popTrap(tr.id); K.send({ t:'trx', id:tr.id }); return; }
    if (k && kd < 13 && !k.ko) { const a = Math.atan2(m.x - k.x, m.z - k.z) + Math.sin(performance.now() / 700 + m.id) * .5; step(m, steer(m, a, dt), m.hp < 2 ? 8.2 : 7.2, dt); return; }
    if (gateOpen()) { const tx = 0, tz = GZ - 3; if (Math.hypot(m.x - tx, m.z - tz) < 3 || (m.z < GZ + 1 && Math.abs(m.x) < 3.2)) { m.st = 4; K.feed('🤖 ' + BOTN[(m.bi || 0) % BOTN.length] + ' escaped!', 'say'); return; } step(m, steer(m, Math.atan2((m.z > GZ + 6 ? 0 : tx) - m.x, (m.z > GZ + 6 ? GZ + 4 : tz) - m.z), dt), 6.4, dt); return; }
    let bi = -1, bd = 1e9; LAN.forEach((L, i) => { if (lp[i] >= 1) return; const d = Math.hypot(L.x - m.x, L.z - m.z); if (d < bd) { bd = d; bi = i; } }); if (bi < 0) { m.sp = 0; return; }
    const L = LAN[bi]; if (bd > 2.2) step(m, steer(m, Math.atan2(L.x + .8 - m.x, L.z - m.z), dt), 5.6, dt); else { m.sp = 0; m.r = Math.atan2(L.x - m.x, L.z - m.z); lp[bi] = Math.min(1, lp[bi] + dt / 26); } }
  function spawnBots(){ if (!mobs.boss() || phase() !== 'play' || !rnd) return; for (const m of [...mobs.map.values()]) if (m.rid && m.rid !== rnd.id) mobs.remove(m, false);
    const have = [...mobs.map.values()]; if (rnd.kl === 'b' && !have.some(m => m.type === 0) && !rnd.kb) { rnd.kb = 1; const m = mobs.spawn(0, 0, fireY, 0, { rid:rnd.id, kt:rnd.bk, kh:KILL[rnd.bk].hp, ko:0 }); m.st = 0; kLabel(m); }
    if (!rnd.bots) { rnd.bots = 1; const players = 1 + peers().filter(r => r.g.rid === rnd.id).length - (rnd.kl === 'b' ? 0 : 1); const n = Math.max(0, FILL - players); for (let i = 0; i < n; i++) { const a = i / Math.max(1, n) * 6.28 + 1, d = 26 + i * 3, x = Math.cos(a) * d, z = Math.sin(a) * d; mobs.spawn(1, x, hAt(x, z), z, { rid:rnd.id, bi:(rnd.n + i) % BOTN.length }); } } }

  /* ---------- traps, decoys, snuffs and stomps ---------- */
  function addTrap(x, z, id){ if (traps.some(t => t.id === id)) return; const g = new T.Group(); g.position.set(x, hAt(x, z) + .05, z); const mt = new T.MeshBasicMaterial({ color:'#3a5a1a', transparent:true, opacity:role() === 'k' ? .8 : .28, depthWrite:false }); const d = new T.Mesh(new T.CircleGeometry(.9, 16), mt); d.rotation.x = -Math.PI / 2; g.add(d); for (let k = 0; k < 5; k++) part(g, 'cone', '#2a3a14', Math.cos(k * 1.26) * .6, .12, Math.sin(k * 1.26) * .6, .07, .25, .07); scene.add(g); traps.push({ x, z, id, mesh:g }); if (traps.length > 4) { scene.remove(traps[0].mesh); traps.shift(); } }
  function popTrap(id){ const i = traps.findIndex(t => t.id === id); if (i < 0) return; scene.remove(traps[i].mesh); traps.splice(i, 1); }
  function addDecoy(x, z, id, name){ if (decoys.some(d => d.id === id)) return; const f = K.frog('#7fd37a', 1); f.position.set(x, hAt(x, z), z); const l = K.label(name || 'Frog', '#ffffff', 1); l.position.y = 1.95; f.add(l); scene.add(f); decoys.push({ x, z, id, mesh:f, t:8 }); }
  function popDecoy(d){ const i = decoys.indexOf(d); if (i < 0) return; scene.remove(d.mesh); decoys.splice(i, 1); K.burst(new V(d.x, hAt(d.x, d.z) + 1, d.z), ['#7fd37a', '#ffffff'], 16, 5); }
  function snuff(i){ if (lp[i] >= 1) return; lp[i] = Math.max(0, lp[i] - .35); lpOld[i] = lp[i]; snT[i] = performance.now(); const L = LAN[i]; K.burst(new V(L.x + .8, L.y + 2.7, L.z), ['#000000', '#3a2a1a'], 20, 4); if (alive() && Math.hypot(L.x - p.x, L.z - p.z) < 12) { dark = 5; K.toast('🏮 The lantern was eaten!', 'It’s too dark to see!', 1500); } }
  function stomp(x, z, n){ K.ring(new V(x, hAt(x, z) + .1, z), '#b46bff', 7, .6); K.sfx('boom', .7); if (alive() && Math.hypot(x - p.x, z - p.z) < 7) getHit('The Gloom Giant', n); if (mobs.boss()) for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4 && Math.hypot(m.x - x, m.z - z) < 7) mobs.hurt(m, 1, ''); }

  /* ---------- acting ---------- */
  function swing(){ if (role() !== 'k' || swingT > 0 || stun > 0 || ko > 0 || tNow() - LOBBY < WAKE || phase() !== 'play') return; swingT = 1.05; faceT = .4; const d = K.aimDir(), l = Math.hypot(d.x, d.z) || 1, x = d.x / l, z = d.z / l; faceR = Math.atan2(x, z); v.x += x * 9; v.z += z * 9; K.sfx('whoosh', .7); K.send({ t:'sw' }); const a = me.userData.hol && me.userData.hol.userData; if (a) { a['arm1'].rotation.x = -2.2; a['arm-1'].rotation.x = -2.2; }
    const reach = cK.id === 'giant' ? 3.4 : 2.7; let hit = 0; const ok = (qx, qz) => { const a2 = qx - p.x, b = qz - p.z, r = Math.hypot(a2, b); return r < reach && (r < .9 || (a2 * x + b * z) / r > .25); };
    for (const r of peers()) { const g = r.g; if (g.rid === rnd.id && g.ro === 's' && (g.st | 0) < 2 && ok(r.mesh.position.x, r.mesh.position.z)) { K.send({ t:'hit', c:r.id, dm:cK.dmg }); hit++; bonus.hit++; if (g.st === 1) bonus.catch++; K.burst(new V(r.mesh.position.x, r.mesh.position.y + 1, r.mesh.position.z), ['#ff3a3a', '#300'], 14, 5); } }
    for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4 && ok(m.x, m.z)) { mobs.hit(m, 1); hit++; bonus.hit++; K.burst(new V(m.x, m.y + 1, m.z), ['#ff3a3a', '#300'], 14, 5); }
    for (const dc of [...decoys]) if (ok(dc.x, dc.z)) { popDecoy(dc); K.send({ t:'dcx', id:dc.id }); K.toast('It was a decoy!', 'That wasn’t a real frog…', 1500); }
    if (hit) { K.sfx('hit'); swingT = 2; } }
  function power(){ if (phase() !== 'play' || !inRound() || cd > 0) return; const aim = () => { const d = K.aimDir(), l = Math.hypot(d.x, d.z) || 1; return [d.x / l, d.z / l]; };
    if (role() === 'k') { if (tNow() - LOBBY < WAKE || stun > 0 || ko > 0) return; const c = cK; cd = c.cd;
      if (c.pw === 'howl') { howl = 4; K.sfx('zap'); K.ring(p, '#ff3a3a', 30, 1.2); K.send({ t:'hw' }); K.toast('HOWL', 'Every frog shows up for 4 seconds', 1500); }
      if (c.pw === 'trap') { const id = Math.random().toString(36).slice(2, 7); addTrap(p.x, p.z, id); K.send({ t:'tr', x:+p.x.toFixed(1), z:+p.z.toFixed(1), id }); K.toast('🪤 Trap set', 'Frogs that step in get stuck', 1200); }
      if (c.pw === 'snuff') { let bi = -1, bd = 30; LAN.forEach((L, i) => { const d = Math.hypot(L.x - p.x, L.z - p.z); if (lp[i] < 1 && lp[i] > 0 && d < bd) { bd = d; bi = i; } }); if (bi < 0) { cd = 0; K.toast('Nothing to eat', 'Get within 30 m of a lantern that’s being lit', 1500); return; } snuff(bi); K.send({ t:'sn', i:bi }); K.toast('🏮 Snuffed lantern ' + (bi + 1), 'Its light went down', 1500); }
      if (c.pw === 'dash') { const [x, z] = aim(); dashT = .45; dashHit = new Set(); v.x = x * 24; v.z = z * 24; faceR = Math.atan2(x, z); faceT = .5; K.sfx('whoosh'); K.send({ t:'dsh' }); }
      if (c.pw === 'stomp') { stomp(p.x, p.z, c.dmg); K.send({ t:'stp', x:+p.x.toFixed(1), z:+p.z.toFixed(1), dm:c.dmg }); for (const r of peers()) { const g = r.g; if (g.rid === rnd.id && g.ro === 's' && (g.st | 0) < 2 && r.mesh.position.distanceTo(p) < 7) bonus.hit++; } }
      hud(); return; }
    if (!alive() || st === 1) return; const c = cS; cd = c.cd;
    if (c.pw === 'flash') { const [x, z] = aim(), f = new V(p.x + x, p.y + 1.2, p.z + z); K.burst(f, ['#ffffff', '#fff7c4', '#d9ff7a'], 30, 9, .16); K.ring(new V(p.x, p.y, p.z), '#fffbe0', 7, .5); K.sfx('zap'); K.send({ t:'fl', x:+p.x.toFixed(1), z:+p.z.toFixed(1) });
      const k = killerPos(); if (k && !k.me) { const a = k.x - p.x, b = k.z - p.z, r = Math.hypot(a, b); if (r < 8 && (a * x + b * z) / (r || 1) > .3) { stunKiller(k); bonus.stun++; } } }
    if (c.pw === 'heal') { hp = Math.min(mhp, hp + 40); K.ring(new V(p.x, p.y, p.z), '#7fff7a', 7, .6); K.sfx('level', .5); K.send({ t:'hl', x:+p.x.toFixed(1), z:+p.z.toFixed(1) }); }
    if (c.pw === 'burst') { boost = 3; stam = 1; tired = false; K.sfx('jump', .6); K.burst(new V(p.x, p.y + .5, p.z), ['#ff3a3a', '#ffd23f'], 16, 5); }
    if (c.pw === 'decoy') { const id = Math.random().toString(36).slice(2, 7), [x, z] = aim(), dx = p.x + x * 1.5, dz = p.z + z * 1.5; addDecoy(dx, dz, id, K.me().name); K.send({ t:'dc', x:+dx.toFixed(1), z:+dz.toFixed(1), id }); K.toast('🔧 Decoy out', 'The killer might chase it instead of you', 1500); }
    if (c.pw === 'shield') { shield = 4; K.sfx('zap', .5); }
    if (c.pw === 'vanish') { vanish = 5; K.sfx('whoosh', .5); K.toast('🌑 Vanished', 'You’re invisible for 5 seconds', 1200); }
    hud(); }

  /* ---------- the shop ---------- */
  function shop(){ const card = (c, kind) => { const own = owns(c), on = (kind === 's' ? sv.sc : sv.kc) === c.id, can = sv.pts >= c.p;
      return `<button type="button" class="hn-sh ${on ? 'on' : ''}" data-p="${kind}" data-v="${c.id}" ${!own && !can ? 'disabled' : ''}><b>${c.e} ${esc(c.n)}</b><span>❤ ${c.hp} HP · 💨 ${c.sp}${kind === 'k' ? ' · 🗡 ' + c.dmg : ''}</span><small>${esc(c.d)}</small><em>${on ? '✓ Using' : own ? 'Use' : '💀 ' + c.p}</em></button>`; };
    K.openPanel(`<h2>💀 Hollow Shop</h2><p>You have <b>💀 ${sv.pts.toLocaleString()} Hollow Points</b>.${K.isBoss() ? ' 👑 Owner: everything is free.' : ''}</p><p class="hn-how">Earn points by staying in the night for <b>at least 15 seconds</b> and really playing: surviving, lighting lanterns, helping friends up, stunning the killer and escaping. As the killer: hitting and catching frogs. Standing still or leaving early earns nothing.</p><h3>🐸 Survivors</h3><div class="hn-shop">${SURV.map(c => card(c, 's')).join('')}</div><h3>👹 Killers</h3><div class="hn-shop">${KILL.map(c => card(c, 'k')).join('')}</div>`, (kind, id) => {
      const c = kind === 's' ? sByI(id) : kByI(id); if (!owns(c)) { if (sv.pts < c.p) return; sv.pts -= c.p; sv.own = [...new Set([...sv.own, c.id])]; K.sfx('coin'); K.toast('💀 Unlocked ' + c.n + '!', 'It’s yours now', 1800); }
      if (kind === 's') sv.sc = c.id; else sv.kc = c.id; save(); if (phase() !== 'play') { cS = sByI(sv.sc); cK = kByI(sv.kc); mhp = cS.hp; hp = mhp; kh = cK.hp; } else K.toast('Picked ' + c.n, 'You’ll use it next night', 1500); hud(); shop(); }); }

  /* ---------- Hollow Points ---------- */
  function award(won){ if (!inRound()) return null; const ro = role(); if (aliveT < MINT || moved < 25) return { n:0, why:aliveT < MINT ? 'Stay in the night for at least 15 seconds to earn points' : 'You have to actually move around to earn points' };
    let n = Math.floor(aliveT / 15) * 2; const parts = [];
    if (ro === 's') { const lit = Math.floor(bonus.lit * 4); n += lit + bonus.rv * 5 + bonus.stun * 3; if (st === 3) { n += 10; parts.push('escaped +10'); } else if (st < 2) { n += 6; parts.push('made it to sunrise +6'); } if (lit) parts.push('lanterns +' + lit); if (bonus.rv) parts.push('helping +' + bonus.rv * 5); if (bonus.stun) parts.push('stuns +' + bonus.stun * 3); }
    else { n += Math.min(30, bonus.hit * 3) + Math.min(40, bonus.catch * 8); if (!won) { n += 12; parts.push('won +12'); } if (bonus.hit) parts.push('hits +' + Math.min(30, bonus.hit * 3)); }
    n = Math.min(80, n); const today = new Date().toDateString(); if (sv.day !== today) { sv.day = today; sv.dp = 0; } const room = Math.max(0, 800 - sv.dp); if (n > room) { n = room; parts.push('daily limit reached'); }
    sv.pts += n; sv.dp += n; save(); return { n, why:parts.join(' · ') }; }

  /* ---------- screen ---------- */
  let hs = ''; function hud(){ const ph = phase(), ro = role(), t = tNow(), mm = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    let top = ''; if (ph === 'lobby') top = `<b>Night ${rnd.n} · ${esc(M.n)}</b><span>starts in ${Math.ceil(LOBBY - t)}</span>`; else if (ph === 'play') top = `<b>${mm(left())}</b><span>until sunrise · ${esc(M.n)}</span>`; else if (ph === 'end') top = `<b>Night over</b><span>next night soon…</span>`; else top = '<b>Waiting…</b>';
    const kp = (ph === 'play' || ph === 'end') && killerPos(); const kb = kp ? `<div class="hn-kb ${kp.ko ? 'ko' : ''}"><b>${kp.c.e} ${esc(kp.c.n)}${kp.ko ? ' · 💫 KNOCKED OUT' : ''}</b><div><i style="width:${Math.round(clamp((kp.kh || 0) / kp.c.hp, 0, 1) * 100)}%"></i><span>${Math.round(kp.kh || 0)} / ${kp.c.hp}</span></div></div>` : '';
    const lan = `<div class="hn-lan">${lp.map(x => `<i class="${x >= 1 ? 'on' : ''}"><u style="height:${Math.round(Math.min(1, x) * 100)}%"></u></i>`).join('')}${gateOpen() ? '<em>GATE OPEN!</em>' : ''}</div>`;
    const pts = `<div class="hn-pts">💀 ${sv.pts.toLocaleString()} <small>${K.isTouch ? 'Shop' : 'B'} = shop</small></div>`;
    let card = ''; if (ro === 'k') card = `<div class="hn-card k"><b>${cK.e} You are ${esc(cK.n)}</b><div class="hn-hpn">❤ ${Math.round(kh)}<small> / ${cK.hp}</small></div><div class="hn-hb"><i style="width:${kh / cK.hp * 100}%"></i></div><small>${ph === 'play' && t - LOBBY < WAKE ? 'Waking up in ' + Math.ceil(WAKE - (t - LOBBY)) + '…' : ko > 0 ? '💫 Knocked out! ' + Math.ceil(ko) + 's' : stun > 0 ? '😵 Stunned!' : ph === 'lobby' ? 'Get ready…' : 'Catch the frogs'}</small>${cdBar(cK.pw[0].toUpperCase() + cK.pw.slice(1) + ' (Q)', cK.cd)}${pts}</div>`;
    else if (ro === 's') card = `<div class="hn-card"><b>${st === 3 ? '🎉 You escaped!' : st === 2 ? '👻 Caught' : st === 1 ? '🩸 Down! ' + Math.ceil(bleed) + 's' : cS.e + ' ' + esc(cS.n)}</b>${st < 2 ? `<div class="hn-hpn">❤ ${Math.round(hp)}<small> / ${mhp}</small>${shield > 0 ? ' 🛡️' : ''}${charm ? ' 🍀' : ''}</div><div class="hn-hb s"><i style="width:${hp / mhp * 100}%"></i></div><div class="hn-st"><i style="width:${stam * 100}%" class="${tired ? 'tired' : ''}"></i></div>${cdBar(cS.pw[0].toUpperCase() + cS.pw.slice(1) + ' (Q)', cS.cd)}<div class="hn-item">${item ? ITEMS[item].e + ' ' + ITEMS[item].n + ` <small>${K.isTouch ? 'Item' : 'F'}</small>` : '<small>No item. Find glowing boxes!</small>'}${gun ? '<br>🔫 Admin Blaster <small>' + (K.isTouch ? 'Attack' : 'click') + '</small>' : ''}</div>${hidden ? '<small>🌿 Hidden</small>' : ''}${root > 0 ? '<small>🪤 Stuck in a trap!</small>' : ''}` : '<small>Watching…</small>'}${pts}</div>`;
    else card = `<div class="hn-card"><b>👀 Watching</b><small>You’ll play in the next night</small>${pts}</div>`;
    const lob = ph === 'lobby' && ro !== 'x' ? `<div class="hn-lob">${ro === 'k' ? 'Killer: <b>' + cK.e + ' ' + esc(cK.n) + '</b>' : 'Survivor: <b>' + cS.e + ' ' + esc(cS.n) + '</b>'} · <span>${K.isTouch ? 'Tap Shop' : 'Press B'} to change</span></div>` : '';
    const res = result ? `<div class="hn-res ${result.w}"><b>${result.w === 'k' ? 'THE KILLER WINS' : 'THE FROGS WIN'}</b><span>${esc(result.t)}</span>${result.pts ? `<div class="hn-earn ${result.pts.n ? '' : 'none'}">${result.pts.n ? '💀 +' + result.pts.n + ' Hollow Points' : '💀 No points this time'}<small>${esc(result.pts.why || '')}</small></div>` : ''}</div>` : '';
    const h = `<div class="hn-top">${top}</div>${kb}${ph === 'play' || ph === 'end' ? lan : ''}${lob}${card}${res}<div class="hn-tip"></div><div class="hn-red"></div><div class="hn-dark"></div>`; if (h !== hs) { hs = h; K.hud.innerHTML = h; } }
  const cdBar = (n, max) => `<div class="hn-cd"><i style="width:${cd > 0 ? (1 - cd / max) * 100 : 100}%"></i><span>${n}${cd > 0 ? ' ' + Math.ceil(cd) + 's' : ' ready'}</span></div>`;
  const tip = s => { const e = K.hud.querySelector('.hn-tip'); if (e && e.innerHTML !== s) e.innerHTML = s; };
  function setBtns(){ const ro = role(), f = K.q('[data-b=fire]'), a = K.q('[data-b=alt]'), it = K.q('[data-b=KeyF]'); if (f) f.style.display = ro === 'k' || (ro === 's' && gun) ? '' : 'none'; if (a) a.style.display = ro === 's' ? '' : 'none'; if (it) it.style.display = ro === 's' ? '' : 'none'; }
  function decide(){ // only the night runner: is it over?
    const ph = phase(); if (ph !== 'play' || rnd.ed) return; const t = tNow(); if (t - LOBBY < 6) return; let up = 0;
    const count = (s) => { if (s < 2) up++; };
    if (role() === 's') count(st); for (const r of peers()) if (r.g.rid === rnd.id && r.g.ro === 's') count(r.g.st | 0); for (const m of mobs.map.values()) if (m.type === 1) count(m.st === 4 ? 3 : 0);
    const kGone = rnd.kl !== 'b' && rnd.kl !== my() && !K.remotes.get(rnd.kl); if (!up || kGone) rnd.ed = +t.toFixed(1); }
  function finish(){ let up = 0, out = 0, es = 0; const count = s => { if (s === 3) es++; else if (s === 2) out++; else if (s !== undefined) up++; };
    if (role() === 's') count(st); for (const r of peers()) if (r.g.rid === rnd.id && r.g.ro === 's') count(r.g.st | 0); for (const m of mobs.map.values()) if (m.type === 1) count(m.st === 4 ? 3 : 0);
    const won = up + es; result = won ? { w:'s', t:(es ? es + ' escaped' : '') + (es && up ? ', ' : '') + (up ? up + ' made it to sunrise' : '') } : { w:'k', t:'Every frog was caught' };
    if (role() === 's') { if (st === 3 || st < 2) { K.sfx('win'); } else K.sfx('die'); } else if (role() === 'k') K.sfx(won ? 'die' : 'win');
    if (inRound()) { result.pts = award(won); sv.n++; if ((role() === 's' && (st === 3 || st < 2)) || (role() === 'k' && !won)) sv.w++; if (role() === 'k') sv.k++; save(); } }

  return {
    own:{ p, v, mesh:me, tp(x, y, z){ p.set(x, Math.max(y, hAt(x, z) + .2), z); v.set(0, 0, 0); }, launch(){ ground = false; },
      world:[['bright', 'Brighter night'], ['slow', 'Slow killer'], ['newnight', 'Start a new night', 'do'], ['nextmap', 'Next night on the next map', 'do'], ['lightall', 'Light every lantern', 'do'], ['kofull', 'Knock out the killer', 'do']],
      give:[['gun', '🔫 Admin Blaster'], ['mek', 'Be the killer next night'], ['heal', 'Full HP'], ['item', 'Random item'], ['pts', '💀 +100 Hollow Points']],
      act(a){ if (a === 'heal') { hp = mhp; if (st === 1) st = 0; stam = 1; cd = 0; kh = cK.hp; ko = 0; } if (a === 'mek') { wantK = true; K.toast('👹 You’ll be the killer next night'); }
        if (a === 'gun') { gun = true; setBtns(); K.toast('🔫 Admin Blaster', (K.isTouch ? 'Tap Attack' : 'Click') + ' to shoot the killer for 80 damage. Survivors only.', 3000); }
        if (a === 'item') item = Object.keys(ITEMS)[Math.floor(Math.random() * 5)];
        if (a === 'pts') { sv.pts += 100; save(); K.toast('💀 +100 Hollow Points', 'A gift from the owner!', 2000); }
        if (a === 'newnight' && amAuth()) { if (mobs.boss()) mobs.clear(); newNight(); } if (a === 'nextmap') { forceMp = ((rnd ? rnd.mp : 0) + 1) % MAPS.length; K.toast('🗺 Next night: ' + MAPS[forceMp].n); }
        if (a === 'lightall') { lp = lp.map(() => 1); } if (a === 'kofull') { const kp = killerPos(); if (kp) hurtKiller(kp, 99999); } hud(); } },
    title:'HOLLOW NIGHT', first:false, btns:[['jump', 'Hop', 'big'], ['fire', 'Attack', 'big'], ['alt', 'Fix', 'big'], ['KeyQ', 'Power', 'sk'], ['KeyF', 'Item', 'sk'], ['KeyB', 'Shop', 'sk']],
    help:'<p>One player is <b>the killer</b>. Everyone else is a frog lost in the dark. Bots join when there aren’t enough players. Every night is on a different map: the Swamp, the Graveyard, the Frostbite Woods or the Junkyard.</p><ul><li><b>Frogs:</b> hold <b>E</b> (or right click) by a lantern to light it. Light all 5 to open the gate and escape, or hide until sunrise.</li><li>Everyone has <b>HP</b>. At 0 you’re down: friends hold <b>E</b> next to you to help you up.</li><li><b>Q</b> uses your power. <b>F</b> uses your item: walk over glowing boxes to pick them up.</li><li>Hide inside bushes. <b>Shift</b> runs but tires you out.</li><li><b>The killer:</b> click to attack, <b>Q</b> for its power. Slingshots and the owner’s Admin Blaster can knock it out for a while.</li><li><b>B</b> opens the shop: spend 💀 Hollow Points on new survivors and killers. You only earn points after 15 seconds of really playing.</li></ul>',
    helpTouch:'<p>One player is <b>the killer</b>. Everyone else is a frog lost in the dark. Every night is on a different map.</p><ul><li><b>Frogs:</b> hold <b>Fix</b> by a lantern. Light all 5 to open the gate, or hide until sunrise.</li><li>At 0 HP you’re down. Friends hold <b>Fix</b> next to you to help you up.</li><li><b>Power</b> uses your power, <b>Item</b> uses what you picked up (walk over glowing boxes).</li><li>Hide inside bushes. Push the stick all the way to run.</li><li><b>The killer:</b> <b>Attack</b> grabs frogs, <b>Power</b> for its power.</li><li><b>Shop</b>: spend 💀 Hollow Points on new survivors and killers. You only earn points after 15 seconds of really playing.</li></ul>',
    start(){ if (amAuth()) newNight(); hud(); setBtns(); },
    frame(dt){
      const now = performance.now();
      // follow the night runner, or run it
      if (amAuth()) { if (!rnd) newNight(); else { const t = tNow(); decide(); const end = rnd.ed || (LOBBY + PLAY); if (t > end + AFTER) { if (mobs.boss()) mobs.clear(); newNight(); } } }
      else { let best = null; for (const r of peers()) if (r.g.A && (!best || r.id < best.id)) best = r; if (best) adopt(best.g.A); }
      if (!rnd) return;
      for (const r of peers()) if (r.g.rid === rnd.id) { if (Array.isArray(r.g.lp)) r.g.lp.slice(0, NL).forEach((x, i) => { if (now - snT[i] > 2000) lp[i] = Math.max(lp[i], num(x, 0, 1)); }); if (Array.isArray(r.g.it)) r.g.it.slice(0, ITN).forEach(i => takeItem(num(i, 0, ITN - 1) | 0, false)); }
      const ph = phase(), t = tNow(), ro = role(); if (ph !== this._ph) { const was = this._ph; this._ph = ph; if (ph === 'play' && was === 'lobby') startPlay(); if (ph === 'lobby') { if (inRound()) toLobby(); } if (ph === 'end' && was === 'play') finish(); setBtns(); }
      if (ro !== this._ro || cK.id !== this._ck) { this._ro = ro; this._ck = cK.id; setBtns(); dress(me, ro === 'k' ? cK.id : ''); myL.color.set(ro === 'k' ? '#ff4040' : '#ffd99a'); myL.distance = ro === 'k' ? 9 : 13; }
      wear(me, ro === 's' ? cS.id : '');
      LAN.forEach((L, i) => { setLit(L, lp[i] >= 1); L.ring.scale.setScalar(lp[i] > 0 && lp[i] < 1 ? .3 + lp[i] * 2.2 : .01); });
      if (gateOpen()) { bars.position.y = Math.min(4.2, bars.position.y + dt * 2); gateL.intensity = 1.2; }
      // timers
      cd = Math.max(0, cd - dt); swingT -= dt; faceT -= dt; stun = Math.max(0, stun - dt); boost -= dt; howl -= dt; hitCd -= dt; botHitT -= dt; shield = Math.max(0, shield - dt); vanish = Math.max(0, vanish - dt); root = Math.max(0, root - dt); dark = Math.max(0, dark - dt); gunCd -= dt;
      if (ko > 0) { ko -= dt; if (ko <= 0) { ko = 0; kh = Math.round(cK.hp / 2); K.toast('You’re back up!', 'Half HP. Go get them!', 1800); K.send({ t:'kup' }); } }
      for (const d of [...decoys]) { d.t -= dt; if (d.t <= 0) popDecoy(d); }
      if (st === 1 && ph === 'play') { bleed -= dt; if (bleed <= 0) caught(''); }
      // anti-farm: only count time while you're actually in the night and playing
      if (inp.f || inp.s || inp.jump || inp.fire || inp.alt || inp.keys.size) lastIn = now;
      const active = ph === 'play' && inRound() && !spect && document.visibilityState === 'visible' && now - lastIn < 20000 && (ro === 'k' ? t - LOBBY > WAKE : st < 2);
      if (active) aliveT += dt;
      // moving
      const frozen = ph === 'play' && ro === 'k' && (t - LOBBY < WAKE || stun > 0 || ko > 0);
      const running = inp.run && !tired && ro === 's' && st === 0 && (inp.f || inp.s); if (running) { stam -= dt / (4 * (cS.stam || 1)); if (stam <= 0) { stam = 0; tired = true; } } else { stam = Math.min(1, stam + dt / 6); if (tired && stam > .35) tired = false; }
      let sp = spect ? 16 : ro === 'k' ? cK.sp * (K.ow.slow ? .65 : 1) : st === 1 ? 1.4 : (running ? cS.sp * 1.52 : cS.sp) * (boost > 0 ? 1.45 : 1); if (frozen || root > 0) sp = 0; const working = (inp.alt || inp.keys.has('KeyE')) && ro === 's' && st === 0 && ph === 'play'; if (working) sp = 0;
      const w = K.wish(sp), j = inp.jump && !frozen && st !== 1 && root <= 0; const ac = Math.min(1, dt * (ground ? 12 : 4));
      if (dashT > 0) { dashT -= dt; for (const r of peers()) { const g = r.g; if (g.rid === rnd.id && g.ro === 's' && (g.st | 0) < 2 && !dashHit.has(r.id) && r.mesh.position.distanceTo(p) < 1.9) { dashHit.add(r.id); K.send({ t:'hit', c:r.id, dm:cK.dmg }); bonus.hit++; K.sfx('hit'); } } for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4 && !dashHit.has(m.id) && Math.hypot(m.x - p.x, m.z - p.z) < 1.9) { dashHit.add(m.id); mobs.hit(m, 1); bonus.hit++; } }
      else { v.x += (w.x - v.x) * ac; v.z += (w.z - v.z) * ac; }
      const ox = p.x, oz = p.z;
      if (spect || K.pw.fly) { K.flyV(v, j, dt); p.addScaledVector(v, dt); p.y = clamp(p.y, hAt(p.x, p.z) + .5, 40); p.x = clamp(p.x, -90, 90); p.z = clamp(p.z, -90, 90); }
      else { v.y = Math.max(-40, v.y - 26 * K.grav * dt); if (j && !wasJ && ground) { v.y = 8.5; ground = false; K.sfx('jump', .4); } const r = S.move(p, v, dt); ground = r.ground;
        const d = Math.hypot(p.x, p.z), gap = gateOpen() && Math.abs(p.x) < 3 && ro === 's'; if (d > R - 1 && !gap) { p.x *= (R - 1) / d; p.z *= (R - 1) / d; } if (p.y < hAt(p.x, p.z) - 2) p.y = hAt(p.x, p.z) + .5;
        if (gap && p.z < GZ - 1.5 && st === 0 && ph === 'play') { st = 3; K.sfx('win'); K.toast('YOU ESCAPED!', 'You got out. Nice!', 3000); K.send({ t:'es' }); spectate(); } }
      if (active) moved += Math.min(2, Math.hypot(p.x - ox, p.z - oz));
      wasJ = j;
      // hiding
      hidden = ro === 's' && st === 0 && ((!running && bushes.some(b => Math.hypot(b.x - p.x, b.z - p.z) < b.s * .95)) || vanish > 0);
      bub.visible = shield > 0; me.traverse(o => { if (o.isMesh && o !== bub && o.material) { if (vanish > 0) { if (!o.userData.vt) { o.userData.vt = 1; o.userData.vm = o.material; o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .3; } } else if (o.userData.vt) { o.material = o.userData.vm; o.userData.vt = 0; } } });
      // traps, items
      if (alive() && st === 0) { for (const tr of [...traps]) if (Math.hypot(tr.x - p.x, tr.z - p.z) < .9) { root = 2.5; popTrap(tr.id); K.send({ t:'trx', id:tr.id, me:1 }); K.sfx('hurt'); K.toast('🪤 Stuck in a bog trap!', 'The killer knows where you are…', 1800); }
        if (!item) itemSp.forEach((it, i) => { if (!taken.has(i) && Math.hypot(it.x - p.x, it.z - p.z) < 1.4) takeItem(i, true); }); }
      itemSp.forEach(it => { if (it.g.visible) { it.g.rotation.y = now / 600; it.g.position.y = hAt(it.x, it.z) + .6 + Math.sin(now / 300) * .12; } });
      // using: lanterns and helping friends up
      let tp = ''; if (ro === 's' && st === 0 && ph === 'play') { let li = -1; LAN.forEach((L, i) => { if (lp[i] < 1 && Math.hypot(L.x - p.x, L.z - p.z) < 2.6) li = i; });
        let down = null; for (const r of peers()) if (r.g.rid === rnd.id && r.g.st === 1 && r.mesh.position.distanceTo(p) < 2.4) down = r; const need = cS.rv || 3;
        if (down) { if (working) { if (!rv || rv.id !== down.id) rv = { id:down.id, t:0 }; rv.t += dt; if (rv.t >= need) { K.send({ t:'rv', c:down.id }); K.feed('You helped ' + down.name + ' up!', 'say'); rv = null; bonus.rv++; K.sfx('level', .5); } } else rv = null; tp = `<b>${K.isTouch ? 'Hold Fix' : 'Hold E'} to help ${esc(down.name)} up</b>${rv ? `<div class="hn-pb"><i style="width:${rv.t / need * 100}%"></i></div>` : ''}`; }
        else if (li >= 0) { if (working) { const dp = Math.min(1 - lp[li], dt / 16 * (cS.fix || 1)); lp[li] += dp; bonus.lit += dp; fixT += dt; if (fixT > .5) { fixT = 0; K.sfx('step', .4); } me.userData.sw = 1; } tp = `<b>${working ? 'Lighting lantern ' + (li + 1) + '…' : (K.isTouch ? 'Hold Fix' : 'Hold E') + ' to light lantern ' + (li + 1)}</b><div class="hn-pb"><i style="width:${lp[li] * 100}%"></i></div>`; }
        else if (gateOpen()) tp = '<b>The gate is open! Run to the EXIT!</b>'; }
      else if (ro === 'k' && ph === 'play' && t - LOBBY < WAKE) tp = `<b>Waking up in ${Math.ceil(WAKE - (t - LOBBY))}…</b>`;
      else if (ro === 'k' && ko > 0) tp = `<b>💫 Knocked out… ${Math.ceil(ko)}</b>`;
      else if (ph === 'lobby') tp = ro === 'k' ? '<b>👹 You will be the killer!</b>' : ro === 's' ? `<b>${rnd.kl === 'b' ? 'A bot ' + esc(KILL[rnd.bk].n.replace(/^The /, '')) + ' is coming…' : esc((K.remotes.get(rnd.kl) || { name:'Someone' }).name) + ' is the killer!'}</b>` : '';
      // attacking: killers swing, survivors with the Admin Blaster shoot
      if (inp.fire && !K.busy()) { if (ro === 'k') swing(); else if (ro === 's' && gun && alive() && st === 0 && gunCd <= 0 && ph === 'play') { gunCd = .25; shoot(80, 45, .96, '#ff4fd8'); } }
      const k = killerPos(); if (k && k.m && alive() && !k.stun && ph === 'play' && t - LOBBY > WAKE && botHitT <= 0 && Math.hypot(k.x - p.x, k.z - p.z) < (k.c.id === 'giant' ? 2.2 : 1.6) && !(hidden && Math.hypot(k.x - p.x, k.z - p.z) > 1.2)) { botHitT = 1.8; getHit('The ' + k.c.n.replace(/^The /, ''), k.c.dmg); }
      // heartbeat when the killer is near
      const red = K.hud.querySelector('.hn-red'); if (alive() && k && !k.me && !k.ko) { const d = Math.hypot(k.x - p.x, k.z - p.z); if (d < 24) { hbT -= dt; if (hbT <= 0) { hbT = .32 + d / 24 * .9; K.sfx('boom', .1 + (1 - d / 24) * .28); } if (red) red.style.opacity = String(clamp((24 - d) / 24, 0, 1) * .55); } else if (red) red.style.opacity = '0'; } else if (red) red.style.opacity = '0';
      const dk = K.hud.querySelector('.hn-dark'); if (dk) dk.style.opacity = dark > 0 ? String(Math.min(1, dark) * .85) : '0';
      // the killer hears lanterns being lit
      pingT -= dt; if (ro === 'k' && pingT <= 0) { pingT = 2; LAN.forEach((L, i) => { if (lp[i] > lpOld[i] + .005 && lp[i] < 1) { K.ring(new V(L.x, L.y + .1, L.z), '#ff3a3a', 5, 1); K.pop('!', new V(L.x, L.y + 4.4, L.z), '#ff5a5a', 2); } }); lpOld = lp.slice(); } else if (ro !== 'k' && pingT <= 0) { pingT = 2; lpOld = lp.slice(); }
      // me
      me.visible = !spect; me.position.copy(p); const spd = Math.hypot(v.x, v.z), want = faceT > 0 ? faceR : spd > .6 ? Math.atan2(v.x, v.z) : me.rotation.y; let dr = want - me.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); me.rotation.y += dr * Math.min(1, dt * 12); me.rotation.z = st === 1 ? 1.4 : 0; K.moveFrog(me, spd, !ground, dt);
      if (me.userData.hol) { const a = me.userData.hol.userData; for (const s of [1, -1]) if (a['arm' + s]) a['arm' + s].rotation.x += (-.35 - a['arm' + s].rotation.x) * Math.min(1, dt * 6); me.userData.hol.rotation.z = stun > 0 || ko > 0 ? Math.sin(now / 60) * .2 : 0; }
      // remote players: killer costumes, survivor gear, downed and hidden frogs
      for (const r of K.remotes.values()) { const g = r.g || {}, mine = g.rid === rnd.id, kk = mine && g.ro === 'k'; dress(r.mesh, kk ? kByI(g.kc).id : ''); wear(r.mesh, mine && g.ro === 's' ? sByI(g.kc).id : ''); const gone = !mine || g.ro === 'x' || (g.st | 0) >= 2; const hid = g.hd && ro === 'k' && howl <= 0 && r.mesh.position.distanceTo(p) > 2.5; r.mesh.visible = !gone && !hid; r.mesh.rotation.z = g.st === 1 ? 1.4 : 0; if (r.tag) r.tag.visible = !kk || ro !== 's' || r.mesh.position.distanceTo(p) < 14;
        const u = r.mesh.userData; if (g.sh && !u.bub) { u.bub = bub.clone(); u.bub.visible = true; r.mesh.add(u.bub); } else if (!g.sh && u.bub) { r.mesh.remove(u.bub); u.bub = null; }
        if (howl > 0 && g.ro === 's' && !gone && Math.random() < dt * 3) K.beam(r.mesh.position.clone(), r.mesh.position.clone().setY(r.mesh.position.y + 14), '#ff3a3a', .12, .4); }
      if (howl > 0 && Math.random() < dt * 3) for (const m of mobs.map.values()) if (m.type === 1 && m.st !== 4) K.beam(new V(m.x, m.y, m.z), new V(m.x, m.y + 14, m.z), '#ff3a3a', .12, .4);
      spawnBots(); if (mobs.boss() && rnd && !rnd.botsN && rnd.bots) rnd.botsN = [...mobs.map.values()].filter(m => m.type === 1).length; mobs.frame(dt);
      // camera behind you (spectators look around freely)
      const ad = K.aimDir(), big = ro === 'k' && cK.id === 'giant', o = new V(p.x, p.y + (ro === 'k' ? (big ? 3.6 : 2.6) : 1.8), p.z), q = spect ? 2 : ro === 'k' ? (big ? 7.5 : 6) : 5.5; let tt = q; for (let i = .6; i < q; i += .4) if (o.y - ad.y * i < hAt(o.x - ad.x * i, o.z - ad.z * i) + .35) { tt = Math.max(1, i - .4); break; } camera.position.lerp(new V().copy(o).addScaledVector(ad, -tt), Math.min(1, dt * 20)); camera.lookAt(camera.position.clone().add(ad));
      // night look
      const br = K.ow.bright; scene.fog.far = br ? 70 : dark > 0 ? 10 : ro === 'k' ? 30 : 34; hemi.intensity = br ? .9 : ro === 'k' ? .5 : .42; flame.scale.y = 1 + Math.sin(now / 90) * .12; fireL.intensity = 1.2 + Math.sin(now / 70) * .2; flyM.position.y = M.edge === 'pine' ? -((now / 900) % 6) + 3 : Math.sin(now / 1500) * .6; flyM.rotation.y = now / 20000;
      tip(tp); if (Math.floor(now / 250) !== Math.floor((now - dt * 1000) / 250)) hud();
    },
    key(c){ if (c === 'KeyQ') power(); if (c === 'KeyF') useItem(); if (c === 'KeyB') shop(); if (c === 'KeyE' && phase() === 'lobby') K.toast('Get ready!', 'Light lanterns when the night starts', 1200); },
    tap(b){ if (b === 0 && role() === 'k') swing(); },
    state(){ const ro = role(), s = { x:+p.x.toFixed(2), y:+p.y.toFixed(2), z:+p.z.toFixed(2), r:+me.rotation.y.toFixed(2), a:+Math.hypot(v.x, v.z).toFixed(1), j:ground ? 0 : 1, rid:inRound() ? rnd.id : '', ro, st, hp:Math.round(hp), hd:hidden ? 1 : 0, lp:lp.map(x => +x.toFixed(3)), it:[...taken], kc:ro === 'k' ? cK.id : cS.id, mb:mobs.snap() };
      if (ro === 'k') { s.kh = Math.round(kh); if (ko > 0) s.ko = 1; } if (shield > 0) s.sh = 1; if (amAuth() && rnd) s.A = stateA(); if (wantK) s.wk = 1; return s; },
    onPeer(r, s){ mobs.recv(r, s.mb); },
    onEv(r, e){ mobs.ev(r, e); if (!rnd) return; const g = r.g || {};
      if (e.t === 'hit' && e.c === my() && g.ro === 'k' && g.rid === rnd.id) getHit(r.name, num(e.dm, 1, 80, 50));
      if (e.t === 'rv' && e.c === my() && st === 1) { st = 0; hp = Math.round(mhp / 2); K.toast('You’re back up!', r.name + ' helped you. Keep going!', 1800); K.sfx('level', .6); hud(); }
      if (e.t === 'stun' && e.c === my() && role() === 'k') { stun = 2.4; K.toast('😵 FLASHED!', r.name + ' stunned you', 1500); K.sfx('zap'); }
      if (e.t === 'stb' && mobs.boss()) for (const m of mobs.map.values()) if (m.type === 0) m.stun = 2.4;
      if (e.t === 'dk' && e.c === my()) hurtMe(num(e.dm, 0, 150, 0), r.name);
      if (e.t === 'dkb' && mobs.boss()) for (const m of mobs.map.values()) if (m.type === 0) hurtBot(m, num(e.dm, 0, 150, 0), r.name);
      if (e.t === 'ko') koMsg(e.by ? String(e.by).slice(0, 30) : '', g.ro === 'k' ? r.name : 'the bot killer');
      if (e.t === 'kup') K.feed('👹 ' + r.name + ' got back up!', 'say');
      if (e.t === 'gs') K.beam(new V(num(e.x, -200, 200), num(e.y, -50, 90), num(e.z, -200, 200)), new V(num(e.a, -200, 200), num(e.b, -50, 90), num(e.c2, -200, 200)), /^#[0-9a-f]{6}$/i.test(e.col) ? e.col : '#ffffff', .1, .25);
      if (e.t === 'pk') takeItem(num(e.i, 0, ITN - 1) | 0, false);
      if (e.t === 'tr') addTrap(num(e.x, -200, 200), num(e.z, -200, 200), String(e.id).slice(0, 8));
      if (e.t === 'trx') { popTrap(String(e.id).slice(0, 8)); if (e.me && role() === 'k') K.toast('🪤 Got one!', r.name + ' stepped in your trap', 1500); }
      if (e.t === 'sn') snuff(num(e.i, 0, NL - 1) | 0);
      if (e.t === 'stp') stomp(num(e.x, -200, 200), num(e.z, -200, 200), num(e.dm, 1, 80, 60));
      if (e.t === 'dc') addDecoy(num(e.x, -200, 200), num(e.z, -200, 200), String(e.id).slice(0, 8), r.name);
      if (e.t === 'dcx') { const d = decoys.find(x => x.id === String(e.id).slice(0, 8)); if (d) popDecoy(d); }
      if (e.t === 'hl' && alive() && st === 0 && Math.hypot(num(e.x, -200, 200) - p.x, num(e.z, -200, 200) - p.z) < 7) { hp = Math.min(mhp, hp + 40); K.pop('+40', new V(p.x, p.y + 2.2, p.z), '#7fff7a', 1.8); K.toast('🩹 Healed', r.name + ' healed you', 1200); hud(); }
      if (e.t === 'dsh') K.sfx('whoosh', .4);
      if (e.t === 'fl') K.burst(new V(num(e.x, -200, 200), (r.mesh.position.y || 0) + 1.2, num(e.z, -200, 200)), ['#ffffff', '#fff7c4'], 20, 8, .16);
      if (e.t === 'hw') { K.feed('👹 The killer howled!', 'say'); if (role() === 's') K.sfx('zap', .6); }
      if (e.t === 'sw') { const h = r.mesh.userData.hol; if (h && h.userData.arm1) { h.userData['arm1'].rotation.x = -2.2; h.userData['arm-1'].rotation.x = -2.2; } K.sfx('whoosh', .4); }
      if (e.t === 'dn') K.feed('🩸 ' + r.name + ' is down! Help them up!', 'say');
      if (e.t === 'c') K.feed('👻 ' + r.name + ' was caught', 'say');
      if (e.t === 'es') K.feed('🎉 ' + r.name + ' escaped!', 'say'); },
    onLeave(r){ dress(r.mesh, ''); wear(r.mesh, ''); },
    stop(){}, _t:{ p, v, mobs, sv, MAPS, dress, wear, KILL, SURV, useMap, shop, shoot, useItem, award, get LAN(){ return LAN; }, get M(){ return M; }, get hAt(){ return hAt; }, get rnd(){ return rnd; }, set lp(x){ lp = x; }, get lp(){ return lp; }, get st(){ return st; }, get hp(){ return hp; }, get kh(){ return kh; }, get item(){ return item; }, set item(x){ item = x; }, get gun(){ return gun; }, get aliveT(){ return aliveT; }, get moved(){ return moved; }, get items(){ return itemSp; }, get traps(){ return traps; }, get decoys(){ return decoys; }, role, phase, tNow, newNight, swing, power, getHit, skip(s){ if (rnd) rnd.t0 -= s * 1000; }, get bushes(){ return bushes; }, killerPos, mk(){ wantK = true; }, nextMap(i){ forceMp = i; }, setChar(s, k){ if (s) sv.sc = s; if (k) sv.kc = k; cS = sByI(sv.sc); cK = kByI(sv.kc); mhp = cS.hp; hp = mhp; kh = cK.hp; } }
  };
};
