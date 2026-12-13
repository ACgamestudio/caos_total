/* CAOS TOTAL — áudio 100% sintetizado com Web Audio API (sons e música originais) */
(function () {
  'use strict';
  const CT = window.CT;
  const A = (CT.Audio = {});

  let ctx = null, master = null, sfxGain = null, musicGain = null, comp = null, noiseBuf = null;
  let settings = { master: 0.8, music: 0.45, mute: false };
  const last = {};
  let mood = 'menu';

  A.available = !!(window.AudioContext || window.webkitAudioContext);

  A.unlock = function () {
    if (!A.available) return;
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        master = ctx.createGain();
        sfxGain = ctx.createGain();
        musicGain = ctx.createGain();
        sfxGain.connect(comp);
        musicGain.connect(comp);
        comp.connect(master);
        master.connect(ctx.destination);
        const len = ctx.sampleRate * 1.5;
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        A.apply(settings);
        startMusic();
      } catch (e) {
        ctx = null;
        A.available = false;
        return;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
  };

  A.suspend = function () {
    if (ctx && ctx.state === 'running') ctx.suspend();
  };
  A.resume = function () {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  };

  A.apply = function (s) {
    settings = { master: s.master, music: s.music, mute: s.mute };
    if (!ctx) return;
    const m = s.mute ? 0 : 1;
    master.gain.value = m * s.master;
    sfxGain.gain.value = 1;
    musicGain.gain.value = s.music * 0.7;
  };

  A.setMood = function (m) {
    mood = m;
  };

  // ---------- primitivas ----------
  function tone(o) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
    const a = o.attack || 0.005;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g);
    g.connect(o.dest || sfxGain);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.05);
  }

  function noise(o) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.ftype || 'lowpass';
    f.frequency.setValueAtTime(o.f0 || 1000, t0);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t0 + o.dur);
    f.Q.value = o.q || 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol), t0 + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(f);
    f.connect(g);
    g.connect(o.dest || sfxGain);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + o.dur + 0.05);
  }

  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5];

  const SFX = {
    click() { tone({ type: 'triangle', f0: 620, f1: 900, dur: 0.07, vol: 0.18 }); },
    tick() { tone({ type: 'square', f0: 900, dur: 0.04, vol: 0.06 }); },
    stretch(p) { tone({ type: 'sine', f0: 180 + p * 260, f1: 220 + p * 340, dur: 0.05, vol: 0.05 }); },
    launch(p = 1) {
      tone({ type: 'triangle', f0: 200, f1: 700 + 500 * p, dur: 0.28, vol: 0.28 });
      noise({ ftype: 'bandpass', f0: 600, f1: 4200, dur: 0.3, vol: 0.2, q: 1.2 });
      tone({ type: 'sine', f0: 90, f1: 40, dur: 0.2, vol: 0.3 });
    },
    hit(i = 1) {
      i = Math.min(i, 1.4);
      tone({ type: 'sine', f0: 170, f1: 48, dur: 0.14, vol: 0.34 * i });
      noise({ ftype: 'lowpass', f0: 1100, f1: 200, dur: 0.1, vol: 0.28 * i });
    },
    crate() {
      noise({ ftype: 'bandpass', f0: 1900, f1: 380, dur: 0.22, vol: 0.34, q: 0.9 });
      tone({ type: 'square', f0: 220, f1: 70, dur: 0.1, vol: 0.09 });
      noise({ ftype: 'highpass', f0: 3500, dur: 0.1, vol: 0.1, delay: 0.03 });
    },
    boom() {
      noise({ ftype: 'lowpass', f0: 1800, f1: 70, dur: 1.1, vol: 0.8, q: 0.7 });
      tone({ type: 'sine', f0: 100, f1: 28, dur: 0.9, vol: 0.7 });
      noise({ ftype: 'highpass', f0: 2500, dur: 0.25, vol: 0.2 });
    },
    coin() {
      tone({ type: 'square', f0: 988, dur: 0.07, vol: 0.09 });
      tone({ type: 'square', f0: 1319, dur: 0.18, vol: 0.09, delay: 0.07 });
    },
    target() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.16, vol: 0.2, delay: i * 0.065 }));
      noise({ ftype: 'highpass', f0: 4000, dur: 0.3, vol: 0.12, delay: 0.2 });
    },
    boing(p = 1) {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, t0);
      osc.frequency.linearRampToValueAtTime(520 + 200 * p, t0 + 0.1);
      osc.frequency.exponentialRampToValueAtTime(200, t0 + 0.38);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    },
    combo(level = 1) {
      const n = Math.min(2 + level, 6);
      for (let i = 0; i < n; i++) tone({ type: 'square', f0: PENTA[i + Math.min(level, 2)], dur: 0.1, vol: 0.08, delay: i * 0.05 });
    },
    epic() {
      noise({ ftype: 'lowpass', f0: 900, f1: 60, dur: 0.7, vol: 0.5 });
      tone({ type: 'sawtooth', f0: 120, f1: 520, dur: 0.5, vol: 0.12 });
      tone({ type: 'sine', f0: 70, f1: 30, dur: 0.6, vol: 0.5 });
    },
    slowmo() { tone({ type: 'sine', f0: 380, f1: 70, dur: 0.6, vol: 0.18 }); },
    whoosh() {
      noise({ ftype: 'bandpass', f0: 500, f1: 3200, dur: 0.3, vol: 0.22, q: 1 });
      tone({ type: 'sawtooth', f0: 260, f1: 760, dur: 0.22, vol: 0.07 });
    },
    pop() { tone({ type: 'sine', f0: 500, f1: 150, dur: 0.1, vol: 0.2 }); },
    win() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.3, vol: 0.2, delay: i * 0.11 }));
      [523.25, 783.99, 1046.5].forEach((f) => tone({ type: 'square', f0: f, dur: 0.7, vol: 0.05, delay: 0.55 }));
    },
    lose() {
      [392, 349.2, 311.1, 261.6].forEach((f, i) => {
        tone({ type: 'sawtooth', f0: f, f1: f * 0.92, dur: 0.28, vol: 0.12, delay: i * 0.2 });
      });
    },
    unlock() {
      [659.25, 783.99, 987.77, 1318.5, 1567.98].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.18, vol: 0.18, delay: i * 0.07 }));
    },
    record() {
      [523.25, 659.25, 783.99, 1046.5, 1046.5, 1318.5].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.16, vol: 0.09, delay: i * 0.08 }));
    },
  };

  A.play = function (name, arg) {
    if (!ctx || settings.mute || ctx.state !== 'running') return;
    const fn = SFX[name];
    if (!fn) return;
    const now = ctx.currentTime;
    const gap = name === 'hit' || name === 'crate' || name === 'coin' ? 0.045 : 0.02;
    if (last[name] && now - last[name] < gap) return;
    last[name] = now;
    try { fn(arg); } catch (e) { /* som nunca deve quebrar o jogo */ }
  };

  // ---------- música procedural original ----------
  const BPM = 126;
  const STEP = 60 / BPM / 2;
  const PROG = [
    { root: 45, ch: [0, 3, 7] }, // Lá menor
    { root: 41, ch: [0, 4, 7] }, // Fá maior
    { root: 48, ch: [0, 4, 7] }, // Dó maior
    { root: 43, ch: [0, 4, 7] }, // Sol maior
  ];
  const BASS = [0, -1, 12, -1, 0, 7, -1, 5];
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  let nextT = 0, step = 0, timer = null;

  function musicStep(n, t) {
    const bar = Math.floor(n / 8) % 4;
    const s = n % 8;
    const c = PROG[bar];
    const dst = musicGain;
    const play = (type, f, dur, vol, dly) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + dly);
      g.gain.exponentialRampToValueAtTime(vol, t + dly + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dly + dur);
      osc.connect(g);
      g.connect(dst);
      osc.start(t + dly);
      osc.stop(t + dly + dur + 0.05);
    };
    if (BASS[s] >= 0) play('triangle', midi(c.root + BASS[s]), STEP * 1.8, 0.32, 0);
    const arp = c.ch[(s * 2) % 3] + (s % 4 === 3 ? 24 : 12);
    play('square', midi(c.root + 12 + arp), STEP * 0.9, mood === 'game' ? 0.06 : 0.04, 0);
    if (mood === 'game') {
      if (s % 2 === 0) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        o.connect(g);
        g.connect(dst);
        o.start(t);
        o.stop(t + 0.16);
      }
      if (s % 2 === 1) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        src.connect(f);
        f.connect(g);
        g.connect(dst);
        src.start(t);
        src.stop(t + 0.07);
      }
    }
  }

  function startMusic() {
    if (!ctx || timer) return;
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(() => {
      if (!ctx || ctx.state !== 'running') {
        nextT = Math.max(nextT, ctx ? ctx.currentTime : 0);
        return;
      }
      if (settings.mute || settings.music <= 0.001) {
        nextT = ctx.currentTime + 0.1;
        return;
      }
      while (nextT < ctx.currentTime + 0.18) {
        musicStep(step, nextT);
        nextT += STEP;
        step++;
      }
    }, 45);
  }
})();
