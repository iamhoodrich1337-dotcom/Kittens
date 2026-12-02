'use strict';
/** Звуки синтезируются на лету через WebAudio — никаких файлов. */
const Sound = (() => {
  let ac = null, master = null;
  let muted = false;
  try { muted = localStorage.getItem('mm_muted') === '1'; } catch (_) { /* приватный режим */ }

  function init() {
    if (!ac) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        ac = new Ctx();
        master = ac.createGain();
        master.gain.value = muted ? 0 : 0.55;
        master.connect(ac.destination);
      } catch (_) { return; }
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function env(g, t0, a, d, vol) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  function tone(f0, f1, dur, type, vol, delay) {
    if (!ac || muted) return;
    const t0 = ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    env(g, t0, Math.min(0.03, dur / 3), dur, vol || 0.2);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.1);
  }

  function meow(pitch, delay) {
    if (!ac || muted) return;
    pitch = pitch || 1;
    const t0 = ac.currentTime + (delay || 0);
    const dur = 0.55;
    const o = ac.createOscillator(), o2 = ac.createOscillator();
    const f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'triangle';
    for (const [osc, m] of [[o, 1], [o2, 2]]) {
      osc.frequency.setValueAtTime(380 * pitch * m * 0.6, t0);
      osc.frequency.linearRampToValueAtTime(820 * pitch * m * 0.6, t0 + dur * 0.35);
      osc.frequency.linearRampToValueAtTime(430 * pitch * m * 0.6, t0 + dur);
    }
    f.type = 'bandpass'; f.Q.value = 3.2;
    f.frequency.setValueAtTime(900, t0);
    f.frequency.linearRampToValueAtTime(1800, t0 + dur * 0.4);
    f.frequency.linearRampToValueAtTime(900, t0 + dur);
    env(g, t0, 0.06, dur, 0.34);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(master);
    o.start(t0); o2.start(t0); o.stop(t0 + dur + 0.1); o2.stop(t0 + dur + 0.1);
  }

  function purr(dur) {
    if (!ac || muted) return;
    dur = dur || 1.4;
    const t0 = ac.currentTime;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = buf;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    const g = ac.createGain();
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 24; lg.gain.value = 0.22;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.2);
    g.gain.setValueAtTime(0.3, t0 + dur - 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start(t0); lfo.start(t0); lfo.stop(t0 + dur); src.stop(t0 + dur);
  }

  return {
    init,
    get muted() { return muted; },
    setMuted(v) {
      muted = !!v;
      try { localStorage.setItem('mm_muted', muted ? '1' : '0'); } catch (_) { /* ignore */ }
      if (master) master.gain.value = muted ? 0 : 0.55;
    },
    meow,
    purr,
    pop() { tone(520, 980, 0.12, 'sine', 0.22); },
    coin() { tone(880, 880, 0.1, 'triangle', 0.18); tone(1320, 1320, 0.18, 'triangle', 0.18, 0.08); },
    fish() { tone(500, 1200, 0.15, 'sine', 0.2); tone(800, 1600, 0.2, 'sine', 0.18, 0.1); tone(1200, 2000, 0.25, 'triangle', 0.14, 0.2); },
    hug() { [523, 659, 784].forEach((f, i) => tone(f, f, 0.6, 'sine', 0.16, i * 0.06)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.35, 'triangle', 0.2, i * 0.09)); },
    buy() { tone(400, 800, 0.1, 'square', 0.1); tone(800, 1200, 0.2, 'triangle', 0.16, 0.1); },
    door() { tone(180, 90, 0.2, 'triangle', 0.25); },
    call() { meow(1.15); meow(1.3, 0.35); },
    tick() { tone(700, 700, 0.04, 'square', 0.06); },
  };
})();э
