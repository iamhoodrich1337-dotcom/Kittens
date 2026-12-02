'use strict';
/**
 * Вся графика рисуется кодом: коты, двор, дом, мебель, клубки.
 * Никаких внешних картинок (кроме фото в рамке и фона меню).
 */
const Art = (() => {
  const W = 960, H = 540, TAU = Math.PI * 2;

  const mulberry = (a) => () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  const fillStroke = (c, fill, stroke, lw) => {
    c.fillStyle = fill; 
    c.fill();
    if (stroke) { 
      c.strokeStyle = stroke; 
      c.lineWidth = lw || 3; 
      c.lineJoin = 'round'; 
      c.stroke(); 
    }
  };

  /* ───────────── Коты ───────────── */

  const OUT = '#2a1a12';
  const PAL = [
    { // чёрный
      body: '#33323c', body2: '#444352', stripe: null, chest: null, ear: '#c98f95',
      eye: '#8a5430', pupil: '#120d0d', nose: '#d98a94', whisk: '#e9e1d2', paw: '#33323c',
      tag: 'bell', rim: '#6d6b80',
    },
    { // рыжий
      body: '#f2a147', body2: '#f7bd70', stripe: '#cf6a22', chest: '#fff1db', ear: '#f4a8a8',
      eye: '#5fc650', pupil: '#14300f', nose: '#ea8c8c', whisk: '#ffffff', paw: '#fff1db',
      tag: 'fish', rim: null,
    },
  ];

  function leg(c, P, hx, hy, ang, len, col, pawCol) {
    const ex = hx + Math.sin(ang) * len, ey = hy + Math.cos(ang) * len;
    c.lineCap = 'round';
    c.strokeStyle = OUT; c.lineWidth = 12;
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(ex, ey); c.stroke();
    c.strokeStyle = col; c.lineWidth = 7;
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(ex, ey); c.stroke();
    c.beginPath(); c.ellipse(ex + 2, ey - 1.5, 7, 4.6, 0, 0, TAU);
    fillStroke(c, pawCol, OUT, 2.5);
  }

  function ear(c, P, hx, hy, side) {
    c.beginPath();
    c.moveTo(hx + side * 17, hy - 6);
    c.lineTo(hx + side * 15, hy - 33);
    c.lineTo(hx + side * 2, hy - 17);
    c.closePath();
    fillStroke(c, P.body, OUT, 3);
    
    c.beginPath();
    c.moveTo(hx + side * 14, hy - 12);
    c.lineTo(hx + side * 13.5, hy - 26);
    c.lineTo(hx + side * 6, hy - 17);
    c.closePath();
    c.fillStyle = P.ear; c.fill();
  }

  function head(c, P, hx, hy, k, o) {
    c.save();
    c.translate(hx, hy);
    c.scale(k, k);
    ear(c, P, 0, 0, -1);
    ear(c, P, 0, 0, 1);
    
    c.beginPath(); c.arc(0, 0, 19, 0, TAU);
    fillStroke(c, P.body, OUT, 3);
    
    if (P.stripe) {
      c.strokeStyle = P.stripe; c.lineWidth = 2.6; c.lineCap = 'round';
      for (const dx of [-5, 0, 5]) {
        c.beginPath(); c.moveTo(dx, -18); c.lineTo(dx * 0.7, -11); c.stroke();
      }
      c.beginPath(); c.moveTo(-18, -3); c.lineTo(-13, -2); c.moveTo(18, -3); c.lineTo(13, -2); c.stroke();
    }
    if (P.chest) {
      c.beginPath(); c.ellipse(0, 8, 10, 7, 0, 0, TAU); c.fillStyle = P.chest; c.fill();
    }
    
    const blink = o.blink || 0;
    const happy = o.happy > 0;
    for (const ex of [-8, 8]) {
      if (happy || blink > 0.6) {
        c.strokeStyle = OUT; c.lineWidth = 2.4; c.lineCap = 'round';
        c.beginPath();
        if (happy) c.arc(ex, -1, 4.5, Math.PI * 1.1, Math.PI * 1.9);
        else { c.moveTo(ex - 4.5, -1); c.quadraticCurveTo(ex, 2, ex + 4.5, -1); }
        c.stroke();
      } else {
        c.beginPath(); c.ellipse(ex, -1, 5.6, 6.2 * (1 - blink), 0, 0, TAU);
        c.fillStyle = P.eye; c.fill();
        c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke();
        c.beginPath(); c.ellipse(ex + 0.4, -0.6, 2.8, 3.8 * (1 - blink), 0, 0, TAU);
        c.fillStyle = P.pupil; c.fill();
        c.beginPath(); c.arc(ex + 1.8, -3, 1.6, 0, TAU);
        c.fillStyle = '#fff'; c.fill();
      }
    }
    
    c.beginPath(); c.moveTo(-2.6, 5); c.lineTo(2.6, 5); c.lineTo(0, 8); c.closePath();
    fillStroke(c, P.nose, OUT, 1.4);
    c.strokeStyle = OUT; c.lineWidth = 1.5; c.lineCap = 'round';
    if (o.meow > 0) {
      c.beginPath(); c.ellipse(0, 12, 3.4, 4.2, 0, 0, TAU); c.fillStyle = '#7a2b36'; c.fill(); c.stroke();
    } else {
      c.beginPath(); c.moveTo(0, 8); c.lineTo(0, 10.5);
      c.moveTo(-4.5, 11); c.quadraticCurveTo(-2, 13.5, 0, 10.5);
      c.moveTo(4.5, 11); c.quadraticCurveTo(2, 13.5, 0, 10.5); c.stroke();
    }
    
    c.strokeStyle = P.whisk; c.lineWidth = 1.1;
    for (const s of [-1, 1]) {
      for (const dy of [-1, 3]) {
        c.beginPath(); c.moveTo(s * 9, 8 + dy * 0.6); c.lineTo(s * 24, 6 + dy * 2.4); c.stroke();
      }
    }
    
    c.beginPath(); c.moveTo(-14, 12); c.quadraticCurveTo(0, 29, 14, 12);
    c.strokeStyle = OUT; c.lineWidth = 7; c.stroke();
    c.strokeStyle = '#9a6240'; c.lineWidth = 4.2; c.stroke();
    
    if (P.tag === 'bell') {
      c.beginPath(); c.arc(0, 21.5, 4.6, 0, TAU); fillStroke(c, '#f4c542', OUT, 1.6);
      c.beginPath(); c.moveTo(-2.5, 22.8); c.lineTo(2.5, 22.8); c.strokeStyle = OUT; c.lineWidth = 1.1; c.stroke();
    } else {
      c.beginPath(); c.ellipse(0, 22, 6, 4.4, 0, 0, TAU); fillStroke(c, '#c9d1d6', OUT, 1.6);
      c.beginPath(); c.moveTo(-3, 22); c.lineTo(2, 22); c.lineTo(3.8, 20.6); c.moveTo(2, 22); c.lineTo(3.8, 23.4);
      c.strokeStyle = '#5b6a73'; c.lineWidth = 1; c.stroke();
    }
    c.restore();
  }

  function walkPose(c, P, o) {
    const sp = o.walk, ph = o.phase, t = o.t;
    const bob = Math.abs(Math.sin(ph)) * 3.2 * sp + Math.sin(t * 2.2) * 0.9 * (1 - sp);
    const sw = Math.sin(ph) * 0.62 * sp;
    const dark = P.body2 === P.body ? P.body : shade(P.body, -0.18);
    const hy = -25 - bob;
    
    leg(c, P, -13, hy, -sw, 26, dark, P.chest && P.paw !== P.body ? shade(P.paw, -0.1) : dark);
    leg(c, P, 30, hy, sw, 26, dark, P.chest && P.paw !== P.body ? shade(P.paw, -0.1) : dark);
    
    const wag = Math.sin(t * (sp > 0.1 ? 5 : 2.6) + o.seed) * (sp > 0.1 ? 6 : 10);
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(-30, -36 - bob);
    c.bezierCurveTo(-52, -34 - bob, -64, -52 - bob + wag * 0.5, -56 + wag * 0.4, -78 - bob + wag * 0.3);
    c.strokeStyle = OUT; c.lineWidth = 12; c.stroke();
    c.strokeStyle = P.body; c.lineWidth = 7.5; c.stroke();
    
    if (P.stripe) {
      c.strokeStyle = P.stripe; c.lineWidth = 7.5;
      c.beginPath(); c.moveTo(-57 + wag * 0.4, -70 - bob + wag * 0.3); c.lineTo(-56 + wag * 0.4, -78 - bob + wag * 0.3); c.stroke();
    }
    
    c.beginPath(); c.ellipse(0, -34 - bob, 37, 21, 0, 0, TAU);
    fillStroke(c, P.body, OUT, 3);
    
    if (P.chest) {
      c.beginPath(); c.ellipse(24, -29 - bob, 12, 13, 0, 0, TAU); c.fillStyle = P.chest; c.fill();
    } else {
      c.beginPath(); c.ellipse(-2, -26 - bob, 26, 9, 0, 0, TAU); c.fillStyle = P.body2; c.fill();
    }
    
    if (P.stripe) {
      c.strokeStyle = P.stripe; c.lineWidth = 3.2; c.lineCap = 'round';
      for (const x of [-22, -10, 2, 14]) {
        c.beginPath(); c.moveTo(x, -53 - bob + Math.abs(x) * 0.04); c.quadraticCurveTo(x + 3, -46 - bob, x + 1, -40 - bob); c.stroke();
      }
    }
    
    leg(c, P, -23, hy, sw, 26, P.body, P.paw);
    leg(c, P, 21, hy, -sw, 26, P.body, P.paw);
    head(c, P, 37, -57 - bob, 1, o);
  }

  function sitPose(c, P, o) {
    const t = o.t;
    const br = Math.sin(t * 2) * 1.1;
    const wag = Math.sin(t * 2.4 + o.seed) * 6;
    
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(-20, -8);
    c.bezierCurveTo(-48, -2, -62, -12, -52 + wag * 0.3, -30 + wag * 0.4);
    c.strokeStyle = OUT; c.lineWidth = 12; c.stroke();
    c.strokeStyle = P.body; c.lineWidth = 7.5; c.stroke();
    
    c.beginPath(); c.ellipse(-8, -19, 25, 19, 0, 0, TAU); fillStroke(c, P.body, OUT, 3);
    c.beginPath(); c.ellipse(8, -44 + br * 0.4, 23, 34, -0.12, 0, TAU); fillStroke(c, P.body, OUT, 3);
    
    if (P.chest) { 
      c.beginPath(); c.ellipse(15, -40, 10, 21, -0.1, 0, TAU); c.fillStyle = P.chest; c.fill(); 
    } else { 
      c.beginPath(); c.ellipse(14, -38, 9, 19, -0.1, 0, TAU); c.fillStyle = P.body2; c.fill(); 
    }
    
    if (P.stripe) {
      c.strokeStyle = P.stripe; c.lineWidth = 3.2;
      for (const y of [-58, -46, -34]) { 
        c.beginPath(); c.moveTo(-14, y); c.quadraticCurveTo(-9, y + 2, -6, y + 7); c.stroke(); 
      }
    }
    
    leg(c, P, 10, -32, 0, 30, P.body, P.paw);
    leg(c, P, 25, -32, 0, 30, P.body, P.paw);
    head(c, P, 14, -86 + br, 1.08, o);
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
    r = f(r); g = f(g); b = f(b);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function drawCat(c, o) {
    const P = PAL[o.slot] || PAL[0];
    const sc = o.scale || 1;
    c.save();
    c.translate(o.x, o.y);
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.beginPath(); c.ellipse(0, 2, (o.sitting ? 32 : 46) * sc, 9 * sc, 0, 0, TAU); c.fill();
    c.scale(o.facing * sc, sc);
    if (P.rim) { c.shadowColor = P.rim; c.shadowBlur = 5; }
    if (o.sitting) sitPose(c, P, o); else walkPose(c, P, o);
    c.restore();
  }

  /* ───────────── Предметы ───────────── */

  const YARN_COLORS = [['#e8574d', '#ff8f85'], ['#f1c232', '#ffe083'], ['#5aa9e6', '#9ad0ff'], ['#b77be0', '#d9b0ff']];

  function drawYarn(c, x, y, r, colorIdx, rot, glow) {
    const [base, light] = YARN_COLORS[colorIdx % YARN_COLORS.length];
    c.save();
    c.translate(x, y - r);
    if (glow) { c.shadowColor = base; c.shadowBlur = 16; }
    c.fillStyle = 'rgba(0,0,0,.2)';
    c.beginPath(); c.ellipse(0, r, r * 0.9, r * 0.28, 0, 0, TAU); c.fill();
    c.rotate(rot || 0);
    c.beginPath(); c.arc(0, 0, r, 0, TAU);
    fillStroke(c, base, OUT, 2.4);
    c.shadowBlur = 0;
    c.save(); c.clip();
    c.strokeStyle = light; c.lineWidth = Math.max(1.4, r * 0.1); c.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      c.beginPath(); c.moveTo(-r, i * r * 0.38); c.quadraticCurveTo(0, i * r * 0.38 + r * 0.5, r, i * r * 0.38 - r * 0.1); c.stroke();
    }
    c.strokeStyle = shade(base, -0.25);
    for (let i = -1; i <= 1; i++) {
      c.beginPath(); c.moveTo(i * r * 0.5, -r); c.quadraticCurveTo(i * r * 0.5 + r * 0.45, 0, i * r * 0.5, r); c.stroke();
    }
    c.restore();
    c.beginPath(); c.arc(-r * 0.35, -r * 0.4, r * 0.18, 0, TAU); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill();
    c.rotate(-(rot || 0));
    c.strokeStyle = base; c.lineWidth = Math.max(1.6, r * 0.12);
    c.beginPath(); c.moveTo(r * 0.7, r * 0.7); c.bezierCurveTo(r * 1.3, r * 1.0, r * 1.2, r * 0.3, r * 1.7, r * 0.8); c.stroke();
    c.restore();
  }

  function drawFish(c, x, y, t) {
    c.save();
    c.translate(x, y - 16 + Math.sin(t * 4) * 2);
    c.shadowColor = '#7fd1ff'; c.shadowBlur = 14;
    const wig = Math.sin(t * 8) * 0.12;
    c.rotate(wig);
    c.beginPath(); c.moveTo(-22, 0); c.lineTo(-34, -11); c.lineTo(-32, 0); c.lineTo(-34, 11); c.closePath();
    fillStroke(c, '#4aa3df', OUT, 2.4);
    c.beginPath(); c.ellipse(0, 0, 24, 13, 0, 0, TAU); fillStroke(c, '#7cc8f5', OUT, 2.4);
    c.shadowBlur = 0;
    c.beginPath(); c.ellipse(2, 5, 17, 6, 0, 0, TAU); c.fillStyle = '#d7f0ff'; c.fill();
    c.strokeStyle = '#4aa3df'; c.lineWidth = 1.6;
    for (const dx of [-6, 0, 6]) { c.beginPath(); c.arc(dx, -2, 5, 0.2, 1.3); c.stroke(); }
    c.beginPath(); c.arc(13, -3, 2.6, 0, TAU); c.fillStyle = '#fff'; c.fill();
    c.beginPath(); c.arc(13.6, -3, 1.3, 0, TAU); c.fillStyle = OUT; c.fill();
    c.restore();
  }

  function heart(c, x, y, s, col, a) {
    c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha = a == null ? 1 : a;
    c.beginPath();
    c.moveTo(0, 6);
    c.bezierCurveTo(-14, -4, -8, -16, 0, -8);
    c.bezierCurveTo(8, -16, 14, -4, 0, 6);
    c.closePath();
    c.fillStyle = col || '#ff5f8f'; c.fill();
    c.strokeStyle = 'rgba(120,20,50,.55)'; c.lineWidth = 1.2; c.stroke();
    c.restore();
  }

  function star(c, x, y, r, col, a, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.globalAlpha = a == null ? 1 : a;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 ? r * 0.28 : r;
      const ang = (i / 8) * TAU - Math.PI / 2;
      c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    c.closePath(); c.fillStyle = col || '#fff6a8'; c.fill();
    c.restore();
  }

  function butterfly(c, x, y, t, col) {
    const f = Math.abs(Math.sin(t * 12));
    c.save(); c.translate(x, y);
    c.fillStyle = col;
    for (const s of [-1, 1]) {
      c.beginPath(); c.ellipse(s * 4 * f, -2, 5 * (0.35 + f * 0.65), 6, s * 0.5, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(s * 3 * f, 4, 3.6 * (0.35 + f * 0.65), 4, -s * 0.4, 0, TAU); c.fill();
    }
    c.fillStyle = '#2a1a12'; c.fillRect(-0.8, -5, 1.6, 11);
    c.restore();
  }

  /* ───────────── Двор ───────────── */

  function bakeYard() {
    const cv = document.createElement('canvas');
    cv.width = W * 2; cv.height = H * 2;
    const c = cv.getContext('2d');
    c.scale(2, 2);
    const rnd = mulberry(7);

    c.fillStyle = '#a3d4a0';
    c.beginPath(); c.moveTo(0, 250); c.bezierCurveTo(150, 190, 300, 235, 450, 215);
    c.bezierCurveTo(600, 195, 760, 240, 960, 205); c.lineTo(960, 300); c.lineTo(0, 300); c.fill();
    c.fillStyle = '#86c386';
    c.beginPath(); c.moveTo(0, 275); c.bezierCurveTo(200, 235, 330, 280, 520, 252);
    c.bezierCurveTo(700, 228, 820, 270, 960, 250); c.lineTo(960, 320); c.lineTo(0, 320); c.fill();

    const tree = (x, y, s) => {
      c.fillStyle = '#7a5334'; rr(c, x - 6 * s, y - 40 * s, 12 * s, 44 * s, 4); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
      for (const [dx, dy, r, col] of [[-16, -58, 26, '#4f9b57'], [14, -62, 28, '#5bab5f'], [0, -84, 28, '#67b866']]) {
        c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, TAU); fillStroke(c, col, OUT, 2);
      }
    };
    tree(70, 290, 1.25); tree(210, 278, 0.9); tree(430, 272, 0.8); tree(660, 276, 0.95);

    const g = c.createLinearGradient(0, 285, 0, H);
    g.addColorStop(0, '#86cf7c'); g.addColorStop(1, '#5aa55b');
    c.fillStyle = g; c.fillRect(0, 285, W, H - 285);

    c.fillStyle = '#e4c892';
    c.beginPath(); c.moveTo(760, 338); c.lineTo(905, 338); c.lineTo(960, 470); c.lineTo(520, 470);
    c.bezierCurveTo(640, 430, 720, 380, 760, 338); c.closePath(); c.fill();
    c.fillStyle = '#d3b27a';
    for (let i = 0; i < 26; i++) {
      c.beginPath(); c.ellipse(560 + rnd() * 380, 380 + rnd() * 85, 5 + rnd() * 6, 2.6 + rnd() * 2, 0, 0, TAU); c.fill();
    }

    c.fillStyle = '#f3e6c8';
    const fy = 288;
    for (let x = 0; x < 740; x += 38) {
      rr(c, x + 6, fy - 40, 20, 46, 5); fillStroke(c, '#f6ead0', OUT, 2.2);
      c.beginPath(); c.moveTo(x + 6, fy - 40); c.lineTo(x + 16, fy - 50); c.lineTo(x + 26, fy - 40); c.closePath();
      fillStroke(c, '#f6ead0', OUT, 2.2);
    }
    rr(c, 0, fy - 28, 740, 8, 3); fillStroke(c, '#e7d6b0', OUT, 2);
    rr(c, 0, fy - 8, 740, 8, 3); fillStroke(c, '#e7d6b0', OUT, 2);

    c.fillStyle = '#f7dfb3'; rr(c, 770, 150, 200, 195, 6); fillStroke(c, '#f7dfb3', OUT, 3);
    c.beginPath(); c.moveTo(745, 160); c.lineTo(865, 70); c.lineTo(985, 160); c.closePath();
    fillStroke(c, '#c8553d', OUT, 3);
    c.strokeStyle = '#a8412d'; c.lineWidth = 2;
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(745 + i * 12, 160 - i * 22); c.lineTo(985 - i * 12, 160 - i * 22); c.stroke(); }
    rr(c, 790, 200, 56, 50, 5); fillStroke(c, '#ffe9a8', OUT, 3);
    c.strokeStyle = OUT; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(818, 200); c.lineTo(818, 250); c.moveTo(790, 225); c.lineTo(846, 225); c.stroke();
    rr(c, 784, 250, 68, 8, 3); fillStroke(c, '#8a5a3b', OUT, 2);
    rr(c, 852, 262, 54, 72, 6); fillStroke(c, '#8a5a3b', OUT, 3);
    c.strokeStyle = '#6f4529'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(879, 266); c.lineTo(879, 332); c.stroke();
    c.beginPath(); c.arc(895, 300, 3.4, 0, TAU); c.fillStyle = '#f4c542'; c.fill();
    c.fillStyle = '#c9a36a'; rr(c, 845, 334, 68, 8, 3); c.fill();
    rr(c, 858, 314, 18, 18, 5); fillStroke(c, '#5a3920', OUT, 2);

    const flowerCols = ['#ff8fb1', '#ffd166', '#fff', '#c9a7ff', '#ff9f6e'];
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 900 + 20, y = 305 + rnd() * 215;
      if (x > 520 && y < 475 && y > 335 && x < 960) continue;
      if (rnd() < 0.55) {
        c.strokeStyle = '#4a9a4c'; c.lineWidth = 2; c.lineCap = 'round';
        for (const dx of [-4, 0, 4]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y - 9 - rnd() * 4); c.stroke(); }
      } else {
        c.strokeStyle = '#4a9a4c'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 10); c.stroke();
        c.fillStyle = flowerCols[(rnd() * flowerCols.length) | 0];
        for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.256) * 4, y - 12 + Math.sin(k * 1.256) * 4, 3, 0, TAU); c.fill(); }
        c.beginPath(); c.arc(x, y - 12, 2.2, 0, TAU); c.fillStyle = '#ffd34d'; c.fill();
      }
    }
    c.fillStyle = '#7a5334'; c.fillRect(34, 330, 7, 40);
    rr(c, 22, 312, 34, 22, 6); fillStroke(c, '#4a86c5', OUT, 2.4);
    c.fillStyle = '#e0453a'; c.fillRect(54, 306, 4, 14);
    return cv;
  }

  /* ───────────── Дом ───────────── */

  function bakeHome() {
    const cv = document.createElement('canvas');
    cv.width = W * 2; cv.height = H * 2;
    const c = cv.getContext('2d');
    c.scale(2, 2);
    const rnd = mulberry(21);

    c.fillStyle = '#f3dcb4'; c.fillRect(0, 0, W, 340);
    c.fillStyle = '#eed2a3';
    for (let x = 0; x < W; x += 48) c.fillRect(x, 0, 24, 300);
    c.fillStyle = '#b98558'; c.fillRect(0, 288, W, 56);
    c.fillStyle = '#a2714a';
    for (let x = 0; x < W; x += 80) { rr(c, x + 8, 296, 64, 40, 4); c.fill(); }
    c.fillStyle = '#d8a974'; c.fillRect(0, 282, W, 8);
    const fg = c.createLinearGradient(0, 344, 0, H);
    fg.addColorStop(0, '#c88d5a'); fg.addColorStop(1, '#a8703f');
    c.fillStyle = fg; c.fillRect(0, 344, W, H - 344);
    c.strokeStyle = 'rgba(70,40,20,.32)'; c.lineWidth = 2;
    for (let y = 344, i = 0; y < H; y += 26 + i * 4, i++) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let y = 344, i = 0; y < H; y += 26 + i * 4, i++) {
      const off = (i % 2) * 90;
      for (let x = -off; x < W; x += 180) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 26 + i * 4); c.stroke(); }
    }
    c.fillStyle = '#7d4f2c'; c.fillRect(0, 340, W, 6);

    c.save(); c.globalCompositeOperation = 'destination-out';
    rr(c, 545, 70, 150, 160, 10); c.fill(); c.restore();
    rr(c, 545, 70, 150, 160, 10); c.strokeStyle = '#7d4f2c'; c.lineWidth = 9; c.stroke();
    c.strokeStyle = OUT; c.lineWidth = 2; rr(c, 540, 65, 160, 170, 12); c.stroke();
    c.strokeStyle = '#7d4f2c'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(620, 72); c.lineTo(620, 228); c.moveTo(547, 150); c.lineTo(693, 150); c.stroke();
    rr(c, 530, 228, 180, 12, 4); fillStroke(c, '#a2714a', OUT, 2.2);
    for (const [x, s] of [[520, 1], [720, -1]]) {
      c.beginPath(); c.moveTo(x, 60); c.lineTo(x + s * 38, 60); c.quadraticCurveTo(x + s * 46, 150, x + s * 30, 238);
      c.lineTo(x, 238); c.closePath(); fillStroke(c, '#e58b7a', OUT, 2.4);
      c.strokeStyle = '#c9695a'; c.lineWidth = 2;
      for (const f of [10, 22]) { c.beginPath(); c.moveTo(x + s * f, 62); c.lineTo(x + s * (f + 4), 236); c.stroke(); }
    }
    c.fillStyle = '#7d4f2c'; rr(c, 505, 52, 230, 9, 4); c.fill();

    rr(c, 250, 56, 200, 232, 6); fillStroke(c, '#9a6a42', OUT, 3);
    const bookCols = ['#c0504d', '#4f81bd', '#f2b84b', '#6aa56a', '#8e6bb3', '#e07a5f', '#3d8f8f'];
    for (let r = 0; r < 3; r++) {
      const y = 62 + r * 76;
      rr(c, 258, y, 184, 68, 3); c.fillStyle = '#6f4a2e'; c.fill();
      let x = 264;
      while (x < 428) {
        const w = 9 + rnd() * 9, h = 40 + rnd() * 24;
        c.fillStyle = bookCols[(rnd() * bookCols.length) | 0];
        c.fillRect(x, y + 66 - h, w, h);
        c.strokeStyle = OUT; c.lineWidth = 1.4; c.strokeRect(x, y + 66 - h, w, h);
        x += w + 1.5;
        if (rnd() < 0.12) x += 14;
      }
      c.fillStyle = '#9a6a42'; c.fillRect(256, y + 66, 188, 6);
    }
    c.beginPath(); c.moveTo(380, 56); c.lineTo(424, 56); c.lineTo(418, 30); c.lineTo(386, 30); c.closePath();
    fillStroke(c, '#c9794a', OUT, 2);

    rr(c, 38, 170, 84, 175, 8); fillStroke(c, '#8a5a3b', OUT, 3.4);
    rr(c, 50, 184, 60, 70, 6); c.fillStyle = '#74492d'; c.fill();
    rr(c, 50, 264, 60, 70, 6); c.fillStyle = '#74492d'; c.fill();
    c.beginPath(); c.arc(106, 280, 4.2, 0, TAU); fillStroke(c, '#f4c542', OUT, 1.6);
    c.fillStyle = '#6a4228'; c.fillRect(30, 340, 100, 8);
    c.beginPath(); c.ellipse(80, 372, 48, 12, 0, 0, TAU); fillStroke(c, '#7b9ec9', OUT, 2.4);
    c.beginPath(); c.ellipse(80, 372, 32, 7, 0, 0, TAU); c.strokeStyle = '#d7e6f7'; c.lineWidth = 2; c.stroke();

    return cv;
  }

  function windowSky(c, sky, t, night) {
    c.save();
    rr(c, 545, 70, 150, 160, 10); c.clip();
    const g = c.createLinearGradient(0, 70, 0, 230);
    g.addColorStop(0, sky.top); g.addColorStop(1, sky.bot);
    c.fillStyle = g; c.fillRect(545, 70, 150, 160);
    if (night > 0.2) {
      for (let i = 0; i < 14; i++) {
        const x = 550 + ((i * 53) % 140), y = 76 + ((i * 37) % 100);
        star(c, x, y, 2 + (i % 3) * 0.6, '#fff', night * (0.5 + 0.5 * Math.sin(t * 2 + i)), 0);
      }
      c.beginPath(); c.arc(660, 112, 14, 0, TAU); c.fillStyle = `rgba(255,248,210,${night})`; c.fill();
    } else {
      c.beginPath(); c.arc(588, 108, 16, 0, TAU); c.fillStyle = '#fff3a0'; c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.9)';
    const cx = 545 + ((t * 4) % 220) - 40;
    c.beginPath(); c.ellipse(cx, 160, 24, 9, 0, 0, TAU); c.ellipse(cx + 14, 154, 16, 9, 0, 0, TAU); c.fill();
    c.fillStyle = night > 0.3 ? '#1b2a3a' : '#6faa6a';
    c.beginPath(); c.moveTo(545, 230); c.quadraticCurveTo(600, 190, 650, 214); c.quadraticCurveTo(680, 205, 695, 218); c.lineTo(695, 230); c.fill();
    c.restore();
  }

  /* ───────────── Мебель и декор ───────────── */

  const D = {
    rug(c) {
      c.save();
      c.beginPath(); c.ellipse(480, 440, 215, 52, 0, 0, TAU); fillStroke(c, '#9b59b6', OUT, 3);
      c.beginPath(); c.ellipse(480, 440, 190, 42, 0, 0, TAU); c.strokeStyle = '#f4d35e'; c.lineWidth = 3; c.setLineDash([10, 8]); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.ellipse(480, 440, 120, 26, 0, 0, TAU); c.fillStyle = '#b678cf'; c.fill();
      c.beginPath(); c.ellipse(480, 440, 52, 11, 0, 0, TAU); c.fillStyle = '#f4d35e'; c.fill();
      c.restore();
    },
    lights(c, t) {
      c.save();
      c.beginPath(); c.moveTo(0, 22); c.quadraticCurveTo(240, 70, 480, 22); c.quadraticCurveTo(720, 70, 960, 22);
      c.strokeStyle = '#2f2418'; c.lineWidth = 2; c.stroke();
      const cols = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#ff9f43'];
      for (let i = 0; i <= 24; i++) {
        const f = i / 24;
        const x = f * 960;
        const seg = f < 0.5 ? f * 2 : (f - 0.5) * 2;
        const y = 22 + Math.sin(seg * Math.PI) * 24;
        const on = 0.65 + 0.35 * Math.sin(t * 3 + i);
        c.shadowColor = cols[i % 5]; c.shadowBlur = 12 * on;
        c.beginPath(); c.arc(x, y + 6, 5, 0, TAU); c.globalAlpha = on; c.fillStyle = cols[i % 5]; c.fill();
      }
      c.restore();
    },
    frame(c, photo) {
      c.save();
      rr(c, 770, 70, 130, 96, 6); fillStroke(c, '#7d4f2c', OUT, 3);
      rr(c, 780, 80, 110, 76, 3); c.fillStyle = '#fff6e6'; c.fill();
      if (photo && photo.complete && photo.naturalWidth) {
        c.save(); rr(c, 780, 80, 110, 76, 3); c.clip();
        const ar = photo.naturalWidth / photo.naturalHeight;
        let dw = 110, dh = 110 / ar;
        if (dh < 76) { dh = 76; dw = 76 * ar; }
        c.drawImage(photo, 835 - dw / 2, 118 - dh / 2, dw, dh);
        c.restore();
      }
      c.restore();
    },
    plant(c, t) {
      c.save(); c.translate(180, 372);
      c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(0, 2, 30, 7, 0, 0, TAU); c.fill();
      for (let i = -3; i <= 3; i++) {
        const sway = Math.sin(t * 1.4 + i) * 3;
        c.beginPath(); c.moveTo(0, -30);
        c.quadraticCurveTo(i * 14 + sway, -70 - Math.abs(i) * -4, i * 22 + sway, -88 + Math.abs(i) * 8);
        c.quadraticCurveTo(i * 8, -60, 0, -30);
        fillStroke(c, i % 2 ? '#4f9b57' : '#67b866', OUT, 2.2);
      }
      c.beginPath(); c.moveTo(-22, -32); c.lineTo(22, -32); c.lineTo(17, 0); c.lineTo(-17, 0); c.closePath();
      fillStroke(c, '#d9825b', OUT, 2.6);
      c.fillStyle = '#c26d48'; c.fillRect(-23, -36, 46, 8); c.strokeStyle = OUT; c.lineWidth = 2.2; c.strokeRect(-23, -36, 46, 8);
      c.restore();
    },
    bed(c) {
      c.save(); c.translate(250, 470);
      c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(0, 8, 64, 14, 0, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(0, 0, 60, 24, 0, 0, TAU); fillStroke(c, '#e58b7a', OUT, 3);
      c.beginPath(); c.ellipse(0, -3, 44, 15, 0, 0, TAU); fillStroke(c, '#fbd1c7', OUT, 2.2);
      c.fillStyle = '#e58b7a';
      c.beginPath(); c.arc(-14, -2, 2.4, 0, TAU); c.arc(0, 2, 2.4, 0, TAU); c.arc(14, -2, 2.4, 0, TAU); c.fill();
      c.restore();
    },
    lamp(c, t, night) {
      c.save(); c.translate(860, 380);
      c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(0, 2, 24, 6, 0, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -120); c.stroke();
      c.strokeStyle = '#8a6a4a'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -120); c.stroke();
      c.beginPath(); c.ellipse(0, -2, 22, 6, 0, 0, TAU); fillStroke(c, '#6f4529', OUT, 2.4);
      c.beginPath(); c.moveTo(-30, -112); c.lineTo(30, -112); c.lineTo(20, -150); c.lineTo(-20, -150); c.closePath();
      c.shadowColor = '#ffd27a'; c.shadowBlur = 10 + night * 26;
      fillStroke(c, '#ffe29a', OUT, 2.6);
      c.restore();
    },
    sofa(c) {
      c.save(); c.translate(695, 384);
      c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, 4, 118, 12, 0, 0, TAU); c.fill();
      rr(c, -104, -78, 208, 70, 18); fillStroke(c, '#5aa7a3', OUT, 3);
      rr(c, -112, -50, 36, 54, 14); fillStroke(c, '#4a948f', OUT, 3);
      rr(c, 76, -50, 36, 54, 14); fillStroke(c, '#4a948f', OUT, 3);
      rr(c, -76, -42, 76, 40, 12); fillStroke(c, '#6fbdb8', OUT, 2.6);
      rr(c, 0, -42, 76, 40, 12); fillStroke(c, '#6fbdb8', OUT, 2.6);
      c.fillStyle = '#7a5334'; c.fillRect(-100, -4, 10, 8); c.fillRect(90, -4, 10, 8);
      rr(c, -72, -70, 34, 26, 8); fillStroke(c, '#f4c542', OUT, 2.2);
      c.restore();
    },
    aquarium(c, t) {
      c.save(); c.translate(430, 376);
      c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(0, 2, 56, 9, 0, 0, TAU); c.fill();
      rr(c, -46, -40, 92, 40, 5); fillStroke(c, '#a2714a', OUT, 2.6);
      c.fillStyle = '#8a5a3b'; c.fillRect(-42, -2, 8, 8); c.fillRect(34, -2, 8, 8);
      rr(c, -42, -100, 84, 58, 8); c.fillStyle = 'rgba(150,215,255,.55)'; c.fill();
      c.save(); rr(c, -42, -100, 84, 58, 8); c.clip();
      c.fillStyle = 'rgba(80,170,230,.45)'; c.fillRect(-42, -90, 84, 48);
      c.fillStyle = '#e7c98f'; c.fillRect(-42, -52, 84, 10);
      c.strokeStyle = '#4f9b57'; c.lineWidth = 3; c.lineCap = 'round';
      for (const x of [-30, -20, 28]) { c.beginPath(); c.moveTo(x, -50); c.quadraticCurveTo(x + Math.sin(t * 2 + x) * 5, -64, x, -78); c.stroke(); }
      for (let i = 0; i < 3; i++) {
        const fx = Math.sin(t * (0.8 + i * 0.3) + i * 2) * 26, fy = -66 - i * 8;
        const dir = Math.cos(t * (0.8 + i * 0.3) + i * 2) > 0 ? 1 : -1;
        c.save(); c.translate(fx, fy); c.scale(dir, 1);
        c.fillStyle = ['#ff8a5c', '#ffd166', '#f78fb3'][i];
        c.beginPath(); c.ellipse(0, 0, 6, 3.6, 0, 0, TAU); c.fill();
        c.beginPath(); c.moveTo(-5, 0); c.lineTo(-10, -3.6); c.lineTo(-10, 3.6); c.closePath(); c.fill();
        c.restore();
      }
      c.fillStyle = 'rgba(255,255,255,.7)';
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(32 + Math.sin(t * 3 + i) * 2, -52 - ((t * 20 + i * 14) % 36), 1.8, 0, TAU); c.fill(); }
      c.restore();
      rr(c, -42, -100, 84, 58, 8); c.strokeStyle = OUT; c.lineWidth = 2.4; c.stroke();
      c.restore();
    },
    bookshelf(c) {
      c.save(); c.translate(80, 300);
      rr(c, -30, -100, 60, 100, 4); fillStroke(c, '#8b5a2b', OUT, 2);
      c.restore();
    },
    piano(c) {
      c.save(); c.translate(760, 460);
      rr(c, -50, -40, 100, 40, 4); fillStroke(c, '#222', OUT, 2);
      c.fillStyle = '#fff'; c.fillRect(-40, -30, 80, 10);
      c.fillStyle = '#000'; 
      for(let i = -35; i < 40; i += 10) c.fillRect(i, -30, 4, 6);
      c.restore();
    },
    fireplace(c, t) {
      c.save(); c.translate(100, 400);
      rr(c, -40, -80, 80, 80, 8); fillStroke(c, '#777', OUT, 3);
      c.fillStyle = '#ff7b00'; c.beginPath(); c.moveTo(-20, 0); c.quadraticCurveTo(0, -50 - Math.sin(t * 10) * 10, 20, 0); c.fill();
      c.restore();
    },
    console(c) {
      c.save(); c.translate(400, 450);
      rr(c, -40, -20, 80, 20, 4); fillStroke(c, '#333', OUT, 2);
      c.restore();
    }
  };

  /* ───────────── Небо и NPC ───────────── */

  function mix(a, b, k) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const f = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
    return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1);
  }

  function skyColors(tod) {
    let top = '#8fd3f4', bot = '#fff3d6';
    if (tod.dusk > 0) { top = mix(top, '#7a6fc0', tod.dusk); bot = mix(bot, '#ffb27a', tod.dusk); }
    if (tod.night > 0) { top = mix(top, '#0e1236', tod.night); bot = mix(bot, '#2b3a6b', tod.night); }
    return { top, bot };
  }

  function drawSky(c, tod, t, clouds) {
    const sky = skyColors(tod);
    const g = c.createLinearGradient(0, 0, 0, 300);
    g.addColorStop(0, sky.top); g.addColorStop(1, sky.bot);
    c.fillStyle = g; c.fillRect(0, 0, W, 300);
    if (tod.night > 0.15) {
      for (let i = 0; i < 40; i++) {
        const x = (i * 137) % 960;
        const y = (i * 71) % 250;
        c.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * Math.sin(t * 2 + i)})`;
        c.beginPath(); c.arc(x, y, 1.5, 0, TAU); c.fill();
      }
    }
  }

  function drawNPC(c, npc, t) {
    const P = PAL[npc.slot || 1];
    c.save();
    c.translate(npc.x, npc.y);
    c.fillStyle = 'rgba(0,0,0,.2)';
    c.beginPath(); c.ellipse(0, 2, 30, 8, 0, 0, TAU); c.fill();
    c.scale(npc.facing || 1, 1);
    sitPose(c, P, { t, seed: npc.seed || 0, blink: 0, happy: 0, meow: 0, walk: 0, phase: 0 });
    c.restore();
    
    c.save();
    c.font = '800 22px sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffd36b'; c.strokeStyle = '#2a1a12'; c.lineWidth = 4;
    c.strokeText('!', npc.x, npc.y - 145 + Math.sin(t * 3) * 3);
    c.fillText('!', npc.x, npc.y - 145 + Math.sin(t * 3) * 3);
    c.restore();
  }

  function drawSkyScene(c, t, tod) {
    const g = c.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, tod.night > 0.3 ? '#0a0e2a' : '#87ceeb');
    g.addColorStop(0.6, tod.night > 0.3 ? '#1a2050' : '#b3e0ff');
    g.addColorStop(1, tod.night > 0.3 ? '#2a3060' : '#e0f4ff');
    c.fillStyle = g; c.fillRect(0, 0, 960, 540);
    
    if (tod.night > 0.2) {
      for (let i = 0; i < 40; i++) {
        const x = (i * 137) % 960, y = (i * 71) % 300;
        const a = tod.night * (0.4 + 0.6 * Math.sin(t * 2 + i));
        c.fillStyle = `rgba(255,255,255,${a})`;
        c.beginPath(); c.arc(x, y, 1.5 + (i % 3) * 0.6, 0, TAU); c.fill();
      }
    }
    
    for (let i = 0; i < 8; i++) {
      const x = ((i * 180 + t * 20) % 1200) - 120;
      const y = 80 + ((i * 53) % 350);
      const s = 0.6 + (i % 3) * 0.3;
      c.fillStyle = tod.night > 0.3 ? 'rgba(150,160,200,.6)' : 'rgba(255,255,255,.85)';
      c.beginPath();
      c.ellipse(x, y, 60 * s, 22 * s, 0, 0, TAU);
      c.ellipse(x + 30 * s, y - 8 * s, 40 * s, 18 * s, 0, 0, TAU);
      c.ellipse(x - 30 * s, y - 4 * s, 35 * s, 15 * s, 0, 0, TAU);
      c.fill();
    }
    
    c.fillStyle = tod.night > 0.3 ? 'rgba(120,130,170,.9)' : 'rgba(255,255,255,.95)';
    c.beginPath(); c.ellipse(480, 530, 520, 60, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,150,200,.4)'; c.lineWidth = 8;
    c.beginPath(); c.arc(480, 480, 340, Math.PI, 0); c.stroke();
  }

  return {
    W, H, TAU, rr, heart, star, butterfly,
    drawCat, drawYarn, drawFish, drawNPC, drawSkyScene,
    skyColors, drawSky, windowSky, bakeYard, bakeHome, D
  };
})();
