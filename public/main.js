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
let hasCatsTexture = false;

let scoreText;
let cozyBtnContainer;
let simsControlsContainer;
let cozyRoomOverlay;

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
  this.load.image('cats_image', 'cats.jpg');

  this.load.on('filecomplete-image-cats_image', () => {
    hasCatsTexture = true;
  });

  this.load.on('loaderror', (file) => {
    if (file.key === 'cats_image') {
      console.error('Не удалось загрузить public/cats.jpg');
      hasCatsTexture = false;
    }
  });
}

function create() {
  const scene = this;
  socket = io();

  // Игровой фон (небо/арена полёта с мягкими облаками и горизонтом)
  drawSkyArena(this);

  // Оверлей для режима "Уютная комната" (вид сверху)
  cozyRoomOverlay = this.add.graphics().setDepth(5);
  cozyRoomOverlay.fillStyle(0x2b1d14, 0.96);
  cozyRoomOverlay.fillRect(0, 0, 1024, 600);
  cozyRoomOverlay.fillStyle(0x4a3222, 1);
  cozyRoomOverlay.fillRoundedRect(90, 70, 844, 460, 24);
  cozyRoomOverlay.fillStyle(0x7d3c98, 0.55);
  cozyRoomOverlay.fillEllipse(512, 310, 560, 300);
  cozyRoomOverlay.lineStyle(5, 0xf1c40f, 0.7);
  cozyRoomOverlay.strokeEllipse(512, 310, 560, 300);
  cozyRoomOverlay.setVisible(false);

  // Виртуальный джойстик
  joystick.base = this.add.circle(0, 0, 55, 0xffffff, 0.15).setStrokeStyle(2, 0xffffff, 0.45).setVisible(false).setDepth(100);
  joystick.thumb = this.add.circle(0, 0, 25, 0xf1c40f, 0.7).setVisible(false).setDepth(101);

  this.input.on('pointerdown', (pointer) => {
    if (pointer.y < 85 && pointer.x > 740) return;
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

  createScoreUI(this);
  createCozyRoomButton(this);
  createSimsControls(this);

  socket.on('init', (data) => {
    myId = data.id;
    score = data.score;
    updateScoreDisplay();

    Object.values(data.players).forEach(p => spawnCat(scene, p));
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
      Object.values(yarns).forEach(y => y.setVisible(!inCozyRoom));
    }
  });

  socket.on('playerAction', (data) => {
    const catObj = cats[data.id];
    if (!catObj) return;

    if (data.action === 'sit') {
      catObj.isSitting = data.value;
      catObj.sprite.setScale(
        catObj.baseScaleX,
        data.value ? catObj.baseScaleY * 0.82 : catObj.baseScaleY
      );
    } else if (data.action === 'purr') {
      triggerPurrEffect(scene, catObj);
    }
  });

  socket.on('playerLeft', (id) => {
    if (cats[id]) {
      cats[id].container.destroy();
      if (cats[id].maskShape) cats[id].maskShape.destroy();
      delete cats[id];
    }
  });
}

function drawSkyArena(scene) {
  const g = scene.add.graphics().setDepth(0);
  g.fillGradientStyle(0x1b263b, 0x1b263b, 0x415a77, 0x415a77, 1);
  g.fillRect(0, 0, 1024, 600);

  // Мягкие облака
  g.fillStyle(0xe0e1dd, 0.14);
  g.fillEllipse(200, 140, 220, 65);
  g.fillEllipse(780, 180, 260, 75);
  g.fillEllipse(520, 460, 300, 80);
}

function update(time, delta) {
  const dt = delta / 1000;
  const speed = 290;

  Object.values(cats).forEach(catObj => {
    const isMe = catObj.id === myId;

    if (isMe) {
      if (!catObj.isSitting && (Math.abs(joystick.vector.x) > 0.05 || Math.abs(joystick.vector.y) > 0.05)) {
        catObj.container.x += joystick.vector.x * speed * dt;
        catObj.container.y += joystick.vector.y * speed * dt;

        catObj.container.x = Phaser.Math.Clamp(catObj.container.x, 90, 934);
        catObj.container.y = Phaser.Math.Clamp(catObj.container.y, 110, 500);

        if (catObj.type === 'black_cat') {
          if (joystick.vector.x < -0.1) catObj.sprite.setFlipX(true);
          if (joystick.vector.x > 0.1) catObj.sprite.setFlipX(false);
        } else {
          if (joystick.vector.x > 0.1) catObj.sprite.setFlipX(true);
          if (joystick.vector.x < -0.1) catObj.sprite.setFlipX(false);
        }

        catObj.targetAngle = joystick.vector.x * 16;
      } else {
        catObj.targetAngle = 0;
      }

      if (!inCozyRoom) {
        Object.keys(yarns).forEach(yarnId => {
          const yarn = yarns[yarnId];
          const dist = Phaser.Math.Distance.Between(catObj.container.x, catObj.container.y, yarn.x, yarn.y);
          if (dist < 65) {
            socket.emit('collectYarn', yarnId);
            yarn.destroy();
            delete yarns[yarnId];
          }
        });
      }

      socket.emit('playerMove', {
        x: catObj.container.x,
        y: catObj.container.y,
        flipX: catObj.sprite.flipX,
        angle: catObj.targetAngle
      });
    } else {
      catObj.container.x = Phaser.Math.Linear(catObj.container.x, catObj.targetX, 0.22);
      catObj.container.y = Phaser.Math.Linear(catObj.container.y, catObj.targetY, 0.22);
    }

    catObj.sprite.angle = Phaser.Math.Linear(catObj.sprite.angle, catObj.targetAngle, 0.15);

    if (!catObj.isSitting) {
      const hoverOffset = Math.sin(time * 0.005 + catObj.phase) * 8;
      catObj.sprite.y = hoverOffset;
    } else {
      catObj.sprite.y = 10;
    }

    // Держим геометрическую маску синхронно с кошкой
    if (catObj.maskShape) {
      catObj.maskShape.setPosition(catObj.container.x, catObj.container.y + catObj.sprite.y);
      catObj.maskShape.setAngle(catObj.sprite.angle);
    }
  });
}

function spawnCat(scene, data) {
  if (cats[data.id]) return;

  const container = scene.add.container(data.x, data.y).setDepth(20);
  let sprite;
  let maskShape = null;
  const scaleFactor = 0.34;

  if (hasCatsTexture) {
    const tex = scene.textures.get('cats_image').getSourceImage();
    const fullW = tex.width;
    const fullH = tex.height;
    const halfW = Math.floor(fullW / 2);

    sprite = scene.add.sprite(0, 0, 'cats_image');

    if (data.type === 'black_cat') {
      sprite.setCrop(0, 0, halfW, fullH);
      // Центрируем область левого кота
      sprite.setPosition(halfW * 0.22 * scaleFactor, 0);
    } else {
      sprite.setCrop(halfW, 0, fullW - halfW, fullH);
      // Центрируем область правого кота
      sprite.setPosition(-halfW * 0.22 * scaleFactor, 0);
    }

    sprite.setScale(scaleFactor);

    // Овальная маска вокруг кота, чтобы не торчали прямоугольные края комнаты
    maskShape = scene.make.graphics({ x: data.x, y: data.y, add: false });
    maskShape.fillStyle(0xffffff);
    maskShape.fillEllipse(0, 0, 125, 145);
    const mask = maskShape.createGeometryMask();
    sprite.setMask(mask);
  } else {
    sprite = scene.add.circle(0, 0, 34, data.type === 'black_cat' ? 0x222222 : 0xe67e22);
    sprite.setFlipX = () => {};
  }

  const labelText = data.id === myId ? 'ВЫ' : (data.type === 'black_cat' ? 'Игрок 1' : 'Игрок 2');
  const label = scene.add.text(0, -88, labelText, {
    fontFamily: 'monospace',
    fontSize: '15px',
    fontStyle: 'bold',
    color: '#ffffff',
    backgroundColor: 'rgba(0,0,0,0.65)',
    padding: { x: 6, y: 2 }
  }).setOrigin(0.5);

  container.add([sprite, label]);

  cats[data.id] = {
    id: data.id,
    type: data.type,
    container: container,
    sprite: sprite,
    maskShape: maskShape,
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
  g.lineTo(26, 18);
  g.strokePath();

  container.add(g);
  container.setVisible(!inCozyRoom);

  scene.tweens.add({
    targets: container,
    scale: 1.15,
    duration: 700,
    yoyo: true,
    repeat: -1
  });

  yarns[data.id] = container;
}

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

  const sitBg = scene.add.rectangle(-110, 0, 160, 44, 0x34495e, 0.95)
    .setStrokeStyle(2, 0xffffff)
    .setInteractive();
  const sitTxt = scene.add.text(-110, 0, '🐾 Сидеть', { fontSize: '16px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);

  sitBg.on('pointerdown', () => {
    socket.emit('toggleSit');
  });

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
