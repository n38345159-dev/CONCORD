/* SUNDAY NIGHT MISERY: a rhythm battle game for Concord.
   Everything here is original: the songs are composed and played live by the code
   below (Web Audio), and the characters and stages are drawn on a canvas.

   window.makeSNM(host) returns { open(), close(), refresh() }.
   host = { root, load(key,default), save(key,value), exit(), result(), share(text)|null, board(key) } */
(function(){
'use strict';

/* =============== songs =============== */
const DIFFS = [['e','Easy'],['n','Normal'],['h','Hard']];
const NOTE_COL = ['#ff5fa2','#3fc9ff','#7cf25c','#ffb02e'];
const SCALES = { minor:[0,2,3,5,7,8,10], major:[0,2,4,5,7,9,11], dark:[0,1,3,5,7,8,10] };
// form: I intro · O opponent · P player · D duet · B break · E ending. Each letter is 2 bars.
const SONGS = [
  { id:'warmup',  name:'Warm Up',        week:0, bpm:100, key:57, scale:'major', prog:[0,3,4,0], sp:.8,  lv:0,  opp:'lily',   stage:'bedroom', beat:'pop',   seed:11, form:'IOPOPOPDE' },
  { id:'snooze',  name:'Snooze',         week:1, bpm:112, key:57, scale:'minor', prog:[0,5,3,4], sp:.9,  lv:0,  opp:'snooze', stage:'bedroom', beat:'pop',   seed:23, form:'IOPOPBOPOPDE' },
  { id:'fivemore',name:'Five More Minutes',week:1,bpm:124,key:55, scale:'minor', prog:[0,2,5,4], sp:1,   lv:1,  opp:'snooze', stage:'bedroom', beat:'house', seed:37, form:'IOPOPBOPOPDDE' },
  { id:'wakeup',  name:'WAKE UP',        week:1, bpm:138, key:59, scale:'minor', prog:[0,5,2,6], sp:1.1, lv:2,  opp:'snooze', stage:'bedroom', beat:'house', seed:41, form:'IOPOPOPBOPOPDDE' },
  { id:'due',     name:'Due Tomorrow',   week:2, bpm:120, key:54, scale:'minor', prog:[0,3,5,4], sp:1.05,lv:1,  opp:'paige',  stage:'school',  beat:'trap',  seed:53, form:'IOPOPBOPOPDDE' },
  { id:'essay',   name:'Five Page Essay',week:2, bpm:132, key:56, scale:'minor', prog:[0,6,5,4], sp:1.15,lv:2,  opp:'paige',  stage:'school',  beat:'trap',  seed:67, form:'IOPOPOPBOPOPDDE' },
  { id:'nighter', name:'All-Nighter',    week:2, bpm:150, key:52, scale:'minor', prog:[0,5,3,6], sp:1.25,lv:2,  opp:'paige',  stage:'school',  beat:'dnb',   seed:71, form:'IOPOPOPBOPOPOPDDE' },
  { id:'dread',   name:'Dread',          week:3, bpm:126, key:50, scale:'dark',  prog:[0,1,0,5], sp:1.2, lv:2,  opp:'monday', stage:'void',    beat:'trap',  seed:83, form:'IOPOPOPBOPOPDDE' },
  { id:'1159',    name:'11:59 PM',       week:3, bpm:144, key:52, scale:'dark',  prog:[0,5,1,4], sp:1.3, lv:3,  opp:'monday', stage:'void',    beat:'house', seed:97, form:'IOPOPOPBOPOPOPDDE' },
  { id:'monday',  name:'NO SCHOOL MONDAY',week:3, bpm:160, key:49, scale:'dark',  prog:[0,1,5,6], sp:1.4, lv:3,  opp:'monday', stage:'void',    beat:'dnb',   seed:109,form:'IOPOPOPBOPOPOPDDDDE' },
  { id:'detention',name:'DETENTION MONDAY',week:4,bpm:300, key:47, scale:'dark',  prog:[0,1,6,5], sp:1.5, lv:3,  opp:'detention',stage:'void', beat:'dnb',   seed:666,form:'IOPOPOPBOPOPDDDDDE', doom:1 }   // doom: the endless one. It loops for 50 hours while the arrows speed up to 1,000,000x
];
const MENU = { id:'menu', bpm:96, key:57, scale:'minor', prog:[0,5,3,4], lv:0, beat:'pop', seed:5, form:'BBBB', menu:1 };
const DOOM_LEN = 50 * 3600, DOOM_FAST = 1e6, DOOM_RAMP = 10;   // seconds, times faster, seconds to get there
const hms = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const songById = id => SONGS.find(s => s.id === id);
const WEEKS = [
  { n:0, name:'Practice', tag:'Lily shows you how to sing', songs:['warmup'], opp:'lily' },
  { n:1, name:'Snooze', tag:'Your alarm clock has had enough', songs:['snooze','fivemore','wakeup'], opp:'snooze' },
  { n:2, name:'Homework', tag:'You forgot. Paige did not.', songs:['due','essay','nighter'], opp:'paige' },
  { n:3, name:'No School Monday', tag:'It was always coming', songs:['dread','1159','monday'], opp:'monday' },
  { n:4, name:'Detention Monday', tag:'Almost impossible. Also it’s 50 hours long.', songs:['detention'], opp:'detention' }
];
const TALK = {
  warmup:[['lily','Hey Croak! Sunday’s not over yet. Sing with me?'],['lily','When an arrow lands on the shapes, hit that direction. Copy what I sing!'],['croak','Ribbit.']],
  snooze:[['snooze','BRRRING! It’s 9 PM. Did you set me for tomorrow?'],['croak','Ribbit…?'],['snooze','You were going to THROW me again. Not this time, frog.']],
  fivemore:[['snooze','Okay, you can hold a tune.'],['snooze','But you ALWAYS say “five more minutes.” Let’s see you last five!']],
  wakeup:[['snooze','That’s it. Maximum volume.'],['lily','Croak, cover your ears! Wait, do frogs have ears?']],
  due:[['paige','Hi! Remember me? You got me on Tuesday.'],['croak','…'],['paige','I’m due tomorrow. You haven’t even written your NAME.']],
  essay:[['paige','Five pages. Double spaced. No giant font.'],['croak','Ribbit ribbit.'],['paige','“My frog ate it” is not a source!']],
  nighter:[['paige','It’s 2 AM and I’m still blank.'],['lily','You can finish this! Last push!']],
  dread:[['monday','…'],['lily','Croak? Why did all the lights go out?'],['monday','I come every week. Nobody has ever stopped me.']],
  '1159':[['monday','One minute left.'],['monday','Watch out for my marks. Touch the red X’s and you belong to me.']],
  monday:[['croak','RIBBIT.'],['monday','Then sing, little frog. Sing until midnight.']],
  detention:[['detention','SO. YOU THOUGHT THERE WAS NO SCHOOL.'],['lily','Croak… he’s on FIRE. Why is he on fire?!'],['detention','You have detention. Forever. Nobody has EVER left.'],['detention','THIS SONG IS 50 HOURS LONG. AND IT GETS 1,000,000 TIMES FASTER.'],['croak','…ribbit.']]
};
const NAMES = { croak:'Croak', lily:'Lily', snooze:'Snooze', paige:'Paige', monday:'No School Monday', detention:'DETENTION MONDAY' };

function rng(seed){ let a = seed * 7919 % 2147483647; return () => (a = a * 16807 % 2147483647) / 2147483647; }
/* 16 steps per bar. x = note, - = keep holding, . = rest */
const RHY = [
  ['x...x...x...x---','x...x.x.x...x---','x---x---x...x...','x...x...x.x.x...'],
  ['x..x..x.x---x...','x.x.x..xx---x.x.','x..x..x.x.x.x---','x.x...x.x.x.x---'],
  ['x.xx.xx.x.x.x---','x..xx.x.x..xx.x.','xx.xx.x.x---x.x.','x.x.xxx.x.x.x---','x.x.x.xxx---x.x.'],
  ['xxxxx.x.xxx.x---','x.xxx.xxx.x.xxx.','xxx.xxx.x.xxx---','x.x.xxxxx.x.x---','xx.xx.xxx.xxx.x.']
];

/* Compose a song: the same seed always gives the same song, so scores are fair. */
function compose(song){
  if (song._c) return song._c;
  const r = rng(song.seed), pick = a => a[Math.floor(r() * a.length)], sc = SCALES[song.scale];
  const midi = deg => { const o = Math.floor(deg / 7); return song.key + 12 * o + sc[deg - o * 7]; };
  const sing = [], secs = [];
  let motif = null;
  const makeBar = (lv, off) => {
    const out = [], pat = pick(RHY[Math.max(0, Math.min(3, lv))]);
    for (let i = 0; i < 16; i++) if (pat[i] === 'x') {
      let len = 1; while (pat[i + len] === '-') len++;
      let mv = pick([-2,-1,-1,0,1,1,2,3]); if (i % 8 === 0) { off = pick([0,2,4]); mv = 0; }
      off += mv; if (off > 8) off -= 4; if (off < -3) off += 4;
      const p = out[out.length - 1];
      if (p && i - p.s === 1 && ((p.o - off) % 4 === 0)) off += pick([-1, 1]);   // no super fast same-key notes
      out.push({ s:i, o:off, len:len >= 3 ? len : 1 });
    }
    return out;
  };
  const makeMotif = lv => { const a = makeBar(lv, 0), b = r() < .45 ? a.map(n => ({ ...n })) : makeBar(lv, 2); return [a, b]; };
  let pair = 0;
  [...song.form].forEach((k, i) => {
    const late = i > song.form.length * .55, lv = song.lv + (late && song.lv > 0 && song.lv < 3 ? 1 : 0) - (i < 3 && song.lv > 1 ? 1 : 0);
    if (k === 'O') { motif = makeMotif(lv); if (i > 1) pair ^= 1; }
    if (k === 'D') { motif = makeMotif(lv); pair ^= 1; }
    const chords = [song.prog[pair * 2], song.prog[pair * 2 + 1]];
    secs.push({ k, chords, late });
    const put = (who, m, up) => m.forEach((bar, b) => bar.forEach(n => sing.push({ st:i * 32 + b * 16 + n.s, len:n.len, who, lane:((n.o % 4) + 4) % 4, midi:midi(chords[b] % 7 + n.o + up) })));
    if (k === 'O') put(0, motif, 0);
    if (k === 'P') { if (r() < .5 && song.lv > 0) motif = [motif[0], makeBar(lv, 2)]; put(1, motif, 7); }
    if (k === 'D') { put(0, motif, 0); put(1, motif, 7); }
  });
  const stepT = 60 / song.bpm / 4;
  return song._c = { sing, secs, stepT, midi, end:song.form.length * 32 * stepT };
}

/* Turn the melody into arrows for one difficulty. */
function chart(song, diff){
  if (song.doom) return doomChart(song, diff);
  const c = compose(song), gap = diff === 'e' ? 4 : diff === 'n' ? 2 : 1, r = rng(song.seed + 500), out = [], last = [-99, -99];
  for (const n of c.sing) {
    if (n.st - last[n.who] < gap) continue; last[n.who] = n.st;
    out.push({ t:n.st * c.stepT, st:n.st, len:n.len >= 3 ? (n.len - 1) * c.stepT : 0, lane:n.lane, who:n.who });
    if (diff === 'h' && n.who === 1 && song.lv > 1 && n.st % 8 === 0 && r() < .3) out.push({ t:n.st * c.stepT, st:n.st, len:0, lane:(n.lane + 2) % 4, who:1, extra:1 });
  }
  const lastOn = {};
  for (const n of out) {
    let p = lastOn[n.who + '' + n.lane]; const near = q => q && n.t - q.t < .16;
    if (near(p)) { for (const l of [1, 3, 2]) { const k = (n.lane + l) % 4, q = lastOn[n.who + '' + k]; if (!near(q) && !(q && q.t + q.len > n.t)) { n.lane = k; p = q; break; } } }
    if (p && p.len && n.t - (p.t + p.len) < .22) p.len = Math.max(0, n.t - .22 - p.t) < .15 ? 0 : n.t - .22 - p.t;
    lastOn[n.who + '' + n.lane] = n;
  }
  if (song.week === 3 && diff !== 'e') {                        // red X notes: do NOT press these
    const c4 = .2;           // only in lanes with nothing to press nearby
    const free = (t, l) => !out.some(n => n.who === 1 && n.lane === l && n.t - c4 < t && n.t + n.len + c4 > t);
    c.secs.forEach((s, i) => { if (s.k !== 'P' && s.k !== 'D') return;
      for (let k = 0; k < (diff === 'h' ? 5 : 3); k++) { const st = i * 32 + 2 + 2 * Math.floor(r() * 14), t = st * c.stepT, l = Math.floor(r() * 4);
        if (free(t, l) && !out.some(n => n.bad && Math.abs(n.t - t) < c4 * 1.5)) out.push({ t, st, len:0, lane:l, who:1, bad:1 }); } });
  }
  return out.sort((a, b) => a.t - b.t).map(n => ({ ...n, hit:0, done:0 }));
}

/* DETENTION MONDAY: brutal but beatable. One arrow at a time, X's while you wait. Harder picks = more arrows. */
function doomChart(song, diff){
  const c = compose(song), r = rng(song.seed + 500), out = [], every = diff === 'e' ? 8 : diff === 'n' ? 4 : 2; let was = -1;
  for (const n of c.sing) if (!n.who) out.push({ t:n.st * c.stepT, st:n.st, len:n.len >= 3 ? (n.len - 1) * c.stepT : 0, lane:n.lane, who:0 });
  c.secs.forEach((s, i) => { for (let k = 0; k < 32; k++) { const st = i * 32 + k, t = st * c.stepT;
    if ((s.k === 'P' || s.k === 'D') && k % every === 0) { let l = Math.floor(r() * 4); if (l === was) l = (l + 1 + Math.floor(r() * 3)) % 4; was = l; out.push({ t, st, len:0, lane:l, who:1 }); }
    if (s.k === 'O' && k > 3 && k < 26 && k % 8 === 0) out.push({ t, st, len:0, lane:Math.floor(r() * 4), who:1, bad:1 }); } });
  return out.sort((a, b) => a.t - b.t).map(n => ({ ...n, hit:0, done:0 }));
}

/* =============== sound =============== */
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
let noiseBuf = null;
function noise(ctx){ if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s; }
function env(ctx, t, a, peak, dur, dst){ const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); g.connect(dst); return g; }
const I = {
  kick(x, d, t, v = .8){ const o = x.createOscillator(), g = env(x, t, .002, v, .24, d); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .11); o.connect(g); o.start(t); o.stop(t + .26); },
  snare(x, d, t, v = .4){ const n = noise(x), f = x.createBiquadFilter(), g = env(x, t, .001, v, .17, d); f.type = 'highpass'; f.frequency.value = 1400; n.connect(f).connect(g); n.start(t, Math.random() * .5); n.stop(t + .19);
    const o = x.createOscillator(), g2 = env(x, t, .001, v * .6, .1, d); o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(140, t + .09); o.connect(g2); o.start(t); o.stop(t + .12); },
  hat(x, d, t, v = .13, len = .04){ const n = noise(x), f = x.createBiquadFilter(), g = env(x, t, .001, v, len, d); f.type = 'highpass'; f.frequency.value = 7500; n.connect(f).connect(g); n.start(t, Math.random() * .5); n.stop(t + len + .02); },
  bass(x, d, t, m, len, v = .3){ const o = x.createOscillator(), f = x.createBiquadFilter(), g = env(x, t, .006, v, len, d); o.type = 'sawtooth'; o.frequency.value = hz(m); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + len); o.connect(f).connect(g); o.start(t); o.stop(t + len + .02); },
  pluck(x, d, t, m, len, v = .08){ const o = x.createOscillator(), g = env(x, t, .004, v, len, d); o.type = 'square'; o.frequency.value = hz(m); const f = x.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; o.connect(f).connect(g); o.start(t); o.stop(t + len + .02); },
  pad(x, d, t, ms, len, v = .035){ const f = x.createBiquadFilter(), g = x.createGain(); f.type = 'lowpass'; f.frequency.value = 1300; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .08); g.gain.setValueAtTime(v, t + len - .08); g.gain.linearRampToValueAtTime(0, t + len); f.connect(g).connect(d); ms.forEach((m, i) => { const o = x.createOscillator(); o.type = 'sawtooth'; o.detune.value = i * 5 - 5; o.frequency.value = hz(m); o.connect(f); o.start(t); o.stop(t + len + .02); }); }
};
// each singer has their own voice: [wave, octave shift, mouth filters, loudness, extra]
const VOICE = { croak:['sawtooth',0,[[640,5],[1250,7]],.5], lily:['triangle',12,[[900,4],[2100,6]],.75], snooze:['square',0,[[1100,5],[2700,8]],.36], paige:['sawtooth',0,[[480,7],[1900,6]],.52], monday:['sawtooth',-12,[[330,4],[880,7]],.75], detention:['sawtooth',-12,[[260,4],[1150,6]],.85] };
function voice(x, d, t, m, len, who, lane){
  const [wave, shift, forms, vol] = VOICE[who], g = x.createGain(), o = x.createOscillator(), f0 = hz(m + shift);
  o.type = wave; o.frequency.setValueAtTime(f0 * .9, t); o.frequency.exponentialRampToValueAtTime(f0, t + .035);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.setValueAtTime(vol * .8, t + Math.max(.03, len - .05)); g.gain.linearRampToValueAtTime(0, t + len);
  if (len > .3) { const l = x.createOscillator(), lg = x.createGain(); l.frequency.value = 5.5; lg.gain.value = f0 * .014; l.connect(lg).connect(o.frequency); l.start(t + .15); l.stop(t + len); }
  const open = [1, .82, 1.25, 1.08][lane];                       // each direction is a different vowel
  forms.forEach(([f, q]) => { const b = x.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * open; b.Q.value = q * .5; o.connect(b).connect(g); });
  const dry = x.createGain(); dry.gain.value = .16; o.connect(dry).connect(g);
  if (who === 'monday' || who === 'detention') { const o2 = x.createOscillator(); o2.type = 'square'; o2.frequency.value = f0 * 1.006; o2.connect(dry); o2.start(t); o2.stop(t + len + .02); }
  g.connect(d); o.start(t); o.stop(t + len + .02);
}
/* Every sound in the song as [time, play(ctx, buses, when)], sorted. */
function score(song){
  if (song._s) return song._s;
  const c = compose(song), S = c.stepT, ev = [], add = (st, f) => ev.push([st * S, f]);
  c.secs.forEach((sec, i) => {
    const b0 = i * 32, quiet = sec.k === 'I', brk = sec.k === 'B', end = sec.k === 'E';
    if (end) { add(b0, (x, b, t) => { I.kick(x, b.inst, t); I.snare(x, b.inst, t, .5); I.bass(x, b.inst, t, song.key - 24, 1.4, .4); I.pad(x, b.inst, t, [0,2,4].map(n => c.midi(n)), 1.6, .06); }); return; }
    for (let s = 0; s < 32; s++) {
      const q = s % 16, st = b0 + s; let k = 0, sn = 0;
      if (song.beat === 'pop') { k = q === 0 || q === 8 || (q === 10 && sec.late); sn = q === 4 || q === 12; }
      if (song.beat === 'house') { k = q % 4 === 0; sn = q === 4 || q === 12; }
      if (song.beat === 'trap') { k = q === 0 || q === 6 || q === 10; sn = q === 8; }
      if (song.beat === 'dnb') { k = q === 0 || q === 10; sn = q === 4 || q === 12 || (q === 15 && sec.late); }
      if (quiet && s < 16) { k = q % 8 === 0; sn = 0; }
      if (k) add(st, (x, b, t) => I.kick(x, b.inst, t));
      if (sn) add(st, (x, b, t) => I.snare(x, b.inst, t));
      if (s >= 28 && (i % 2 === 0)) add(st, (x, b, t) => I.snare(x, b.inst, t, .12 + (s - 28) * .06));
      const hatOn = song.beat === 'trap' ? (q % 2 === 0 || (q > 12)) : song.beat === 'house' ? q % 4 === 2 : q % 2 === 0;
      if (hatOn && !(quiet && s < 16)) add(st, (x, b, t) => I.hat(x, b.inst, t, q % 4 === 2 ? .16 : .09, song.beat === 'house' ? .08 : .04));
      const ch = sec.chords[s >> 4] % 7, bassOn = song.beat === 'dnb' ? [0,3,6,10,12].includes(q) : song.beat === 'trap' ? [0,6,10,14].includes(q) : q % 4 === (song.beat === 'house' ? 2 : 0) || q === 14;
      if (bassOn && !(quiet && s < 16)) add(st, (x, b, t) => I.bass(x, b.inst, t, c.midi(ch) - 24 + (q === 14 ? 12 : 0), S * 2.6));
      if (q === 0) add(st, (x, b, t) => I.pad(x, b.inst, t, [ch, ch + 2, ch + 4].map(n => c.midi(n)), S * 16));
      if ((brk || song.menu || quiet) && s % 2 === 0) { const deg = ch + [0,4,2,7,4,9,7,4][(s / 2) % 8]; add(st, (x, b, t) => I.pluck(x, b.inst, t, c.midi(deg) + 12, S * 3)); }
    }
  });
  if (!song.menu) for (const n of c.sing) { const who = n.who ? 'croak' : song.opp; ev.push([n.st * S, (x, b, t) => voice(x, n.who ? b.me : b.opp, t, n.midi, Math.max(S * 1.05, (n.len > 1 ? n.len - .3 : 1.15) * S), who, n.lane)]); }
  return song._s = ev.sort((a, b) => a[0] - b[0]);
}
function buses(ctx, out, vol){ const m = ctx.createGain(), comp = ctx.createDynamicsCompressor(), b = { main:m }; m.gain.value = vol; comp.threshold.value = -14; comp.ratio.value = 5; m.connect(comp).connect(out); for (const [k, v] of [['inst', .62], ['opp', .5], ['me', .55]]) { b[k] = ctx.createGain(); b[k].gain.value = v; b[k].connect(m); } b.kill = () => { try { m.disconnect(); comp.disconnect(); } catch (e) {} }; return b; }

/* =============== characters =============== */
const TAU = Math.PI * 2, INK = '#1a1026';
function pen(g, w = 5){ g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = g.lineCap = 'round'; }
function blob(g, x, y, rx, ry, fill, line = 5, rot = 0){ g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fillStyle = fill; g.fill(); if (line) { pen(g, line); g.stroke(); } }
function rr(g, x, y, w, h, r, fill, line = 5){ g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fillStyle = fill; g.fill(); if (line) { pen(g, line); g.stroke(); } }
function limb(g, pts, w, fill){ g.lineCap = g.lineJoin = 'round'; for (const [ww, c] of [[w + 9, INK], [w, fill]]) { g.beginPath(); g.moveTo(pts[0], pts[1]); if (pts.length > 4) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else g.lineTo(pts[2], pts[3]); g.lineWidth = ww; g.strokeStyle = c; g.stroke(); } }
function mouth(g, x, y, w, open, sad, teeth){
  if (open > .12) { blob(g, x, y + open * 6, w * (.45 + open * .25), 8 + open * 20, '#4a0f2a'); g.save(); g.beginPath(); g.ellipse(x, y + open * 6, w * (.45 + open * .25) - 3, 5 + open * 20, 0, 0, TAU); g.clip(); blob(g, x, y + 14 + open * 22, w * .4, 13, '#ff6f91', 0); if (teeth) { g.fillStyle = '#fff'; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(x + i * 13 - 7, y - 24); g.lineTo(x + i * 13 + 7, y - 24); g.lineTo(x + i * 13, y - 2); g.fill(); } } g.restore(); }
  else { g.beginPath(); pen(g, 5); if (sad) g.arc(x, y + w * .5, w * .5, Math.PI * 1.2, Math.PI * 1.8); else g.arc(x, y - w * .45, w * .55, Math.PI * .2, Math.PI * .8); g.stroke(); }
}
function frogHead(g, p, o){
  blob(g, -44, -44, 28, 28, o.skin); blob(g, 44, -44, 28, 28, o.skin);
  blob(g, 0, 0, 84, 58, o.skin);
  g.beginPath(); g.ellipse(0, -22, 70, 32, 0, 0, TAU); g.fillStyle = o.skin; g.fill();
  for (const s of [-1, 1]) {
    if (p.sad) { pen(g, 6); g.beginPath(); g.moveTo(s * 44 - 12, -56); g.lineTo(s * 44 + 12, -36); g.moveTo(s * 44 + 12, -56); g.lineTo(s * 44 - 12, -36); g.stroke(); continue; }
    blob(g, s * 44, -46, 19, p.blink ? 3 : 20, '#fff', 4); if (!p.blink) { blob(g, s * 44 + 5 + p.lx * 6, -45 + p.ly * 6, 9, 11, INK, 0); blob(g, s * 44 + 8 + p.lx * 6, -50 + p.ly * 6, 3.4, 3.4, '#fff', 0); }
  }
  blob(g, -60, 8, 12, 7, o.cheek, 0); blob(g, 60, 8, 12, 7, o.cheek, 0);
  mouth(g, 4, 14, 62, p.open, p.sad);
  if (o.phones) { pen(g, 11); g.beginPath(); g.arc(0, -12, 90, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#ff4757'; g.stroke(); rr(g, -101, -30, 24, 46, 10, '#ff4757'); rr(g, 77, -30, 24, 46, 10, '#ff4757'); }
  if (o.bow) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -78); g.lineTo(s * 36, -98); g.lineTo(s * 36, -58); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); pen(g, 5); g.stroke(); } blob(g, 0, -78, 10, 10, '#ff9f1c'); }
}
const CROAK = { skin:'#5fd35a', belly:'#d9f7b0', cheek:'#ff8fa3', shirt:'#3a5bff', phones:1 }, LILY = { skin:'#ff9ecb', belly:'#ffe3f1', cheek:'#ff5f8f', shirt:'#8a5cff', bow:1 };
function frogBody(g, p, o, mic){
  limb(g, [-24, -30, -48, -20, -40, -6], 20, o.skin); limb(g, [24, -30, 48, -20, 40, -6], 20, o.skin);
  blob(g, -46, -4, 30, 11, o.skin); blob(g, 46, -4, 30, 11, o.skin);
  limb(g, [-40, -96, -72, -80 + p.ay, -66 + p.ax * .5, -58 + p.ay], 17, o.skin);
  blob(g, 0, -72, 50, 52, o.shirt); g.save(); g.beginPath(); g.ellipse(0, -72, 47, 49, 0, 0, TAU); g.clip(); blob(g, 0, -38, 40, 30, o.belly, 0); g.restore();
  g.save(); g.translate(0, -160); g.rotate(p.hr || 0); frogHead(g, p, o); g.restore();
  const hx = 50 + p.ax, hy = -108 + p.ay; limb(g, [38, -92, 74, -78, hx, hy], 17, o.skin);
  if (mic) { g.save(); g.translate(hx, hy); g.rotate(-.5); rr(g, -6, -6, 12, 34, 5, '#3a3a4a', 4); blob(g, 0, -14, 14, 14, '#c9ced6', 4); g.restore(); }
  blob(g, hx, hy + 6, 12, 11, o.skin, 4);
}
const CH = {
  croak:{ col:'#5fd35a', body:(g, p) => frogBody(g, p, CROAK, 1), head:(g, p) => frogHead(g, p, CROAK) },
  lily:{ col:'#ff9ecb', body:(g, p) => frogBody(g, p, LILY, 1), head:(g, p) => frogHead(g, p, LILY) },
  snooze:{ col:'#ff4757', head(g, p){
      for (const s of [-1, 1]) { g.save(); g.translate(s * 50, -64 + (p.open > .1 ? Math.sin(p.now * 60) * 4 : 0)); g.rotate(s * .5); g.beginPath(); g.arc(0, 0, 32, Math.PI, 0); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); pen(g); g.stroke(); g.restore(); }
      rr(g, -6, -96, 12, 26, 4, '#c9ced6');
      blob(g, 0, 0, 84, 84, '#ff4757', 6); blob(g, 0, 0, 66, 66, '#fff7e6', 4);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; blob(g, Math.sin(a) * 57, Math.cos(a) * 57, 3, 3, INK, 0); }
      for (const s of [-1, 1]) { if (p.sad) { pen(g, 5); g.beginPath(); g.arc(s * 25, -12, 11, Math.PI, 0); g.stroke(); } else { blob(g, s * 25, -16, 12, p.blink ? 2 : 15, INK, 0); if (!p.blink) blob(g, s * 25 + p.lx * 5 + 2, -20 + p.ly * 5, 4.5, 4.5, '#fff', 0); pen(g, 6); g.beginPath(); g.moveTo(s * 40, -42); g.lineTo(s * 12, -33); g.stroke(); } }
      mouth(g, 0, 20, 50, p.open, p.sad, 1); },
    body(g, p){ limb(g, [-34, -44, -50, -8], 16, '#c9ced6'); limb(g, [34, -44, 50, -8], 16, '#c9ced6'); blob(g, -56, -5, 28, 11, '#3a3a4a'); blob(g, 56, -5, 28, 11, '#3a3a4a');
      limb(g, [-78, -120, -120, -100 + p.ay, -112 - p.ax, -140 + p.ay * 2], 14, '#c9ced6'); blob(g, -112 - p.ax, -140 + p.ay * 2, 17, 17, '#fff');
      g.save(); g.translate(0, -128); g.rotate(p.hr || 0); this.head(g, p); g.restore();
      limb(g, [78, -120, 116, -90, 96 + p.ax, -112 + p.ay * 1.5], 14, '#c9ced6'); blob(g, 96 + p.ax, -112 + p.ay * 1.5, 17, 17, '#fff'); } },
  paige:{ col:'#e8ecf5', head(g, p){
      for (let i = 2; i >= 0; i--) { g.save(); g.rotate((i - 1) * .06); rr(g, -76, -92, 152, 176, 6, ['#ffffff','#dfe6f5','#c3cee6'][i]); g.restore(); }
      g.strokeStyle = '#8fb4ff'; g.lineWidth = 3; for (let y = -58; y < 80; y += 20) { g.beginPath(); g.moveTo(-70, y); g.lineTo(70, y); g.stroke(); } g.strokeStyle = '#ff6b7a'; g.beginPath(); g.moveTo(-50, -86); g.lineTo(-50, 80); g.stroke();
      g.save(); g.translate(48, -66); g.rotate(-.25); g.fillStyle = '#e5263a'; g.font = '700 44px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('F', 0, 10); pen(g, 4); g.strokeStyle = '#e5263a'; g.beginPath(); g.ellipse(0, -5, 25, 24, 0, 0, TAU); g.stroke(); g.restore();
      for (const s of [-1, 1]) { if (p.sad) { pen(g, 5); g.beginPath(); g.arc(s * 28, -10, 11, Math.PI, 0); g.stroke(); } else { blob(g, s * 28, -18, 18, p.blink ? 3 : 19, '#fff', 5); if (!p.blink) blob(g, s * 28 + p.lx * 7 + 3, -16 + p.ly * 7, 7, 7, '#e5263a', 0); } }
      mouth(g, 0, 28, 74, p.open, p.sad, 1); },
    body(g, p){ const pencil = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1); g.save(); g.translate(x1, y1); g.rotate(a); rr(g, 0, -10, L, 20, 3, '#ffb02e'); rr(g, -14, -10, 16, 20, 4, '#ff8fa3'); g.beginPath(); g.moveTo(L, -10); g.lineTo(L + 26, 0); g.lineTo(L, 10); g.closePath(); g.fillStyle = '#ffe3bd'; g.fill(); pen(g); g.stroke(); blob(g, L + 22, 0, 4, 4, INK, 0); g.restore(); };
      pencil(-34, -62, -40, -22); pencil(34, -62, 40, -22); pencil(-76, -140, -128 - p.ax, -150 + p.ay * 2);
      g.save(); g.translate(0, -146); g.rotate(p.hr || 0); this.head(g, p); g.restore(); pencil(76, -130, 124 + p.ax, -138 + p.ay * 1.6); } },
  monday:{ col:'#a5122a', head(g, p){
      rr(g, -72, -76, 144, 140, 12, '#f2efe9', 6); g.save(); g.beginPath(); if (g.roundRect) g.roundRect(-72, -76, 144, 46, [12, 12, 0, 0]); else g.rect(-72, -76, 144, 46); g.fillStyle = '#a5122a'; g.fill(); pen(g, 5); g.stroke(); g.fillStyle = '#fff'; g.font = '400 34px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('MON', 0, -41); g.restore();
      for (const s of [-1, 1]) rr(g, s * 40 - 6, -92, 12, 30, 5, '#5a5a6a', 4);
      for (const s of [-1, 1]) { if (p.sad) { pen(g, 5); g.beginPath(); g.moveTo(s * 32 - 12, -8); g.lineTo(s * 32 + 12, -8); g.stroke(); } else { g.beginPath(); g.moveTo(s * 54, -20); g.lineTo(s * 12, -4); g.lineTo(s * 40, p.blink ? -10 : 10); g.closePath(); g.fillStyle = '#1a0008'; g.fill(); if (!p.blink) blob(g, s * 33 + p.lx * 5, -3 + p.ly * 3, 5, 5, '#ff1f3d', 0); } }
      mouth(g, 0, 32, 74, p.open, p.sad, 1); },
    body(g, p){ const sway = Math.sin(p.now * 2) * 8;
      g.beginPath(); g.moveTo(-58, -190); g.lineTo(58, -190); g.lineTo(70, -40); for (let i = 0; i <= 6; i++) g.lineTo(70 - i * 23 + sway * (i % 2 ? 1 : -.4), i % 2 ? 6 : -34); g.lineTo(-70, -40); g.closePath(); g.fillStyle = '#231329'; g.fill(); pen(g, 6); g.stroke();
      g.beginPath(); g.moveTo(-16, -190); g.lineTo(16, -190); g.lineTo(0, -160); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.moveTo(0, -174); g.lineTo(11, -110); g.lineTo(0, -96); g.lineTo(-11, -110); g.closePath(); g.fillStyle = '#a5122a'; g.fill(); pen(g, 4); g.stroke();
      const arm = (s, x, y) => { limb(g, [s * 54, -180, s * 110, -150, x, y], 20, '#231329'); for (let i = -1; i < 2; i++) limb(g, [x, y, x + s * 20, y + i * 13 - 6], 6, '#f2efe9'); };
      arm(-1, -112 - p.ax, -130 + p.ay * 2.4); g.save(); g.translate(0, -262); g.rotate(p.hr || 0); this.head(g, p); g.restore(); arm(1, 112 + p.ax, -140 + p.ay * 2.4); } },
  detention:{ col:'#ff6a00', head(g, p){ const now = p.now || 0;
      for (const [k, col] of [[1, '#e5263a'], [.74, '#ff8a1c'], [.45, '#ffe066']]) { g.beginPath(); g.moveTo(-84 * k, -60); for (let i = 0; i < 6; i++) { const x = (-84 + i * 28) * k; g.quadraticCurveTo(x - 4, -100 * k - 30, x + 14 * k, -70 - (62 + Math.sin(now * 11 + i * 2.1) * 16 + (i % 2) * 20) * k); g.quadraticCurveTo(x + 16 * k, -96, x + 28 * k, -66); } g.lineTo(84 * k, -40); g.lineTo(-84 * k, -40); g.closePath(); g.fillStyle = col; g.fill(); if (k === 1) { pen(g, 5); g.stroke(); } }
      rr(g, -84, -78, 168, 150, 10, '#241a22', 6); rr(g, -84, -78, 168, 44, 10, '#ff6a00', 5); g.fillStyle = INK; g.font = '400 23px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('DETENTION', 0, -47);
      const eye = (x, y, z, s) => { if (p.sad) { pen(g, 5); g.strokeStyle = '#ff6a00'; g.beginPath(); g.moveTo(x - 13, y); g.lineTo(x + 13, y); g.stroke(); return; } g.beginPath(); g.moveTo(x - 24 * z, y - (s < 0 ? 15 : s > 0 ? -3 : 8) * z); g.lineTo(x + 24 * z, y - (s > 0 ? 15 : s < 0 ? -3 : 8) * z); g.lineTo(x, y + (p.blink ? 3 : 17) * z); g.closePath(); g.fillStyle = '#ffe066'; g.fill(); if (!p.blink) blob(g, x + p.lx * 5, y + 2 + p.ly * 3, 5 * z, 6 * z, '#e5263a', 0); };
      eye(-42, -8, 1, -1); eye(42, -8, 1, 1); eye(0, -20, .7, 0);
      g.save(); pen(g, 5); g.strokeStyle = '#ff6a00'; const o = p.open * 24, y = 34; g.beginPath(); g.moveTo(-58, y - 6); for (let i = 1; i <= 8; i++) g.lineTo(-58 + i * 14.5, y - 6 + (i % 2 ? 12 : 0)); for (let i = 8; i >= 0; i--) g.lineTo(-58 + i * 14.5, y + 10 + o + (i % 2 ? -10 : 0)); g.closePath(); g.fillStyle = p.open > .2 ? '#e5263a' : '#ffe066'; g.fill(); g.stroke(); g.restore(); },
    body(g, p){ const sway = Math.sin(p.now * 3) * 9;
      g.beginPath(); g.moveTo(-78, -196); g.lineTo(78, -196); g.lineTo(92, -40); for (let i = 0; i <= 8; i++) g.lineTo(92 - i * 23 + sway * (i % 2 ? 1 : -.4), i % 2 ? 8 : -36); g.lineTo(-92, -40); g.closePath(); g.fillStyle = '#ff6a00'; g.fill(); g.save(); g.clip(); g.fillStyle = '#241a22'; for (let y = -176; y < 10; y += 44) g.fillRect(-120, y, 240, 20); g.restore(); pen(g, 6); g.stroke();
      for (let i = 0; i < 7; i++) { g.save(); g.translate(-66 + i * 22, -168 + i * 17); g.rotate(.65); pen(g, 11); g.beginPath(); g.ellipse(0, 0, 14, 8, 0, 0, TAU); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#c9ced6'; g.stroke(); g.restore(); }
      const arm = (s, x, y) => { limb(g, [s * 72, -182, s * 128, -150, x, y], 24, '#241a22'); if (s > 0) { g.save(); g.translate(x, y); g.rotate(.35 + p.ay * .01); rr(g, -12, -130, 24, 150, 3, '#ffd98a', 5); g.strokeStyle = INK; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-10, -118 + i * 14); g.lineTo(i % 2 ? -3 : 3, -118 + i * 14); g.stroke(); } g.restore(); } for (let i = -1; i < 2; i++) limb(g, [x, y, x + s * 22, y + i * 14 - 6], 7, '#ff6a00'); };
      arm(-1, -134 - p.ax, -130 + p.ay * 2.4); g.save(); g.translate(0, -266); g.rotate(p.hr || 0); this.head(g, p); g.restore(); arm(1, 132 + p.ax, -140 + p.ay * 2.4); } }
};
const DIR = [[-1, 0], [0, 1], [0, -1], [1, 0]];
function mkActor(id, x, y, sc, flip){ return { id, x, y, sc, flip, lx:0, ly:0, sq:0, open:0, ax:0, ay:0, dx:0, until:-9, lane:-1, miss:0, hop:0, blinkT:2 }; }
function actorSing(a, lane, now, dur, miss){ a.lane = lane; a.until = now + Math.max(.28, dur); a.miss = miss ? 1 : 0; a.open = miss ? 0 : 1; a.hop = 1; }
function actorTick(a, dt, now, bop){
  const on = now < a.until, d = on ? DIR[a.lane] : [0, 0], k = Math.min(1, dt * 18), fx = a.flip ? -d[0] : d[0];
  a.lx += (fx - a.lx) * k; a.ly += (d[1] - a.ly) * k; a.dx += (d[0] * 26 - a.dx) * k; a.ax += (fx * 24 - a.ax) * k; a.ay += (d[1] * 26 - a.ay) * k;
  const want = on ? (d[1] > 0 ? .13 : d[1] < 0 ? -.12 : .02) : bop * .07; a.sq += (want - a.sq) * Math.min(1, dt * 22);
  a.open += ((on && !a.miss ? .75 : 0) - a.open) * Math.min(1, dt * (on ? 14 : 10)); a.hop *= Math.pow(.001, dt); a.blinkT -= dt; if (a.blinkT < -.12) a.blinkT = 1.5 + Math.random() * 3;
}
function actorDraw(g, a, now){
  g.save(); g.translate(a.x + a.dx, a.y); g.scale(a.sc * (a.flip ? -1 : 1) * (1 + a.sq * .6), a.sc * (1 - a.sq)); g.fillStyle = '#0005'; g.beginPath(); g.ellipse(0, 2, 88, 14, 0, 0, TAU); g.fill();
  if (a.miss && now < a.until) g.filter = 'hue-rotate(200deg) brightness(.7)';
  CH[a.id].body(g, { lx:a.lx, ly:a.ly, ax:a.ax, ay:a.ay, open:a.open, sad:a.miss && now < a.until, hr:a.lx * .1, blink:a.blinkT < 0, now }); g.restore();
}
function headIcon(g, id, x, y, s, sad, flip){ g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); CH[id].head(g, { lx:0, ly:0, ax:0, ay:0, open:0, sad, blink:false, now:0 }); g.restore(); }

/* =============== stages (world: 0,0 is the middle, floor at y=230) =============== */
const FLOOR = 230;
const star = rng(9), STARS = Array.from({ length:70 }, () => [star() * 2400 - 1200, star() * 620 - 640, star() * 2 + 1]);
const STAGE = {
  bedroom(g, t, pulse){
    g.fillStyle = '#2b2a5e'; g.fillRect(-2000, -1400, 4000, 1630); g.fillStyle = '#343372'; for (let x = -1960; x < 2000; x += 160) g.fillRect(x, -1400, 80, 1630);
    rr(g, -250, -330, 500, 300, 14, '#0f1440', 14); g.save(); g.beginPath(); g.rect(-243, -323, 486, 286); g.clip(); STARS.forEach(([x, y, r], i) => { g.globalAlpha = .4 + .6 * Math.abs(Math.sin(t + i)); g.fillStyle = '#fff'; g.fillRect(x * .22, y * .5, r, r); }); g.globalAlpha = 1; blob(g, 140, -240, 46, 46, '#fff3c4', 0); blob(g, 122, -250, 40, 40, '#0f1440', 0);
    [[-240,120],[-160,170],[-90,100],[-20,150],[60,90],[130,130],[200,100]].forEach(([x, h], i) => { g.fillStyle = '#1d2259'; g.fillRect(x, -37 - h, 72, h); g.fillStyle = '#ffd97a'; for (let k = 0; k < 6; k++) if ((i * 5 + k * 3) % 4) g.fillRect(x + 12 + (k % 2) * 28, -25 - h + (k >> 1) * 26, 12, 12); }); g.restore();
    pen(g, 12); g.strokeStyle = '#8b5a3c'; g.strokeRect(-250, -330, 500, 300); g.beginPath(); g.moveTo(0, -330); g.lineTo(0, -30); g.stroke();
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 320, -360); g.quadraticCurveTo(s * 190, -200, s * 300, 0); g.lineTo(s * 350, 0); g.lineTo(s * 350, -360); g.closePath(); g.fillStyle = '#d6496a'; g.fill(); pen(g, 5); g.stroke(); }
    rr(g, -620, -270, 150, 190, 4, '#ffd23f'); headIcon(g, 'croak', -545, -160, .6); rr(g, 470, -250, 160, 120, 4, '#7cf25c'); g.fillStyle = INK; g.font = '400 26px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('SUNDAY', 550, -200); g.fillText('ZZZ', 550, -160);
    g.fillStyle = '#5a3b52'; g.fillRect(-2000, FLOOR - 70, 4000, 1600); g.fillStyle = '#6d4862'; g.fillRect(-2000, FLOOR - 70, 4000, 12); blob(g, 0, FLOOR + 30, 640, 78, '#3f7fb5', 0); blob(g, 0, FLOOR + 30, 560, 62, '#5fa3d8', 0);
    rr(g, 620, -10, 460, 180, 16, '#8b5a3c'); rr(g, 600, -40, 480, 100, 26, '#4f6df5'); rr(g, 980, -80, 90, 80, 20, '#fff');
    rr(g, -900, 0, 200, 170, 8, '#8b5a3c'); rr(g, -812, -90, 24, 90, 4, '#c9ced6'); g.globalAlpha = .18 + pulse * .12; blob(g, -800, -90, 230, 200, '#ffd97a', 0); g.globalAlpha = 1; g.beginPath(); g.moveTo(-850, -80); g.lineTo(-750, -80); g.lineTo(-775, -150); g.lineTo(-825, -150); g.closePath(); g.fillStyle = '#ffd97a'; g.fill(); pen(g); g.stroke();
  },
  school(g, t, pulse){
    g.fillStyle = '#214a4a'; g.fillRect(-2000, -1400, 4000, 1630); g.fillStyle = '#1a3b3d'; g.fillRect(-2000, 20, 4000, 210);
    rr(g, -430, -350, 860, 320, 8, '#8b5a3c', 6); rr(g, -412, -332, 824, 284, 4, '#1f5c3f', 4); g.fillStyle = '#e9fff1'; g.textAlign = 'center'; g.font = '400 50px Bungee, Impact, sans-serif'; g.globalAlpha = .9; g.fillText('DUE: MONDAY', 0, -240); g.font = '600 28px Fredoka, sans-serif'; g.fillText('1. Page 47, ALL of it', 0, -185); g.fillText('2. Five page essay', 0, -145); g.fillText('3. Yes, it is graded', 0, -105); g.globalAlpha = 1;
    rr(g, 520, -350, 150, 150, 75, '#fff', 6); pen(g, 7); g.beginPath(); g.moveTo(595, -275); g.lineTo(595 + Math.sin(t * .6) * 48, -275 - Math.cos(t * .6) * 48); g.moveTo(595, -275); g.lineTo(612, -250); g.stroke();
    for (const x of [-900, -680]) { rr(g, x, -320, 180, 260, 6, '#0f1440', 10); blob(g, x + 120, -260, 22, 22, '#fff3c4', 0); }
    for (const x of [-420, 0, 420]) { g.globalAlpha = .1 + pulse * .1; g.beginPath(); g.moveTo(x - 60, -700); g.lineTo(x + 60, -700); g.lineTo(x + 240, FLOOR); g.lineTo(x - 240, FLOOR); g.closePath(); g.fillStyle = '#f7ffcf'; g.fill(); g.globalAlpha = 1; }
    g.fillStyle = '#c08a55'; g.fillRect(-2000, FLOOR - 70, 4000, 1600); g.strokeStyle = '#a57343'; g.lineWidth = 4; for (let i = -14; i < 15; i++) { g.beginPath(); g.moveTo(i * 90, FLOOR - 70); g.lineTo(i * 190, FLOOR + 700); g.stroke(); }
    for (const x of [-760, 660]) { rr(g, x + 14, 100, 14, 110, 2, '#5a5a6a', 4); rr(g, x + 142, 100, 14, 110, 2, '#5a5a6a', 4); rr(g, x, 70, 170, 34, 6, '#ffd08a'); for (let i = 0; i < 4; i++) rr(g, x + 36 + (i % 2) * 5, 56 - i * 14, 96, 14, 2, ['#ff5fa2','#3fc9ff','#ffd23f','#7cf25c'][i], 4); }
  },
  void(g, t, pulse){
    const gr = g.createLinearGradient(0, -700, 0, 300); gr.addColorStop(0, '#12040f'); gr.addColorStop(1, '#6b0f2a'); g.fillStyle = gr; g.fillRect(-2000, -1400, 4000, 1800);
    STARS.forEach(([x, y, r]) => { g.fillStyle = '#ff9db0'; g.fillRect(x, y, r, r); });
    blob(g, 0, -170, 300 + pulse * 10, 300 + pulse * 10, '#f2d9c9', 14); blob(g, 0, -170, 268, 268, '#fff3e6', 0); for (let i = 0; i < 12; i++) { g.save(); g.translate(0, -170); g.rotate(i / 12 * TAU); rr(g, -7, -256, 14, i % 3 ? 24 : 48, 3, INK, 0); g.restore(); }
    g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 18; g.beginPath(); g.moveTo(0, -170); g.lineTo(-10, -320); g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(0, -170); g.lineTo(-24, -404); g.stroke(); g.strokeStyle = '#e5263a'; g.lineWidth = 5; const sa = Math.floor(t * 2) / 2 * .1; g.beginPath(); g.moveTo(0, -170); g.lineTo(Math.sin(sa) * 236, -170 - Math.cos(sa) * 236); g.stroke(); blob(g, 0, -170, 16, 16, '#e5263a');
    for (let i = 0; i < 9; i++) { const x = ((i * 310 + t * 34 * (1 + i % 3 * .4)) % 2600) - 1300, y = -470 + (i * 137) % 460 + Math.sin(t + i) * 24; g.save(); g.translate(x, y); g.rotate(Math.sin(t * .8 + i) * .5); rr(g, -34, -38, 68, 76, 5, '#f2efe9', 4); g.fillStyle = '#a5122a'; g.fillRect(-32, -36, 64, 20); g.font = '400 26px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('X', 0, 20); g.restore(); }
    g.fillStyle = '#1c0a18'; for (let i = -9; i < 10; i++) { const h = 90 + ((i * 7919) % 97 + 97) % 97 * 1.6; g.fillRect(i * 150 - 60, FLOOR - 70 - h, 118, h); }
    g.fillStyle = '#2a0d20'; g.fillRect(-2000, FLOOR - 70, 4000, 1600); g.fillStyle = '#e5263a'; g.globalAlpha = .5 + pulse * .5; g.fillRect(-2000, FLOOR - 72, 4000, 6); g.globalAlpha = 1;
  }
};
function speakers(g, pulse){ for (const s of [-1, 1]) { rr(g, s * 92 - 74, FLOOR - 150, 148, 160, 10, '#2f2b45', 6); blob(g, s * 92, FLOOR - 50, 46 + pulse * 7, 46 + pulse * 7, '#17142a', 5); blob(g, s * 92, FLOOR - 50, 20 + pulse * 5, 20 + pulse * 5, '#5c5680', 0); blob(g, s * 92, FLOOR - 122, 17 + pulse * 3, 17 + pulse * 3, '#17142a', 4); } }

/* =============== arrows =============== */
const ROT = [-Math.PI / 2, Math.PI, 0, Math.PI / 2], NS = 128, spr = {};
function arrowPath(g){ g.beginPath(); g.moveTo(0, -46); g.lineTo(46, 2); g.lineTo(26, 20); g.lineTo(15, 9); g.lineTo(15, 44); g.lineTo(-15, 44); g.lineTo(-15, 9); g.lineTo(-26, 20); g.lineTo(-46, 2); g.closePath(); }
function sprite(kind, lane){
  const key = kind + lane; if (spr[key]) return spr[key];
  const c = document.createElement('canvas'); c.width = c.height = NS * 1.5; const g = c.getContext('2d'); g.scale(1.5, 1.5); g.translate(64, 64); g.lineJoin = 'round';
  if (kind === 'bad') { g.shadowColor = '#ff1f3d'; g.shadowBlur = 16; for (const [w, col] of [[30, '#14060c'], [15, '#ff1f3d']]) { g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.beginPath(); g.moveTo(-28, -28); g.lineTo(28, 28); g.moveTo(28, -28); g.lineTo(-28, 28); g.stroke(); } }
  else { g.rotate(ROT[lane]); if (kind === 'glow') { g.shadowColor = NOTE_COL[lane]; g.shadowBlur = 26; }
    arrowPath(g); g.lineWidth = 13; g.strokeStyle = kind === 'note' ? '#14101f' : '#14101fcc'; g.stroke(); g.fillStyle = kind === 'idle' ? '#565273' : kind === 'press' ? '#8f8aae' : NOTE_COL[lane]; g.fill();
    g.save(); g.scale(.62, .62); g.translate(0, -3); arrowPath(g); g.fillStyle = kind === 'idle' ? '#6e698f' : kind === 'glow' ? '#ffffff' : '#ffffff66'; g.fill(); g.restore(); }
  return spr[key] = c;
}

/* =============== the game =============== */
const JUDGE = [[.045, 'RIBBIT!!', 350, .035, '#7cf25c', 1], [.09, 'GOOD', 200, .018, '#3fc9ff', .8], [.135, 'MEH', 100, -.005, '#ffb02e', .45], [.17, 'YIKES', 50, -.04, '#ff5fa2', .15]];
const WINDOW = .17;
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const keyName = k => k.replace(/^Key|^Digit/, '').replace('Semicolon', ';').replace('Comma', ',').replace('Period', '.').replace('Slash', '/').replace('Space', 'SPACE');
const rankOf = (acc, miss) => acc >= .999 ? 'S+' : acc >= .95 ? 'S' : acc >= .9 ? 'A' : acc >= .8 ? 'B' : acc >= .68 ? 'C' : 'D';

window.makeSNM = function(host){
  const root = host.root;
  root.innerHTML = '<canvas id="snmC"></canvas><div id="snmUI"></div><button id="snmPause" class="hide" aria-label="Pause">❚❚</button><button id="snmAhh" class="hide" aria-pressed="false">ahhh</button>';
  const cv = root.querySelector('#snmC'), g = cv.getContext('2d'), ui = root.querySelector('#snmUI'), pauseBtn = root.querySelector('#snmPause'), ahh = root.querySelector('#snmAhh');
  const touch = matchMedia('(pointer:coarse)').matches;
  const opts = Object.assign({ pad:touch, keys:['KeyA','KeyS','KeyW','KeyD'], down:false, mid:false, ghost:true, flash:true, bot:false, speed:1, offset:0, vol:.8, diff:'n' }, host.load('snmOpts', {}));
  if (!Array.isArray(opts.keys) || opts.keys.length !== 4) opts.keys = ['KeyA','KeyS','KeyW','KeyD'];
  const saveOpts = () => host.save('snmOpts', opts);
  let save = Object.assign({ s:{}, r:{}, w:[] }, host.load('snm', {}));
  let ac = null, on = false, raf = 0, lastF = 0, W = 1280, H = 720, tall = false, clock = 0;
  let P = null;               // the song being played
  let mus = null;             // what the scheduler is feeding: {ev,i,t0,bus,loop}
  let screen = '', back = null, week = null, binding = -1, actors = null, cam = { x:0, z:1, bump:0 };
  const down = [0, 0, 0, 0];  // when each lane was pressed (0 = up)

  /* ---- music clock ---- */
  function audio(){ if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; }
  function startMusic(song, lead, loop){ stopMusic(); audio(); mus = { song, ev:score(song), i:0, t0:ac.currentTime + lead, bus:buses(ac, ac.destination, opts.vol), loop, end:compose(song).end }; }
  function stopMusic(){ if (mus) { mus.bus.kill(); mus = null; } }
  function feed(){ if (!mus || ac.state !== 'running') return; const till = ac.currentTime + .2;
    while (mus.i < mus.ev.length && mus.t0 + mus.ev[mus.i][0] < till) { const e = mus.ev[mus.i++], t = mus.t0 + e[0]; if (t > ac.currentTime - .03) e[1](ac, mus.bus, Math.max(t, ac.currentTime)); }
    if (mus.loop && mus.i >= mus.ev.length && ac.currentTime > mus.t0 + mus.end - .25) { mus.t0 += mus.end; mus.i = 0; } }
  const rawPos = () => mus ? ac.currentTime - mus.t0 - Math.min(.3, ac.outputLatency || ac.baseLatency || 0) : 0;
  function blip(kind){ if (!ac || !opts.vol) return; const t = ac.currentTime + .005, v = ac.createGain(); v.gain.value = opts.vol * .6; v.connect(ac.destination);
    if (kind === 'move') I.pluck(ac, v, t, 76, .07, .12); if (kind === 'ok') [72, 79, 84].forEach((m, i) => I.pluck(ac, v, t + i * .05, m, .16, .14)); if (kind === 'miss') { I.snare(ac, v, t, .16); I.bass(ac, v, t, 38 + Math.random() * 4, .14, .3); } if (kind === 'count') I.pluck(ac, v, t, 69, .2, .25); if (kind === 'go') I.pluck(ac, v, t, 81, .4, .25); if (kind === 'die') [57, 53, 50, 45].forEach((m, i) => I.bass(ac, v, t + i * .22, m, .5, .5)); setTimeout(() => v.disconnect(), 2500); }

  /* ---- playing ---- */
  function play(id, diff, story){
    const song = songById(id), notes = chart(song, diff), beat = 60 / song.bpm;
    P = { song, diff, story, beat, notes, lanes:[0,1,2,3].map(l => notes.filter(n => n.who === 1 && n.lane === l)), opp:notes.filter(n => n.who === 0), oi:0, pos:-beat * 5, hp:1, showHp:1, score:0, combo:0, best:0, cnt:[0,0,0,0], miss:0, earned:0, total:0, holds:[null,null,null,null], glow:[0,0,0,0,0,0,0,0], pops:[], sparks:[], lastBeat:-99, paused:false, over:false, bot:opts.bot, counted:-1, flash:0, laps:0 };
    P.speed = song.sp * (diff === 'e' ? .85 : diff === 'h' ? 1.2 : 1) * opts.speed;
    const sp = song.doom && !P.bot && save.d && save.d[diff]; if (sp && sp.l > 0) { P.laps = sp.l; P.score = sp.s || 0; P.miss = sp.m || 0; P.earned = sp.e || 0; P.total = sp.n || 0; P.used = sp.u; }
    P.from = P.laps * compose(song).end;
    setActors(song.opp, song.id === 'warmup'); cam.x = 0; down.fill(0);
    startMusic(song, beat * 5, !!song.doom); show('', ''); pauseBtn.classList.remove('hide'); ahh.classList.toggle('hide', !(song.doom && host.owner && host.owner())); setGod(false); document.activeElement && document.activeElement.blur && document.activeElement.blur();
  }
  // the owner's secret "ahhh" button (only on DETENTION MONDAY): you can't lose while it's on
  function setGod(v){ P.god = v; if (v) { P.used = 1; P.hp = 2; } ahh.setAttribute('aria-pressed', v); ahh.textContent = v ? 'AHHHH!!' : 'ahhh'; ahhPos(); }
  function ahhPos(){ ahh.style.bottom = Math.round((padH() + (tall ? 165 : 0)) / H * root.clientHeight) + 10 + 'px'; }   // sits just above the big buttons
  ahh.onclick = () => { ahh.blur(); if (!P || P.over || P.paused || !P.song.doom || !host.owner()) return; setGod(!P.god); if (P.god) { const v = ac.createGain(); v.gain.value = opts.vol * .7; v.connect(ac.destination); voice(ac, v, ac.currentTime + .01, 76, .9, 'croak', 2); setTimeout(() => v.disconnect(), 1500); } };
  function setActors(opp, solo){ actors = { opp:mkActor(opp, -330, FLOOR + 10, opp === 'monday' ? 1.05 : opp === 'detention' ? 1.12 : 1.15, false), me:mkActor('croak', 330, FLOOR + 10, 1.15, true), gf:solo ? null : mkActor('lily', 0, FLOOR - 146, .82, false) }; }
  const doomT = () => P.laps * compose(P.song).end + P.pos, doomX = () => P.song.doom ? Math.pow(DOOM_FAST, Math.max(0, Math.min(1, (doomT() - P.from) / DOOM_RAMP))) : 1;
  function newLap(raw){ P.laps++; P.pos = raw; P.oi = 0; P.lastBeat = -99; P.holds.fill(null); for (const n of P.notes) n.hit = n.done = n.until = 0; if (!P.bot) { (save.d = save.d || {})[P.diff] = { l:P.laps, s:Math.round(P.score), m:P.miss, e:+P.earned.toFixed(2), n:P.total, u:P.used ? 1 : 0 }; host.save('snm', save); P.pops.push({ t:0, txt:'SPOT SAVED', col:'#7cf25c', combo:0 }); } }   // the 50 hour song starts over
  const songNow = () => P.pos + (performance.now() - lastF) / 1000;
  function judge(n, late){
    const d = Math.abs(late), j = JUDGE.findIndex(x => d <= x[0]), J = JUDGE[j < 0 ? 3 : j];
    n.hit = 1; P.cnt[j < 0 ? 3 : j]++; P.total++; P.earned += J[5]; P.combo++; P.best = Math.max(P.best, P.combo); P.score += J[2] + Math.min(50, P.combo); P.hp = Math.min(2, Math.max(0, P.hp + J[3]));
    P.pops.push({ t:0, txt:J[1], col:J[4], combo:P.combo }); if (P.pops.length > 4) P.pops.shift(); P.glow[4 + n.lane] = .16; if (J === JUDGE[0]) spark(n.lane);
    if (mus) mus.bus.me.gain.setTargetAtTime(.55, ac.currentTime, .005); actorSing(actors.me, n.lane, clock, n.len);
    if (n.len) P.holds[n.lane] = n; else n.done = 1; checkDead();
  }
  function miss(lane, dmg = .075, ghost){ P.combo = 0; if (!ghost) { P.miss++; P.total++; } P.score = Math.max(0, P.score - 10); P.hp = Math.max(0, P.hp - dmg); if (mus) mus.bus.me.gain.setTargetAtTime(0, ac.currentTime, .005); actorSing(actors.me, lane, clock, .1, true); if (clock - (P.missT || -9) > (P.god ? .6 : .09)) { P.missT = clock; blip('miss'); } P.pops.push({ t:0, txt:ghost ? 'OOPS' : 'MISS', col:'#c9ced6', combo:0 }); if (P.pops.length > 4) P.pops.shift(); checkDead(); }
  function spark(l){ for (let i = 0; i < 7; i++) { const a = Math.random() * TAU; P.sparks.push({ l, x:0, y:0, vx:Math.cos(a) * 260, vy:Math.sin(a) * 260, t:0 }); } if (P.sparks.length > 80) P.sparks.splice(0, 20); }
  function press(l, bot){
    if (!P || P.paused || P.over || down[l]) return; down[l] = 1; if (P.bot && !bot) return;
    const t = songNow() - opts.offset / 1000; let best = null;
    for (const n of P.lanes[l]) { if (n.hit || n.done) continue; if (n.t > t + WINDOW) break; if (n.t < t - WINDOW) continue; if (n.bad) { if (Math.abs(n.t - t) < .09 && !best) best = n; continue; } if (!best || best.bad) { best = n; break; } }
    if (!best) { if (!opts.ghost && P.pos > 0) miss(l, .03, true); return; }
    if (best.bad) { best.done = best.hit = 1; P.flash = opts.flash ? 1 : .3; miss(l, .32, true); return; }
    judge(best, best.t - t);
  }
  function release(l){ if (!down[l]) return; down[l] = 0; if (!P || P.over) return; const n = P.holds[l]; if (!n || P.bot) return; P.holds[l] = null; n.done = 1;
    if (n.t + n.len - songNow() > .14) { n.drop = 1; P.combo = 0; P.hp = Math.max(0, P.hp - .04); if (mus) mus.bus.me.gain.setTargetAtTime(0, ac.currentTime, .01); checkDead(); } }
  function checkDead(){ if (P && P.god) P.hp = 2; if (P && P.hp <= 0 && !P.over) { P.over = true; stopMusic(); pauseBtn.classList.add('hide'); blip('die'); P.deadT = clock; const at = P; setTimeout(() => { if (on && P === at) deadScreen(); }, 1100); } }
  function tickSong(dt){
    if (P.paused || P.over) return; const raw = rawPos(); if (P.song.doom && raw < P.pos - mus.end / 2) newLap(raw); else P.pos += dt; const err = raw - P.pos; if (Math.abs(err) > .05) P.pos = raw; else P.pos += err * .12;
    const t = P.pos - opts.offset / 1000, b = Math.floor(P.pos / P.beat);
    if (b !== P.lastBeat) { P.lastBeat = b; cam.bump = b % 4 === 0 ? 1 : .35; if (b >= -4 && b < 0 && P.counted < b + 4) { P.counted = b + 4; blip(b === -1 ? 'go' : 'count'); P.count = { txt:['3', '2', '1', 'CROAK!'][b + 4], t:0 }; } }
    while (P.oi < P.opp.length && P.opp[P.oi].t <= P.pos) { const n = P.opp[P.oi++]; n.hit = n.done = 1; n.until = n.t + n.len; actorSing(actors.opp, n.lane, clock, n.len); P.glow[n.lane] = Math.max(.15, n.len); if (P.song.week === 3 && P.hp > .35) P.hp -= .008; }
    if (P.god) P.hp = 2;
    for (let l = 0; l < 4; l++) {
      for (const n of P.lanes[l]) { if (n.t > t + .02) break; if (n.hit || n.done) continue;
        if (P.bot && !n.bad && n.t <= t) { down[l] = 0; press(l, true); if (!n.len) setTimeout(() => { if (P && P.bot && !P.holds[l]) down[l] = 0; }, 70); continue; }
        if (n.t < t - WINDOW) { n.done = 1; if (!n.bad) miss(l); } }
      const n = P.holds[l]; if (n) { P.score += dt * 250; P.hp = Math.min(2, P.hp + dt * .07); P.glow[4 + l] = .1; actors.me.until = clock + .15; if (t >= n.t + n.len) { n.done = 1; P.holds[l] = null; if (P.bot) down[l] = 0; } }
    }
    if (!P.over && (P.song.doom ? doomT() >= DOOM_LEN : P.pos > mus.end - P.beat * 4)) finish();
  }
  function finish(){
    const p = P; P.over = true; if (p.song.doom) { stopMusic(); if (save.d && !p.bot) delete save.d[p.diff]; } pauseBtn.classList.add('hide'); const acc = p.total ? p.earned / p.total : 0, sc = Math.round(p.score), key = p.song.id + '-' + p.diff, rank = rankOf(acc, p.miss); let isBest = false, unlocked = '';
    if (!p.bot && !p.used) { if (sc > (save.s[key] || 0)) { isBest = true; save.s[key] = sc; save.r[key] = rank + (p.miss || !p.total ? '' : ' FC'); } }
    if (p.story) { p.story.score += sc; p.story.miss += p.miss; p.story.i++; if (p.bot) p.story.bot = 1;
      if (p.story.i >= p.story.w.songs.length && !p.story.bot && !save.w.includes(p.story.w.n)) { save.w.push(p.story.w.n); unlocked = p.story.w.n === 4 ? 'You left detention. That’s not supposed to happen.' : p.story.w.n === 3 ? 'There’s no school tomorrow! …Wait. Who’s that?' : p.story.w.n === 0 ? '' : 'New week unlocked!'; } }
    host.save('snm', save); if (!p.bot) host.result(save);
    setTimeout(() => { if (on && P === p) resultScreen(p, { acc, sc, rank, isBest, unlocked }); }, 900);
  }
  function pause(v){ if (!P || P.over || P.paused === v) return; P.paused = v; down.fill(0); if (v) { P.holds.forEach((n, i) => { if (n) { n.done = 1; P.holds[i] = null; } }); ac.suspend(); pauseScreen(); } else { show('', ''); ac.resume(); lastF = performance.now(); } }

  /* ---- drawing ---- */
  function size(){ const w = root.clientWidth, hh = root.clientHeight; if (!w || !hh) return; const dpr = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2); cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); const as = w / hh; tall = as < 1.15; if (tall) { W = 720; H = 720 / as; } else { H = 720; W = 720 * as; } ahhPos(); }
  const ro = new ResizeObserver(() => { if (on) size(); }); ro.observe(root);
  const mid = () => tall || opts.mid || touch;
  const laneX = (who, l) => { const gap = tall ? 150 : 112; if (mid()) return who ? W / 2 + (l - 1.5) * (tall ? 160 : 130) : -999; return who ? W - 70 - (3.5 - l) * gap : 70 + (l + .5) * gap; };
  // big arrow buttons along the bottom; everything else is laid out in the space above them
  const padH = () => !P || !opts.pad ? 0 : tall ? Math.min(250, H * .2) : 176;
  function drawPad(){
    const ph = padH(); if (!ph) return; const top = H - ph, bw = W / 4; g.fillStyle = INK; g.fillRect(0, top, W, ph);
    for (let l = 0; l < 4; l++) { const on = down[l] > 0, x = bw * l + 7, y = top + 9 + (on ? 8 : 0), w = bw - 14, hh = ph - 30;
      if (!on) rr(g, x, y + 11, w, hh, 24, '#0008', 0); rr(g, x, y + (on ? 3 : 11), w, hh, 24, NOTE_COL[l], 0); rr(g, x, y + (on ? 3 : 11), w, hh, 24, '#0005', 0);
      rr(g, x, y, w, hh, 24, NOTE_COL[l], 0); if (on) rr(g, x, y, w, hh, 24, '#fff6', 0);
      g.save(); g.translate(x + w / 2, y + hh / 2); g.rotate([-1, 2, 0, 1][l] * Math.PI / 2); const k = Math.min(hh, w) / 125; g.scale(k, k); arrowPath(g); g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore(); }
  }
  function drawWorld(dt){
    const beat = P ? P.beat : 60 / MENU.bpm, pos = P ? P.pos : rawPos(), ph = ((pos / beat) % 1 + 1) % 1, pulse = P && P.paused ? 0 : Math.pow(1 - ph, 3), act = actors;
    let tx = 0; if (P && !P.over) { const o = actors.opp.until > clock, m = actors.me.until > clock; tx = o === m ? 0 : m ? 90 : -90; } cam.x += (tx - cam.x) * Math.min(1, dt * 3); cam.bump *= Math.pow(.004, dt);
    const base = tall ? .74 : Math.max(1, W / 1500), z = base * (1 + cam.bump * .022); g.save(); g.translate(W / 2, tall ? (H - padH()) * .52 : H / 2 + 36 - padH() * .62); g.scale(z, z); g.translate(-cam.x, 0);
    STAGE[P ? P.song.stage : screen === 'talk' ? talk.stage : 'bedroom'](g, clock, pulse); speakers(g, pulse);
    if (act) { for (const a of [act.gf, act.opp, act.me]) if (a) { if (!(P && P.paused)) actorTick(a, dt, clock, pulse); actorDraw(g, a, clock); } }
    g.restore();
  }
  function drawPlay(dt, H, full){
    const t = P.pos, dn = opts.down, sy = dn ? H - 104 : tall ? 150 : 96, dir = dn ? -1 : 1, fast = doomX(), pps = 560 * P.speed * fast, sz = tall ? 132 : mid() ? 116 : 104, m = mid();
    g.fillStyle = '#0006'; if (m) g.fillRect(laneX(1, 0) - 74, 0, laneX(1, 3) - laneX(1, 0) + 148, H);
    if (fast > 30) for (let who = m ? 1 : 0; who < 2; who++) for (let l = 0; l < 4; l++) { g.fillStyle = NOTE_COL[l]; g.globalAlpha = Math.min(.34, Math.log10(fast) * .057); for (let i = -2; i < 3; i++) g.fillRect(laneX(who, l) + i * 19 - 3 + Math.sin(clock * 2 + i * 2 + l) * 4, dn ? 0 : sy, i % 2 ? 4 : 8, dn ? sy : H - sy); g.globalAlpha = 1; }   // too fast to see: steady streaks
    if (fast > 4) for (const n of P.notes) { const dt2 = n.t - t; if (dt2 > .6) break; if (dt2 < -.05 || !n.who || n.hit || n.done) continue;   // the arrows are too fast to see, so show each one closing in on its spot
      const k = 1 - Math.max(0, dt2) / .6, s2 = sz * (2.1 - 1.1 * k); g.globalAlpha = .25 + .75 * k; g.drawImage(sprite(n.bad ? 'bad' : 'note', n.lane), laneX(1, n.lane) - s2 / 2, sy - s2 / 2, s2, s2); g.globalAlpha = 1; }
    if (touch && !opts.pad) for (let l = 0; l < 4; l++) if (down[l]) { g.fillStyle = NOTE_COL[l] + '33'; g.fillRect(W / 4 * l, 0, W / 4, H); }
    for (let who = 0; who < 2; who++) { if (!who && m) continue; for (let l = 0; l < 4; l++) { const i = who * 4 + l; P.glow[i] = Math.max(0, P.glow[i] - dt); const k = P.glow[i] > 0 ? 'glow' : who && down[l] ? 'press' : 'idle', s = sz * (k === 'press' ? .92 : k === 'glow' ? 1.08 : 1); g.drawImage(sprite(k, l), laneX(who, l) - s / 2, sy - s / 2, s, s); } }
    for (const n of P.notes) { const y = sy + dir * (n.t - t) * pps; if (n.t - t > H / pps + .2) break; if (!n.who && m) continue; const held = n.who ? P.holds[n.lane] === n : n.hit && t < n.t + n.len; if ((n.done && !n.drop && !held && !(n.who && !n.hit)) || (n.hit && !held && !n.drop)) continue; if (t - n.t - n.len > .5) continue;
      const x = laneX(n.who, n.lane); g.globalAlpha = n.done && !held ? .35 : 1;
      if (n.len) { const y0 = held ? sy : y, y1 = Math.max(-900, Math.min(H + 900, sy + dir * (n.t + n.len - t) * pps)); if (held ? n.t + n.len > t : true) { g.lineCap = 'round'; for (const [w, c] of [[sz * .36, '#14101f'], [sz * .24, NOTE_COL[n.lane]]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); } } }
      if (!n.hit) g.drawImage(sprite(n.bad ? 'bad' : 'note', n.lane), x - sz / 2, y - sz / 2, sz, sz); g.globalAlpha = 1; }
    for (const s of P.sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; g.globalAlpha = Math.max(0, 1 - s.t / .35); g.fillStyle = NOTE_COL[s.l]; g.beginPath(); g.arc(laneX(1, s.l) + s.x, sy + s.y, 8 * (1 - s.t / .4), 0, TAU); if (s.t < .35) g.fill(); } P.sparks = P.sparks.filter(s => s.t < .35); g.globalAlpha = 1;
    // health bar
    P.showHp += (P.hp - P.showHp) * Math.min(1, dt * 10); const bw = Math.min(620, W - 180), bx = (W - bw) / 2, by = dn ? 66 : H - 96, cut = bx + bw * (1 - P.showHp / 2);
    rr(g, bx - 4, by - 4, bw + 8, 26, 13, INK, 0); g.save(); g.beginPath(); if (g.roundRect) g.roundRect(bx, by, bw, 18, 9); else g.rect(bx, by, bw, 18); g.clip(); g.fillStyle = CH[P.song.opp].col; g.fillRect(bx, by, bw, 18); g.fillStyle = CH.croak.col; g.fillRect(cut, by, bx + bw - cut, 18); g.restore();
    const ib = 1 + cam.bump * .12; headIcon(g, P.song.opp, cut - 42, by + 10, .42 * ib, P.showHp > 1.6); headIcon(g, 'croak', cut + 42, by + 12, .42 * ib, P.showHp < .4, true);
    const acc = P.total ? (P.earned / P.total * 100).toFixed(1) + '%' : '-'; label((P.god ? 'AHHH   ' : P.bot ? 'BOT PLAY   ' : '') + 'Score ' + Math.round(P.score).toLocaleString() + '   Misses ' + P.miss + '   ' + acc, W / 2, by + 62, tall ? 24 : 21, '#fff');
    // song progress
    const pr = Math.max(0, Math.min(1, P.song.doom ? doomT() / DOOM_LEN : t / (mus ? mus.end : 1))); rr(g, W / 2 - 150, dn ? H - 34 : 14, 300, 12, 6, '#000a', 0); g.fillStyle = '#fff'; g.fillRect(W / 2 - 148, dn ? H - 32 : 16, 296 * pr, 8); label(P.song.doom ? hms(DOOM_LEN - Math.max(0, doomT())) + ' left · ' + Math.round(fast).toLocaleString() + 'x speed' : P.song.name, W / 2, dn ? H - 44 : 48, P.song.doom ? 20 : 18, '#fff');
    // judgement pop
    const last = P.pops[P.pops.length - 1]; for (const p of P.pops) p.t += dt; if (last && last.t < .6) { const k = Math.min(1, last.t / .08), px = m ? W / 2 : W / 2, py = H * .42 - last.t * 34; g.globalAlpha = Math.min(1, (.6 - last.t) * 5); g.save(); g.translate(px, py); g.scale(1.3 - k * .3, 1.3 - k * .3); label(last.txt, 0, 0, 50, last.col, 11); if (last.combo > 4) label(String(last.combo), 0, 44, 34, '#fff', 9); g.restore(); g.globalAlpha = 1; }
    if (P.count) { P.count.t += dt; const k = P.count.t / P.beat; if (k < 1) { g.save(); g.globalAlpha = 1 - k * k; g.translate(W / 2, H / 2); g.scale(1.5 - k * .5, 1.5 - k * .5); label(P.count.txt, 0, 30, 110, '#fff', 20); g.restore(); } }
    drawPad();
    if (P.flash > 0) { P.flash -= dt * 3; g.fillStyle = `rgba(229,38,58,${Math.max(0, P.flash) * .5})`; g.fillRect(0, 0, W, full); }
    if (P.over && P.hp <= 0) { g.fillStyle = `rgba(10,2,8,${Math.min(.8, (clock - P.deadT) * 1.2)})`; g.fillRect(0, 0, W, full); }
  }
  function label(s, x, y, size, col, line = 6){ g.font = `400 ${size}px Bungee, Impact, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = line; g.strokeStyle = INK; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
  function frame(now){ if (!on) return; raf = requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, (now - lastF) / 1000)); lastF = now; if (!(P && P.paused)) clock += dt; feed(); if (P) tickSong(dt); g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); drawWorld(dt); if (P) drawPlay(dt, H - padH(), H); }

  /* ---- menus ---- */
  function show(name, html, onBack){ screen = name; back = onBack || null; binding = -1; ui.className = name ? 's-' + name : 'hide'; ui.innerHTML = html; if (name) { ui.scrollTop = 0; const f = ui.querySelector('[data-auto]') || ui.querySelector('button'); if (f && !touch) f.focus({ preventScroll:true }); } }
  const btn = (a, label, x = '') => `<button class="mi" data-a="${a}" ${x}>${label}</button>`;
  const diffRow = () => `<div class="diffs" role="group" aria-label="Difficulty">${DIFFS.map(([k, n]) => `<button class="df ${k}" data-a="diff" data-v="${k}" aria-pressed="${opts.diff === k}">${n}</button>`).join('')}</div>`;
  function toMenu(){ P = null; stopMusic(); setActors('snooze'); pauseBtn.classList.add('hide'); startMusic(MENU, .15, true); }
  function titleScreen(){ week = null; show('title', `<h1 class="logo"><span>SUNDAY</span><span>NIGHT</span><span>MISERY</span></h1><nav>${btn('story', 'Story mode', 'data-auto')}${btn('free', 'Freeplay')}${btn('opts', 'Options')}${btn('how', 'How to play')}${btn('quit', 'Back to chat')}</nav>`, () => host.exit()); }
  const weekOpen = n => n < 2 || save.w.includes(n - 1);
  function storyScreen(){ show('story', `<header><button class="bk" data-a="back">← Back</button><h2>Story mode</h2></header>${diffRow()}<div class="weeks">${WEEKS.map(w => { const o = weekOpen(w.n); return `<button class="wk w${w.n}" data-a="week" data-v="${w.n}" ${o ? '' : 'disabled'} ${w.n === 1 ? 'data-auto' : ''}><small>${w.n ? 'Week ' + w.n : 'Start here'}${save.w.includes(w.n) ? ' ✓ beaten' : ''}</small><b>${o ? w.name : '???'}</b><span>${o ? w.tag : 'Beat week ' + (w.n - 1) + ' to unlock'}</span><em>${o ? w.songs.map(s => songById(s).name).join(' · ') : ''}</em></button>`; }).join('')}</div>`, titleScreen); }
  let pick = 'snooze';
  function freeScreen(){ const key = pick + '-' + opts.diff, s = songById(pick), rows = host.board(key).slice(0, 6);
    show('free', `<header><button class="bk" data-a="back">← Back</button><h2>Freeplay</h2></header><div class="fp"><div class="list">${SONGS.map(x => `<button data-a="pick" data-v="${x.id}" aria-pressed="${x.id === pick}" ${x.id === pick ? 'data-auto' : ''}><b>${h(x.name)}</b><small>${x.doom ? '50 hours' : NAMES[x.opp]} · ${(x.bpm * (x.doom ? DOOM_FAST : 1)).toLocaleString()} BPM</small></button>`).join('')}</div><div class="info"><h3>${h(s.name)}</h3>${diffRow()}<p class="bestline">Your best <b>${(save.s[key] || 0).toLocaleString()}</b> ${save.r[key] ? `<i>${h(save.r[key])}</i>` : ''}</p><button class="mi go" data-a="playfree">Play</button><h4>Server high scores</h4><ol>${rows.length ? rows.map(r => `<li class="${r.you ? 'you' : ''}"><span>${h(r.name)}</span><b>${r.score.toLocaleString()}</b></li>`).join('') : '<li class="none">Nobody has a score yet. Be first!</li>'}</ol></div></div>`, titleScreen); }
  function optScreen(from){ const P0 = from || titleScreen, tog = (k, l, d) => `<button class="tg" data-a="tog" data-v="${k}" aria-pressed="${!!opts[k]}"><span><b>${l}</b><small>${d}</small></span><i></i></button>`, sl = (k, l, min, max, step, f) => `<label class="sl"><span><b>${l}</b><output>${f(opts[k])}</output></span><input type="range" data-o="${k}" min="${min}" max="${max}" step="${step}" value="${opts[k]}"></label>`;
    show('opts', `<header><button class="bk" data-a="back">← Back</button><h2>Options</h2></header><div class="keys"><p>Your keys. Pick one, then press a new key. Arrow keys always work too.</p><div>${opts.keys.map((k, i) => `<button class="kb" data-a="bind" data-v="${i}" style="--c:${NOTE_COL[i]}"><small>${['Left','Down','Up','Right'][i]}</small><b>${h(keyName(k))}</b></button>`).join('')}</div><div>${btn('preset', 'Use WASD', 'data-v="KeyA,KeyS,KeyW,KeyD"')}${btn('preset', 'Use DFJK', 'data-v="KeyD,KeyF,KeyJ,KeyK"')}</div></div>${sl('vol', 'Volume', 0, 1, .05, v => Math.round(v * 100) + '%')}${sl('speed', 'Arrow speed', .6, 2, .1, v => (+v).toFixed(1) + 'x')}${sl('offset', 'Timing offset (raise it if you always hit late)', -200, 200, 5, v => v + ' ms')}${tog('pad', 'Big arrow buttons', 'Four big buttons at the bottom to tap or click')}${tog('down', 'Downscroll', 'Arrows fall down instead of going up')}${tog('mid', 'Middle scroll', 'Put your arrows in the middle')}${tog('ghost', 'Ghost tapping', 'Pressing when there’s no arrow doesn’t hurt you')}${tog('flash', 'Flashing effects', 'Turn off if flashes bother you')}${tog('bot', 'Bot play', 'The game plays itself. Scores don’t save.')}`, P0); optScreen.from = from; }
  function howScreen(){ show('how', `<header><button class="bk" data-a="back">← Back</button><h2>How to play</h2></header><ul><li>Hit an arrow <b>right when it lands</b> on the matching shape at the edge.</li><li>Use <b>${opts.keys.map(k => h(keyName(k))).join(' ')}</b> or the <b>arrow keys</b>. On a phone or tablet, tap the <b>big arrow buttons</b> at the bottom. (On a computer you can turn them on in Options and click them.)</li><li>Arrows with a <b>tail</b>: hold until the tail ends.</li><li>The bar at the edge is your health. If it’s all the other singer’s color, you lose.</li><li><b>Red X’s</b> in Week 3 are traps. Don’t press them!</li><li>Press <b>Enter</b> or <b>Esc</b> to pause.</li></ul>${btn('week0', 'Play the practice song', 'data-auto')}`, titleScreen); }
  function talk(id, then){ const lines = TALK[id] || []; let i = 0; const s = songById(id); P = null; stopMusic(); setActors(s.opp, id === 'warmup'); talk.stage = s.stage; startMusic(MENU, .1, true);
    const next = () => { if (i >= lines.length) return then(); const [w, t] = lines[i++]; actorSing(w === 'croak' ? actors.me : w === s.opp ? actors.opp : actors.gf || actors.opp, 3, clock, .7); show('talk', `<div class="say"><b style="background:${CH[w].col}">${NAMES[w]}</b><p>${t}</p><div>${btn('next', i >= lines.length ? 'Sing!' : 'Next', 'data-auto')}${btn('skip', 'Skip')}</div></div>`, storyScreen); }; talk.next = next; talk.then = then; next(); }
  function storyGo(){ const st = week, id = st.w.songs[st.i]; talk(id, () => play(id, st.diff, st)); }
  function pauseScreen(){ show('pause', `<h2>Paused</h2><p>${h(P.song.name)} · ${DIFFS.find(d => d[0] === P.diff)[1]}</p><nav>${btn('resume', 'Resume', 'data-auto')}${btn('retry', 'Restart song')}${btn('leave', 'Quit to menu')}</nav>`, () => pause(false)); }
  function deadScreen(){ const s = P.song; show('dead', `<h2>${s.doom ? 'STILL IN DETENTION' : s.opp === 'monday' ? 'NO SCHOOL MONDAY WON' : 'YOU CROAKED'}</h2><p>${s.doom ? 'You lasted ' + hms(Math.max(0, doomT() - P.from)) + ' this time. ' + (P.laps ? 'Your spot is saved: ' : '') + hms(DOOM_LEN - P.laps * compose(s).end) + ' to go.' : s.opp === 'monday' ? 'See you at 7 AM.' : 'Shake it off. You were ' + Math.round(Math.max(0, P.pos) / compose(s).end * 100) + '% through ' + h(s.name) + '.'}</p><nav>${btn('retry', 'Try again', 'data-auto')}${btn('leave', 'Quit to menu')}</nav>`, leave); }
  function leave(){ const st = P && P.story; ac && ac.resume(); toMenu(); st ? storyScreen() : freeScreen(); }
  let lastShare = '';
  function resultScreen(p, r){ const more = p.story && p.story.i < p.story.w.songs.length, d = DIFFS.find(x => x[0] === p.diff)[1]; lastShare = `🎤 I got ${r.sc.toLocaleString()} (rank ${r.rank}${p.miss || !p.total ? '' : ', full combo'}) on ${p.song.name} [${d}] in Sunday Night Misery${p.used ? ' (with the secret ahhh button)' : ''}!`;
    show('res', `<div class="rank r${r.rank[0]}">${r.rank}</div><h2>${p.story && !more ? h(p.story.w.name) + ' beaten!' : h(p.song.name)}</h2><p>${d}${p.miss || !p.total ? '' : ' · FULL COMBO'}${r.isBest ? ' · New best!' : ''}${p.bot ? ' · Bot play, not saved' : p.used ? ' · AHHH mode, score not saved' : ''}</p><p class="big">${r.sc.toLocaleString()}</p>${p.story && !more ? `<p>Week total <b>${p.story.score.toLocaleString()}</b></p>` : ''}${r.unlocked ? `<p class="unl">${r.unlocked}</p>` : ''}<dl>${JUDGE.map((j, i) => `<div style="--c:${j[4]}"><dt>${j[1]}</dt><dd>${p.cnt[i]}</dd></div>`).join('')}<div style="--c:#c9ced6"><dt>MISS</dt><dd>${p.miss}</dd></div></dl><p>Accuracy ${(r.acc * 100).toFixed(1)}% · Best combo ${p.best}</p><nav>${more ? btn('nextsong', 'Next song', 'data-auto') : btn('leave', 'Continue', 'data-auto')}${btn('retry', 'Play again')}${host.share && !p.bot ? btn('share', 'Share in chat') : ''}</nav>`, leave); }

  ui.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a, v = b.dataset.v; audio(); blip(a === 'diff' || a === 'pick' || a === 'tog' ? 'move' : 'ok');
    if (a === 'story') storyScreen(); if (a === 'free') freeScreen(); if (a === 'opts') optScreen(); if (a === 'how') howScreen(); if (a === 'quit') host.exit(); if (a === 'back' && back) back();
    if (a === 'diff') { opts.diff = v; saveOpts(); screen === 'free' ? freeScreen() : storyScreen(); const f = ui.querySelector('.df.' + v); f && f.focus(); }
    if (a === 'week' || a === 'week0') { week = { w:WEEKS[a === 'week0' ? 0 : +v], i:0, diff:opts.diff, score:0, miss:0 }; storyGo(); }
    if (a === 'pick') { const top = ui.querySelector('.list').scrollTop; pick = v; freeScreen(); ui.querySelector('.list').scrollTop = top; } if (a === 'playfree') play(pick, opts.diff, null);
    if (a === 'next') talk.next(); if (a === 'skip') talk.then(); if (a === 'resume') pause(false);
    if (a === 'retry') { const p = P, st = p.story; if (st && p.over && p.hp > 0) { st.i--; st.score -= Math.round(p.score); st.miss -= p.miss; } ac.resume(); play(p.song.id, p.diff, st); }
    if (a === 'leave') leave(); if (a === 'nextsong') storyGo(); if (a === 'share') { host.share(lastShare); b.disabled = true; b.textContent = 'Shared!'; }
    if (a === 'tog') { opts[v] = !opts[v]; if (v === 'pad') opts.padSet = true; b.setAttribute('aria-pressed', opts[v]); saveOpts(); } if (a === 'preset') { opts.keys = v.split(','); saveOpts(); optScreen(optScreen.from); } if (a === 'bind') { ui.querySelectorAll('.kb').forEach(x => x.classList.remove('wait')); binding = +v; b.classList.add('wait'); b.querySelector('b').textContent = 'press…'; } });
  ui.addEventListener('input', e => { const k = e.target.dataset.o; if (!k) return; opts[k] = +e.target.value; saveOpts(); e.target.closest('.sl').querySelector('output').textContent = k === 'vol' ? Math.round(opts.vol * 100) + '%' : k === 'speed' ? opts.speed.toFixed(1) + 'x' : opts.offset + ' ms'; if (k === 'vol' && mus) mus.bus.main.gain.value = opts.vol; });
  pauseBtn.onclick = () => pause(true);

  /* ---- input ---- */
  const laneOf = c => { const a = ['ArrowLeft','ArrowDown','ArrowUp','ArrowRight'].indexOf(c); return a >= 0 ? a : opts.keys.indexOf(c); };
  const blocked = () => !on || document.querySelector('.modal:not(.hide)');
  addEventListener('keydown', e => { if (blocked() || e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code;
    if (binding >= 0) { e.preventDefault(); e.stopImmediatePropagation(); if (c !== 'Escape' && !/^Arrow|Enter|Tab/.test(c)) { const other = opts.keys.indexOf(c); if (other >= 0) opts.keys[other] = opts.keys[binding]; opts.keys[binding] = c; saveOpts(); } optScreen(optScreen.from); return; }
    if (P && !P.paused && !P.over) { const l = laneOf(c); if (l >= 0) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) press(l); return; } if (c === 'Escape' || c === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) pause(true); } return; }
    if (c === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && back) back(); return; }
    const step = { ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1 }[c]; if (step && screen && e.target.type !== 'range') { e.preventDefault(); e.stopImmediatePropagation(); const all = [...ui.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement), n = all[(i + step + all.length) % all.length]; if (n) { n.focus(); blip('move'); } } }, true);
  addEventListener('keyup', e => { if (!on) return; const l = laneOf(e.code); if (l >= 0) release(l); }, true);
  addEventListener('blur', () => { if (on) pause(true); });
  document.addEventListener('visibilitychange', () => { if (!on || !ac) return; if (document.hidden) { if (P && !P.over) pause(true); else ac.suspend(); } else if (!(P && P.paused)) ac.resume(); });
  const fingers = new Map();
  cv.addEventListener('pointerdown', e => { if (!P) return; const r = root.getBoundingClientRect(); if (e.pointerType === 'mouse') { if (e.button || (e.clientY - r.top) / r.height * H < H - padH()) return; } else if (!opts.pad && !opts.padSet) opts.pad = true; // a touch screen we didn't spot
    if (!padH() && e.pointerType === 'mouse') return; e.preventDefault(); const l = Math.max(0, Math.min(3, Math.floor((e.clientX - root.getBoundingClientRect().left) / root.clientWidth * 4))); fingers.set(e.pointerId, l); press(l); });
  const lift = e => { const l = fingers.get(e.pointerId); if (l == null) return; fingers.delete(e.pointerId); if (![...fingers.values()].includes(l)) release(l); };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift); cv.addEventListener('contextmenu', e => e.preventDefault());

  return {
    open(){ if (on) return; on = true; save = Object.assign({ s:{}, r:{}, w:[] }, host.load('snm', {})); size(); lastF = performance.now(); toMenu(); titleScreen(); raf = requestAnimationFrame(frame); },
    close(){ on = false; cancelAnimationFrame(raf); stopMusic(); P = null; fingers.clear(); down.fill(0); if (ac) ac.suspend(); },
    _t:{ SONGS, WEEKS, chart, compose, score, buses, state:() => P && { pos:P.pos, hp:P.hp, score:P.score, miss:P.miss, combo:P.combo, cnt:P.cnt, god:P.god, laps:P.laps, doomT:doomT(), fast:doomX(), over:P.over, paused:P.paused, end:mus && mus.end, raw:rawPos() }, press, release, notes:() => P && P.notes, opts, play, skip:s => { mus.t0 -= s; }, laps:n => { P.laps = n; }, screen:() => screen }
  };
};
window.SNM_SONGS = SONGS.map(s => ({ id:s.id, name:s.name }));
})();
