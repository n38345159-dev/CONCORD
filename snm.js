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
const SCALES = { minor:[0,2,3,5,7,8,10], major:[0,2,4,5,7,9,11], dark:[0,1,3,5,7,8,10], funk:[0,2,3,5,7,9,10], hero:[0,2,4,5,7,9,10], spooky:[0,2,3,5,7,8,11] };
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
SONGS.splice(10, 0,   // gim = the week's special arrows: fly (golden snacks), ball (dodgeballs), fade (arrows that vanish)
  { id:'fries',   name:'Soggy Fries',    week:5, bpm:108, key:55, scale:'funk',  prog:[0,3,0,4], sp:1,   lv:1,  opp:'gloop',  stage:'lunch',   beat:'funk',  seed:127,form:'IOPOPBOPOPDDE', gim:'fly' },
  { id:'foodfight',name:'FOOD FIGHT',    week:5, bpm:134, key:53, scale:'funk',  prog:[0,6,3,4], sp:1.15,lv:2,  opp:'gloop',  stage:'lunch',   beat:'funk',  seed:139,form:'IOPOPOPBOPOPDDE', gim:'fly' },
  { id:'meat',    name:'Mystery Meat',   week:5, bpm:148, key:50, scale:'spooky',prog:[0,3,5,4], sp:1.25,lv:2,  opp:'gloop',  stage:'lunch',   beat:'house', seed:151,form:'IOPOPOPBOPOPOPDDE', gim:'fly' },
  { id:'laps',    name:'Ten More Laps',  week:6, bpm:128, key:57, scale:'hero',  prog:[0,6,3,0], sp:1.15,lv:2,  opp:'coach',  stage:'gym',     beat:'stomp', seed:163,form:'IOPOPOPBOPOPDDE', gim:'ball' },
  { id:'dodge',   name:'Dodgeball',      week:6, bpm:146, key:55, scale:'minor', prog:[0,3,6,4], sp:1.25,lv:2,  opp:'coach',  stage:'gym',     beat:'stomp', seed:173,form:'IOPOPOPBOPOPOPDDE', gim:'ball' },
  { id:'beep',    name:'THE BEEP TEST',  week:6, bpm:164, key:52, scale:'minor', prog:[0,5,6,4], sp:1.35,lv:3,  opp:'coach',  stage:'gym',     beat:'dnb',   seed:181,form:'IOPOPOPBOPOPOPDDDE', gim:'ball' },
  { id:'buffering',name:'Buffering',     week:7, bpm:130, key:54, scale:'spooky',prog:[0,5,3,4], sp:1.15,lv:2,  opp:'lag',    stage:'wifi',    beat:'glitch',seed:193,form:'IOPOPOPBOPOPDDE', gim:'fade' },
  { id:'onebar',  name:'One Bar Left',   week:7, bpm:152, key:51, scale:'minor', prog:[0,6,5,4], sp:1.3, lv:3,  opp:'lag',    stage:'wifi',    beat:'glitch',seed:199,form:'IOPOPOPBOPOPOPDDE', gim:'fade' },
  { id:'nowifi',  name:'NO WIFI',        week:7, bpm:172, key:49, scale:'dark',  prog:[0,1,5,4], sp:1.45,lv:3,  opp:'lag',    stage:'wifi',    beat:'dnb',   seed:211,form:'IOPOPOPBOPOPOPDDDDE', gim:'fade' });
const MENU = { id:'menu', bpm:96, key:57, scale:'minor', prog:[0,5,3,4], lv:0, beat:'pop', seed:5, form:'BBBB', menu:1 };
const DOOM_LEN = 50 * 3600, DOOM_FAST = 1e6, DOOM_RAMP = 10;   // seconds, times faster, seconds to get there
const hms = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const songById = id => SONGS.find(s => s.id === id);
const WEEKS = [
  { n:0, name:'Practice', tag:'Lily shows you how to sing', songs:['warmup'], opp:'lily' },
  { n:1, name:'Snooze', tag:'Your alarm clock has had enough', songs:['snooze','fivemore','wakeup'], opp:'snooze' },
  { n:2, name:'Homework', tag:'You forgot. Paige did not.', songs:['due','essay','nighter'], opp:'paige' },
  { n:3, name:'No School Monday', tag:'It was always coming', songs:['dread','1159','monday'], opp:'monday' },
  { n:4, name:'Detention Monday', tag:'Almost impossible. Also it’s 50 hours long.', songs:['detention'], opp:'detention', need:3 },
  { n:5, name:'Lunch', tag:'It moved. The lunch MOVED.', songs:['fries','foodfight','meat'], opp:'gloop', need:3 },
  { n:6, name:'Gym Class', tag:'Coach says ten more laps', songs:['laps','dodge','beep'], opp:'coach', need:5 },
  { n:7, name:'No Wifi', tag:'The scariest one of all', songs:['buffering','onebar','nowifi'], opp:'lag', need:6 }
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
  fries:[['lily','Finally, lunch! …Croak? Your lunch is looking at you.'],['gloop','blorp.'],['gloop','You left me in your backpack. Since SEPTEMBER.'],['lily','Look, golden flies! Snack on those, they heal you!']],
  foodfight:[['gloop','Nobody has ever finished me. NOBODY.'],['croak','Ribbit?'],['gloop','Then we throw hands. And also peas.']],
  meat:[['lily','What IS it made of?!'],['gloop','Not even I know, little frog. Not even I know.']],
  laps:[['coach','TWEEEET! Who’s late to gym class?!'],['croak','Ribbit.'],['coach','“Ribbit” is not a doctor’s note! Ten more laps!']],
  dodge:[['coach','Dodge, duck, dip, dive! I forget the last one!'],['lily','Don’t miss the dodgeballs, Croak! Those really hurt!']],
  beep:[['coach','The test will begin in five seconds. Line up at the start.'],['lily','Oh no. Not this. ANYTHING but this.'],['coach','BEEEEEEP.']],
  buffering:[['lily','That’s weird, my video stopped.'],['lag','l o a d i n g . . .'],['lag','I ate the wifi. It was delicious.'],['lily','The arrows keep vanishing! Remember where they are!']],
  onebar:[['lag','You have o n e  b a r left.'],['croak','RIBBIT!!'],['lag','Have you tried turning yourself off and on again?']],
  nowifi:[['lag','Now nobody gets wifi. No videos. No games. No frogs.'],['lily','Croak… you have to win this one. For EVERYONE.']],
  detention:[['detention','SO. YOU THOUGHT THERE WAS NO SCHOOL.'],['lily','Croak… he’s on FIRE. Why is he on fire?!'],['detention','You have detention. Forever. Nobody has EVER left.'],['detention','THIS SONG IS 50 HOURS LONG. AND IT GETS 1,000,000 TIMES FASTER.'],['croak','…ribbit.']]
};
const NAMES = { croak:'Croak', lily:'Lily', snooze:'Snooze', paige:'Paige', monday:'No School Monday', detention:'DETENTION MONDAY', gloop:'Gloop', coach:'Coach Tweet', lag:'Lag' };
let ME = 'croak';   // who the player sings as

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
  if (song.gim === 'fly') {                                     // golden flies: hit them to heal, nothing happens if you don't
    const free = (t, l) => !out.some(n => n.who === 1 && n.lane === l && n.t - .22 < t && n.t + n.len + .22 > t);
    c.secs.forEach((s, i) => { if (s.k !== 'P' && s.k !== 'D') return; for (let k = 0, got = 0; k < 14 && got < 2; k++) { const st = i * 32 + 2 + 2 * Math.floor(r() * 14), t = st * c.stepT, l = Math.floor(r() * 4); if (free(t, l) && !out.some(n => n.who && Math.abs(n.t - t) < .1)) { got++; out.push({ t, st, len:0, lane:l, who:1, gold:1 }); } } });
  }
  if (song.gim === 'ball') { let was = -9; for (const n of out) if (n.who && !n.len && !n.extra && n.t - was > (diff === 'h' ? 1.1 : 1.8) && r() < .5) { n.ball = 1; was = n.t; } }   // dodgeballs: missing one hurts a lot more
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
const VOICE = { croak:['sawtooth',0,[[640,5],[1250,7]],.5], lily:['triangle',12,[[900,4],[2100,6]],.75], snooze:['square',0,[[1100,5],[2700,8]],.36], paige:['sawtooth',0,[[480,7],[1900,6]],.52], monday:['sawtooth',-12,[[330,4],[880,7]],.75], detention:['sawtooth',-12,[[260,4],[1150,6]],.85], gloop:['sawtooth',-12,[[420,3],[760,9]],.8], coach:['square',12,[[1500,5],[3000,6]],.34], lag:['square',0,[[700,9],[2300,10]],.4] };
function voice(x, d, t, m, len, who, lane){
  const [wave, shift, forms, vol] = VOICE[who], g = x.createGain(), o = x.createOscillator(), f0 = hz(m + shift);
  o.type = wave; o.frequency.setValueAtTime(f0 * .9, t); o.frequency.exponentialRampToValueAtTime(f0, t + .035);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.setValueAtTime(vol * .8, t + Math.max(.03, len - .05)); g.gain.linearRampToValueAtTime(0, t + len);
  if (len > .3) { const l = x.createOscillator(), lg = x.createGain(); l.frequency.value = 5.5; lg.gain.value = f0 * .014; l.connect(lg).connect(o.frequency); l.start(t + .15); l.stop(t + len); }
  const open = [1, .82, 1.25, 1.08][lane];                       // each direction is a different vowel
  forms.forEach(([f, q]) => { const b = x.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * open; b.Q.value = q * .5; o.connect(b).connect(g); });
  const dry = x.createGain(); dry.gain.value = .16; o.connect(dry).connect(g);
  if (who === 'monday' || who === 'detention') { const o2 = x.createOscillator(); o2.type = 'square'; o2.frequency.value = f0 * 1.006; o2.connect(dry); o2.start(t); o2.stop(t + len + .02); }
  if (who === 'gloop') { o.frequency.setValueAtTime(f0, t + len * .5); o.frequency.linearRampToValueAtTime(f0 * .93, t + len); }                    // slides down like jelly
  if (who === 'lag') for (let k = .05; k < len - .03; k += .06) { g.gain.setValueAtTime(vol * .25, t + k); g.gain.setValueAtTime(vol * .8, t + k + .025); }   // stutters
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
      if (song.beat === 'funk') { k = q === 0 || q === 3 || q === 10; sn = q === 4 || q === 12 || (q === 7 && sec.late); }
      if (song.beat === 'stomp') { k = q % 8 === 0 || q % 8 === 2; sn = q % 8 === 4; }
      if (song.beat === 'glitch') { k = q === 0 || q === 3 || q === 6 || q === 11; sn = q === 8 || (sec.late && q === 14); }
      if (quiet && s < 16) { k = q % 8 === 0; sn = 0; }
      if (k) add(st, (x, b, t) => I.kick(x, b.inst, t));
      if (sn) add(st, (x, b, t) => I.snare(x, b.inst, t));
      if (s >= 28 && (i % 2 === 0)) add(st, (x, b, t) => I.snare(x, b.inst, t, .12 + (s - 28) * .06));
      const hatOn = song.beat === 'trap' ? (q % 2 === 0 || (q > 12)) : song.beat === 'house' ? q % 4 === 2 : q % 2 === 0;
      if (hatOn && !(quiet && s < 16)) add(st, (x, b, t) => I.hat(x, b.inst, t, q % 4 === 2 ? .16 : .09, song.beat === 'house' ? .08 : .04));
      const ch = sec.chords[s >> 4] % 7, bassOn = song.beat === 'dnb' ? [0,3,6,10,12].includes(q) : song.beat === 'trap' ? [0,6,10,14].includes(q) : song.beat === 'funk' ? [0,3,6,8,11,14].includes(q) : song.beat === 'glitch' ? [0,3,6,11,13].includes(q) : q % 4 === (song.beat === 'house' ? 2 : 0) || q === 14;
      if (bassOn && !(quiet && s < 16)) add(st, (x, b, t) => I.bass(x, b.inst, t, c.midi(ch) - 24 + (q === 14 ? 12 : 0), S * 2.6));
      if (q === 0) add(st, (x, b, t) => I.pad(x, b.inst, t, [ch, ch + 2, ch + 4].map(n => c.midi(n)), S * 16));
      if ((brk || song.menu || quiet) && s % 2 === 0) { const deg = ch + [0,4,2,7,4,9,7,4][(s / 2) % 8]; add(st, (x, b, t) => I.pluck(x, b.inst, t, c.midi(deg) + 12, S * 3)); }
    }
  });
  if (!song.menu) for (const n of c.sing) { const opp = song.opp; ev.push([n.st * S, (x, b, t) => voice(x, n.who ? b.me : b.opp, t, n.midi, Math.max(S * 1.05, (n.len > 1 ? n.len - .3 : 1.15) * S), n.who ? ME : opp, n.lane)]); }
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
      arm(-1, -134 - p.ax, -130 + p.ay * 2.4); g.save(); g.translate(0, -266); g.rotate(p.hr || 0); this.head(g, p); g.restore(); arm(1, 132 + p.ax, -140 + p.ay * 2.4); } },
  gloop:{ col:'#b0713c', head(g, p){ const now = p.now || 0, w = i => Math.sin(now * 4 + i) * 4;
      g.beginPath(); g.moveTo(-88, 62); g.bezierCurveTo(-112, 10 + w(0), -84, -40, -52, -52 + w(1)); g.bezierCurveTo(-44, -92 + w(2), -4, -78, 4, -62); g.bezierCurveTo(24, -104 + w(3), 66, -74, 60, -44); g.bezierCurveTo(100, -30 + w(4), 106, 20, 88, 62); g.quadraticCurveTo(0, 82, -88, 62); g.closePath(); g.fillStyle = '#b0713c'; g.fill(); g.save(); g.clip();
      g.beginPath(); g.moveTo(-120, -110); g.lineTo(120, -110); g.lineTo(110, -26); for (let i = 5; i >= -5; i--) g.quadraticCurveTo(i * 22 + 11, (i % 2 ? 22 : -4) + w(i), i * 22, -24); g.closePath(); g.fillStyle = '#7a4420'; g.fill();
      for (const [x, y] of [[-66, 34], [64, 40], [-30, -56], [40, -50], [74, 2]]) { g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fillStyle = '#7cf25c'; g.fill(); pen(g, 3); g.stroke(); } rr(g, 28, 44, 26, 14, 3, '#ff8a1c', 3); rr(g, -56, 50, 24, 13, 3, '#ff8a1c', 3); g.restore();
      g.beginPath(); g.moveTo(-88, 62); g.bezierCurveTo(-112, 10 + w(0), -84, -40, -52, -52 + w(1)); g.bezierCurveTo(-44, -92 + w(2), -4, -78, 4, -62); g.bezierCurveTo(24, -104 + w(3), 66, -74, 60, -44); g.bezierCurveTo(100, -30 + w(4), 106, 20, 88, 62); g.quadraticCurveTo(0, 82, -88, 62); g.closePath(); pen(g, 6); g.stroke();
      [[-34, -14, 22], [32, -20, 16]].forEach(([x, y, r]) => { if (p.sad) { pen(g, 6); g.beginPath(); g.moveTo(x - 12, y - 10); g.lineTo(x + 12, y + 10); g.moveTo(x + 12, y - 10); g.lineTo(x - 12, y + 10); g.stroke(); } else { blob(g, x, y, r, p.blink ? 3 : r, '#fff', 5); if (!p.blink) blob(g, x + p.lx * 7, y + p.ly * 7, r * .42, r * .42, INK, 0); } });
      mouth(g, 0, 26, 66, p.open, p.sad, 1); },
    body(g, p){ limb(g, [-46, -52, -62, -10], 16, '#7a4420'); limb(g, [46, -52, 62, -10], 16, '#7a4420'); blob(g, -68, -5, 28, 11, '#7a4420'); blob(g, 68, -5, 28, 11, '#7a4420');
      limb(g, [-80, -110, -128, -96 + p.ay, -122 - p.ax, -142 + p.ay * 2], 17, '#b0713c');
      g.save(); g.translate(0, -126); g.rotate(p.hr || 0); this.head(g, p); g.restore();
      rr(g, -132, -76, 264, 24, 9, '#5fa3d8', 6); rr(g, -146, -84, 292, 14, 7, '#8cc4ee', 5);
      const x = 120 + p.ax, y = -124 + p.ay * 1.8; limb(g, [82, -112, 128, -92, x, y], 17, '#b0713c'); g.save(); g.translate(x, y); g.rotate(.2 + p.ay * .01); rr(g, -6, -58, 12, 74, 5, '#e8ecf5', 4); for (const k of [-1, 0, 1]) rr(g, k * 10 - 4, -100, 8, 30, 3, '#e8ecf5', 4); blob(g, 0, -66, 19, 17, '#e8ecf5', 4); g.restore(); blob(g, x, y, 14, 13, '#b0713c', 4); } },
  coach:{ col:'#3fc9ff', head(g, p){
      rr(g, 20, -66, 118, 50, 10, '#dfe5ee', 6); rr(g, 118, -72, 22, 62, 6, '#aab4c4', 5); rr(g, 24, -80, 34, 20, 4, INK, 0);
      blob(g, 0, 0, 80, 78, '#dfe5ee', 6); g.save(); g.beginPath(); g.ellipse(0, 0, 77, 75, 0, 0, TAU); g.clip(); g.fillStyle = '#e5263a'; g.fillRect(-90, -64, 180, 24); g.fillStyle = '#fff'; g.fillRect(-90, -56, 180, 8); blob(g, -36, 60, 60, 24, '#bcc6d6', 0); g.restore();
      for (const s of [-1, 1]) { if (p.sad) { pen(g, 5); g.beginPath(); g.arc(s * 28, -8, 11, Math.PI, 0); g.stroke(); } else { blob(g, s * 28, -12, 17, p.blink ? 3 : 18, '#fff', 5); if (!p.blink) blob(g, s * 28 + p.lx * 6, -10 + p.ly * 6, 7, 8, INK, 0); pen(g, 9); g.beginPath(); g.moveTo(s * 48, -38); g.lineTo(s * 12, -27); g.stroke(); } }
      mouth(g, 0, 32, 70, p.open, p.sad, 1);
      g.beginPath(); g.moveTo(0, 14); g.quadraticCurveTo(-22, 4, -46, 26); g.quadraticCurveTo(-20, 32, 0, 23); g.quadraticCurveTo(20, 32, 46, 26); g.quadraticCurveTo(22, 4, 0, 14); g.closePath(); g.fillStyle = '#6b3f22'; g.fill(); pen(g, 4); g.stroke();
      if (p.open > .3) { pen(g, 5); g.strokeStyle = '#fff'; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(152, -40 + k * 16); g.lineTo(152 + p.open * 30, -40 + k * 30); g.stroke(); } } },
    body(g, p){ limb(g, [-26, -50, -36, -10], 24, '#1f3b7a'); limb(g, [26, -50, 36, -10], 24, '#1f3b7a'); blob(g, -44, -5, 30, 12, '#fff'); blob(g, 44, -5, 30, 12, '#fff');
      limb(g, [-52, -142, -110, -120 + p.ay, -102 - p.ax, -92 + p.ay * 2], 22, '#2f7bff'); g.save(); g.translate(-108 - p.ax, -96 + p.ay * 2); g.rotate(-.15); rr(g, -34, -44, 62, 80, 5, '#c08a55', 5); rr(g, -28, -34, 50, 64, 2, '#fff', 0); g.strokeStyle = '#8fb4ff'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-22, -24 + i * 11); g.lineTo(16, -24 + i * 11); g.stroke(); } rr(g, -14, -52, 22, 14, 3, '#c9ced6', 4); g.restore();
      rr(g, -58, -156, 116, 116, 28, '#2f7bff', 6); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -150); g.lineTo(0, -46); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 46, -140); g.lineTo(s * 46, -56); g.stroke(); }
      g.save(); g.translate(0, -218); g.rotate(p.hr || 0); this.head(g, p); g.restore();
      const x = 100 + p.ax, y = -126 + p.ay * 2; limb(g, [54, -140, 108, -108, x, y], 22, '#2f7bff'); blob(g, x + 6, y - 24, 30, 30, '#e5263a', 5); pen(g, 3); g.beginPath(); g.arc(x - 12, y - 24, 26, -.8, .8); g.stroke(); } },
  lag:{ col:'#19c8d8', head(g, p){ const now = p.now || 0, j = p.open > .3 ? Math.round(Math.sin(now * 50)) * 5 : 0;
      for (const s of [-1, 1]) { g.save(); g.translate(s * 66, -56); g.rotate(s * .22); rr(g, -7, -84, 14, 92, 6, '#2f2b45', 5); blob(g, 0, -86, 11, 11, Math.sin(now * 6 + s) > 0 ? '#ff4757' : '#7a1f2a', 4); g.restore(); }
      rr(g, -98, -66, 196, 132, 20, '#2f2b45', 6); rr(g, -84, -54, 168, 94, 12, '#0b2430', 5); g.save(); g.beginPath(); g.rect(-82, -52, 164, 90); g.clip(); g.fillStyle = '#19e3ff14'; for (let y = -52; y < 40; y += 8) g.fillRect(-84, y + (now * 20 % 8), 168, 3);
      const c = p.sad ? '#ff4757' : '#19e3ff'; for (const [dx, col] of j ? [[j, '#ff5fa288'], [-j, '#7cf25c88'], [0, c]] : [[0, c]]) { g.strokeStyle = g.fillStyle = col; g.lineWidth = 8; g.lineCap = 'round';
        for (const s of [-1, 1]) { const x = s * 38 + dx + p.lx * 6, y = -18 + p.ly * 5; if (p.sad) { g.beginPath(); g.moveTo(x - 11, y - 11); g.lineTo(x + 11, y + 11); g.moveTo(x + 11, y - 11); g.lineTo(x - 11, y + 11); g.stroke(); } else if (p.blink) g.fillRect(x - 14, y - 3, 28, 6); else for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.globalAlpha = .2 + .8 * (((i - Math.floor(now * 10)) % 8 + 8) % 8) / 7; g.beginPath(); g.arc(x + Math.cos(a) * 14, y + Math.sin(a) * 14, 4.4, 0, TAU); g.fill(); } g.globalAlpha = 1; }
        for (let i = -4; i < 5; i++) { const hh = p.sad ? 4 : 5 + p.open * (10 + 12 * Math.abs(Math.sin(now * 17 + i * 1.7))); g.fillRect(i * 11 - 4 + dx, 20 - hh / 2, 7, hh); } }
      g.restore(); for (let i = 0; i < 4; i++) blob(g, -66 + i * 22, 53, 5, 5, Math.sin(now * (5 + i) + i) > 0 ? '#7cf25c' : '#24523a', 0); },
    body(g, p){ const wire = (x1, y1, x2, y2, x3, y3, c) => limb(g, [x1, y1, x2, y2, x3, y3], 9, c), fl = Math.sin(p.now * 2.4) * 8;
      g.save(); g.translate(0, fl); wire(-40, -90, -60, -50, -34, -18 - fl, '#ffb02e'); wire(0, -90, 10, -50, -4, -10 - fl, '#ff5fa2'); wire(40, -90, 62, -50, 36, -18 - fl, '#7cf25c');
      wire(-80, -150, -140, -130, -120 - p.ax, -170 + p.ay * 2, '#3fc9ff'); rr(g, -138 - p.ax, -192 + p.ay * 2, 34, 28, 5, '#c9ced6', 5);
      g.save(); g.translate(0, -154); g.rotate(p.hr || 0); this.head(g, p); g.restore();
      wire(80, -146, 142, -122, 122 + p.ax, -160 + p.ay * 2, '#3fc9ff'); rr(g, 106 + p.ax, -184 + p.ay * 2, 34, 28, 5, '#c9ced6', 5); g.restore(); } }
};
const NOFLIP = ['paige', 'monday', 'detention'];   // they have writing on them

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
  },
  lunch(g, t, pulse){
    g.fillStyle = '#ffd98a'; g.fillRect(-2000, -1400, 4000, 1630); g.fillStyle = '#ffcf6e'; for (let x = -1960; x < 2000; x += 160) g.fillRect(x, -1400, 80, 1630); g.fillStyle = '#e8693f'; g.fillRect(-2000, 0, 4000, 230); g.fillStyle = '#c9532c'; for (let x = -2000; x < 2000; x += 80) g.fillRect(x, 0, 4, 230);
    rr(g, -470, -360, 420, 250, 10, '#3a2f4c', 7); g.textAlign = 'center'; g.fillStyle = '#ffd23f'; g.font = '400 38px Bungee, Impact, sans-serif'; g.fillText('TODAY’S LUNCH', -260, -305); g.fillStyle = '#fff'; g.font = '600 27px Fredoka, sans-serif'; g.fillText('Soggy fries', -260, -255); g.fillText('Mystery meat', -260, -215); g.fillText('More mystery meat', -260, -175); g.fillStyle = '#ff8fa3'; g.font = '600 21px Fredoka, sans-serif'; g.fillText('No refunds', -260, -135);
    rr(g, 30, -340, 520, 270, 10, '#fff7e6', 7); rr(g, 50, -320, 480, 180, 4, '#5a3b52', 5); for (let i = 0; i < 4; i++) { rr(g, 70 + i * 116, -170, 100, 26, 6, '#c9ced6', 4); blob(g, 120 + i * 116, -176, 40, 16 + (i % 2) * 6, ['#7cf25c','#b0713c','#ffd23f','#ff6f91'][i], 4); g.globalAlpha = .35; g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round'; for (const k of [-12, 12]) { g.beginPath(); for (let y = 0; y < 5; y++) g.lineTo(120 + i * 116 + k + Math.sin(t * 3 + y + i) * 7, -204 - y * 18); g.stroke(); } g.globalAlpha = 1; } rr(g, 14, -140, 552, 30, 6, '#8cc4ee', 6);
    for (const x of [-420, 0, 420]) { pen(g, 5); g.beginPath(); g.moveTo(x, -1400); g.lineTo(x, -470); g.stroke(); g.beginPath(); g.moveTo(x - 60, -420); g.lineTo(x - 26, -474); g.lineTo(x + 26, -474); g.lineTo(x + 60, -420); g.closePath(); g.fillStyle = '#e5263a'; g.fill(); g.stroke(); g.globalAlpha = .12 + pulse * .1; g.beginPath(); g.moveTo(x - 58, -418); g.lineTo(x + 58, -418); g.lineTo(x + 200, FLOOR); g.lineTo(x - 200, FLOOR); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1; }
    for (let i = -12; i < 13; i++) for (let k = 0; k < 7; k++) { g.fillStyle = (i + k) & 1 ? '#f4efe6' : '#7fc7c2'; const y0 = FLOOR - 70 + k * k * 14 + k * 18, y1 = FLOOR - 70 + (k + 1) * (k + 1) * 14 + (k + 1) * 18, a = 110 + (y0 - 160) * .5, b = 110 + (y1 - 160) * .5; g.beginPath(); g.moveTo(i * a, y0); g.lineTo((i + 1) * a, y0); g.lineTo((i + 1) * b, y1 + 1); g.lineTo(i * b, y1 + 1); g.fill(); } g.fillStyle = '#7fc7c2'; g.fillRect(-2000, FLOOR + 730, 4000, 900);
    for (const x of [-930, 600]) { rr(g, x + 150, 110, 24, 90, 4, '#5a5a6a', 5); rr(g, x, 84, 330, 28, 10, '#8a5cff', 6); rr(g, x + 40, 60, 110, 14, 6, '#5fa3d8', 4); blob(g, x + 90, 52, 34, 15, '#ffd23f', 4); rr(g, x + 210, 34, 34, 48, 4, '#fff', 4); rr(g, x + 210, 50, 34, 14, 0, '#3fc9ff', 0); }
    for (let i = 0; i < 6; i++) { const q = (t * .45 + i * .37) % 1.6; if (q > 1) continue; const d = i % 2 ? 1 : -1; g.save(); g.translate(d * (-700 + q * 1400), -60 - Math.sin(q * Math.PI) * 330 + i * 12); g.rotate(q * 9 * d); if (i % 3 === 0) rr(g, -8, -32, 16, 64, 4, '#ffd23f', 4); else if (i % 3 === 1) blob(g, 0, 0, 17, 17, '#7cf25c', 4); else { blob(g, 0, 0, 24, 24, '#ff4757', 4); rr(g, -3, -34, 6, 14, 2, '#3fae4f', 3); } g.restore(); }
  },
  gym(g, t, pulse){
    g.fillStyle = '#2d5fa8'; g.fillRect(-2000, -1400, 4000, 1630); g.fillStyle = '#28549a'; for (let y = -1400; y < 160; y += 44) for (let x = -2000 + (y / 44 & 1) * 50; x < 2000; x += 100) g.fillRect(x, y, 96, 40); g.fillStyle = '#e8ecf5'; g.fillRect(-2000, -20, 4000, 180); g.fillStyle = '#e5263a'; g.fillRect(-2000, -20, 4000, 22);
    rr(g, -240, -400, 480, 190, 12, '#17142a', 8); g.textAlign = 'center'; g.fillStyle = '#ffb02e'; g.font = '400 24px Bungee, Impact, sans-serif'; g.fillText('HOME', -140, -358); g.fillText('COACH', 140, -358); g.font = '400 66px Bungee, Impact, sans-serif'; g.fillStyle = '#ff4757'; g.fillText('00', -140, -290); g.fillText('99', 140, -290); g.fillStyle = '#7cf25c'; g.font = '400 40px Bungee, Impact, sans-serif'; g.fillText('0:' + String(59 - Math.floor(t) % 60).padStart(2, '0'), 0, -240);
    for (const s of [-1, 1]) { rr(g, s * 560 - 100, -400, 200, 140, 8, '#fff', 7); pen(g, 7); g.strokeStyle = '#e5263a'; g.strokeRect(s * 560 - 36, -340, 72, 54); pen(g, 9); g.strokeStyle = '#ff6a00'; g.beginPath(); g.ellipse(s * 560, -268, 46, 12, 0, 0, TAU); g.stroke(); g.strokeStyle = '#ffffffcc'; g.lineWidth = 3; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(s * 560 + i * 14, -260); g.lineTo(s * 560 + i * 8 + 8, -200); g.moveTo(s * 560 + i * 14, -260); g.lineTo(s * 560 + i * 8 - 8, -200); g.stroke(); } }
    for (let r = 0; r < 3; r++) { rr(g, -1500, 20 + r * 44, 1000, 20, 3, '#c08a55', 4); rr(g, 500, 20 + r * 44, 1000, 20, 3, '#c08a55', 4); }
    for (let i = 0; i < 12; i++) { const s = i < 6 ? -1 : 1, k = i % 6, x = s * (560 + k * 92), y = 8 + (k % 3) * 44 - pulse * 14 * ((i + 1) % 2 + .4); blob(g, x, y, 28, 24, ['#5fd35a','#ff9ecb','#ffb02e','#8a5cff'][i % 4], 4); for (const e of [-1, 1]) { blob(g, x + e * 13, y - 20, 9, 9, '#fff', 3); blob(g, x + e * 13 - s * 2, y - 19, 4, 4, INK, 0); } }
    g.fillStyle = '#e0a45c'; g.fillRect(-2000, FLOOR - 70, 4000, 1600); g.fillStyle = '#d1934a'; for (let i = -14; i < 15; i += 2) { g.beginPath(); g.moveTo(i * 90, FLOOR - 70); g.lineTo(i * 90 + 90, FLOOR - 70); g.lineTo(i * 200 + 200, FLOOR + 800); g.lineTo(i * 200, FLOOR + 800); g.fill(); } g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.ellipse(0, FLOOR + 34, 470, 74, 0, 0, TAU); g.moveTo(-2000, FLOOR - 40); g.lineTo(2000, FLOOR - 40); g.stroke();
    for (const [x, y, c] of [[-610, 196, '#e5263a'], [-560, 214, '#3fc9ff'], [620, 200, '#e5263a'], [566, 222, '#ffd23f']]) { blob(g, x, y - pulse * 8, 34, 34, c, 5); blob(g, x - 10, y - 12 - pulse * 8, 8, 6, '#fff8', 0); }
  },
  wifi(g, t, pulse){
    const gr = g.createLinearGradient(0, -700, 0, 300); gr.addColorStop(0, '#050d1c'); gr.addColorStop(1, '#0d3a4a'); g.fillStyle = gr; g.fillRect(-2000, -1400, 4000, 1800);
    g.font = '600 26px ui-monospace, monospace'; g.textAlign = 'center'; for (let i = 0; i < 34; i++) { const x = -1300 + i * 78, sp = 60 + (i * 37) % 90, y0 = (t * sp + i * 211) % 1100 - 850; for (let k = 0; k < 6; k++) { g.globalAlpha = .5 - k * .08; g.fillStyle = k ? '#19c8d8' : '#c8fbff'; g.fillText((i * 7 + k * 3 + Math.floor(t * 3)) % 2 ? '1' : '0', x, y0 - k * 28); } } g.globalAlpha = 1;
    const bars = Math.floor(t * 1.2) % 5; g.lineCap = 'butt'; for (let i = 1; i < 4; i++) { g.strokeStyle = i <= bars ? '#19e3ff' : '#1d4a58'; g.lineWidth = 34 + pulse * 5; g.beginPath(); g.arc(0, -110, 40 + i * 74, Math.PI * 1.25, Math.PI * 1.75); g.stroke(); } blob(g, 0, -122, 30, 30, bars ? '#19e3ff' : '#1d4a58', 0); if (!bars) { g.lineCap = 'round'; g.strokeStyle = '#ff1f3d'; g.lineWidth = 26; g.beginPath(); g.moveTo(-150, -350); g.lineTo(150, -90); g.stroke(); }
    for (const x of [-900, -700, -500, 400, 600, 800]) { rr(g, x, -280, 130, 450, 8, '#151b30', 6); for (let k = 0; k < 9; k++) { rr(g, x + 12, -262 + k * 46, 106, 34, 4, '#222c4a', 0); for (let q = 0; q < 4; q++) { g.fillStyle = Math.sin(t * (3 + q) + k * 2 + x + q) > 0 ? ['#7cf25c','#19e3ff','#ffb02e','#ff4757'][q] : '#0d1324'; g.fillRect(x + 22 + q * 22, -250 + k * 46, 12, 9); } } }
    [['Page not found', -330, -400], ['Please wait...', 340, -420], ['Low battery', -20, -520]].forEach(([s, x, y], i) => { const yy = y + Math.sin(t * 1.3 + i * 2) * 16; rr(g, x - 120, yy, 240, 96, 8, '#e8ecf5', 5); g.fillStyle = '#7a1fd1'; g.fillRect(x - 117, yy + 3, 234, 24); g.fillStyle = '#fff'; g.font = '700 18px Fredoka, sans-serif'; g.textAlign = 'right'; g.fillText('×', x + 108, yy + 21); g.textAlign = 'center'; g.fillStyle = INK; g.font = '600 23px Fredoka, sans-serif'; g.fillText(s, x, yy + 68); });
    g.fillStyle = '#071a26'; g.fillRect(-2000, FLOOR - 70, 4000, 1600); g.strokeStyle = '#19e3ff'; g.globalAlpha = .35 + pulse * .4; g.lineWidth = 3; for (let i = -16; i < 17; i++) { g.beginPath(); g.moveTo(i * 80, FLOOR - 70); g.lineTo(i * 260, FLOOR + 900); g.stroke(); } for (let k = 0; k < 9; k++) { const q = (k + t * .8 % 1) / 9, y = FLOOR - 70 + q * q * 900; g.beginPath(); g.moveTo(-2000, y); g.lineTo(2000, y); g.stroke(); } g.globalAlpha = 1;
  }
};
function speakers(g, pulse){ for (const s of [-1, 1]) { rr(g, s * 92 - 74, FLOOR - 150, 148, 160, 10, '#2f2b45', 6); blob(g, s * 92, FLOOR - 50, 46 + pulse * 7, 46 + pulse * 7, '#17142a', 5); blob(g, s * 92, FLOOR - 50, 20 + pulse * 5, 20 + pulse * 5, '#5c5680', 0); blob(g, s * 92, FLOOR - 122, 17 + pulse * 3, 17 + pulse * 3, '#17142a', 4); } }

/* =============== arrows =============== */
const ROT = [-Math.PI / 2, Math.PI, 0, Math.PI / 2], NS = 128, spr = {};
function arrowPath(g){ g.beginPath(); g.moveTo(0, -46); g.lineTo(46, 2); g.lineTo(26, 20); g.lineTo(15, 9); g.lineTo(15, 44); g.lineTo(-15, 44); g.lineTo(-15, 9); g.lineTo(-26, 20); g.lineTo(-46, 2); g.closePath(); }
let SKIN = 'classic';
function sprite(kind, lane){
  const key = SKIN + kind + lane; if (spr[key]) return spr[key];
  const c = document.createElement('canvas'); c.width = c.height = NS * 1.5; const g = c.getContext('2d'); g.scale(1.5, 1.5); g.translate(64, 64); g.lineJoin = 'round';
  if (kind === 'bad') { g.shadowColor = '#ff1f3d'; g.shadowBlur = 16; for (const [w, col] of [[30, '#14060c'], [15, '#ff1f3d']]) { g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.beginPath(); g.moveTo(-28, -28); g.lineTo(28, 28); g.moveTo(28, -28); g.lineTo(-28, 28); g.stroke(); } }
  else if (kind === 'ball') { blob(g, 0, 0, 50, 50, '#e5263a', 7); blob(g, -18, -24, 12, 8, '#ffffff99', 0); g.rotate(ROT[lane]); g.scale(.6, .6); arrowPath(g); g.lineWidth = 16; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#fff'; g.fill(); }
  else if (kind === 'gold') { g.shadowColor = '#ffd23f'; g.shadowBlur = 18; for (const s of [-1, 1]) blob(g, s * 30, -20, 26, 14, '#e8fbff', 4, s * -.5); blob(g, 0, 6, 25, 32, '#ffd23f', 6); g.shadowBlur = 0; g.fillStyle = '#a87400'; g.fillRect(-22, 6, 44, 7); g.fillRect(-17, 21, 34, 7); for (const s of [-1, 1]) blob(g, s * 13, -24, 12, 12, '#ff4757', 4); }
  else if (SKIN === 'pads') { const c0 = kind === 'idle' ? '#3c4a52' : kind === 'press' ? '#7d8f96' : NOTE_COL[lane]; if (kind === 'glow') { g.shadowColor = c0; g.shadowBlur = 26; } g.rotate(ROT[lane]); g.beginPath(); g.arc(0, 0, 47, -Math.PI / 2 + .3, Math.PI * 1.5 - .3); g.lineTo(0, 0); g.closePath(); g.lineWidth = 13; g.strokeStyle = '#14101f'; g.stroke(); g.fillStyle = c0; g.fill(); g.shadowBlur = 0; g.scale(.56, .56); g.translate(0, 10); arrowPath(g); g.fillStyle = kind === 'glow' ? '#fff' : '#ffffffb0'; g.fill(); }
  else if (SKIN === 'neon') { const c0 = kind === 'idle' ? '#7c78a0' : kind === 'press' ? '#fff' : NOTE_COL[lane]; g.rotate(ROT[lane]); arrowPath(g); g.fillStyle = kind === 'glow' ? c0 : '#0b0716'; g.fill(); g.lineWidth = 15; g.strokeStyle = '#0b0716'; g.stroke(); g.shadowColor = c0; g.shadowBlur = kind === 'idle' ? 0 : 20; g.lineWidth = 7; g.strokeStyle = kind === 'glow' ? '#fff' : c0; g.stroke(); }
  else if (SKIN === 'pixel') { const c0 = kind === 'idle' ? '#565273' : kind === 'press' ? '#8f8aae' : NOTE_COL[lane]; g.rotate(ROT[lane]); const A = ['...XX...','..XXXX..','.XXXXXX.','XXXXXXXX','XX.XX.XX','...XX...','...XX...','...XX...']; if (kind === 'glow') { g.shadowColor = c0; g.shadowBlur = 20; } for (const [col, o] of [['#14101f', 6], [c0, 0]]) { g.fillStyle = col; A.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'X') g.fillRect(-48 + x * 12 - o, -48 + y * 12 - o, 12 + o * 2 + .5, 12 + o * 2 + .5); })); g.shadowBlur = 0; } g.fillStyle = kind === 'glow' ? '#fff' : '#ffffff70'; g.fillRect(-12, -36, 12, 12); g.fillRect(-24, -24, 12, 12); g.fillRect(-36, -12, 12, 12); }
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

// freeplay modifiers: [name, what it does, extra score]
const MODS = { mirror:['Mirror', 'Left is right, up is down', 0], shuffle:['Shuffle', 'Arrows swap places every time', 0], zoom:['Zoom', 'Arrows fly way faster', .1], dizzy:['Dizzy', 'Arrows wiggle around', .1], hidden:['Vanish', 'Arrows disappear before they land', .15], sudden:['One life', 'One miss and it’s over', .15] };
const SINGERS = { croak:null, lily:null, snooze:1, paige:2, monday:3, gloop:5, coach:6, lag:7, detention:4 };   // beat that week to sing as them
const SKINS = { classic:'Classic', pads:'Lily pads', neon:'Neon', pixel:'Pixel' };
const TROPHY = [
  ['🎤', 'First ribbit', 'Finish any song', s => Object.keys(s.s).length > 0],
  ['🔗', 'Unbroken', 'Get a full combo', s => Object.values(s.r).some(r => / FC/.test(r))],
  ['✨', 'Perfect frog', 'Get rank S+', s => Object.values(s.r).some(r => /^S\+/.test(r))],
  ['⏰', 'Snooze button', 'Beat Week 1', s => s.w.includes(1)],
  ['📅', 'No school!', 'Beat Week 3', s => s.w.includes(3)],
  ['🍖', 'Clean plate', 'Beat Week 5', s => s.w.includes(5)],
  ['🏐', 'Teacher’s pet', 'Beat Week 6', s => s.w.includes(6)],
  ['📶', 'Five bars', 'Beat Week 7', s => s.w.includes(7)],
  ['💀', 'One life to live', 'Finish a song with One life on', s => !!(s.f && s.f.sudden)],
  ['🌀', 'Way too much', 'Finish a song with 3 score modifiers on', s => !!(s.f && s.f.three)],
  ['🔥', 'Hardcore', 'Finish 10 songs on Hard', s => Object.keys(s.s).filter(k => /-h$/.test(k)).length >= 10],
  ['💿', 'Whole album', 'Finish every song except DETENTION MONDAY', s => SONGS.every(x => x.doom || DIFFS.some(d => s.s[x.id + '-' + d[0]]))],
  ['🏃', 'Escaped', 'Leave detention. Good luck.', s => s.w.includes(4)]
];
window.makeSNM = function(host){
  const root = host.root;
  root.innerHTML = '<canvas id="snmC"></canvas><div id="snmUI"></div><button id="snmPause" class="hide" aria-label="Pause">❚❚</button><button id="snmAhh" class="hide" aria-pressed="false">ahhh</button>';
  const cv = root.querySelector('#snmC'), g = cv.getContext('2d'), ui = root.querySelector('#snmUI'), pauseBtn = root.querySelector('#snmPause'), ahh = root.querySelector('#snmAhh');
  const touch = matchMedia('(pointer:coarse)').matches;
  const opts = Object.assign({ pad:touch, keys:['KeyA','KeyS','KeyW','KeyD'], down:false, mid:false, ghost:true, flash:true, bot:false, speed:1, offset:0, vol:.8, diff:'n', who:'croak', skin:'classic', mods:{} }, host.load('snmOpts', {}));
  if (!opts.mods || typeof opts.mods !== 'object') opts.mods = {};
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
    if (kind === 'move') I.pluck(ac, v, t, 76, .07, .12); if (kind === 'ok') [72, 79, 84].forEach((m, i) => I.pluck(ac, v, t + i * .05, m, .16, .14)); if (kind === 'miss') { I.snare(ac, v, t, .16); I.bass(ac, v, t, 38 + Math.random() * 4, .14, .3); } if (kind === 'yum') [84, 88, 91].forEach((m, i) => I.pluck(ac, v, t + i * .04, m, .12, .16)); if (kind === 'ball') { I.kick(ac, v, t, .9); I.snare(ac, v, t, .2); } if (kind === 'count') I.pluck(ac, v, t, 69, .2, .25); if (kind === 'go') I.pluck(ac, v, t, 81, .4, .25); if (kind === 'die') [57, 53, 50, 45].forEach((m, i) => I.bass(ac, v, t + i * .22, m, .5, .5)); setTimeout(() => v.disconnect(), 2500); }

  /* ---- playing ---- */
  function play(id, diff, story){
    const song = songById(id), notes = chart(song, diff), beat = 60 / song.bpm, mods = {}; if (!story && !song.doom) for (const k in MODS) if (opts.mods[k]) mods[k] = 1;
    if (mods.mirror || mods.shuffle) { const L = [0,1,2,3]; if (mods.shuffle) for (let i = 3; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } if (mods.mirror) L.reverse(); for (const n of notes) n.lane = L[n.lane]; }
    ME = singer(); SKIN = SKINS[opts.skin] ? opts.skin : 'classic';
    P = { song, diff, story, beat, notes, mods, me:ME, fade:song.gim === 'fade' && diff !== 'e' || !!mods.hidden, bonus:1 + Object.keys(mods).reduce((a, k) => a + MODS[k][2], 0), lanes:[0,1,2,3].map(l => notes.filter(n => n.who === 1 && n.lane === l)), opp:notes.filter(n => n.who === 0), oi:0, pos:-beat * 5, hp:1, showHp:1, score:0, combo:0, best:0, cnt:[0,0,0,0], miss:0, earned:0, total:0, holds:[null,null,null,null], glow:[0,0,0,0,0,0,0,0], pops:[], sparks:[], lastBeat:-99, paused:false, over:false, bot:opts.bot, counted:-1, flash:0, laps:0 };
    P.speed = song.sp * (diff === 'e' ? .85 : diff === 'h' ? 1.2 : 1) * opts.speed * (mods.zoom ? 1.6 : 1);
    const sp = song.doom && !P.bot && save.d && save.d[diff]; if (sp && sp.l > 0) { P.laps = sp.l; P.score = sp.s || 0; P.miss = sp.m || 0; P.earned = sp.e || 0; P.total = sp.n || 0; P.used = sp.u; }
    P.from = P.laps * compose(song).end;
    setActors(song.opp, song.id === 'warmup', ME); cam.x = 0; down.fill(0);
    startMusic(song, beat * 5, !!song.doom); show('', ''); pauseBtn.classList.remove('hide'); ahh.classList.toggle('hide', !(song.doom && host.owner && host.owner())); setGod(false); document.activeElement && document.activeElement.blur && document.activeElement.blur();
  }
  // the owner's secret "ahhh" button (only on DETENTION MONDAY): you can't lose while it's on
  function setGod(v){ P.god = v; if (v) { P.used = 1; P.hp = 2; } ahh.setAttribute('aria-pressed', v); ahh.textContent = v ? 'AHHHH!!' : 'ahhh'; ahhPos(); }
  function ahhPos(){ ahh.style.bottom = Math.round((padH() + (tall ? 165 : 0)) / H * root.clientHeight) + 10 + 'px'; }   // sits just above the big buttons
  ahh.onclick = () => { ahh.blur(); if (!P || P.over || P.paused || !P.song.doom || !host.owner()) return; setGod(!P.god); if (P.god) { const v = ac.createGain(); v.gain.value = opts.vol * .7; v.connect(ac.destination); voice(ac, v, ac.currentTime + .01, 76, .9, 'croak', 2); setTimeout(() => v.disconnect(), 1500); } };
  const canSing = id => id in SINGERS && (!SINGERS[id] || save.w.includes(SINGERS[id]) || !!(host.owner && host.owner())), singer = () => canSing(opts.who) ? opts.who : 'croak';
  function setActors(opp, solo, me = 'croak'){ const sc = id => id === 'monday' ? 1.05 : id === 'detention' ? 1.12 : id === 'coach' ? 1.08 : 1.15; actors = { opp:mkActor(opp, -330, FLOOR + 10, sc(opp), false), me:mkActor(me, 330, FLOOR + 10, sc(me), !NOFLIP.includes(me)), gf:solo ? null : mkActor(me === 'lily' ? 'croak' : 'lily', 0, FLOOR - 146, .82, false) }; }
  const doomT = () => P.laps * compose(P.song).end + P.pos, doomX = () => P.song.doom ? Math.pow(DOOM_FAST, Math.max(0, Math.min(1, (doomT() - P.from) / DOOM_RAMP))) : 1;
  function newLap(raw){ P.laps++; P.pos = raw; P.oi = 0; P.lastBeat = -99; P.holds.fill(null); for (const n of P.notes) n.hit = n.done = n.until = 0; if (!P.bot) { (save.d = save.d || {})[P.diff] = { l:P.laps, s:Math.round(P.score), m:P.miss, e:+P.earned.toFixed(2), n:P.total, u:P.used ? 1 : 0 }; host.save('snm', save); P.pops.push({ t:0, txt:'SPOT SAVED', col:'#7cf25c', combo:0 }); } }   // the 50 hour song starts over
  const songNow = () => P.pos + (performance.now() - lastF) / 1000;
  function judge(n, late){
    if (n.gold) { n.hit = n.done = 1; P.flies = (P.flies || 0) + 1; P.score += 500; P.hp = Math.min(2, P.hp + .22); P.pops.push({ t:0, txt:'YUM! +500', col:'#ffd23f', combo:0 }); if (P.pops.length > 4) P.pops.shift(); P.glow[4 + n.lane] = .16; spark(n.lane); blip('yum'); actorSing(actors.me, n.lane, clock, .1); return; }
    if (n.ball) { blip('ball'); spark(n.lane); P.throw = { t:0 }; }
    const d = Math.abs(late), j = JUDGE.findIndex(x => d <= x[0]), J = JUDGE[j < 0 ? 3 : j];
    n.hit = 1; P.cnt[j < 0 ? 3 : j]++; P.total++; P.earned += J[5]; P.combo++; P.best = Math.max(P.best, P.combo); P.score += J[2] + Math.min(50, P.combo); P.hp = Math.min(2, Math.max(0, P.hp + J[3]));
    P.pops.push({ t:0, txt:J[1], col:J[4], combo:P.combo }); if (P.pops.length > 4) P.pops.shift(); P.glow[4 + n.lane] = .16; if (J === JUDGE[0]) spark(n.lane);
    if (mus) mus.bus.me.gain.setTargetAtTime(.55, ac.currentTime, .005); actorSing(actors.me, n.lane, clock, n.len);
    if (n.len) P.holds[n.lane] = n; else n.done = 1; checkDead();
  }
  function miss(lane, dmg = .075, ghost){ P.combo = 0; if (!ghost) { P.miss++; P.total++; } P.score = Math.max(0, P.score - 10); P.hp = P.mods.sudden && (!ghost || dmg > .1) ? 0 : Math.max(0, P.hp - dmg); if (mus) mus.bus.me.gain.setTargetAtTime(0, ac.currentTime, .005); actorSing(actors.me, lane, clock, .1, true); if (clock - (P.missT || -9) > (P.god ? .6 : .09)) { P.missT = clock; blip('miss'); } P.pops.push({ t:0, txt:ghost ? 'OOPS' : 'MISS', col:'#c9ced6', combo:0 }); if (P.pops.length > 4) P.pops.shift(); checkDead(); }
  function spark(l){ for (let i = 0; i < 7; i++) { const a = Math.random() * TAU; P.sparks.push({ l, x:0, y:0, vx:Math.cos(a) * 260, vy:Math.sin(a) * 260, t:0 }); } if (P.sparks.length > 80) P.sparks.splice(0, 20); }
  function press(l, bot){
    if (!P || P.paused || P.over || down[l]) return; down[l] = 1; if (P.bot && !bot) return;
    const t = songNow() - opts.offset / 1000; let best = null;
    for (const n of P.lanes[l]) { if (n.hit || n.done) continue; if (n.t > t + WINDOW) break; if (n.t < t - WINDOW) continue; if (n.bad) { if (Math.abs(n.t - t) < .09 && !best) best = n; continue; } if (n.gold) { if (Math.abs(n.t - t) < .13) best = n; continue; } if (!best || best.bad || Math.abs(n.t - t) < Math.abs(best.t - t)) best = n; break; }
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
        if (n.t < t - WINDOW) { n.done = 1; if (n.bad || n.gold) continue; if (n.ball) { P.flash = opts.flash ? 1 : .3; blip('ball'); } miss(l, n.ball ? .3 : .075); } }
      const n = P.holds[l]; if (n) { P.score += dt * 250; P.hp = Math.min(2, P.hp + dt * .07); P.glow[4 + l] = .1; actors.me.until = clock + .15; if (t >= n.t + n.len) { n.done = 1; P.holds[l] = null; if (P.bot) down[l] = 0; } }
    }
    if (!P.over && (P.song.doom ? doomT() >= DOOM_LEN : P.pos > mus.end - P.beat * 4)) finish();
  }
  function finish(){
    const p = P; P.over = true; if (p.song.doom) { stopMusic(); if (save.d && !p.bot) delete save.d[p.diff]; } pauseBtn.classList.add('hide'); const acc = p.total ? p.earned / p.total : 0, sc = Math.round(p.score * p.bonus), key = p.song.id + '-' + p.diff, rank = rankOf(acc, p.miss); let isBest = false, unlocked = '';
    if (!p.bot && !p.used) { if (sc > (save.s[key] || 0)) { isBest = true; save.s[key] = sc; save.r[key] = rank + (p.miss || !p.total ? '' : ' FC'); }
      const f = save.f = save.f || {}; if (p.mods.sudden) f.sudden = 1; if (Object.keys(p.mods).filter(k => MODS[k][2]).length > 2) f.three = 1; }
    if (p.story) { p.story.score += sc; p.story.miss += p.miss; p.story.i++; if (p.bot) p.story.bot = 1;
      if (p.story.i >= p.story.w.songs.length && !p.story.bot && !save.w.includes(p.story.w.n)) { save.w.push(p.story.w.n); unlocked = p.story.w.n === 4 ? 'You left detention. That’s not supposed to happen.' : ({ 0:'', 3:'There’s no school tomorrow! Two new weeks unlocked.', 4:'You left detention. That’s not supposed to happen.', 7:'The wifi is BACK! You saved everyone.' })[p.story.w.n] ?? 'New week unlocked!'; const who = Object.keys(SINGERS).find(k => SINGERS[k] === p.story.w.n); if (who) unlocked += ' You can now sing as ' + NAMES[who] + '!'; } }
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
    const beat = P ? P.beat : 60 / MENU.bpm, pos = P ? P.pos : rawPos(), ph = ((pos / beat) % 1 + 1) % 1, pulse = P && P.paused ? 0 : Math.pow(1 - ph, 3), ph2 = ((pos / (beat * 2)) % 1 + 1) % 1, bop2 = P && P.paused ? 0 : Math.pow(1 - ph2, 2) * .8, act = actors;   // characters bounce every other beat, softer (Concord)
    let tx = 0; if (P && !P.over) { const o = actors.opp.until > clock, m = actors.me.until > clock; tx = o === m ? 0 : m ? 90 : -90; } cam.x += (tx - cam.x) * Math.min(1, dt * 3); cam.bump *= Math.pow(.004, dt);
    const base = tall ? .74 : Math.max(1, W / 1500), z = base * (1 + cam.bump * .022); g.save(); g.translate(W / 2, tall ? (H - padH()) * .52 : H / 2 + 36 - padH() * .62); g.scale(z, z); g.translate(-cam.x, 0);
    STAGE[P ? P.song.stage : screen === 'talk' ? talk.stage : 'bedroom'](g, clock, pulse); speakers(g, pulse);
    if (act) { for (const a of [act.gf, act.opp, act.me]) if (a) { if (!(P && P.paused)) actorTick(a, dt, clock, bop2); actorDraw(g, a, clock); } }
    if (P && P.throw && act) { P.throw.t += dt; const k = P.throw.t / .32; if (k < 1) { g.save(); g.translate(act.me.x - 60 - k * 560, FLOOR - 170 - Math.sin(k * Math.PI) * 90); g.rotate(-k * 9); blob(g, 0, 0, 30, 30, '#e5263a', 5); blob(g, -9, -10, 8, 6, '#fff8', 0); g.restore(); } else { P.throw = null; act.opp.sq = .3; } }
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
      let x = laneX(n.who, n.lane), vis = 1; if (n.who && !n.hit) { const q = n.t - t; if (P.mods.dizzy && !held) x += Math.sin(clock * 4 + n.t * 5) * 34 * Math.max(0, Math.min(1, q / .45)); if (P.fade && fast < 4) vis = Math.max(P.diff === 'h' || P.mods.hidden ? .06 : .22, Math.min(1, (q - .3) / .25)); }
      g.globalAlpha = (n.done && !held ? .35 : 1) * vis;
      if (n.len) { const y0 = held ? sy : y, y1 = Math.max(-900, Math.min(H + 900, sy + dir * (n.t + n.len - t) * pps)); if (held ? n.t + n.len > t : true) { g.lineCap = 'round'; for (const [w, c] of [[sz * .36, '#14101f'], [sz * .24, NOTE_COL[n.lane]]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); } } }
      if (!n.hit) g.drawImage(sprite(n.bad ? 'bad' : n.gold ? 'gold' : n.ball ? 'ball' : 'note', n.lane), x - sz / 2, y - sz / 2, sz, sz); g.globalAlpha = 1; }
    for (const s of P.sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; g.globalAlpha = Math.max(0, 1 - s.t / .35); g.fillStyle = NOTE_COL[s.l]; g.beginPath(); g.arc(laneX(1, s.l) + s.x, sy + s.y, 8 * (1 - s.t / .4), 0, TAU); if (s.t < .35) g.fill(); } P.sparks = P.sparks.filter(s => s.t < .35); g.globalAlpha = 1;
    // health bar
    P.showHp += (P.hp - P.showHp) * Math.min(1, dt * 10); const bw = Math.min(620, W - 180), bx = (W - bw) / 2, by = dn ? 66 : H - 96, cut = bx + bw * (1 - P.showHp / 2);
    rr(g, bx - 4, by - 4, bw + 8, 26, 13, INK, 0); g.save(); g.beginPath(); if (g.roundRect) g.roundRect(bx, by, bw, 18, 9); else g.rect(bx, by, bw, 18); g.clip(); g.fillStyle = CH[P.song.opp].col; g.fillRect(bx, by, bw, 18); g.fillStyle = P.me === P.song.opp ? CH.croak.col : CH[P.me].col; g.fillRect(cut, by, bx + bw - cut, 18); g.restore();
    const ib = 1 + cam.bump * .12; headIcon(g, P.song.opp, cut - 42, by + 10, .42 * ib, P.showHp > 1.6); headIcon(g, P.me, cut + 42, by + 12, .42 * ib, P.showHp < .4, !NOFLIP.includes(P.me));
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
  function toMenu(){ P = null; stopMusic(); setActors('snooze', false, singer()); pauseBtn.classList.add('hide'); startMusic(MENU, .15, true); }
  function titleScreen(){ week = null; show('title', `<h1 class="logo"><span>SUNDAY</span><span>NIGHT</span><span>MISERY</span></h1><nav>${btn('story', 'Story mode', 'data-auto')}${btn('free', 'Freeplay')}${btn('who', 'Characters')}${btn('trophy', 'Trophies')}${btn('opts', 'Options')}${btn('how', 'How to play')}${btn('quit', 'Back to chat')}</nav>`, () => host.exit()); }
  const needOf = n => WEEKS[n].need || n - 1, weekOpen = n => n < 2 || save.w.includes(needOf(n));
  function whoScreen(){ const me = singer(); show('who', `<header><button class="bk" data-a="back">← Back</button><h2>Characters</h2></header><h3>Sing as</h3><div class="cards">${Object.keys(SINGERS).map(k => { const o = canSing(k); return `<button class="card" data-a="setwho" data-v="${k}" aria-pressed="${k === me}" ${o ? '' : 'disabled'} ${k === me ? 'data-auto' : ''}><canvas width="220" height="200" data-head="${k}"></canvas><b>${o ? NAMES[k] : '???'}</b>${o ? '' : `<small>Beat Week ${SINGERS[k]}</small>`}</button>`; }).join('')}</div><h3>Arrow style</h3><div class="cards sk">${Object.entries(SKINS).map(([k, n]) => `<button class="card" data-a="setskin" data-v="${k}" aria-pressed="${k === opts.skin}"><canvas width="400" height="104" data-skin="${k}"></canvas><b>${n}</b></button>`).join('')}</div>`, titleScreen);
    ui.querySelectorAll('[data-head]').forEach(c => { const x = c.getContext('2d'), k = c.dataset.head; x.translate(k === 'coach' ? 88 : 110, 116); x.scale(.78, .78); if (!canSing(k)) x.filter = 'brightness(0) opacity(.5)'; CH[k].head(x, { lx:0, ly:0, ax:0, ay:0, open:0, now:0 }); });
    ui.querySelectorAll('[data-skin]').forEach(c => { const x = c.getContext('2d'); SKIN = c.dataset.skin; for (let l = 0; l < 4; l++) x.drawImage(sprite('note', l), l * 100, 2, 100, 100); }); SKIN = opts.skin; }
  function trophyScreen(){ const got = TROPHY.filter(t => t[3](save)).length; show('trophy', `<header><button class="bk" data-a="back">← Back</button><h2>Trophies</h2><b>${got} of ${TROPHY.length}</b></header><div class="tro">${TROPHY.map(t => { const o = t[3](save); return `<div class="${o ? 'got' : ''}"><i>${o ? t[0] : '🔒'}</i><span><b>${t[1]}</b><small>${t[2]}</small></span></div>`; }).join('')}</div>`, titleScreen); }
  function storyScreen(){ show('story', `<header><button class="bk" data-a="back">← Back</button><h2>Story mode</h2></header>${diffRow()}<div class="weeks">${WEEKS.map(w => { const o = weekOpen(w.n); return `<button class="wk w${w.n}" data-a="week" data-v="${w.n}" ${o ? '' : 'disabled'} ${w.n === 1 ? 'data-auto' : ''}><small>${w.n ? 'Week ' + w.n : 'Start here'}${save.w.includes(w.n) ? ' ✓ beaten' : ''}</small><b>${o ? w.name : '???'}</b><span>${o ? w.tag : 'Beat week ' + needOf(w.n) + ' to unlock'}</span><em>${o ? w.songs.map(s => songById(s).name).join(' · ') : ''}</em></button>`; }).join('')}</div>`, titleScreen); }
  let pick = 'snooze';
  function freeScreen(){ const key = pick + '-' + opts.diff, s = songById(pick), rows = host.board(key).slice(0, 6);
    show('free', `<header><button class="bk" data-a="back">← Back</button><h2>Freeplay</h2></header><div class="fp"><div class="list">${SONGS.map(x => `<button data-a="pick" data-v="${x.id}" aria-pressed="${x.id === pick}" ${x.id === pick ? 'data-auto' : ''}><b>${h(x.name)}</b><small>${x.doom ? '50 hours' : NAMES[x.opp]} · ${(x.bpm * (x.doom ? DOOM_FAST : 1)).toLocaleString()} BPM</small></button>`).join('')}</div><div class="info"><h3>${h(s.name)}</h3>${diffRow()}<p class="bestline">Your best <b>${(save.s[key] || 0).toLocaleString()}</b> ${save.r[key] ? `<i>${h(save.r[key])}</i>` : ''}</p><button class="mi go" data-a="playfree">Play</button>${s.doom ? '' : `<h4>Modifiers</h4><div class="mods">${Object.entries(MODS).map(([k, m]) => `<button data-a="mod" data-v="${k}" aria-pressed="${!!opts.mods[k]}"><b>${m[0]}${m[2] ? ' +' + Math.round(m[2] * 100) + '%' : ''}</b><small>${m[1]}</small></button>`).join('')}</div>`}<h4>Server high scores</h4><ol>${rows.length ? rows.map(r => `<li class="${r.you ? 'you' : ''}"><span>${h(r.name)}</span><b>${r.score.toLocaleString()}</b></li>`).join('') : '<li class="none">Nobody has a score yet. Be first!</li>'}</ol></div></div>`, titleScreen); }
  function optScreen(from){ const P0 = from || titleScreen, tog = (k, l, d) => `<button class="tg" data-a="tog" data-v="${k}" aria-pressed="${!!opts[k]}"><span><b>${l}</b><small>${d}</small></span><i></i></button>`, sl = (k, l, min, max, step, f) => `<label class="sl"><span><b>${l}</b><output>${f(opts[k])}</output></span><input type="range" data-o="${k}" min="${min}" max="${max}" step="${step}" value="${opts[k]}"></label>`;
    show('opts', `<header><button class="bk" data-a="back">← Back</button><h2>Options</h2></header><div class="keys"><p>Your keys. Pick one, then press a new key. Arrow keys always work too.</p><div>${opts.keys.map((k, i) => `<button class="kb" data-a="bind" data-v="${i}" style="--c:${NOTE_COL[i]}"><small>${['Left','Down','Up','Right'][i]}</small><b>${h(keyName(k))}</b></button>`).join('')}</div><div>${btn('preset', 'Use WASD', 'data-v="KeyA,KeyS,KeyW,KeyD"')}${btn('preset', 'Use DFJK', 'data-v="KeyD,KeyF,KeyJ,KeyK"')}</div></div>${sl('vol', 'Volume', 0, 1, .05, v => Math.round(v * 100) + '%')}${sl('speed', 'Arrow speed', .6, 2, .1, v => (+v).toFixed(1) + 'x')}${sl('offset', 'Timing offset (raise it if you always hit late)', -200, 200, 5, v => v + ' ms')}${tog('pad', 'Big arrow buttons', 'Four big buttons at the bottom to tap or click')}${tog('down', 'Downscroll', 'Arrows fall down instead of going up')}${tog('mid', 'Middle scroll', 'Put your arrows in the middle')}${tog('ghost', 'Ghost tapping', 'Pressing when there’s no arrow doesn’t hurt you')}${tog('flash', 'Flashing effects', 'Turn off if flashes bother you')}${tog('bot', 'Bot play', 'The game plays itself. Scores don’t save.')}`, P0); optScreen.from = from; }
  function howScreen(){ show('how', `<header><button class="bk" data-a="back">← Back</button><h2>How to play</h2></header><ul><li>Hit an arrow <b>right when it lands</b> on the matching shape at the edge.</li><li>Use <b>${opts.keys.map(k => h(keyName(k))).join(' ')}</b> or the <b>arrow keys</b>. On a phone or tablet, tap the <b>big arrow buttons</b> at the bottom. (On a computer you can turn them on in Options and click them.)</li><li>Arrows with a <b>tail</b>: hold until the tail ends.</li><li>The bar at the edge is your health. If it’s all the other singer’s color, you lose.</li><li><b>Red X’s</b> in Week 3 are traps. Don’t press them!</li><li><b>Golden flies</b> in Week 5 are snacks. They heal you, and missing one is fine.</li><li><b>Dodgeballs</b> in Week 6 hurt a lot if you miss them.</li><li>Arrows in Week 7 <b>vanish</b> before they land. Remember where they were!</li><li>Press <b>Enter</b> or <b>Esc</b> to pause.</li></ul>${btn('week0', 'Play the practice song', 'data-auto')}`, titleScreen); }
  function talk(id, then){ const lines = TALK[id] || []; let i = 0; const s = songById(id); P = null; stopMusic(); setActors(s.opp, id === 'warmup'); talk.stage = s.stage; startMusic(MENU, .1, true);
    const next = () => { if (i >= lines.length) return then(); const [w, t] = lines[i++]; actorSing(w === 'croak' ? actors.me : w === s.opp ? actors.opp : actors.gf || actors.opp, 3, clock, .7); show('talk', `<div class="say"><b style="background:${CH[w].col}">${NAMES[w]}</b><p>${t}</p><div>${btn('next', i >= lines.length ? 'Sing!' : 'Next', 'data-auto')}${btn('skip', 'Skip')}</div></div>`, storyScreen); }; talk.next = next; talk.then = then; next(); }
  function storyGo(){ const st = week, id = st.w.songs[st.i]; talk(id, () => play(id, st.diff, st)); }
  function pauseScreen(){ show('pause', `<h2>Paused</h2><p>${h(P.song.name)} · ${DIFFS.find(d => d[0] === P.diff)[1]}</p><nav>${btn('resume', 'Resume', 'data-auto')}${btn('retry', 'Restart song')}${btn('leave', 'Quit to menu')}</nav>`, () => pause(false)); }
  function deadScreen(){ const s = P.song; show('dead', `<h2>${s.doom ? 'STILL IN DETENTION' : s.opp === 'monday' ? 'NO SCHOOL MONDAY WON' : 'YOU CROAKED'}</h2><p>${s.doom ? 'You lasted ' + hms(Math.max(0, doomT() - P.from)) + ' this time. ' + (P.laps ? 'Your spot is saved: ' : '') + hms(DOOM_LEN - P.laps * compose(s).end) + ' to go.' : s.opp === 'monday' ? 'See you at 7 AM.' : 'Shake it off. You were ' + Math.round(Math.max(0, P.pos) / compose(s).end * 100) + '% through ' + h(s.name) + '.'}</p><nav>${btn('retry', 'Try again', 'data-auto')}${btn('leave', 'Quit to menu')}</nav>`, leave); }
  function leave(){ const st = P && P.story; ac && ac.resume(); toMenu(); st ? storyScreen() : freeScreen(); }
  let lastShare = '';
  function resultScreen(p, r){ const more = p.story && p.story.i < p.story.w.songs.length, d = DIFFS.find(x => x[0] === p.diff)[1]; lastShare = `🎤 I got ${r.sc.toLocaleString()} (rank ${r.rank}${p.miss || !p.total ? '' : ', full combo'}) on ${p.song.name} [${d}] in Sunday Night Misery${Object.keys(p.mods).length ? ' with ' + Object.keys(p.mods).map(k => MODS[k][0]).join(' + ') : ''}${p.me !== 'croak' ? ' as ' + NAMES[p.me] : ''}${p.used ? ' (with the secret ahhh button)' : ''}!`;
    show('res', `<div class="rank r${r.rank[0]}">${r.rank}</div><h2>${p.story && !more ? h(p.story.w.name) + ' beaten!' : h(p.song.name)}</h2><p>${d}${p.miss || !p.total ? '' : ' · FULL COMBO'}${r.isBest ? ' · New best!' : ''}${p.bot ? ' · Bot play, not saved' : p.used ? ' · AHHH mode, score not saved' : ''}</p><p class="big">${r.sc.toLocaleString()}</p>${p.story && !more ? `<p>Week total <b>${p.story.score.toLocaleString()}</b></p>` : ''}${r.unlocked ? `<p class="unl">${r.unlocked}</p>` : ''}<dl>${JUDGE.map((j, i) => `<div style="--c:${j[4]}"><dt>${j[1]}</dt><dd>${p.cnt[i]}</dd></div>`).join('')}<div style="--c:#c9ced6"><dt>MISS</dt><dd>${p.miss}</dd></div></dl><p>Accuracy ${(r.acc * 100).toFixed(1)}% · Best combo ${p.best}${p.flies ? ' · Flies eaten ' + p.flies : ''}${p.bonus > 1 ? ' · Modifier bonus +' + Math.round(p.bonus * 100 - 100) + '%' : ''}</p><nav>${more ? btn('nextsong', 'Next song', 'data-auto') : btn('leave', 'Continue', 'data-auto')}${btn('retry', 'Play again')}${host.share && !p.bot ? btn('share', 'Share in chat') : ''}</nav>`, leave); }

  ui.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a, v = b.dataset.v; audio(); blip(a === 'diff' || a === 'mod' || a === 'setskin' || a === 'pick' || a === 'tog' ? 'move' : 'ok');
    if (a === 'story') storyScreen(); if (a === 'free') freeScreen(); if (a === 'opts') optScreen(); if (a === 'how') howScreen(); if (a === 'who') whoScreen(); if (a === 'trophy') trophyScreen(); if (a === 'quit') host.exit();
    if (a === 'setwho' || a === 'setskin') { opts[a === 'setwho' ? 'who' : 'skin'] = v; saveOpts(); ui.querySelectorAll(`[data-a=${a}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); if (a === 'setskin') SKIN = v; else { ME = singer(); const w = ac.createGain(); w.gain.value = opts.vol * .7; w.connect(ac.destination); [0, 2, 1].forEach((l, i) => voice(ac, w, ac.currentTime + .02 + i * .17, 64 + [0, 4, 7][i], .16, ME, l)); setTimeout(() => w.disconnect(), 1500); setActors('snooze', false, ME); } }
    if (a === 'mod') { opts.mods[v] = !opts.mods[v]; b.setAttribute('aria-pressed', opts.mods[v]); saveOpts(); } if (a === 'back' && back) back();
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
    _t:{ SONGS, WEEKS, chart, compose, score, buses, state:() => P && { pos:P.pos, hp:P.hp, score:P.score, miss:P.miss, combo:P.combo, cnt:P.cnt, god:P.god, laps:P.laps, doomT:doomT(), fast:doomX(), over:P.over, paused:P.paused, end:mus && mus.end, raw:rawPos() }, press, release, notes:() => P && P.notes, opts, MODS, SINGERS, STAGE, P:() => P, play, skip:s => { mus.t0 -= s; }, laps:n => { P.laps = n; }, screen:() => screen }
  };
};
window.SNM_SONGS = SONGS.map(s => ({ id:s.id, name:s.name }));
})();
