'use strict';
(() => {
  const { W, H, TAU } = Art;
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');

  const WALK = {
    yard: { x0: 40, x1: 920, y0: 305, y1: 500 },
    home: { x0: 70, x1: 900, y0: 345, y1: 500 },
    sky:  { x0: 60, x1: 900, y0: 320, y1: 480 },
  };
  const DOORS = {
    yard: { x: 880, y: 332, r: 58, label: '🏠 Войти в дом' },
    home: { x: 82, y: 362, r: 58, label: '🌳 Во двор' },
  };
  const SPEED = 235;
  const EMOJI = { heart: '❤️', happy: '😺', fish: '🐟', sleep: '💤', star: '✨' };
  const EMOJI_FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';

  const S = {
    joined: false, me: -1, scene: 'yard', players: {}, yarns: new Map(),
    coins: 0, collected: 0, hugs: 0, decor: {}, shop: {}, code: '', skyMode: false
  };

  const store = {
    get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
  };

  const bg = { yard: null, home: null };
  const photo = new Image(); photo.src = 'cats.jpg';
  const CLOUDS = [{ x: 80, y: 70, s: 1.1, v: 5 }, { x: 420, y: 120, s: 0.8, v: 3 }, { x: 700, y: 55, s: 1.3, v: 4 }, { x: 250, y: 190, s: 0.6, v: 2.4 }];

  let socket = null;
  let joinPayload = null;
  const pending = new Set();
  const particles = [];
  let doorT = 0, doorCool = 0;
  let lastSend = 0, lastSentX = -1, lastSentY = -1, lastSentF = 0;
  let hugDim = null;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rand = (a, b) => a + Math.random() * (b - a);
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const me = () => S.players[S.me];
  const partner = () => Object.values(S.players).find((p) => p.id !== S.me);

  const FORCED_TIME = new URLSearchParams(location.search).get('time');
  function getTod() {
    const f = FORCED_TIME;
    const d = new Date();
    const h = f !== null && f !== '' ? parseFloat(f) : d.getHours() + d.getMinutes() / 60;
    const night = h >= 12 ? smooth(19, 21, h) : 1 - smooth(5, 7, h);
    const dusk = (h >= 12 ? smooth(17, 19, h) : 1 - smooth(6, 8, h)) * (1 - night);
    return { night, dusk };
  }

  let dpr = 1, vs = 1, vx = 0, vy = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    vs = Math.min(w / W, h / H); vx = (w - W * vs) / 2; vy = (h - H * vs) / 2;
  }
  window.addEventListener('resize', resize); resize();

  function mkPlayer(p, snap) {
    const prev = S.players[p.id];
    const o = prev || { id: p.id, slot: p.slot, x: p.x, y: p.y, tx: p.x, ty: p.y, walk: 0, phase: Math.random() * 6, blink: 0, blinkT: 1.5, blinkHold: 0, happy: 0, meow: 0, sleepT: 0, bubble: null, seed: Math.random() * 6, heartT: 1, dustT: 0, facing: 1 };
    o.name = p.name; o.scene = p.scene; o.sitting = !!p.sitting; o.connected = p.connected; o.facing = p.facing || 1;
    if (!prev || snap) { o.x = o.tx = p.x; o.y = o.ty = p.y; }
    else if (p.id !== S.me) { o.tx = p.x; o.ty = p.y; }
    S.players[p.id] = o;
    return o;
  }

  function applyState(res) {
    const st = res.state;
    S.me = res.you; S.players = {};
    st.players.forEach((p) => mkPlayer(p, true));
    S.yarns = new Map(); st.yarns.forEach((y) => S.yarns.set(y.id, { ...y, born: performance.now() }));
    S.coins = st.coins; S.collected = st.collected; S.hugs = st.hugs;
    S.decor = st.decor || {}; S.shop = st.shop || {}; S.code = st.code; S.scene = me().scene;
    S.joined = true; pending.clear(); particles.length = 0;
    $('menu').hidden = true; $('hud').hidden = false;
    setCoins(S.coins, false); updatePartnerChip(); updateSceneUI(); renderShop();
    try { history.replaceState(null, '', '?room=' + encodeURIComponent(S.code)); } catch (_) {}
    Quests.load(S.code);
    updateTopButtons();
  }

  function connect() {
    socket = io({ transports: ['websocket', 'polling'] });
    socket.on('connect', () => { if (joinPayload) doJoin(); });
    socket.on('playerUpdate', (p) => { const had = S.players[p.id]; mkPlayer(p, !had); updatePartnerChip(); });
    socket.on('move', (d) => { const p = S.players[d.id]; if (p && d.id !== S.me) { p.tx = d.x; p.ty = d.y; p.facing = d.f; } });
    socket.on('sceneChanged', (d) => {
      const p = S.players[d.id]; if (!p) return;
      p.scene = d.scene; p.x = p.tx = d.x; p.y = p.ty = d.y; p.sitting = false;
      if (d.id === S.me) {
        const f = $('fade'); f.style.transition = 'none'; f.classList.add('on'); void f.offsetWidth; f.style.transition = ''; f.classList.remove('on');
        S.scene = d.scene; particles.length = 0; pending.clear(); updateSceneUI();
      }
      updatePartnerChip();
    });
    socket.on('yarnSpawn', (y) => { S.yarns.set(y.id, { ...y, born: performance.now() }); });
    socket.on('collected', (d) => {
      pending.delete(d.id); S.yarns.delete(d.id); setCoins(d.coins, true);
      if (S.scene === 'yard') { burst(d.x, d.y - 18, 'star', 7); floatText(d.x, d.y - 40, '+' + d.value, '#ffe27a'); Sound.pop(); }
      Quests.track('yarn');
    });
    socket.on('bought', (d) => {
      S.decor = d.decor; setCoins(d.coins, false);
      const item = S.shop[d.id];
      toast(`${item ? item.icon + ' ' + item.name : 'Покупка'} — куплено!`);
      Sound.buy(); renderShop(); updateTopButtons();
      Quests.track('buy');
    });
    socket.on('coinsUpdate', (d) => { setCoins(d.coins, true); });
    socket.on('emote', (d) => { const p = S.players[d.id]; if (p) p.bubble = { kind: d.kind, t: 0 }; });
    socket.on('sit', (d) => { const p = S.players[d.id]; if (p) p.sitting = d.value; });
    socket.on('hug', (d) => {
      const a = S.players[d.a], b = S.players[d.b];
      if (a) a.happy = 2.2; if (b) b.happy = 2.2;
      if (a && a.scene === S.scene) { burst(d.x, d.y - 70, 'heart', 16); Sound.hug(); if (d.bonus) floatText(d.x, d.y - 110, '+' + d.bonus, '#ff8fb1', 28); }
      if (d.bonus) setCoins(d.coins, true);
      toast('🤗 Обнимашки!'); Quests.track('hug');
    });
  }

  function doJoin() { socket.emit('join', joinPayload, (res) => { $('btnPlay').disabled = false; if (res && res.ok) applyState(res); else { $('hud').hidden = true; $('menu').hidden = false; } }); }
  function send(ev, data) { if (socket && socket.connected && S.joined) socket.emit(ev, data); }

  /* Меню */
  let pref = -1;
  $('inName').value = store.get('mm_name', '');
  $('inCode').value = (new URLSearchParams(location.search).get('room') || store.get('mm_code', '')).toUpperCase();
  const pickBtns = [...document.querySelectorAll('#pick button')];
  const syncPick = () => pickBtns.forEach((b) => b.classList.toggle('on', +b.dataset.slot === pref));
  syncPick();
  pickBtns.forEach((b) => b.addEventListener('click', () => { pref = +b.dataset.slot; syncPick(); }));

  function play() {
    Sound.init();
    const code = $('inCode').value.trim().toUpperCase().replace(/[^A-ZА-ЯЁ0-9]/g, '');
    if (code.length < 3) return;
    store.set('mm_name', $('inName').value.trim()); store.set('mm_code', code);
    let token = store.get('mm_token', '');
    if (!token) { token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); store.set('mm_token', token); }
    joinPayload = { code, name: $('inName').value.trim(), token, pref };
    $('btnPlay').disabled = true; if (!socket) connect(); else if (socket.connected) doJoin();
  }
  $('btnPlay').addEventListener('click', play);

  /* HUD */
  function toast(msg, ms) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), ms || 2600); }
  function setCoins(n, bump) { S.coins = n; $('coinsN').textContent = n; if (bump) { $('coinsN').classList.remove('bump'); void $('coinsN').offsetWidth; $('coinsN').classList.add('bump'); } renderShop(); }
  function updatePartnerChip() { const p = partner(); const dot = $('dot'), txt = $('partnerTxt'); if (!p) { dot.className = ''; txt.textContent = `Ждём… код ${S.code}`; return; } dot.className = p.connected ? 'on' : ''; txt.textContent = `${p.name} · ${p.scene}`; }
  
  function updateTopButtons() {
    $('btnShop').hidden = S.scene !== 'home';
    if (S.decor.console) $('btnConsole').hidden = false;
    if (S.decor.balloon) $('btnSky').hidden = false;
  }

  function renderShop() {
    const list = $('shopList'); if ($('shop').hidden) return;
    list.innerHTML = '';
    Object.entries(S.shop).forEach(([id, it]) => {
      const owned = !!S.decor[id];
      const row = document.createElement('div'); row.className = 'item' + (owned ? ' owned' : '');
      const btn = document.createElement('button'); btn.textContent = owned ? 'Есть ✓' : `🧶 ${it.price}`;
      btn.disabled = owned || S.coins < it.price;
      btn.addEventListener('click', () => { Sound.init(); send('buy', { id }); });
      row.innerHTML = `<span class="ic">${it.icon}</span><span class="nm">${it.name}</span>`; row.appendChild(btn); list.appendChild(row);
    });
  }

  /* Действия */
  function setSit(v) { const m = me(); if (m) { m.sitting = v; send('sit', { value: v }); } }
  function doMeow() { Sound.init(); send('emote', { kind: 'meow' }); Quests.track('meow'); }
  function doEmote(kind) { Sound.init(); send('emote', { kind }); $('emotes').hidden = true; }

  function needPartner(maxDist) {
    const p = partner(), m = me();
    if (!p || !p.connected) { toast('Партнёра нет 😿'); return null; }
    if (p.scene !== S.scene) { toast('Партнёр в другой комнате'); return null; }
    if (dist(p, m) > (maxDist || 160)) { toast('Подойди ближе 💞'); return null; }
    return p;
  }

  function doHug() { const p = needPartner(160); if (p) send('hug'); }
  function doKiss() {
    const p = needPartner(120); if (!p) return;
    const m = me(), cx = (p.x + m.x) / 2, cy = (p.y + m.y) / 2;
    send('emote', { kind: 'heart' }); burst(cx, cy - 70, 'heart', 22); floatText(cx, cy - 110, '💋', '#ff5f8f', 34); Sound.hug();
    Quests.track('kiss'); toast('💋 Поцелуй!', 1400);
  }
  function doDance() {
    const p = needPartner(200); if (!p) return;
    const m = me();
    for (let i = 0; i < 8; i++) setTimeout(() => { if (m.scene === S.scene) burst(m.x + rand(-25, 25), m.y - 60 - rand(0, 40), 'star', 3); }, i * 130);
    Sound.win(); Quests.track('dance'); toast('💃 Танцуем!', 1800);
  }

  function toggleSky() {
    Sound.init(); if (!S.decor.balloon) return;
    send('flySky'); Quests.track('sky');
  }

  const FURN_ZONES = {
    sofa:      { x0:590, x1:800, y0:380, y1:455, msg:'🛋️ Уютно!', bonus:1 },
    bed:       { x0:180, x1:320, y0:435, y1:500, msg:'🛏️ Поспал +1', bonus:1 },
    aquarium:  { x0:380, x1:480, y0:340, y1:400, msg:'🐟 Рыбки +1', bonus:1 },
  };
  function clickFurniture(cx, cy) {
    if (S.scene !== 'home') return;
    for (const [id, z] of Object.entries(FURN_ZONES)) {
      if (S.decor[id] && cx >= z.x0 && cx <= z.x1 && cy >= z.y0 && cy <= z.y1) {
        toast(z.msg); burst(cx, cy - 20, 'star', 6); Sound.pop();
        S.coins += z.bonus; setCoins(S.coins, true); return;
      }
    }
  }

  canvas.addEventListener('click', (e) => {
    if (!S.joined) return;
    const r = canvas.getBoundingClientRect();
    const cx = (e.clientX - r.left - vx) / vs; const cy = (e.clientY - r.top - vy) / vs;
    clickFurniture(cx, cy);
  });

  /* Управление и Клавиши */
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    if (!S.joined || e.target.tagName === 'INPUT') return;
    keys.add(e.code);
    if (e.code === 'Space') doMeow();
    else if (e.code === 'KeyE') { const m = me(); if (m) setSit(!m.sitting); }
    else if (e.code === 'KeyH') doHug();
    else if (e.code === 'KeyK') doKiss();
    else if (e.code === 'KeyV') doDance();
    else if (e.code === 'KeyF') toggleSky();
    else if (e.code === 'KeyJ') { $('questPanel').hidden = !$('questPanel').hidden; }
    else if (e.code === 'KeyM') $('btnConsole').click();
    else if (e.code === 'KeyB') $('btnShop').click();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const joyZone = $('joyZone'), joyBase = $('joyBase'), joyKnob = $('joyKnob');
  const JOY_R = 58;
  joyZone.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joyBase.style.display = 'block'; joyBase.style.left = e.clientX + 'px'; joyBase.style.top = e.clientY + 'px'; joyKnob.style.transform = 'translate(0,0)'; });
  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const len = Math.hypot(dx, dy);
    if (len > JOY_R) { dx = (dx / len) * JOY_R; dy = (dy / len) * JOY_R; }
    joy.x = dx / JOY_R; joy.y = dy / JOY_R; joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const joyEnd = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; joyBase.style.display = 'none'; } };
  joyZone.addEventListener('pointerup', joyEnd);

  function getMove() {
    if (joy.id !== null) { const m = Math.hypot(joy.x, joy.y); return m > 0.12 ? { x: joy.x, y: joy.y, m: Math.min(1, m) } : { x: 0, y: 0, m: 0 }; }
    let x = 0, y = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1; if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1; if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
    const m = Math.hypot(x, y); if (m > 0) { x /= m; y /= m; } return { x, y, m: m > 0 ? 1 : 0 };
  }

  function burst(x, y, type, n) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand(30, 110); particles.push({ type, x: x + rand(-8, 8), y: y + rand(-8, 8), vx: type === 'heart' ? rand(-30, 30) : Math.cos(a) * sp, vy: type === 'heart' ? rand(-90, -40) : Math.sin(a) * sp - 30, g: type === 'heart' ? -10 : 120, life: 0, max: rand(0.8, 1.4), size: type === 'heart' ? rand(0.7, 1.2) : rand(4, 8), col: type === 'heart' ? ['#ff5f8f', '#ff8fb1', '#ff4d6d'][i % 3] : ['#fff6a8', '#ffd36b', '#fff'][i % 3], rot: rand(0, TAU) }); } }
  function floatText(x, y, text, col, size) { particles.push({ type: 'text', x, y, vx: 0, vy: -38, g: 0, life: 0, max: 1.3, text, col, size: size || 22 }); }
  
  function update(dt, t) {
    const m = me();
    if (S.joined && m) {
      const mv = getMove();
      if (m.sitting && mv.m > 0.35) setSit(false);
      if (!m.sitting && mv.m > 0) {
        const w = WALK[S.scene] || WALK.yard;
        m.x = clamp(m.x + mv.x * SPEED * mv.m * dt, w.x0, w.x1); m.y = clamp(m.y + mv.y * SPEED * 0.8 * mv.m * dt, w.y0, w.y1);
        if (Math.abs(mv.x) > 0.2) m.facing = mv.x > 0 ? 1 : -1;
      }
      if (t - lastSend > 0.066 && (Math.abs(m.x - lastSentX) > 0.4 || Math.abs(m.y - lastSentY) > 0.4 || m.facing !== lastSentF)) {
        lastSend = t; lastSentX = m.x; lastSentY = m.y; lastSentF = m.facing;
        send('move', { x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10, f: m.facing });
      }
      doorCool = Math.max(0, doorCool - dt);
      if (S.scene === 'yard' || S.scene === 'home') {
        const d = DOORS[S.scene];
        if (!m.sitting && doorCool <= 0 && mv.m > 0 && Math.hypot(m.x - d.x, m.y - d.y) < d.r) { doorT += dt; if (doorT > 0.18) { doorT = 0; doorCool = 1.4; send('enter'); Sound.door(); } } else doorT = 0;
      }
      if (S.scene === 'yard') {
        for (const [id, y] of S.yarns) if (!pending.has(id) && Math.hypot(m.x - y.x, m.y - y.y) < 48) { pending.add(id); send('collect', { kind: 'yarn', id }); setTimeout(() => pending.delete(id), 700); }
      }
    }
    for (const p of Object.values(S.players)) {
      if (p.id !== S.me) { const k = 1 - Math.exp(-14 * dt); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
      p.blinkT -= dt; if (p.blinkT <= 0) { p.blink = 1; p.blinkHold = 0.1; p.blinkT = rand(2, 5); }
      if (p.bubble) { p.bubble.t += dt; if (p.bubble.t > 2.4) p.bubble = null; }
    }
    for (let i = particles.length - 1; i >= 0; i--) { const p = particles[i]; p.life += dt; if (p.life >= p.max) { particles.splice(i, 1); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  }

  function drawParticles() { for (const p of particles) { const k = p.life / p.max, a = 1 - k * k; if (p.type === 'heart') Art.heart(ctx, p.x, p.y, p.size * (0.8 + k * 0.4), p.col, a); else if (p.type === 'star') Art.star(ctx, p.x, p.y, p.size * (1 - k * 0.4), p.col, a, p.rot); else if (p.type === 'text') { ctx.globalAlpha = a; ctx.font = `800 ${p.size}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y); } } ctx.globalAlpha = 1; }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#1b1410'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!S.joined || !bg.yard) return;
    ctx.setTransform(dpr * vs, 0, 0, dpr * vs, vx * dpr, vy * dpr);
    const tod = getTod();
    
    if (S.scene === 'sky') {
      Art.drawSkyScene(ctx, t, tod);
      Object.values(S.players).forEach(p => { if (p.scene === 'sky' && p.connected) Art.drawCat(ctx, { ...p, t, scale: 0.95 }); });
    } else if (S.scene === 'yard') {
      Art.drawSky(ctx, tod, t, CLOUDS); ctx.drawImage(bg.yard, 0, 0, W, H);
      const list = [];
      for (const y of S.yarns.values()) list.push({ y: y.y, draw: () => Art.drawYarn(ctx, y.x, y.y, 15, y.c, 0, false) });
      Object.values(S.players).forEach(p => { if (p.scene === 'yard' && p.connected) list.push({ y: p.y, draw: () => Art.drawCat(ctx, { ...p, t, scale: 0.95 }) }); });
      list.sort((a, b) => a.y - b.y).forEach(e => e.draw());
      // NPCs
      [{ id: 'g', x: 200, y: 400, slot: 1 }, { id: 'k', x: 640, y: 440, slot: 0 }, { id: 'f', x: 840, y: 470, slot: 1 }].forEach(n => Art.drawNPC(ctx, n, t));
    } else if (S.scene === 'home') {
      Art.windowSky(ctx, Art.skyColors(tod), t, tod.night); ctx.drawImage(bg.home, 0, 0, W, H);
      const D = Art.D; if (S.decor.rug) D.rug(ctx); if (S.decor.sofa) D.sofa(ctx); if (S.decor.bed) D.bed(ctx);
      Object.values(S.players).forEach(p => { if (p.scene === 'home' && p.connected) Art.drawCat(ctx, { ...p, t, scale: 0.95 }); });
    }
    drawParticles();
    
    // Имена
    Object.values(S.players).forEach(p => {
      if (p.scene !== S.scene || !p.connected) return;
      ctx.font = '800 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText(p.name, p.x, p.y - 100);
    });
  }

  let last = performance.now();
  function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt, now / 1000); render(now / 1000); requestAnimationFrame(frame); }

  bg.yard = Art.bakeYard(); bg.home = Art.bakeHome(); requestAnimationFrame(frame);

  // Панель заданий
  function renderQuests() {
    const list = $('qList'); list.innerHTML = '';
    Quests.active().forEach(q => {
      const pr = Quests.progress(q), pct = Math.round(pr / q.goal * 100);
      const row = document.createElement('div'); row.className = 'item' + (Quests.canClaim(q) ? ' owned' : '');
      row.innerHTML = `<span class="ic">T${q.t}</span><span class="nm"><b>${q.title}</b><br><small>${q.desc}</small>
        <div style="height:6px;background:#3a2d24;border-radius:3px;margin-top:4px;"><div style="height:100%;width:${pct}%;background:#ffd36b;border-radius:3px;"></div></div></span>`;
      const btn = document.createElement('button'); btn.textContent = Quests.canClaim(q) ? `✓ +${q.reward}` : `${pr}/${q.goal}`;
      btn.disabled = !Quests.canClaim(q);
      btn.onclick = () => { const r = Quests.claim(q.id); if (r) { send('questClaim', { reward: r }); Sound.buy(); } };
      row.appendChild(btn); list.appendChild(row);
    });
  }
  window.__qsRefresh = () => { if (!$('questPanel').hidden) renderQuests(); };
  $('btnQuest').onclick = () => { $('questPanel').hidden = !$('questPanel').hidden; if (!$('questPanel').hidden) renderQuests(); };
  $('qClose').onclick = () => { $('questPanel').hidden = true; };
  $('btnConsole').onclick = () => { Quests.track('minigame'); Minigames.open(() => Quests.track('minigame_win')); };
  $('btnSky').onclick = toggleSky;
  $('btnKiss').onclick = doKiss;
  $('btnDance').onclick = doDance;
  $('btnHug').onclick = doHug;
  $('btnMeow').onclick = doMeow;
  $('btnSit').onclick = () => { const m = me(); if (m) setSit(!m.sitting); };
})();
