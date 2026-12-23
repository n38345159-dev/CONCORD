/* Lucky Rolls: an RNG game for Concord. Roll for auras, from Common to 1 in a million.
   Everything is saved on this device; your best aura, roll count and the aura you wear go on your profile.
   host = { root, load, save, exit, pub, owner, tokens, spend, share, board, name } */
(function(){
  const AURAS = [
    ['common', 'Common', 1, '#9aa3b2', '⚪'],
    ['uncommon', 'Uncommon', 4, '#58c46a', '🟢'],
    ['good', 'Good', 8, '#3fa7ff', '🔵'],
    ['rare', 'Rare', 16, '#8a5cff', '🟣'],
    ['shiny', 'Shiny', 50, '#ffe14d', '✨'],
    ['bubbly', 'Bubbly', 100, '#ff8fd0', '🫧'],
    ['stormy', 'Stormy', 250, '#6f8cff', '⛈️'],
    ['blaze', 'Blaze', 500, '#ff6a1a', '🔥'],
    ['legend', 'Legendary', 1000, '#ffb400', '👑'],
    ['frostbite', 'Frostbite', 2500, '#8fe8ff', '❄️'],
    ['mythic', 'Mythic', 5000, '#ff3df2', '🦄'],
    ['eclipse', 'Eclipse', 10000, '#ff4d4d', '🌘'],
    ['celestial', 'Celestial', 25000, '#b7a6ff', '🌌'],
    ['glitch', 'Gl1tch', 77777, '#00ffb3', '👾'],
    ['cosmic', 'Cosmic', 100000, '#6be0ff', '🪐'],
    ['infinity', 'Infinity', 1000000, '#ffffff', '♾️']
  ];
  const BY = Object.fromEntries(AURAS.map(a => [a[0], a]));
  const fmt = n => n.toLocaleString('en-US');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const POTION = { cost:10, mins:5 };

  window.makeRNG = function(host){
    const root = host.root;
    let S = Object.assign({ n:0, inv:{}, eq:'', best:'', luckUntil:0, auto:false }, host.load('rng', {}) || {});
    let busy = false, autoT = 0, ownLuck = false, tab = 'roll', on = false;
    const save = () => { host.save('rng', S); host.pub({ b:S.best, n:S.n, e:S.eq }); };
    const rank = id => AURAS.findIndex(a => a[0] === id);
    const luck = () => (S.luckUntil > Date.now() ? 2 : 1) * (ownLuck && host.owner() ? 100 : 1) * ((S.n + 1) % 10 === 0 ? 2 : 1);
    function pick(L){ for (let i = AURAS.length - 1; i > 0; i--) if (Math.random() < L / AURAS[i][2]) return AURAS[i]; return AURAS[0]; }

    root.innerHTML = `<div class="r-top"><button class="r-b" data-r="exit">← Concord</button><b class="r-title">🎲 Lucky Rolls</b><span class="r-luck"></span><i></i>
      <button class="r-b r-tab on" data-r="tab" data-v="roll">Roll</button><button class="r-b r-tab" data-r="tab" data-v="inv">Collection</button><button class="r-b r-tab" data-r="tab" data-v="top">Top rollers</button></div>
      <div class="r-body"></div><div class="r-flash"></div>`;
    const body = root.querySelector('.r-body'), flash = root.querySelector('.r-flash');

    // little sounds, made on the spot
    let ac = null; function beep(f, d, type = 'sine', v = .08){ try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v; g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) {} }

    function auraCard(a, big){ return `<div class="r-aura ${big ? 'big' : ''}" style="--c:${a[3]}"><span class="r-emo">${a[4]}</span><b>${esc(a[1])}</b><small>1 in ${fmt(a[2])}</small></div>`; }
    function render(){
      root.querySelectorAll('.r-tab').forEach(b => b.classList.toggle('on', b.dataset.v === tab));
      const L = luck(), pot = S.luckUntil > Date.now() ? Math.ceil((S.luckUntil - Date.now()) / 60000) : 0;
      root.querySelector('.r-luck').innerHTML = `🍀 Luck x${L}${(S.n + 1) % 10 === 0 ? ' <em>(10th roll bonus!)</em>' : ''}`;
      if (tab === 'roll') {
        const eq = BY[S.eq], best = BY[S.best];
        body.innerHTML = `<div class="r-stage"><div class="r-slot">${best ? auraCard(BY[S.last || S.best], true) : '<div class="r-aura big" style="--c:#555"><span class="r-emo">🎲</span><b>Press Roll!</b><small>What will you get?</small></div>'}</div>
          <button class="r-roll" data-r="roll" ${busy ? 'disabled' : ''}>${busy ? 'Rolling…' : 'ROLL'}</button>
          <div class="r-row"><label class="r-chk"><input type="checkbox" data-r="auto" ${S.auto ? 'checked' : ''}> Auto roll</label>
          <button class="r-b gold" data-r="potion" ${pot ? 'disabled' : ''}>${pot ? '🍀 Luck potion on: ' + pot + ' min left' : '🍀 Luck potion x2 · 5 min · 🪙 ' + POTION.cost}</button>
          ${host.owner() ? `<button class="r-b ${ownLuck ? 'gold' : ''}" data-r="own">👑 Owner luck x100 ${ownLuck ? 'ON' : 'off'}</button>` : ''}</div>
          <div class="r-stats">Rolls: <b>${fmt(S.n)}</b> · Best: <b>${best ? best[4] + ' ' + esc(best[1]) : 'none yet'}</b> · Wearing: <b>${eq ? eq[4] + ' ' + esc(eq[1]) : 'nothing'}</b> · Every 10th roll is lucky x2 · You have 🪙 ${host.tokens()}</div></div>`;
      } else if (tab === 'inv') {
        body.innerHTML = `<p class="r-hint">Tap an aura you own to wear it. It shows on your profile.</p><div class="r-grid">${AURAS.map(a => { const n = S.inv[a[0]] || 0;
          return n ? `<button class="r-cell ${S.eq === a[0] ? 'on' : ''}" data-r="eq" data-v="${a[0]}" style="--c:${a[3]}"><span class="r-emo">${a[4]}</span><b>${esc(a[1])}</b><small>1 in ${fmt(a[2])}</small><em>x${fmt(n)}${S.eq === a[0] ? ' · wearing' : ''}</em></button>`
            : `<div class="r-cell locked"><span class="r-emo">❔</span><b>???</b><small>1 in ${fmt(a[2])}</small></div>`; }).join('')}</div>
          ${S.eq ? '<button class="r-b" data-r="eq" data-v="">Take off my aura</button>' : ''}`;
      } else {
        const list = host.board().filter(x => BY[x.b]).sort((a, b) => rank(b.b) - rank(a.b) || b.n - a.n).slice(0, 15);
        body.innerHTML = `<p class="r-hint">Who rolled the rarest aura?</p><div class="r-top10">${list.map((x, i) => { const a = BY[x.b]; return `<div class="r-tr" style="--c:${a[3]}"><span>${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'}</span><b>${esc(x.name)}</b><em>${a[4]} ${esc(a[1])}</em><small>1 in ${fmt(a[2])} · ${fmt(x.n)} rolls</small></div>`; }).join('') || '<p class="r-hint">Nobody has rolled yet. Be the first!</p>'}</div>`;
      }
    }

    function roll(){
      if (busy || !on) return; busy = true; render();
      const got = pick(luck()), slot = body.querySelector('.r-slot'); let k = 0;
      const spins = got[2] >= 1000 ? 26 : got[2] >= 100 ? 18 : 11;
      const tick = () => { if (!on) { busy = false; return; } if (k < spins) { const fake = AURAS[Math.min(AURAS.length - 1, Math.floor(Math.pow(Math.random(), 2.2) * AURAS.length))]; if (slot) slot.innerHTML = auraCard(fake, true); beep(300 + k * 18, .05, 'square', .03); k++; setTimeout(tick, 40 + k * k * .55); return; } land(got); };
      tick();
    }
    function land(a){
      S.n++; S.inv[a[0]] = (S.inv[a[0]] || 0) + 1; S.last = a[0]; if (!S.best || rank(a[0]) > rank(S.best)) S.best = a[0]; save();
      busy = false; render();
      const big = a[2] >= 1000, mid = a[2] >= 100;
      if (mid) { flash.style.setProperty('--c', a[3]); flash.className = 'r-flash on' + (big ? ' huge' : ''); flash.innerHTML = `<div><span>${a[4]}</span><b>${esc(a[1])}</b><small>1 in ${fmt(a[2])}</small></div>`; setTimeout(() => { flash.className = 'r-flash'; }, big ? 3200 : 1600);
        [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, .35, 'triangle', .07), i * 110)); }
      else beep(a[2] >= 16 ? 880 : 520, .15, 'triangle', .05);
      if (big) { root.classList.add('shake'); setTimeout(() => root.classList.remove('shake'), 700); try { host.share('🎲 ' + host.name() + ' rolled ' + a[4] + ' **' + a[1] + '** (1 in ' + fmt(a[2]) + ') in Lucky Rolls!'); } catch (e) {} }
      if (S.auto && on) autoT = setTimeout(roll, big ? 3400 : mid ? 1700 : 650);
    }

    root.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; const r = b.dataset.r;
      if (r === 'exit') return host.exit();
      if (r === 'tab') { tab = b.dataset.v; render(); return; }
      if (r === 'roll') return roll();
      if (r === 'own') { ownLuck = !ownLuck; render(); return; }
      if (r === 'potion') { if (S.luckUntil > Date.now()) return; if (!host.spend(POTION.cost)) { alert('You need 🪙 ' + POTION.cost + ' tokens. Play games to earn them!'); return; } S.luckUntil = Date.now() + POTION.mins * 60000; save(); render(); return; }
      if (r === 'eq') { const v = b.dataset.v; if (v && !S.inv[v]) return; S.eq = v; save(); render(); return; } });
    root.addEventListener('change', e => { if (e.target.dataset.r === 'auto') { S.auto = e.target.checked; save(); if (S.auto && !busy) roll(); else clearTimeout(autoT); } });
    addEventListener('keydown', e => { if (!on || e.repeat) return; if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); roll(); } if (e.code === 'Escape') host.exit(); });
    setInterval(() => { if (on && tab === 'roll' && !busy) { const l = root.querySelector('.r-luck'); if (l) render(); } }, 15000);

    return { open(){ on = true; tab = 'roll'; render(); if (S.auto) autoT = setTimeout(roll, 800); }, close(){ on = false; clearTimeout(autoT); busy = false; }, auras:AURAS, get state(){ return S; } };
  };
  window.RNG_AURAS = AURAS;
})();
