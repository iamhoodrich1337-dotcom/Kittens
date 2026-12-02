'use strict';
(() => {
  const { W, H, TAU } = Art;
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');

  /* ───────────── Константы ───────────── */
  const WALK = {
    yard: { x0: 40, x1: 920, y0: 305, y1: 500 },
    home: { x0: 70, x1: 900, y0: 345, y1: 500 },
    sky:  { x0: 60, x1: 900, y0: 320, y1: 480 },
  };
  const DOORS = {
    yard: { x: 880, y: 332, r: 58, label: '🏠 Войти в дом' },
    home: { x: 82, y: 362, r: 58, label: '🌳 Во двор' },
  };
  const SOFA_ZONE = { x0: 590, x1: 800, y0: 385, y1: 450 };
  const SPEED = 235;
  const EMOJI = { heart: '❤️', happy: '😺', fish: '🐟', sleep: '💤', star: '✨' };
  const EMOJI_FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';

  /* ───────────── Состояние ───────────── */
  const S = {
    joined: false, me: -1, scene: 'yard', players: {}, yarns: new Map(), fish: null,
    big: null, bigP: 0, coins: 0, collected: 0, hugs: 0, decor: {}, shop: {}, code: ''
  };
  window.__S = S;

  const store = {
    get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } },
  };

  const bg = { yard: null, home: null };
  const photo = new Image();
  photo.src = 'cats.jpg';
  const CLOUDS = [
    { x: 80, y: 70, s: 1.1, v: 5 }, { x: 420, y: 120, s: 0.8, v: 3 },
    { x: 700, y: 55, s: 1.3, v: 4 }, { x: 250, y: 190, s: 0.6, v: 2.4 },
  ];

  let socket = null;
  let joinPayload = null;
  const pending = new Set();
  const particles = [];
  let doorT = 0, doorCool = 0;
  let lastSend = 0, lastSentX = -1, lastSentY = -1, lastSentF = 0;
  let hugDim = null;

  /* ───────────── Вспомогательное ───────────── */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rand = (a, b) => a + Math.random() * (b - a);
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const vibrate = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (_) { /* ignore */ } };
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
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

  /* ───────────── Размер canvas ───────────── */
  let dpr = 1, vs = 1, vx = 0, vy = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    vs = Math.min(w / W, h / H);
    vx = (w - W * vs) / 2;
    vy = (h - H * vs) / 2;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  /* ───────────── Игроки ───────────── */
  function mkPlayer(p, snap) {
    const prev = S.players[p.id];
    const o = prev || {
      id: p.id, slot: p.slot, x: p.x, y: p.y, tx: p.x, ty: p.y, walk: 0, phase: Math.random() * 6,
      blink: 0, blinkT: 1.5 + Math.random() * 2, blinkHold: 0, happy: 0, meow: 0, sleepT: 0,
      bubble: null, seed: Math.random() * 6, heartT: 1, dustT: 0, facing: 1,
    };
    o.name = p.name;
    o.scene = p.scene;
    o.sitting = !!p.sitting;
    o.connected = p.connected;
    o.facing = p.facing || 1;
    if (!prev || snap) { o.x = o.tx = p.x; o.y = o.ty = p.y; }
    else if (p.id !== S.me) { o.tx = p.x; o.ty = p.y; }
    S.players[p.id] = o;
    return o;
  }

  function applyState(res) {
    const st = res.state;
    S.me = res.you;
    S.players = {};
    st.players.forEach((p) => mkPlayer(p, true));
    S.yarns = new Map();
    st.yarns.forEach((y) => S.yarns.set(y.id, { ...y, born: performance.now() }));
    S.fish = st.fish;
    S.big = st.big;
    S.bigP = st.bigProgress || 0;
    
    // Восстановление клубков
    const localBackup = parseInt(store.get('mm_coins_' + st.code, '0'), 10);
    if (st.coins === 0 && localBackup > 0) {
        S.coins = localBackup;
        socket.emit('questClaim', { reward: localBackup });
    } else {
        S.coins = st.coins;
        store.set('mm_coins_' + st.code, st.coins);
    }

    S.collected = st.collected; S.hugs = st.hugs;
    S.decor = st.decor || {}; S.shop = st.shop || {};
    S.code = st.code; S.scene = me().scene;
    
    S.joined = true;
    pending.clear();
    particles.length = 0;
    
    $('menu').hidden = true; $('hud').hidden = false;
    setCoins(S.coins, false);
    updatePartnerChip();
    updateSceneUI();
    renderShop();
    
    try { history.replaceState(null, '', '?room=' + encodeURIComponent(S.code)); } catch (_) { /* ignore */ }
    if (window.Quests) Quests.load(S.code);
    
    if (!store.get('mm_tut', '')) {
      store.set('mm_tut', '1');
      toast('Собирай клубки 🧶 — счёт общий на двоих', 4500);
      setTimeout(() => toast('Дверь в дом — справа 🏠. Там можно купить мебель!', 5000), 5200);
    }
  }

  /* ───────────── Сеть ───────────── */
  function connect() {
    socket = io({ transports: ['websocket', 'polling'] });

    socket.on('connect', () => { if (joinPayload) doJoin(); });
    socket.on('disconnect', () => { if (S.joined) toast('Связь потеряна… переподключаюсь', 5000); });
    socket.on('connect_error', () => { if (!S.joined) showMenuErr('Не удаётся подключиться к серверу.'); });
    socket.on('kicked', () => { S.joined = false; joinPayload = null; $('hud').hidden = true; $('menu').hidden = false; showMenuErr('Игра открыта в другой вкладке.'); });

    socket.on('playerUpdate', (p) => {
      const had = S.players[p.id];
      const wasOn = had && had.connected;
      mkPlayer(p, !had);
      if (p.id !== S.me) {
        if (p.connected && !wasOn) { toast(`${p.name} зашёл(ла) в игру 💕`); Sound.meow(S.players[p.id].slot ? 1.15 : 0.9); }
        else if (!p.connected && wasOn) toast(`${p.name} вышел(ла) из игры`);
      }
      updatePartnerChip();
    });

    socket.on('move', (d) => {
      const p = S.players[d.id];
      if (p && d.id !== S.me) { p.tx = d.x; p.ty = d.y; p.facing = d.f; }
    });

    socket.on('sceneChanged', (d) => {
      const p = S.players[d.id];
      if (!p) return;
      p.scene = d.scene; p.x = p.tx = d.x; p.y = p.ty = d.y; p.sitting = false;
      if (d.id === S.me) {
        const f = $('fade');
        f.style.transition = 'none'; f.classList.add('on'); void f.offsetWidth;
        f.style.transition = ''; f.classList.remove('on');
        S.scene = d.scene;
        particles.length = 0;
        pending.clear();
        updateSceneUI();
      }
      updatePartnerChip();
    });

    socket.on('yarnSpawn', (y) => { S.yarns.set(y.id, { ...y, born: performance.now() }); });
    socket.on('fishSpawn', (f) => { S.fish = { ...f, born: performance.now() }; if (S.scene === 'yard') toast('🐟 Появилась золотая рыбка! (+3)', 2500); });
    socket.on('fishGone', (id) => { if (S.fish && S.fish.id === id) S.fish = null; });
    socket.on('bigSpawn', (b) => { S.big = { ...b, born: performance.now() }; S.bigP = 0; toast('🧶 Большой клубок во дворе!', 4000); });
    socket.on('bigProgress', (d) => { S.bigP = d.p; });

    socket.on('collected', (d) => {
      pending.delete(d.id);
      if (d.kind === 'yarn') S.yarns.delete(d.id);
      else if (S.fish && S.fish.id === d.id) S.fish = null;
      S.collected = d.collected;
      setCoins(d.coins, true);
      store.set('mm_coins_' + S.code, d.coins);
      if (S.scene === 'yard') {
        burst(d.x, d.y - 18, 'star', d.kind === 'fish' ? 14 : 7);
        floatText(d.x, d.y - 40, '+' + d.value, d.kind === 'fish' ? '#8fe0ff' : '#ffe27a');
        if (d.kind === 'fish') Sound.fish(); else Sound.pop();
      }
      if (d.by === S.me) vibrate(12);
      if (window.Quests) Quests.track('yarn');
    });

    socket.on('bought', (d) => {
      S.decor = d.decor;
      setCoins(d.coins, false);
      store.set('mm_coins_' + S.code, d.coins);
      const item = S.shop[d.id];
      const who = S.players[d.by];
      toast(`${item ? item.icon + ' ' + item.name : 'Покупка'} — ${d.by === S.me ? 'куплено!' : 'куплено партнёром'}`);
      Sound.buy();
      if (S.scene === 'home') burst(480, 420, 'star', 18);
      renderShop();
      updateTopButtons();
      if (window.Quests) Quests.track('buy');
    });

    socket.on('coinsUpdate', (d) => { setCoins(d.coins, true); store.set('mm_coins_' + S.code, d.coins); });

    socket.on('emote', (d) => {
      const p = S.players[d.id];
      if (!p) return;
      p.bubble = { kind: d.kind, t: 0 };
      const here = p.scene === S.scene;
      if (d.kind === 'meow') { p.meow = 0.5; if (here) Sound.meow(p.slot ? 1.15 : 0.9); }
      else if (d.kind === 'heart') { if (here) burst(p.x, p.y - 80, 'heart', 6); }
      else if (d.kind === 'happy') { p.happy = 1.6; if (here) Sound.purr(1.2); }
      else if (d.kind === 'star') { if (here) burst(p.x, p.y - 70, 'star', 10); }
      else if (d.kind === 'sleep') { p.sleepT = 3.5; }
    });

    socket.on('sit', (d) => {
      const p = S.players[d.id];
      if (p) { p.sitting = d.value; if (d.value && p.scene === S.scene && d.id === S.me) Sound.purr(1.0); }
    });

    socket.on('hug', (d) => {
      const a = S.players[d.a], b = S.players[d.b];
      if (a) a.happy = 2.2;
      if (b) b.happy = 2.2;
      S.hugs = d.hugs;
      if (a && a.scene === S.scene) {
        burst(d.x, d.y - 70, 'heart', 16);
        Sound.hug();
        if (d.bonus) floatText(d.x, d.y - 110, '+' + d.bonus, '#ff8fb1', 28);
      }
      if (d.bonus) setCoins(d.coins, true);
      store.set('mm_coins_' + S.code, d.coins);
      toast(d.bonus ? '🤗 Обнимашки! +' + d.bonus + ' 🧶' : '🤗 Обнимашки!', 2000);
      vibrate([30, 40, 30]);
      if (window.Quests) Quests.track('hug');
    });
  }

  function doJoin() {
    socket.emit('join', joinPayload, (res) => {
      $('btnPlay').disabled = false;
      if (!res || !res.ok) {
        S.joined = false;
        $('hud').hidden = true; $('menu').hidden = false;
        showMenuErr((res && res.error) || 'Не удалось войти в комнату');
        return;
      }
      applyState(res);
    });
  }

  function send(ev, data) { if (socket && socket.connected && S.joined) socket.emit(ev, data); }

  /* ───────────── Меню ───────────── */
  let pref = -1;
  $('inName').value = store.get('mm_name', '');
  const urlRoom = new URLSearchParams(location.search).get('room');
  $('inCode').value = (urlRoom || store.get('mm_code', '')).toUpperCase();
  pref = parseInt(store.get('mm_pref', '-1'), 10);
  if (![-1, 0, 1].includes(pref)) pref = -1;
  const pickBtns = [...document.querySelectorAll('#pick button')];
  const syncPick = () => pickBtns.forEach((b) => b.classList.toggle('on', +b.dataset.slot === pref));
  syncPick();
  pickBtns.forEach((b) => b.addEventListener('click', () => { pref = +b.dataset.slot; syncPick(); }));

  function showMenuErr(msg) { const e = $('menuErr'); e.textContent = msg; e.hidden = !msg; }

  function play() {
    Sound.init();
    const name = $('inName').value.trim();
    const code = $('inCode').value.trim().toUpperCase().replace(/[^A-ZА-ЯЁ0-9]/g, '');
    if (code.length < 3) return showMenuErr('Придумайте код комнаты — минимум 3 символа');
    showMenuErr('');
    store.set('mm_name', name); store.set('mm_code', code); store.set('mm_pref', String(pref));
    let token = store.get('mm_token', '');
    if (!token) { token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); store.set('mm_token', token); }
    joinPayload = { code, name, token, pref };
    $('btnPlay').disabled = true;
    if (!socket) connect();
    else if (socket.connected) doJoin();
    setTimeout(() => { $('btnPlay').disabled = false; }, 4000);
  }
  $('btnPlay').addEventListener('click', play);
  $('inCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') play(); });
  $('inName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('inCode').focus(); });

  /* ───────────── HUD ───────────── */
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2600);
  }

  function setCoins(n, bump) {
    S.coins = n;
    const el = $('coinsN');
    el.textContent = n;
    if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    renderShop();
  }

  function updatePartnerChip() {
    const p = partner();
    const dot = $('dot'), txt = $('partnerTxt');
    if (!p) { dot.className = ''; txt.textContent = `Ждём второго… код ${S.code} (нажми — поделиться)`; return; }
    dot.className = p.connected ? 'on' : '';
    txt.textContent = p.connected
      ? `${p.name} · ${p.scene === 'home' ? 'в доме' : p.scene === 'sky' ? 'в небе' : 'во дворе'}`
      : `${p.name} · не в игре (нажми — позвать)`;
  }

  $('partnerChip').addEventListener('click', async () => {
    const p = partner();
    if (p && p.connected) return;
    const url = `${location.origin}/?room=${encodeURIComponent(S.code)}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Мурр & Мяу', text: 'Заходи играть вместе!', url }); return; }
    } catch (_) { return; }
    try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована — отправь партнёру 💌'); }
    catch (_) { toast('Ссылка: ' + url, 6000); }
  });

  function updateSceneUI() {
    $('btnShop').hidden = S.scene !== 'home';
    if (S.scene !== 'home') $('shop').hidden = true;
    if (S.decor.console) $('btnConsole').hidden = false;
    if (S.decor.balloon) $('btnSky').hidden = false;
  }

  function renderShop() {
    const list = $('shopList');
    if ($('shop').hidden && list.childElementCount) return;
    list.innerHTML = '';
    Object.entries(S.shop).sort((a, b) => a[1].price - b[1].price).forEach(([id, it]) => {
      const owned = !!S.decor[id];
      const row = document.createElement('div');
      row.className = 'item' + (owned ? ' owned' : '');
      const btn = document.createElement('button');
      btn.textContent = owned ? 'Есть ✓' : `🧶 ${it.price}`;
      btn.disabled = owned || S.coins < it.price;
      btn.addEventListener('click', () => { Sound.init(); send('buy', { id }); });
      row.innerHTML = `<span class="ic">${it.icon}</span><span class="nm">${it.name}</span>`;
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  $('btnShop').addEventListener('click', toggleShop);
  $('shopClose').addEventListener('click', () => { $('shop').hidden = true; });
  function toggleShop() {
    if (S.scene !== 'home') return;
    $('shop').hidden = !$('shop').hidden;
    if (!$('shop').hidden) renderShop();
  }

  $('btnSound').textContent = Sound.muted ? '🔇' : '🔊';
  $('btnSound').addEventListener('click', () => {
    Sound.init(); Sound.setMuted(!Sound.muted);
    $('btnSound').textContent = Sound.muted ? '🔇' : '🔊';
  });

  /* ───────────── Действия ───────────── */
  function setSit(v) {
    const m = me();
    if (!m) return;
    m.sitting = v;
    send('sit', { value: v });
  }
  function doMeow() { Sound.init(); send('emote', { kind: 'meow' }); if (window.Quests) Quests.track('meow'); }
  
  function needPartner(maxDist) {
    const p = partner(), m = me();
    if (!p || !p.connected) { toast('Партнёра нет в игре 😿'); return null; }
    if (p.scene !== S.scene) { toast(`${p.name} в другой локации`); return null; }
    if (dist(p, m) > (maxDist || 160)) { toast('Подойди ближе 💞'); return null; }
    return p;
  }

  function doHug() {
    Sound.init();
    const p = needPartner(160); if (!p) return;
    send('hug');
  }

  function doKiss() {
    Sound.init();
    const p = needPartner(120); if (!p) return;
    const m = me(), cx = (p.x + m.x) / 2, cy = (p.y + m.y) / 2;
    send('emote', { kind: 'heart' });
    burst(cx, cy - 70, 'heart', 22);
    floatText(cx, cy - 110, '💋', '#ff5f8f', 34);
    Sound.hug();
    if (window.Quests) Quests.track('kiss');
    toast('💋 Поцелуй!', 1400);
    vibrate(20);
  }

  function doDance() {
    Sound.init();
    const p = needPartner(200); if (!p) return;
    const m = me();
    for (let i = 0; i < 8; i++) setTimeout(() => { if (m.scene === S.scene) burst(m.x + rand(-25, 25), m.y - 60 - rand(0, 40), 'star', 3); }, i * 130);
    Sound.win();
    if (window.Quests) Quests.track('dance');
    toast('💃 Танцуем!', 1800);
  }

  function doCall() {
    Sound.init();
    const p = partner();
    if (!p || !p.connected) return toast('Второго кота сейчас нет в игре 😿');
    send('call'); toast(`Позвал(а) ${p.name} 📣`, 1500);
  }

  function doEmote(kind) { Sound.init(); send('emote', { kind }); $('emotes').hidden = true; }

  function toggleSky() {
    Sound.init();
    if (!S.decor.balloon) return;
    send('flySky'); 
    if (window.Quests) Quests.track('sky');
  }

  /* ───────────── Взаимодействие с мебелью ───────────── */
  const FURN_ZONES = {
    sofa:      { x0:590, x1:800, y0:380, y1:455, msg:'🛋️ Уютно на диванчике! +1', bonus:1 },
    bed:       { x0:180, x1:320, y0:435, y1:500, msg:'🛏️ Мурр, поспать… +1',    bonus:1 },
    aquarium:  { x0:380, x1:480, y0:340, y1:400, msg:'🐟 Рыбки плавают… +1',    bonus:1 },
    plant:     { x0:140, x1:220, y0:340, y1:400, msg:'🪴 Полил цветок +1',       bonus:1 },
    lamp:      { x0:820, x1:900, y0:340, y1:400, msg:'💡 Светло и тепло +1',    bonus:1 },
  };

  function clickFurniture(cx, cy) {
    if (S.scene !== 'home') return false;
    for (const [id, z] of Object.entries(FURN_ZONES)) {
      if (!S.decor[id]) continue;
      if (cx >= z.x0 && cx <= z.x1 && cy >= z.y0 && cy <= z.y1) {
        toast(z.msg, 1800);
        if (window.Quests) Quests.track('furniture');
        burst(cx, cy - 20, 'star', 6);
        Sound.pop();
        S.coins += z.bonus; setCoins(S.coins, true);
        return true;
      }
    }
    return false;
  }

  canvas.addEventListener('click', (e) => {
    if (!S.joined) return;
    const r = canvas.getBoundingClientRect();
    const cx = (e.clientX - r.left - vx * r.width / window.innerWidth) / (vs * r.width / window.innerWidth);
    const cy = (e.clientY - r.top - vy * r.height / window.innerHeight) / (vs * r.height / window.innerHeight);
    if (S.scene === 'home') clickFurniture(cx, cy);
  });

  /* ───────────── Кнопки UI ───────────── */
  $('btnMeow').addEventListener('click', doMeow);
  $('btnSit').addEventListener('click', () => { Sound.init(); const m = me(); if (m) setSit(!m.sitting); });
  $('btnHug').addEventListener('click', doHug);
  $('btnCall').addEventListener('click', doCall);
  $('btnKiss').addEventListener('click', doKiss);
  $('btnDance').addEventListener('click', doDance);
  $('btnSky').addEventListener('click', toggleSky);
  $('btnEmote').addEventListener('click', () => { $('emotes').hidden = !$('emotes').hidden; });
  document.querySelectorAll('#emotes button').forEach((b) => b.addEventListener('click', () => doEmote(b.dataset.e)));

  $('btnQuest').addEventListener('click', () => {
    $('questPanel').hidden = !$('questPanel').hidden;
    if (!$('questPanel').hidden) renderQuests();
  });
  $('qClose').addEventListener('click', () => { $('questPanel').hidden = true; });
  $('btnConsole').addEventListener('click', () => {
    if (!S.decor.console) return;
    if (window.Quests) Quests.track('minigame');
    Minigames.open(() => { if (window.Quests) Quests.track('minigame_win'); });
  });

  function renderQuests() {
    const list = $('qList'); if (!list) return;
    const active = Quests.active().sort((a, b) => a.t - b.t || a.goal - b.goal);
    list.innerHTML = '';
    active.forEach(q => {
      const pr = Quests.progress(q);
      const pct = Math.round(pr / q.goal * 100);
      const row = document.createElement('div');
      row.className = 'item' + (Quests.canClaim(q) ? ' owned' : '');
      row.innerHTML = `<span class="ic">T${q.t}</span>
        <span class="nm"><b>${q.title}</b><br><small>${q.desc}</small>
          <div style="height:6px;background:#3a2d24;border-radius:3px;margin-top:4px;">
            <div style="height:100%;width:${pct}%;background:#ffd36b;border-radius:3px;"></div>
          </div>
        </span>`;
      const btn = document.createElement('button');
      btn.textContent = Quests.canClaim(q) ? `✓ +${q.reward}` : `${pr}/${q.goal}`;
      btn.disabled = !Quests.canClaim(q);
      btn.onclick = () => { const r = Quests.claim(q.id); if (r) { send('questClaim', { reward: r }); Sound.buy(); } };
      row.appendChild(btn);
      list.appendChild(row);
    });
    if (!active.length) list.innerHTML = '<div style="padding:20px;text-align:center;">🏆 Все задания выполнены!</div>';
  }
  window.__qsRefresh = () => { if (!$('questPanel').hidden) renderQuests(); };

  /* ───────────── Управление ───────────── */
  const keys = new Set();
  const EMOTE_KEYS = { Digit1: 'heart', Digit2: 'happy', Digit3: 'fish', Digit4: 'sleep', Digit5: 'star' };
  window.addEventListener('keydown', (e) => {
    if (!S.joined || e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return;
    const c = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
    if (e.repeat) { keys.add(c); return; }
    keys.add(c);
    if (c === 'Space') doMeow();
    else if (c === 'KeyE') { const m = me(); if (m) setSit(!m.sitting); }
    else if (c === 'KeyH') doHug();
    else if (c === 'KeyK') doKiss();
    else if (c === 'KeyV') doDance();
    else if (c === 'KeyF') toggleSky();
    else if (c === 'KeyJ') { $('btnQuest').click(); }
    else if (c === 'KeyM') $('btnConsole').click();
    else if (c === 'KeyQ') doCall();
    else if (c === 'KeyB') toggleShop();
    else if (EMOTE_KEYS[c]) doEmote(EMOTE_KEYS[c]);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const joyZone = $('joyZone'), joyBase = $('joyBase'), joyKnob = $('joyKnob');
  const JOY_R = 58;
  joyZone.addEventListener('pointerdown', (e) => {
    Sound.init();
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    joyBase.style.display = 'block';
    joyBase.style.left = e.clientX + 'px'; joyBase.style.top = e.clientY + 'px';
    joyKnob.style.transform = 'translate(0,0)';
    try { joyZone.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    $('emotes').hidden = true;
  });
  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy);
    if (len > JOY_R) { dx = (dx / len) * JOY_R; dy = (dy / len) * JOY_R; }
    joy.x = dx / JOY_R; joy.y = dy / JOY_R;
    joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const joyEnd = (e) => {
    if (e.pointerId !== joy.id) return;
    joy.id = null; joy.x = joy.y = 0;
    joyBase.style.display = 'none';
  };
  joyZone.addEventListener('pointerup', joyEnd);
  joyZone.addEventListener('pointercancel', joyEnd);

  function getMove() {
    if (joy.id !== null) {
      const m = Math.hypot(joy.x, joy.y);
      if (m > 0.12) return { x: joy.x, y: joy.y, m: Math.min(1, m) };
      return { x: 0, y: 0, m: 0 };
    }
    let x = 0, y = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
    const m = Math.hypot(x, y);
    if (m > 0) { x /= m; y /= m; }
    return { x, y, m: m > 0 ? 1 : 0 };
  }

  /* ───────────── Частицы ───────────── */
  function burst(x, y, type, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), sp = rand(30, 110);
      particles.push({
        type, x: x + rand(-8, 8), y: y + rand(-8, 8), vx: type === 'heart' ? rand(-30, 30) : Math.cos(a) * sp,
        vy: type === 'heart' ? rand(-90, -40) : Math.sin(a) * sp - 30, g: type === 'heart' ? -10 : 120,
        life: 0, max: rand(0.8, 1.4), size: type === 'heart' ? rand(0.7, 1.2) : rand(4, 8),
        col: type === 'heart' ? ['#ff5f8f', '#ff8fb1', '#ff4d6d'][i % 3] : ['#fff6a8', '#ffd36b', '#fff'][i % 3], rot: rand(0, TAU),
      });
    }
  }
  function confetti(x, y, n) {
    const cols = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff9f43', '#c77dff'];
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0), sp = rand(120, 320);
      particles.push({ type: 'confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 420, life: 0, max: rand(1.2, 2),
        size: rand(5, 9), col: cols[i % cols.length], rot: rand(0, TAU), vr: rand(-8, 8) });
    }
  }
  function floatText(x, y, text, col, size) {
    particles.push({ type: 'text', x, y, vx: 0, vy: -38, g: 0, life: 0, max: 1.3, text, col, size: size || 22 });
  }
  function dust(x, y) {
    particles.push({ type: 'dust', x: x + rand(-6, 6), y: y - 2, vx: rand(-14, 14), vy: rand(-14, -4), g: 0, life: 0, max: 0.45, size: rand(3, 5.5), col: '#fff' });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) { particles.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.vr) p.rot += p.vr * dt;
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const k = p.life / p.max, a = 1 - k * k;
      if (p.type === 'heart') Art.heart(ctx, p.x, p.y, p.size * (0.8 + k * 0.4), p.col, a);
      else if (p.type === 'star') Art.star(ctx, p.x, p.y, p.size * (1 - k * 0.4), p.col, a, p.rot + p.life * 3);
      else if (p.type === 'dust') {
        ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + k), 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      } else if (p.type === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, a * 1.6);
        ctx.fillStyle = p.col; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore();
      } else if (p.type === 'text') {
        ctx.save(); ctx.globalAlpha = Math.min(1, a * 1.4);
        ctx.font = `800 ${p.size}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,20,10,.8)'; ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ───────────── Обновление ───────────── */
  function update(dt, t) {
    const m = me();
    if (S.joined && m) {
      const mv = getMove();
      if (m.sitting && mv.m > 0.35) setSit(false);
      let moving = false;
      if (!m.sitting && mv.m > 0) {
        const w = WALK[S.scene] || WALK.yard;
        m.x = clamp(m.x + mv.x * SPEED * mv.m * dt, w.x0, w.x1);
        m.y = clamp(m.y + mv.y * SPEED * 0.8 * mv.m * dt, w.y0, w.y1);
        if (Math.abs(mv.x) > 0.2) m.facing = mv.x > 0 ? 1 : -1;
        moving = true;
      }
      m.walk += ((moving ? Math.min(1, mv.m * 1.1) : 0) - m.walk) * Math.min(1, dt * 12);
      m.phase += dt * 13 * m.walk;
      if (moving) { m.dustT -= dt; if (m.dustT <= 0) { m.dustT = 0.17; dust(m.x - m.facing * 18, m.y); } }

      if (t - lastSend > 0.066 && (Math.abs(m.x - lastSentX) > 0.4 || Math.abs(m.y - lastSentY) > 0.4 || m.facing !== lastSentF)) {
        lastSend = t; lastSentX = m.x; lastSentY = m.y; lastSentF = m.facing;
        send('move', { x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10, f: m.facing });
      }

      doorCool = Math.max(0, doorCool - dt);
      if (S.scene === 'yard' || S.scene === 'home') {
        const d = DOORS[S.scene];
        if (!m.sitting && doorCool <= 0 && moving && Math.hypot(m.x - d.x, m.y - d.y) < d.r) {
          doorT += dt;
          if (doorT > 0.18) { doorT = 0; doorCool = 1.4; send('enter'); Sound.door(); }
        } else doorT = 0;
      }

      if (S.scene === 'yard') {
        for (const [id, y] of S.yarns) {
          if (!pending.has(id) && Math.hypot(m.x - y.x, m.y - y.y) < 48) markCollect('yarn', id);
        }
        if (S.fish && !pending.has(S.fish.id) && Math.hypot(m.x - S.fish.x, m.y - S.fish.y) < 56) markCollect('fish', S.fish.id);
      }

      const p = partner();
      const near = !!(p && p.connected && p.scene === S.scene && dist(p, m) < 160);
      if (hugDim !== !near) { hugDim = !near; $('btnHug').classList.toggle('dim', hugDim); }
    }

    for (const p of Object.values(S.players)) {
      if (p.id !== S.me) {
        const k = 1 - Math.exp(-14 * dt);
        const dx = p.tx - p.x, dy = p.ty - p.y;
        const spd = Math.hypot(dx, dy) * 14;
        p.x += dx * k; p.y += dy * k;
        const mv = p.sitting ? 0 : Math.min(1, spd / 150);
        p.walk += (mv - p.walk) * Math.min(1, dt * 10);
        p.phase += dt * 13 * p.walk;
        if (p.walk > 0.5 && p.scene === S.scene) { p.dustT -= dt; if (p.dustT <= 0) { p.dustT = 0.17; dust(p.x - p.facing * 18, p.y); } }
      }
      p.blinkT -= dt;
      if (p.blinkHold > 0) { p.blinkHold -= dt; if (p.blinkHold <= 0) p.blink = 0; }
      else if (p.blinkT <= 0) { p.blink = 1; p.blinkHold = 0.12; p.blinkT = rand(2.2, 5); }
      if (p.sleepT > 0) { p.sleepT -= dt; p.blink = 1; p.blinkHold = 0.1; }
      p.happy = Math.max(0, p.happy - dt);
      p.meow = Math.max(0, p.meow - dt);
      if (p.bubble) { p.bubble.t += dt; if (p.bubble.t > 2.4) p.bubble = null; }

      if (p.sitting && p.scene === S.scene) {
        const o = Object.values(S.players).find((q) => q !== p);
        if (o && o.connected && o.scene === p.scene && dist(o, p) < 230) {
          p.heartT -= dt;
          if (p.heartT <= 0) { p.heartT = rand(2.2, 3.4); burst(p.x, p.y - 100, 'heart', 1); }
        }
      }
    }
    updateParticles(dt);
  }

  function markCollect(kind, id) {
    pending.add(id);
    send('collect', { kind, id });
    setTimeout(() => pending.delete(id), 700);
  }

  /* ───────────── Отрисовка ───────────── */
  function pill(text, x, y, opts) {
    opts = opts || {};
    ctx.font = `800 ${opts.size || 13}px ${EMOJI_FONT}`;
    const w = ctx.measureText(text).width + 14, h = (opts.size || 13) + 9;
    Art.rr(ctx, x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fillStyle = opts.bg || 'rgba(30,18,12,.72)'; ctx.fill();
    if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = opts.color || '#fff6e6';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
  }

  function inSofaZone(p) {
    return p.x >= SOFA_ZONE.x0 && p.x <= SOFA_ZONE.x1 && p.y >= SOFA_ZONE.y0 && p.y <= SOFA_ZONE.y1;
  }

  function catYOffset(p) {
    return p.sitting && S.scene === 'home' && S.decor.sofa && inSofaZone(p) ? -26 : 0;
  }

  function drawCatEntity(p, t) {
    const yo = catYOffset(p);
    Art.drawCat(ctx, {
      x: p.x, y: p.y + yo, slot: p.slot, facing: p.facing, t, walk: p.walk, phase: p.phase,
      sitting: p.sitting, blink: p.blink, happy: p.happy, meow: p.meow, seed: p.seed, scale: 0.95,
    });
  }

  function drawLabels(t) {
    for (const p of Object.values(S.players)) {
      if (p.scene !== S.scene || !p.connected) continue;
      const yo = catYOffset(p);
      const top = p.y + yo - (p.sitting ? 128 : 112);
      pill(p.name, p.x, top, { border: p.id === S.me ? '#ffd36b' : null });
      if (p.bubble) {
        const b = p.bubble, age = b.t;
        const sc = Math.min(1, age * 7) * (1 + Math.sin(Math.min(age * 7, 3.14)) * 0.2);
        const al = age > 2 ? Math.max(0, (2.4 - age) / 0.4) : 1;
        const by = top - 30 - Math.min(age, 1) * 8;
        ctx.save();
        ctx.globalAlpha = al; ctx.translate(p.x, by); ctx.scale(sc, sc);
        const txt = b.kind === 'meow' ? 'Мяу!' : EMOJI[b.kind];
        ctx.font = `800 ${b.kind === 'meow' ? 18 : 26}px ${EMOJI_FONT}`;
        const w = Math.max(44, ctx.measureText(txt).width + 22);
        Art.rr(ctx, -w / 2, -20, w, 40, 20);
        ctx.fillStyle = '#fffdf8'; ctx.fill(); ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-6, 19); ctx.lineTo(0, 28); ctx.lineTo(6, 19); ctx.closePath();
        ctx.fillStyle = '#fffdf8'; ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3b2a20'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(txt, 0, 1);
        ctx.restore();
      }
    }
  }

  function doorHint(t) {
    const d = DOORS[S.scene];
    if (!d) return;
    const m = me();
    const near = m && Math.hypot(m.x - d.x, m.y - d.y) < 170;
    ctx.globalAlpha = near ? 1 : 0.8;
    const y = (S.scene === 'yard' ? 238 : 150) + Math.sin(t * 3) * 3;
    pill(d.label, d.x, y, { bg: 'rgba(255,246,230,.95)', color: '#3b2a20', size: 14, border: '#2a1a12' });
    ctx.globalAlpha = 1;
  }

  function drawBig(b, t) {
    const sway = Math.sin(t * 2) * 0.1;
    const pop = Math.min(1, (performance.now() - (b.born || 0)) / 350);
    const r = 34 * (0.6 + 0.4 * pop);
    ctx.save();
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(b.x, b.y + 2, 64, 20, 0, 0, TAU); ctx.stroke();
    if (S.bigP > 0) {
      ctx.strokeStyle = '#ff5f8f';
      ctx.beginPath(); ctx.ellipse(b.x, b.y + 2, 64, 20, 0, -Math.PI / 2, -Math.PI / 2 + TAU * S.bigP); ctx.stroke();
    }
    ctx.restore();
    Art.drawYarn(ctx, b.x, b.y - Math.abs(Math.sin(t * 2.2)) * 5, r, 0, sway + S.bigP * 6, true);
  }

  const NPCS = [
    { id:'grandma', x:200, y:400, name:'Бабуля Мурка', slot:1, seed:3, hasQuest:true },
    { id:'kitten',  x:640, y:440, name:'Котёнок Пик', slot:0, seed:7, hasQuest:true },
    { id:'fisher',  x:840, y:470, name:'Дядя Барсик', slot:1, seed:11, hasQuest:true },
  ];

  function drawYardScene(t, tod) {
    Art.drawSky(ctx, tod, t, CLOUDS);
    ctx.drawImage(bg.yard, 0, 0, W, H);

    if (tod.night < 0.6) {
      ctx.globalAlpha = 1 - tod.night;
      for (let i = 0; i < 4; i++) {
        const x = 180 + i * 190 + Math.sin(t * 0.7 + i * 2) * 90;
        const y = 350 + ((i * 47) % 120) + Math.sin(t * 1.3 + i) * 26;
        Art.butterfly(ctx, x, y, t + i, ['#ff9ec7', '#ffd166', '#9ad0ff', '#c9a7ff'][i]);
      }
      ctx.globalAlpha = 1;
    }

    const list = [];
    for (const y of S.yarns.values()) list.push({ y: y.y, draw: () => {
      const pop = clamp((performance.now() - y.born) / 300, 0, 1);
      const bob = Math.abs(Math.sin(t * 2.6 + hash(y.id))) * 3;
      Art.drawYarn(ctx, y.x, y.y - bob, 15 * (0.4 + 0.6 * pop), y.c, Math.sin(t * 1.5 + hash(y.id)) * 0.5, false);
    } });
    if (S.fish) list.push({ y: S.fish.y, draw: () => Art.drawFish(ctx, S.fish.x, S.fish.y, t) });
    if (S.big) list.push({ y: S.big.y, draw: () => drawBig(S.big, t) });
    
    for (const n of NPCS) list.push({ y: n.y, draw: () => Art.drawNPC(ctx, n, t) });
    
    for (const p of Object.values(S.players)) if (p.scene === 'yard' && p.connected) list.push({ y: p.y, draw: () => drawCatEntity(p, t) });
    list.sort((a, b) => a.y - b.y).forEach((e) => e.draw());

    if (S.big && S.bigP === 0) {
      const f = partner();
      if (f && f.connected) pill('🧶 Только вдвоём!', S.big.x, S.big.y - 96 + Math.sin(t * 3) * 3, { size: 13 });
    }
    doorHint(t);
  }

  function drawHomeScene(t, tod) {
    Art.windowSky(ctx, Art.skyColors(tod), t, tod.night);
    ctx.drawImage(bg.home, 0, 0, W, H);

    const D = Art.D, dec = S.decor;
    if (dec.rug) D.rug(ctx);
    if (dec.lights) D.lights(ctx, t);
    if (dec.frame) D.frame(ctx, photo);

    const list = [];
    if (dec.plant) list.push({ y: 372, draw: () => D.plant(ctx, t) });
    if (dec.aquarium) list.push({ y: 376, draw: () => D.aquarium(ctx, t) });
    if (dec.sofa) list.push({ y: 384, draw: () => D.sofa(ctx) });
    if (dec.lamp) list.push({ y: 380, draw: () => D.lamp(ctx, t, tod.night) });
    if (dec.bed) list.push({ y: 470, draw: () => D.bed(ctx) });
    if (dec.bookshelf) list.push({ y: 340, draw: () => D.bookshelf(ctx) });
    if (dec.piano) list.push({ y: 460, draw: () => D.piano(ctx) });
    if (dec.fireplace) list.push({ y: 400, draw: () => D.fireplace(ctx, t) });
    if (dec.console) list.push({ y: 450, draw: () => D.console(ctx) });
    
    for (const p of Object.values(S.players)) if (p.scene === 'home' && p.connected) list.push({ y: p.y, draw: () => drawCatEntity(p, t) });
    list.sort((a, b) => a.y - b.y).forEach((e) => e.draw());

    if (!Object.keys(dec).length && S.coins < 10) pill('Собирай клубки во дворе, чтобы обставить дом 🧶', 480, 300, { size: 14 });
    else if (!Object.keys(dec).length) pill('Нажми 🛒 — можно купить первую вещь!', 480, 300, { size: 14 });
    doorHint(t);
  }

  function drawSkyScene(t, tod) {
    Art.drawSkyScene(ctx, t, tod);
    const list = [];
    for (const p of Object.values(S.players)) if (p.scene === 'sky' && p.connected) list.push({ y: p.y, draw: () => drawCatEntity(p, t) });
    list.sort((a, b) => a.y - b.y).forEach((e) => e.draw());
  }

  function drawOverlay(t, tod) {
    const home = S.scene === 'home', sky = S.scene === 'sky';
    const nA = tod.night * (home ? 0.3 : (sky ? 0.1 : 0.52)), dA = tod.dusk * (home ? 0.1 : (sky ? 0.05 : 0.2));
    if (nA > 0.01) { ctx.fillStyle = `rgba(12,16,60,${nA})`; ctx.fillRect(0, 0, W, H); }
    if (dA > 0.01) { ctx.fillStyle = `rgba(255,140,60,${dA})`; ctx.fillRect(0, 0, W, H); }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (home && S.decor.lamp && tod.night + tod.dusk > 0.15) {
      const g = ctx.createRadialGradient(860, 250, 10, 860, 250, 260);
      const k = Math.min(1, tod.night + tod.dusk * 0.6);
      g.addColorStop(0, `rgba(255,205,120,${0.5 * k})`); g.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = g; ctx.fillRect(560, 0, 400, H);
    }
    if (!home && tod.night > 0.25) {
      for (let i = 0; i < 18; i++) {
        const x = (i * 131 + Math.sin(t * 0.4 + i) * 40 + 960) % 960;
        const y = 320 + ((i * 53) % 190) + Math.sin(t * 0.8 + i * 1.7) * 16;
        const a = (0.4 + 0.6 * Math.sin(t * 2 + i * 2)) * tod.night;
        if (a < 0.02) continue;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 12);
        g.addColorStop(0, `rgba(255,246,150,${a})`); g.addColorStop(1, 'rgba(255,246,150,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 12, y - 12, 24, 24);
      }
    }
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1b1410';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!S.joined || !bg.yard) return;
    ctx.setTransform(dpr * vs, 0, 0, dpr * vs, vx * dpr, vy * dpr);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    const tod = getTod();
    
    if (S.scene === 'yard') drawYardScene(t, tod);
    else if (S.scene === 'home') drawHomeScene(t, tod);
    else if (S.scene === 'sky') drawSkyScene(t, tod);
    
    drawOverlay(t, tod);
    drawParticles();
    drawLabels(t);
    ctx.restore();
  }

  /* ───────────── Главный цикл ───────────── */
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    try {
      update(dt, t);
      render(t);
    } catch (e) { console.error(e); }
    requestAnimationFrame(frame);
  }

  bg.yard = Art.bakeYard();
  bg.home = Art.bakeHome();
  requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => { if (!document.hidden) last = performance.now(); });
})();
