const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: 1024,
  height: 600,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  physics: {
    default: 'arcade',
    arcade: { debug: false }
  },
  scene: {
    preload: preload,
    create: create,
    update: update
  }
};

const game = new Phaser.Game(config);

let socket;
let myId = null;
let cats = {};
let yarns = {};
let score = 0;
let inCozyRoom = false;

// UI элементы
let scoreText;
let cozyBtnContainer;
let simsControlsContainer;
let bgImage;
let cozyRoomOverlay;

// Виртуальный джойстик
let joystick = {
  active: false,
  startX: 0,
  startY: 0,
  currX: 0,
  currY: 0,
  base: null,
  thumb: null,
  vector: new Phaser.Math.Vector2(0, 0)
};

function preload() {
  // Загружаем прикрепленную картинку целиком
  this.load.image('cats_image', 'cats.JPG');
}

function create() {
  const scene = this;
  socket = io();

  // 1. Фон комнаты (используем ту же картинку на заднем плане с легким затемнением)
  bgImage = this.add.image(512, 300, 'cats_image').setDisplaySize(1024, 600).setAlpha(0.35);

  // Оверлей для режима Sims ("Уютная комната" вид сверху)
  cozyRoomOverlay = this.add.graphics();
  cozyRoomOverlay.fillStyle(0x2c1e16, 0.92);
  cozyRoomOverlay.fillRect(0, 0, 1024, 600);
  // Рисуем уютный ковер в центре комнаты
  cozyRoomOverlay.fillStyle(0x8e44ad, 0.4);
  cozyRoomOverlay.fillEllipse(512, 320, 650, 380);
  cozyRoomOverlay.lineStyle(6, 0xf1c40f, 0.6);
  cozyRoomOverlay.strokeEllipse(512, 320, 650, 380);
  cozyRoomOverlay.setVisible(false);

  // 2. Создаем графику для виртуального джойстика
  joystick.base = this.add.circle(0, 0, 55, 0xffffff, 0.15).setStrokeStyle(2, 0xffffff, 0.4).setVisible(false).setDepth(100);
  joystick.thumb = this.add.circle(0, 0, 25, 0xf1c40f, 0.6).setVisible(false).setDepth(101);

  // Обработка касаний экрана (мультитач для телефона)
  this.input.on('pointerdown', (pointer) => {
    // Игнорируем нажатия по кнопкам интерфейса
    if (pointer.y < 90 && pointer.x > 750) return;
    if (inCozyRoom && pointer.y > 500) return;

    joystick.active = true;
    joystick.startX = pointer.x;
    joystick.startY = pointer.y;
    joystick.currX = pointer.x;
    joystick.currY = pointer.y;

    joystick.base.setPosition(pointer.x, pointer.y).setVisible(true);
    joystick.thumb.setPosition(pointer.x, pointer.y).setVisible(true);
  });

  this.input.on('pointermove', (pointer) => {
    if (!joystick.active) return;

    const maxDist = 55;
    const dx = pointer.x - joystick.startX;
    const dy = pointer.y - joystick.startY;
    const dist = Math.hypot(dx, dy);

    if (dist > maxDist) {
      const angle = Math.atan2(dy, dx);
      joystick.currX = joystick.startX + Math.cos(angle) * maxDist;
      joystick.currY = joystick.startY + Math.sin(angle) * maxDist;
    } else {
      joystick.currX = pointer.x;
      joystick.currY = pointer.y;
    }

    joystick.thumb.setPosition(joystick.currX, joystick.currY);
    joystick.vector.set(
      (joystick.currX - joystick.startX) / maxDist,
      (joystick.currY - joystick.startY) / maxDist
    );
  });

  this.input.on('pointerup', () => {
    joystick.active = false;
    joystick.base.setVisible(false);
    joystick.thumb.setVisible(false);
    joystick.vector.set(0, 0);
  });

  // 3. Интерфейс в стиле скриншота (Правый нижний угол: SCORE)
  createScoreUI(this);

  // 4. Кнопка "Уютная комната" (появляется при сборе >= 5 клубков)
  createCozyRoomButton(this);

  // 5. Панель действий Sims (Сидеть / Мурчать / Выйти)
  createSimsControls(this);

  // 6. Сетевые события Socket.io
  socket.on('init', (data) => {
    myId = data.id;
    score = data.score;
    updateScoreDisplay();

    // Спавним всех игроков
    Object.values(data.players).forEach(p => spawnCat(scene, p));

    // Спавним клубки
    data.yarnBalls.forEach(y => spawnYarnGraphic(scene, y));
  });

  socket.on('playerJoined', (playerData) => {
    spawnCat(scene, playerData);
  });

  socket.on('playerMoved', (playerData) => {
    const catObj = cats[playerData.id];
    if (catObj && playerData.id !== myId) {
      catObj.targetX = playerData.x;
      catObj.targetY = playerData.y;
      catObj.sprite.setFlipX(playerData.flipX);
      catObj.targetAngle = playerData.angle;
    }
  });

  socket.on('yarnUpdated', (data) => {
    if (yarns[data.removedId]) {
      yarns[data.removedId].destroy();
      delete yarns[data.removedId];
    }
    spawnYarnGraphic(scene, data.newYarn);
    score = data.score;
    updateScoreDisplay();
  });

  socket.on('roomChanged', (data) => {
    if (data.id === myId) {
      inCozyRoom = data.inCozyRoom;
      cozyRoomOverlay.setVisible(inCozyRoom);
      simsControlsContainer.setVisible(inCozyRoom);
      // Прячем клубки в уютной комнате
      Object.values(yarns).forEach(y => y.setVisible(!inCozyRoom));
    }
  });

  socket.on('playerAction', (data) => {
    const catObj = cats[data.id];
    if (!catObj) return;

    if (data.action === 'sit') {
      catObj.isSitting = data.value;
      // При сидении кот прижимается к полу
      catObj.sprite.setScale(catObj.baseScaleX, data.value ? catObj.baseScaleY * 0.82 : catObj.baseScaleY);
    } else if (data.action === 'purr') {
      triggerPurrEffect(scene, catObj);
    }
  });

  socket.on('playerLeft', (id) => {
    if (cats[id]) {
      cats[id].container.destroy();
      delete cats[id];
    }
  });
}

function update(time, delta) {
  const dt = delta / 1000;
  const speed = 280;

  Object.values(cats).forEach(catObj => {
    const isMe = catObj.id === myId;

    if (isMe) {
      // Движение локального игрока от виртуального джойстика
      if (!catObj.isSitting && (Math.abs(joystick.vector.x) > 0.05 || Math.abs(joystick.vector.y) > 0.05)) {
        catObj.container.x += joystick.vector.x * speed * dt;
        catObj.container.y += joystick.vector.y * speed * dt;

        // Ограничение экраном
        catObj.container.x = Phaser.Math.Clamp(catObj.container.x, 70, 954);
        catObj.container.y = Phaser.Math.Clamp(catObj.container.y, 90, 520);

        // Плавное отзеркаливание (flipX)
        // Черный кот изначально смотрит вправо, рыжий влево
        if (catObj.type === 'black_cat') {
          if (joystick.vector.x < -0.1) catObj.sprite.setFlipX(true);
          if (joystick.vector.x > 0.1) catObj.sprite.setFlipX(false);
        } else {
          if (joystick.vector.x > 0.1) catObj.sprite.setFlipX(true);
          if (joystick.vector.x < -0.1) catObj.sprite.setFlipX(false);
        }

        // Наклон в сторону полета
        catObj.targetAngle = joystick.vector.x * 18;
      } else {
        catObj.targetAngle = 0;
      }

      // Проверка столкновения с клубками (только вне уютной комнаты)
      if (!inCozyRoom) {
        Object.keys(yarns).forEach(yarnId => {
          const yarn = yarns[yarnId];
          const dist = Phaser.Math.Distance.Between(catObj.container.x, catObj.container.y, yarn.x, yarn.y);
          if (dist < 65) {
            socket.emit('collectYarn', yarnId);
            // Локально сразу удаляем, чтобы не дублировать запрос
            yarn.destroy();
            delete yarns[yarnId];
          }
        });
      }

      // Отправка координат на сервер
      socket.emit('playerMove', {
        x: catObj.container.x,
        y: catObj.container.y,
        flipX: catObj.sprite.flipX,
        angle: catObj.targetAngle
      });

    } else {
      // Плавная интерполяция другого игрока
      catObj.container.x = Phaser.Math.Linear(catObj.container.x, catObj.targetX, 0.2);
      catObj.container.y = Phaser.Math.Linear(catObj.container.y, catObj.targetY, 0.2);
    }

    // Механика "Парения/Полет": синусоидальное покачивание + плавный наклон
    catObj.sprite.angle = Phaser.Math.Linear(catObj.sprite.angle, catObj.targetAngle, 0.15);

    if (!catObj.isSitting) {
      const hoverOffset = Math.sin(time * 0.005 + catObj.phase) * 8;
      catObj.sprite.y = hoverOffset;
    } else {
      catObj.sprite.y = 12;
    }
  });
}

// --- ФУНКЦИИ СОЗДАНИЯ ОБЪЕКТОВ ---

function spawnCat(scene, data) {
  if (cats[data.id]) return;

  const tex = scene.textures.get('cats_image').getSourceImage();
  const fullW = tex.width;
  const fullH = tex.height;
  const halfW = fullW / 2;

  const container = scene.add.container(data.x, data.y).setDepth(20);
  const sprite = scene.add.sprite(0, 0, 'cats_image');

  // ОБРЕЗКА ЧЕРЕЗ setCrop() ПО УСЛОВИЮ:
  // Левая половина (0 .. halfW) -> Черный кот
  // Правая половина (halfW .. fullW) -> Рыжий кот
  if (data.type === 'black_cat') {
    sprite.setCrop(0, 0, halfW, fullH);
    // Смещаем центр спрайта, чтобы обрезанный кот был ровно в центре контейнера
    sprite.setOrigin(0.25, 0.55);
  } else {
    sprite.setCrop(halfW, 0, halfW, fullH);
    sprite.setOrigin(0.75, 0.55);
  }

  // Масштабируем под размер экрана игры
  const scaleFactor = 0.36;
  sprite.setScale(scaleFactor);

  // Метка игрока над головой
  const labelText = data.id === myId ? 'ВЫ' : (data.type === 'black_cat' ? 'Игрок 1' : 'Игрок 2');
  const label = scene.add.text(0, -85, labelText, {
    fontFamily: 'monospace',
    fontSize: '16px',
    fontStyle: 'bold',
    color: '#ffffff',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: { x: 6, y: 2 }
  }).setOrigin(0.5);

  container.add([sprite, label]);

  cats[data.id] = {
    id: data.id,
    type: data.type,
    container: container,
    sprite: sprite,
    baseScaleX: scaleFactor,
    baseScaleY: scaleFactor,
    targetX: data.x,
    targetY: data.y,
    targetAngle: 0,
    isSitting: data.isSitting || false,
    phase: Math.random() * Math.PI * 2
  };
}

function spawnYarnGraphic(scene, data) {
  if (yarns[data.id]) return;

  const container = scene.add.container(data.x, data.y).setDepth(10);
  const g = scene.add.graphics();

  // Рисуем клубок пряжи (круг + нитки)
  g.fillStyle(data.color, 1);
  g.fillCircle(0, 0, 18);
  g.lineStyle(2, 0x2c1e16, 0.8);
  g.strokeCircle(0, 0, 18);
  g.beginPath();
  g.moveTo(-12, -8);
  g.lineTo(12, 8);
  g.moveTo(-8, 12);
  g.lineTo(10, -10);
  g.moveTo(15, 10);
  g.lineTo(26, 18); // Хвостик нитки
  g.strokePath();

  container.add(g);
  container.setVisible(!inCozyRoom);

  // Легкая анимация пульсации клубка
  scene.tweens.add({
    targets: container,
    scale: 1.15,
    duration: 700,
    yoyo: true,
    repeat: -1
  });

  yarns[data.id] = container;
}

// --- UI И РЕЖИМ SIMS ---

function createScoreUI(scene) {
  const uiContainer = scene.add.container(860, 540).setDepth(200);

  const bg = scene.add.graphics();
  bg.fillStyle(0x141210, 0.85);
  bg.fillRoundedRect(0, 0, 145, 45, 6);
  bg.lineStyle(2, 0x8c7b6b, 1);
  bg.strokeRoundedRect(0, 0, 145, 45, 6);

  scoreText = scene.add.text(14, 12, 'SCORE: 0000', {
    fontFamily: 'Courier New, monospace',
    fontSize: '16px',
    fontStyle: 'bold',
    color: '#f1c40f'
  });

  uiContainer.add([bg, scoreText]);
}

function updateScoreDisplay() {
  const formatted = String(score).padStart(4, '0');
  scoreText.setText(`SCORE: ${formatted}`);

  // Если собрано 5 или больше клубков — открываем кнопку "Уютная комната"
  if (score >= 5 && cozyBtnContainer) {
    cozyBtnContainer.setVisible(true);
  }
}

function createCozyRoomButton(scene) {
  cozyBtnContainer = scene.add.container(890, 45).setDepth(200).setVisible(false);

  const btnBg = scene.add.rectangle(0, 0, 220, 46, 0x27ae60, 0.9)
    .setStrokeStyle(2, 0xf1c40f)
    .setInteractive({ useHandCursor: true });

  const btnText = scene.add.text(0, 0, '🏠 Уютная комната', {
    fontFamily: 'sans-serif',
    fontSize: '16px',
    fontStyle: 'bold',
    color: '#ffffff'
  }).setOrigin(0.5);

  btnBg.on('pointerdown', () => {
    socket.emit('toggleCozyRoom', !inCozyRoom);
  });

  cozyBtnContainer.add([btnBg, btnText]);
}

function createSimsControls(scene) {
  simsControlsContainer = scene.add.container(350, 545).setDepth(200).setVisible(false);

  // Кнопка "Сидеть"
  const sitBg = scene.add.rectangle(-110, 0, 160, 44, 0x34495e, 0.95)
    .setStrokeStyle(2, 0xffffff)
    .setInteractive();
  const sitTxt = scene.add.text(-110, 0, '🐾 Сидеть', { fontSize: '16px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);

  sitBg.on('pointerdown', () => {
    socket.emit('toggleSit');
  });

  // Кнопка "Мурчать"
  const purrBg = scene.add.rectangle(80, 0, 160, 44, 0xe84393, 0.95)
    .setStrokeStyle(2, 0xffffff)
    .setInteractive();
  const purrTxt = scene.add.text(80, 0, '💖 Мурчать', { fontSize: '16px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);

  purrBg.on('pointerdown', () => {
    socket.emit('purr');
  });

  simsControlsContainer.add([sitBg, sitTxt, purrBg, purrTxt]);
}

function triggerPurrEffect(scene, catObj) {
  const x = catObj.container.x;
  const y = catObj.container.y - 90;

  const purrGroup = scene.add.container(x, y).setDepth(150);

  const heart = scene.add.text(0, -25, '❤️', { fontSize: '28px' }).setOrigin(0.5);
  const text = scene.add.text(0, 5, 'Мурр!', {
    fontFamily: 'sans-serif',
    fontSize: '18px',
    fontStyle: 'bold',
    color: '#ff9ff3',
    stroke: '#000000',
    strokeThickness: 3
  }).setOrigin(0.5);

  purrGroup.add([heart, text]);

  scene.tweens.add({
    targets: purrGroup,
    y: y - 55,
    alpha: 0,
    duration: 1500,
    ease: 'Power1',
    onComplete: () => purrGroup.destroy()
  });
}
