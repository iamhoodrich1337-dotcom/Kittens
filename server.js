'use strict';
/**
 * Мурр & Мяу — сервер.
 * Комнаты по коду (до 2 игроков), сервер — источник правды для
 * клубков, рыбок, общего счёта, покупок и совместных событий.
 */
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 15000, maxHttpBufferSize: 1e4 });

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.send('ok'));

/* ───────────── Константы мира ───────────── */

const WALK = {
  yard: { x0: 40, x1: 920, y0: 305, y1: 500 },
  home: { x0: 70, x1: 900, y0: 345, y1: 500 },
};
const DOORS = {
  yard: { x: 880, y: 332, r: 58, to: 'home', spawn: { x: 150, y: 420 } }, // дверь дома во дворе → внутрь
  home: { x: 82, y: 362, r: 58, to: 'yard', spawn: { x: 800, y: 390 } },  // дверь изнутри → во двор
};

const SHOP = {
  rug:      { name: 'Ковёр',          price: 10, icon: '🟣' },
  plant:    { name: 'Цветок',         price: 15, icon: '🪴' },
  lights:   { name: 'Гирлянда',       price: 20, icon: '✨' },
  bed:      { name: 'Лежанка',        price: 25, icon: '🛏️' },
  lamp:     { name: 'Торшер',         price: 30, icon: '💡' },
  frame:    { name: 'Ваше фото',      price: 35, icon: '🖼️' },
  sofa:     { name: 'Диван',          price: 50, icon: '🛋️' },
  aquarium: { name: 'Аквариум',       price: 70, icon: '🐠' },
};
const SOFA_ZONE = { x0: 590, x1: 800, y0: 385, y1: 450 };
const EMOTES = new Set(['meow', 'heart', 'happy', 'fish', 'sleep', 'star']);

const MAX_YARN = 7;
const BIG_NEED_MS = 1500;
const HUG_COOLDOWN = 15000;
const SOFA_COOLDOWN = 12000;

/* ───────────── Состояние ───────────── */

const rooms = new Map();
let saveTimer = null;

const rnd = (a, b) => a + Math.random() * (b - a);
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function newRoom(code) {
  return {
    code,
    players: {}, // token → player
    coins: 0,
    collected: 0,
    hugs: 0,
    decor: {},
    yarns: [],
    fish: null,
    big: null,
    bigProgress: 0,
    bigNextAt: Date.now() + 6000,
    fishNextAt: Date.now() + 15000,
    lastHug: 0,
    lastSofa: 0,
    updated: Date.now(),
  };
}

function getRoom(code) {
  let r = rooms.get(code);
  if (!r) {
    r = newRoom(code);
    rooms.set(code, r);
  }
  return r;
}

const pub = (p) => ({
  id: p.slot, slot: p.slot, name: p.name, x: p.x, y: p.y, scene: p.scene,
  sitting: p.sitting, facing: p.facing, connected: p.connected,
});

function spawnYarn() {
  return { id: uid(), x: Math.round(rnd(70, 820)), y: Math.round(rnd(330, 490)), c: Math.floor(Math.random() * 4) };
}
function spawnFish() {
  return { id: uid(), x: Math.round(rnd(100, 780)), y: Math.round(rnd(340, 480)), expires: Date.now() + 22000 };
}
function spawnBig() {
  return { id: uid(), x: Math.round(rnd(260, 700)), y: Math.round(rnd(360, 470)) };
}

function snapshot(room) {
  return {
    players: Object.values(room.players).map(pub),
    yarns: room.yarns,
    fish: room.fish,
    big: room.big,
    bigProgress: room.bigProgress,
    coins: room.coins,
    collected: room.collected,
    hugs: room.hugs,
    decor: room.decor,
    shop: SHOP,
    code: room.code,
  };
}

const emitRoom = (room, ev, data) => io.to(room.code).emit(ev, data);
const connectedPlayers = (room) => Object.values(room.players).filter((p) => p.connected);
const partnerOf = (room, p) => Object.values(room.players).find((x) => x !== p);

/* ───────────── Сохранение ───────────── */

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const out = {};
      const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
      for (const r of rooms.values()) {
        if (r.updated < cutoff) continue;
        out[r.code] = {
          coins: r.coins, collected: r.collected, hugs: r.hugs, decor: r.decor, updated: r.updated,
          players: Object.values(r.players).map((p) => ({ token: p.token, slot: p.slot, name: p.name })),
        };
      }
      fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(out));
      fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
    } catch (e) {
      console.error('Не удалось сохранить прогресс:', e.message);
    }
  }, 2000);
}

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    for (const [code, d] of Object.entries(raw)) {
      const r = newRoom(code);
      r.coins = d.coins | 0;
      r.collected = d.collected | 0;
      r.hugs = d.hugs | 0;
      r.decor = d.decor && typeof d.decor === 'object' ? d.decor : {};
      r.updated = d.updated || Date.now();
      for (const p of d.players || []) {
        r.players[p.token] = makePlayer(p.token, p.slot, p.name);
        r.players[p.token].connected = false;
      }
      rooms.set(code, r);
    }
    console.log(`Загружено комнат: ${rooms.size}`);
  } catch (_) { /* первый запуск */ }
}

function makePlayer(token, slot, name) {
  return {
    token, slot, name,
    x: slot === 0 ? 420 : 540, y: 430, scene: 'yard',
    sitting: false, facing: 1, connected: true, sid: null,
    lastMove: 0, lastCall: 0, lastSeen: Date.now(),
  };
}

/* ───────────── Игровой тик ───────────── */

function tickRoom(room, dt) {
  const now = Date.now();
  const online = connectedPlayers(room);
  if (!online.length) return;

  // клубки
  while (room.yarns.length < MAX_YARN) {
    const y = spawnYarn();
    room.yarns.push(y);
    emitRoom(room, 'yarnSpawn', y);
  }

  // рыбка (редкая, +3)
  if (room.fish && room.fish.expires < now) {
    emitRoom(room, 'fishGone', room.fish.id);
    room.fish = null;
    room.fishNextAt = now + rnd(15000, 30000);
  }
  if (!room.fish && now > room.fishNextAt) {
    room.fish = spawnFish();
    emitRoom(room, 'fishSpawn', room.fish);
  }

  // большой клубок — нужны оба кота рядом
  if (!room.big && now > room.bigNextAt) {
    room.big = spawnBig();
    room.bigProgress = 0;
    emitRoom(room, 'bigSpawn', room.big);
  }
  if (room.big) {
    const near = online.filter((p) => p.scene === 'yard' && dist(p, room.big) < 105).length;
    const before = room.bigProgress;
    if (near >= 2) room.bigProgress += (dt * 1000) / BIG_NEED_MS;
    else room.bigProgress -= (dt * 1000) / 900;
    room.bigProgress = clamp(room.bigProgress, 0, 1);
    if (room.bigProgress >= 1) {
      const reward = 10;
      room.coins += reward;
      room.collected += reward;
      room.updated = now;
      emitRoom(room, 'bigDone', { x: room.big.x, y: room.big.y, reward, coins: room.coins, collected: room.collected });
      room.big = null;
      room.bigProgress = 0;
      room.bigNextAt = now + rnd(9000, 14000);
      scheduleSave();
    } else if (Math.abs(room.bigProgress - before) > 0.001) {
      emitRoom(room, 'bigProgress', { p: Math.round(room.bigProgress * 100) / 100 });
    }
  }

  // вместе на диване
  if (room.decor.sofa && online.length === 2 && now - room.lastSofa > SOFA_COOLDOWN) {
    const ok = online.every((p) => p.scene === 'home' && p.sitting &&
      p.x >= SOFA_ZONE.x0 && p.x <= SOFA_ZONE.x1 && p.y >= SOFA_ZONE.y0 && p.y <= SOFA_ZONE.y1);
    if (ok) {
      room.lastSofa = now;
      room.coins += 2;
      room.updated = now;
      emitRoom(room, 'sofaBonus', { coins: room.coins });
      scheduleSave();
    }
  }
}

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = (now - lastTick) / 1000;
  lastTick = now;
  for (const room of rooms.values()) tickRoom(room, dt);
}, 200);

// чистка: убираем из памяти давно неактивные пустые комнаты
setInterval(() => {
  const cutoff = Date.now() - 12 * 3600 * 1000;
  for (const [code, r] of rooms) {
    if (!connectedPlayers(r).length && r.updated < cutoff) rooms.delete(code);
  }
}, 10 * 60 * 1000);

/* ───────────── Сокеты ───────────── */

const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-ZА-ЯЁ0-9]/g, '').slice(0, 8);
const cleanName = (s) => String(s || '').replace(/[<>&"'`]/g, '').trim().slice(0, 12);
const num = (v) => (Number.isFinite(+v) ? +v : null);

io.on('connection', (socket) => {
  let room = null;
  let me = null;

  const guard = (fn) => (...args) => { if (room && me && me.sid === socket.id) fn(...args); };

  socket.on('join', (d, ack) => {
    if (typeof ack !== 'function') ack = () => {};
    d = d || {};
    const code = cleanCode(d.code);
    if (code.length < 3) return ack({ ok: false, error: 'Придумайте код комнаты (минимум 3 символа)' });
    const token = String(d.token || '').slice(0, 64) || uid() + uid();
    const name = cleanName(d.name);

    const r = getRoom(code);
    let p = r.players[token];

    if (!p) {
      if (Object.keys(r.players).length >= 2) {
        return ack({ ok: false, error: 'В этой комнате уже двое. Выберите другой код.' });
      }
      const taken = new Set(Object.values(r.players).map((x) => x.slot));
      let slot = d.pref === 0 || d.pref === 1 ? d.pref : -1;
      if (slot === -1 || taken.has(slot)) slot = taken.has(0) ? 1 : 0;
      p = makePlayer(token, slot, name || (slot === 0 ? 'Чёрный' : 'Рыжий'));
      r.players[token] = p;
    } else if (name) {
      p.name = name;
    }

    // выкидываем старое соединение этого же игрока (вторая вкладка)
    if (p.sid && p.sid !== socket.id) {
      const old = io.sockets.sockets.get(p.sid);
      if (old) { old.emit('kicked'); old.disconnect(true); }
    }
    p.sid = socket.id;
    p.connected = true;
    p.lastSeen = Date.now();
    r.updated = Date.now();
    room = r;
    me = p;
    socket.join(code);
    ack({ ok: true, you: p.slot, state: snapshot(r) });
    socket.to(code).emit('playerUpdate', pub(p));
    scheduleSave();
  });

  socket.on('move', guard((d) => {
    const now = Date.now();
    if (now - me.lastMove < 30) return;
    const x = num(d && d.x), y = num(d && d.y);
    if (x === null || y === null) return;
    const w = WALK[me.scene];
    me.lastMove = now;
    me.x = clamp(x, w.x0, w.x1);
    me.y = clamp(y, w.y0, w.y1);
    me.facing = d.f === -1 ? -1 : 1;
    socket.to(room.code).volatile.emit('move', { id: me.slot, x: me.x, y: me.y, f: me.facing });
  }));

  socket.on('enter', guard(() => {
    const door = DOORS[me.scene];
    if (!door || dist(me, door) > door.r + 50) return;
    me.scene = door.to;
    me.x = door.spawn.x;
    me.y = door.spawn.y;
    me.sitting = false;
    emitRoom(room, 'sceneChanged', { id: me.slot, scene: me.scene, x: me.x, y: me.y });
  }));

  socket.on('collect', guard((d) => {
    if (!d || me.scene !== 'yard') return;
    let item = null, value = 0, kind = d.kind;
    if (kind === 'yarn') {
      const i = room.yarns.findIndex((y) => y.id === d.id);
      if (i === -1) return;
      item = room.yarns[i];
      if (dist(me, item) > 130) return;
      room.yarns.splice(i, 1);
      value = 1;
    } else if (kind === 'fish') {
      if (!room.fish || room.fish.id !== d.id) return;
      item = room.fish;
      if (dist(me, item) > 130) return;
      room.fish = null;
      room.fishNextAt = Date.now() + rnd(15000, 30000);
      value = 3;
    } else return;
    room.coins += value;
    room.collected += value;
    room.updated = Date.now();
    emitRoom(room, 'collected', {
      kind, id: item.id, by: me.slot, x: item.x, y: item.y, value, coins: room.coins, collected: room.collected,
    });
    scheduleSave();
  }));

  socket.on('buy', guard((d) => {
    const item = SHOP[d && d.id];
    if (!item || room.decor[d.id] || room.coins < item.price) return;
    room.coins -= item.price;
    room.decor[d.id] = true;
    room.updated = Date.now();
    emitRoom(room, 'bought', { id: d.id, by: me.slot, coins: room.coins, decor: room.decor });
    scheduleSave();
  }));

  socket.on('sit', guard((d) => {
    me.sitting = !!(d && d.value);
    emitRoom(room, 'sit', { id: me.slot, value: me.sitting });
  }));

  socket.on('emote', guard((d) => {
    if (!d || !EMOTES.has(d.kind)) return;
    emitRoom(room, 'emote', { id: me.slot, kind: d.kind });
  }));

  socket.on('hug', guard(() => {
    const other = partnerOf(room, me);
    if (!other || !other.connected || other.scene !== me.scene || dist(me, other) > 160) return;
    const now = Date.now();
    let bonus = 0;
    if (now - room.lastHug > HUG_COOLDOWN) {
      room.lastHug = now;
      bonus = 2;
      room.coins += bonus;
      room.hugs += 1;
      room.updated = now;
      scheduleSave();
    }
    emitRoom(room, 'hug', {
      a: me.slot, b: other.slot, x: (me.x + other.x) / 2, y: (me.y + other.y) / 2,
      bonus, coins: room.coins, hugs: room.hugs,
    });
  }));

  socket.on('call', guard(() => {
    const now = Date.now();
    if (now - me.lastCall < 4000) return;
    me.lastCall = now;
    const other = partnerOf(room, me);
    if (!other || !other.connected || !other.sid) return;
    io.to(other.sid).emit('call', { from: me.name, scene: me.scene });
  }));

  socket.on('disconnect', () => {
    if (!room || !me || me.sid !== socket.id) return;
    me.connected = false;
    me.sid = null;
    me.lastSeen = Date.now();
    socket.to(room.code).emit('playerUpdate', pub(me));
  });
});

load();
server.listen(PORT, () => console.log(`Мурр & Мяу запущен: http://localhost:${PORT}`));
