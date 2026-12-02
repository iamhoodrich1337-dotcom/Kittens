const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

const players = {};
let yarnBalls = [];
let sharedScore = 0;

function spawnYarn() {
  return {
    id: Math.random().toString(36).substring(2, 9),
    x: Math.floor(Math.random() * 800) + 100,
    y: Math.floor(Math.random() * 450) + 100,
    color: Math.random() > 0.5 ? 0xe74c3c : 0xf1c40f
  };
}

// Генерируем начальные 5 клубков
for (let i = 0; i < 5; i++) {
  yarnBalls.push(spawnYarn());
}

io.on('connection', (socket) => {
  console.log(`Подключился игрок: ${socket.id}`);

  // Определяем роль: первый зашедший -> black_cat, второй -> orange_cat
  const existingTypes = Object.values(players).map(p => p.type);
  const catType = !existingTypes.includes('black_cat') ? 'black_cat' : 'orange_cat';

  players[socket.id] = {
    id: socket.id,
    type: catType,
    x: catType === 'black_cat' ? 350 : 650,
    y: 350,
    flipX: false,
    angle: 0,
    isSitting: false,
    isPurring: false,
    inCozyRoom: false
  };

  // Отправляем текущее состояние новому игроку
  socket.emit('init', {
    id: socket.id,
    players,
    yarnBalls,
    score: sharedScore
  });

  // Оповещаем остальных о новом игроке
  socket.broadcast.emit('playerJoined', players[socket.id]);

  // Синхронизация движения и наклонов
  socket.on('playerMove', (data) => {
    if (players[socket.id]) {
      players[socket.id].x = data.x;
      players[socket.id].y = data.y;
      players[socket.id].flipX = data.flipX;
      players[socket.id].angle = data.angle;
      socket.broadcast.emit('playerMoved', players[socket.id]);
    }
  });

  // Сбор клубка пряжи
  socket.on('collectYarn', (yarnId) => {
    const index = yarnBalls.findIndex(y => y.id === yarnId);
    if (index !== -1) {
      yarnBalls.splice(index, 1);
      sharedScore += 1;
      const newYarn = spawnYarn();
      yarnBalls.push(newYarn);

      io.emit('yarnUpdated', {
        removedId: yarnId,
        newYarn: newYarn,
        score: sharedScore
      });
    }
  });

  // Переход в режим "Уютная комната" (Sims)
  socket.on('toggleCozyRoom', (state) => {
    if (players[socket.id]) {
      players[socket.id].inCozyRoom = state;
      players[socket.id].isSitting = false;
      io.emit('roomChanged', { id: socket.id, inCozyRoom: state });
    }
  });

  // Действия Sims: сесть / встать
  socket.on('toggleSit', () => {
    if (players[socket.id]) {
      players[socket.id].isSitting = !players[socket.id].isSitting;
      io.emit('playerAction', {
        id: socket.id,
        action: 'sit',
        value: players[socket.id].isSitting
      });
    }
  });

  // Действия Sims: мурчать
  socket.on('purr', () => {
    if (players[socket.id]) {
      io.emit('playerAction', {
        id: socket.id,
        action: 'purr'
      });
    }
  });

  socket.on('disconnect', () => {
    console.log(`Отключился игрок: ${socket.id}`);
    delete players[socket.id];
    io.emit('playerLeft', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
});
