const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname, 'public')));

const SHOP = {
  rug:      { name: 'Ковёр',         icon: '🟪', price: 15 },
  plant:    { name: 'Растение',      icon: '🪴', price: 20 },
  frame:    { name: 'Рамочка',       icon: '🖼️', price: 25 },
  bed:      { name: 'Лежанка',       icon: '🛏️', price: 40 },
  lamp:     { name: 'Лампа',         icon: '💡', price: 50 },
  sofa:     { name: 'Диван',         icon: '🛋️', price: 90 },
  aquarium: { name: 'Аквариум',      icon: '🐠', price: 150 },
  lights:   { name: 'Гирлянда',      icon: '✨', price: 180 },
  bookshelf:{ name: 'Шкаф с книгами',icon: '📚', price: 250 },
  piano:    { name: 'Пианино',       icon: '🎹', price: 800 },
  fireplace:{ name: 'Камин',         icon: '🔥', price: 1200 },
  console:  { name: 'Приставка',     icon: '🎮', price: 2000 },
  balloon:  { name: 'Воздушный шар', icon: '🎈', price: 6000 },
  castle:   { name: 'Замок',         icon: '🏰', price: 10000 },
};

// ─── СОХРАНЕНИЕ В ФАЙЛ ───
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
const DB_FILE = path.join(DATA_DIR, 'rooms.json');

let rooms = {};
if (fs.existsSync(DB_FILE)) {
  try {
    rooms = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    // Восстанавливаем таймеры появления клубков для загруженных комнат
    Object.values(rooms).forEach(r => { if (!r.yarnTimer) startYarnSpawner(r); });
  } catch (e) { console.error('Ошибка загрузки БД:', e); }
}

let saveTimeout = null;
function saveDB() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    fs.writeFile(DB_FILE, JSON.stringify(rooms, null, 2), (err) => {
      if (err) console.error('Ошибка сохранения БД:', err);
    });
  }, 2000); // Сохраняем не чаще раза в 2 секунды (чтобы не нагружать диск)
}
// ─────────────────────────

function getRoom(code) {
  if (!rooms[code]) {
    rooms[code] = {
      code,
      players: {},
      yarns: [],
      coins: 0,
      decor: {},
      yarnTimer: null
    };
    saveDB();
  }
  if (!rooms[code].yarnTimer) {
    startYarnSpawner(rooms[code]);
  }
  return rooms[code];
}

function startYarnSpawner(room) {
  room.yarnTimer = setInterval(() => {
    if (Object.values(room.players).filter(p => p.connected).length === 0) return;
    if (room.yarns.length >= 6) return;
    
    const yarn = {
      id: Math.random().toString(36).substr(2, 9),
      x: 100 + Math.random() * 760,
      y: 320 + Math.random() * 160,
      c: Math.floor(Math.random() * 4)
    };
    room.yarns.push(yarn);
    io.to(room.code).emit('yarnSpawn', yarn);
  }, 15000);
}

io.on('connection', (socket) => {
  let currentRoom = null;
  let myId = null;

  socket.on('join', (data, callback) => {
    const { code, name, token, pref } = data;
    currentRoom = code;
    myId = token;
    socket.join(code);

    const room = getRoom(code);
    
    let slot = pref === -1 ? (Object.keys(room.players).length === 0 ? 0 : 1) : pref;
    if (Object.values(room.players).some(p => p.slot === slot && p.connected)) {
      slot = slot === 0 ? 1 : 0;
    }

    const player = {
      id: myId, name: name || 'Котик', slot: slot, x: 480, y: 400,
      scene: 'yard', facing: 1, connected: true
    };
    room.players[myId] = player;
    saveDB();

    callback({
      ok: true, you: myId,
      state: {
        players: Object.values(room.players),
        yarns: room.yarns,
        coins: room.coins,
        collected: 0, hugs: 0,
        decor: room.decor, shop: SHOP, code: room.code
      }
    });

    socket.to(code).emit('playerUpdate', player);
  });

  socket.on('move', (d) => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom].players[myId]) return;
    const p = rooms[currentRoom].players[myId];
    p.x = d.x; p.y = d.y; p.facing = d.f;
    socket.to(currentRoom).emit('move', { id: myId, x: d.x, y: d.y, f: d.f });
  });

  socket.on('enter', () => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom].players[myId]) return;
    const p = rooms[currentRoom].players[myId];
    if (p.scene === 'yard') { p.scene = 'home'; p.x = 480; p.y = 400; }
    else { p.scene = 'yard'; p.x = 880; p.y = 400; }
    saveDB();
    io.to(currentRoom).emit('sceneChanged', { id: myId, scene: p.scene, x: p.x, y: p.y });
  });

  socket.on('flySky', () => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom].players[myId]) return;
    const p = rooms[currentRoom].players[myId];
    p.scene = p.scene === 'sky' ? 'yard' : 'sky';
    p.x = 480; p.y = 400;
    saveDB();
    io.to(currentRoom).emit('sceneChanged', { id: myId, scene: p.scene, x: p.x, y: p.y });
  });

  socket.on('collect', (d) => {
    if (!currentRoom || !rooms[currentRoom]) return;
    const room = rooms[currentRoom];
    if (d.kind === 'yarn') {
      const idx = room.yarns.findIndex(y => y.id === d.id);
      if (idx !== -1) {
        const y = room.yarns[idx];
        room.yarns.splice(idx, 1);
        room.coins += 1;
        saveDB();
        io.to(currentRoom).emit('collected', { kind: 'yarn', id: d.id, x: y.x, y: y.y, value: 1, coins: room.coins, by: myId });
      }
    }
  });

  socket.on('emote', (d) => { io.to(currentRoom).emit('emote', { id: myId, kind: d.kind }); });

  socket.on('sit', (d) => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom].players[myId]) return;
    rooms[currentRoom].players[myId].sitting = d.value;
    io.to(currentRoom).emit('sit', { id: myId, value: d.value });
  });

  socket.on('hug', () => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom].players[myId]) return;
    const room = rooms[currentRoom];
    const p = room.players[myId];
    const partner = Object.values(room.players).find(pl => pl.id !== myId && pl.connected);
    if (partner && partner.scene === p.scene) {
      const dist = Math.hypot(partner.x - p.x, partner.y - p.y);
      if (dist < 160) {
        room.coins += 1;
        saveDB();
        io.to(currentRoom).emit('hug', { a: myId, b: partner.id, x: (p.x+partner.x)/2, y: (p.y+partner.y)/2, bonus: 1, coins: room.coins });
      }
    }
  });

  socket.on('buy', (d) => {
    if (!currentRoom || !rooms[currentRoom]) return;
    const room = rooms[currentRoom];
    const item = SHOP[d.id];
    if (item && room.coins >= item.price && !room.decor[d.id]) {
      room.coins -= item.price;
      room.decor[d.id] = true;
      saveDB();
      io.to(currentRoom).emit('bought', { id: d.id, decor: room.decor, coins: room.coins, by: myId });
    }
  });

  socket.on('questClaim', (d) => {
    if (!currentRoom || !rooms[currentRoom]) return;
    const room = rooms[currentRoom];
    room.coins += d.reward;
    saveDB();
    io.to(currentRoom).emit('coinsUpdate', { coins: room.coins });
  });

  socket.on('disconnect', () => {
    if (currentRoom && rooms[currentRoom] && rooms[currentRoom].players[myId]) {
      rooms[currentRoom].players[myId].connected = false;
      saveDB();
      io.to(currentRoom).emit('playerUpdate', rooms[currentRoom].players[myId]);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
