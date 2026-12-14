/* CAOS TOTAL — cenários, desafios, eventos aleatórios controlados e geração da sobrevivência */
(function () {
  'use strict';
  const CT = window.CT;

  // Cada cenário: tema visual + função build(B, rng, diff, spec). Origem: plataforma de lançamento em x<0, chão em y=0.
  CT.SCENARIOS = [
    {
      id: 'torre', name: 'Torre Instável', unlock: 0, warm: 100, emoji: '🧱',
      desc: 'Torres de caixas prontas para desabar.',
      theme: { sky: ['#4b6cf0', '#8fb8ff', '#ffe3b8'], fog: '#ffe3b8', ground: '#7bdc7b', cap: '#4cc46a', hemiSky: '#cfe6ff', hemiGround: '#7a5aa8', sun: '#fff1d6', decor: 'hills', card: ['#5ea0ff', '#ffd27a'] },
      build(B, rng, d) {
        B.setBounds({ endX: 118, killY: -12 });
        B.ground(-20, 122, {});
        const T = [
          { x: 20, c: 3, r: 5 + d }, { x: 33, c: 4, r: 6 + d }, { x: 47, c: 3, r: 8 + d }, { x: 62, c: 5, r: 5 + Math.min(d, 2) },
        ];
        const tops = [];
        T.forEach((t, i) => {
          const res = B.tower(t.x, t.c, t.r, 1, {
            explosiveAt: (r, c) => (i === 1 && r === 3 && c === 1) || (i === 3 && r === 2 && c === 2),
          });
          tops.push(res.top);
          B.plank(t.x, res.top + 0.25, t.c + 1.2, 0.4);
          B.crate(t.x, res.top + 1.0, 1, { color: B.crateColor() });
        });
        B.target(47, tops[2] + 2.8, { r: 1 });
        B.target(72, 9.5, { r: 1 });
        B.barrel(13, 0.55, { explosive: false });
        B.barrel(15, 0.55, {});
        B.barrel(27, 0.55, { explosive: true });
        B.barrel(56, 0.55, { explosive: true });
        B.pyramid(78, 5, 1);
        B.pyramid(92, 6, 1);
        for (let k = 0; k < 6; k++) B.crate(104, 0.5 + k, 1, { color: B.crateColor() });
        B.barrel(100, 0.55, { explosive: true });
        B.coinArc(16, 7, 28, 7, 5, 6);
        B.coinArc(36, 11, 44, 11, 5, 5);
        B.coinArc(50, 13, 66, 13, 5, 7);
        B.coinLine(84, 6, 1.6, 0, 6);
      },
    },
    {
      id: 'fabrica', name: 'Fábrica Caótica', unlock: 8000, warm: 70, emoji: '⚙️',
      desc: 'Hélices, pistões e paredes que se mexem.',
      theme: { sky: ['#2a1760', '#5b3a9e', '#ff9a56'], fog: '#7b4a9a', ground: '#8a8c9a', cap: '#d9822b', hemiSky: '#e0d0ff', hemiGround: '#5a3a8a', sun: '#ffd9a8', decor: 'factory', card: ['#7c3aed', '#ff8a1f'] },
      build(B, rng, d) {
        B.setBounds({ endX: 112, killY: -12 });
        B.ground(-20, 116, {});
        const w1 = 1.5 + d * 0.18, w2 = 1.8 + d * 0.2;
        B.mover(17, 5, 9, 0.6, (t) => [17, 5, t * w1], { color: '#ff8a1f', stripes: true });
        B.mover(17, 5, 9, 0.6, (t) => [17, 5, t * w1 + Math.PI / 2], { color: '#ffd23f', stripes: true });
        for (let k = 0; k < 4; k++) B.crate(25, 0.5 + k, 1, { color: B.crateColor() }), B.crate(26, 0.5 + k, 1, { color: B.crateColor() });
        B.barrel(23, 0.55, { explosive: true });
        B.mover(34, 6.5, 11, 0.6, (t) => [34, 6.5, -t * w2], { color: '#38bdf8', stripes: true });
        B.mover(34, 6.5, 11, 0.6, (t) => [34, 6.5, -t * w2 + Math.PI / 2], { color: '#7c3aed', stripes: true });
        B.tower(41, 3, 6 + Math.min(d, 2), 1, { explosiveAt: (r, c) => r === 3 && c === 1 });
        const ph = [0, 1.7, 3.4];
        [51, 56, 61].forEach((x, i) =>
          B.mover(x, 10, 2.4, 8, (t) => [x, 10 + 4.6 * Math.sin(t * (2.1 + d * 0.15) + ph[i]), 0], { color: '#ff3d6e', stripes: true, glow: true }));
        B.target(45.5, 8.5, { r: 1 });
        B.target(66, 4.5, { r: 1 });
        B.mover(72, 4.6, 1.4, 9.2, (t) => [73 + 4 * Math.sin(t * 1.3), 4.6, 0], { color: '#ff8a1f' });
        B.tower(80, 4, 5 + Math.min(d, 2), 1, { explosiveAt: (r, c) => r === 2 && c === 2 });
        B.mover(90, 6.5, 7, 0.6, (t) => [90 + 5 * Math.sin(t * 0.9), 6.5, 0], { color: '#38bdf8', stripes: true });
        B.crate(89, 7.3, 1, {}); B.crate(90.2, 7.3, 1, { color: '#a98bff' }); B.crate(91.4, 7.3, 1, {});
        B.pyramid(100, 5, 1);
        B.barrel(106, 0.55, { explosive: true });
        B.coinArc(14, 9, 30, 9, 5, 7);
        B.coinArc(47, 13, 66, 13, 4, 7);
        B.coinLine(94, 9, 1.6, 0, 6);
      },
    },
    {
      id: 'trampolim', name: 'Pista de Trampolins', unlock: 25000, warm: 70, emoji: '🌈',
      desc: 'Trampolins gigantes: quanto mais quica, mais voa!',
      theme: { sky: ['#3b5fb8', '#f2a77a', '#ffd9a0'], fog: '#f0c9a0', ground: '#d8c3a0', cap: '#8dbb55', hemiSky: '#ffe6c8', hemiGround: '#8a6a4a', sun: '#ffd9a0', sunI: 2.6, decor: 'hills', card: ['#ff9a5e', '#6cc4ff'] },
      build(B, rng, d) {
        B.setBounds({ endX: 140, killY: -12 });
        B.ground(-20, 146, {});
        const pads = [[12, 24], [27, 28], [44, 32], [62, 36], [82, 40], [104, 42]];
        pads.forEach(([x, p]) => B.pad(x, 0, 5, p));
        [20, 36, 53, 72, 93, 114].forEach((x, i) => {
          B.tower(x, 2, 3 + Math.min(i, 2) + (d > 1 ? 1 : 0), 1.1, { explosiveAt: (r, c) => i % 2 === 1 && r === 1 && c === 0 });
        });
        B.platform(33, 39, 11, 0.7, { color: '#ffb3e6', cap: true });
        B.platform(68, 74, 13, 0.7, { color: '#b3e5ff', cap: true });
        for (let k = 0; k < 3; k++) B.crate(36, 11.5 + k, 1, { color: B.crateColor() });
        B.target(44, 15, { r: 1.1 });
        B.target(82, 23, { r: 1.1 });
        B.target(112, 18, { r: 1.1 });
        pads.forEach(([x, p], i) => {
          const nx = pads[i + 1] ? pads[i + 1][0] : x + 20;
          B.coinArc(x + 2, 3, nx - 2, 3, 3 + p / 6, 7);
        });
        B.barrel(8, 0.55, {}); B.barrel(48, 0.55, { explosive: true }); B.barrel(88, 0.55, { explosive: true });
      },
    },
    {
      id: 'arena', name: 'Arena de Bolas e Barris', unlock: 50000, warm: 190, emoji: '🛢️',
      desc: 'Piscina de bolas, barris explosivos e muito rolo.',
      theme: { sky: ['#1a2a6c', '#3a7bd5', '#7fe0ff'], fog: '#9ad8ff', ground: '#b9b2a4', cap: '#ffd23f', hemiSky: '#d6ecff', hemiGround: '#47367a', sun: '#fff7e0', decor: 'arena', card: ['#38bdf8', '#7c3aed'] },
      build(B, rng, d) {
        B.setBounds({ endX: 76, killY: -12 });
        B.ground(-20, 80, {});
        B.block(11, 3, 1, 6, { color: '#6a4bd8', capColor: '#ffd23f' });
        B.block(75, 14, 2, 28, { color: '#6a4bd8', capColor: '#ffd23f' });
        B.platform(26, 34, 6.5, 0.6, { color: '#ff8a1f' });
        B.platform(42, 50, 11, 0.6, { color: '#ff8a1f' });
        B.platform(56, 62, 4.5, 0.6, { color: '#ff8a1f' });
        const cols = ['#7c3aed', '#ffd23f', '#38bdf8', '#ff8a1f', '#ffffff', '#ff3d6e'];
        for (let l = 0; l < 6; l++) for (let k = 0; k < 10; k++) {
          B.ball(16 + k * 3.5 + (l % 2) * 1.7 + (rng() - 0.5) * 0.4, 0.8 + l * 1.4, B.rr(0.55, 0.8), {});
        }
        for (let k = 0; k < 14; k++) B.barrel(18 + k * 3.1 + (rng() - 0.5), 9 + (k % 3) * 1.2, { explosive: k % 4 === 1 });
        for (let k = 0; k < 4; k++) { B.ball(28 + k * 1.6, 7.7, 0.6); B.barrel(44 + k * 1.7, 12, { explosive: k === 2 }); }
        B.ball(58, 5.3, 0.7); B.ball(60, 5.3, 0.7); B.barrel(61.2, 5.4, { explosive: true });
        B.pyramid(66, 4, 1.1);
        B.block(53, 1.5, 10, 0.5, { angle: 0.25, color: '#6a4bd8', capColor: '#ffd23f', cap: false });
        B.target(40, 15, { r: 1 });
        B.target(60, 10, { r: 1 });
        B.coinArc(18, 11, 36, 11, 4, 7);
        B.coinArc(44, 16, 62, 16, 3, 7);
      },
    },
    {
      id: 'ilhas', name: 'Plataformas Suspensas', unlock: 90000, warm: 70, emoji: '🏝️',
      desc: 'Pule de ilha em ilha. Cair é eliminação!',
      theme: { sky: ['#1b0f4a', '#6a3fb8', '#ff7ab0'], fog: '#c06aa8', ground: '#7d7168', cap: '#79b24a', grassCap: true, hemiSky: '#e4d0ff', hemiGround: '#6a2a8a', sun: '#ffc9e0', decor: 'void', card: ['#ff7ab0', '#6a3fb8'] },
      build(B, rng, d) {
        B.setBounds({ killY: -12 });
        B.lava(-10);
        let x = 10, top = 2;
        const islands = 9;
        for (let i = 0; i < islands; i++) {
          const last = i === islands - 1;
          const w = last ? 16 : Math.max(5.5, B.rr(8, 12) - d * 0.7 - i * 0.2);
          if (i > 0) { x += B.rr(5, 8) + d * 0.5 + i * 0.25; top = B.rr(0.5, 5); }
          const moving = !last && i > 1 && i % 3 === 2;
          if (moving) {
            const cx = x + w / 2, ty = top, amp = 3 + d * 0.3, ph = rng() * 6;
            const horiz = i % 2 === 0;
            B.mover(cx, ty - 0.6, w - 1, 1.2, (t) => horiz ? [cx + amp * Math.sin(t * 0.9 + ph), ty - 0.6, 0] : [cx, ty - 0.6 + 2.2 * Math.sin(t * 1.1 + ph), 0], { color: '#38bdf8', stripes: true, glow: true });
            B.crate(cx, ty + 0.6, 1, { color: B.crateColor() });
          } else {
            B.block(x + w / 2, top - 2, w, 4, { color: '#8f6ae0', capColor: i % 2 ? '#ffd23f' : '#ff7ab0' });
            const n = B.ri(1, 2 + (d > 1 ? 1 : 0));
            for (let k = 0; k < n; k++) {
              const cx = x + 1.8 + rng() * (w - 3.6);
              const r = B.ri(2, 4);
              if (rng() < 0.3) B.barrel(cx, top + 0.55, { explosive: true });
              else B.tower(cx, 1 + (rng() < 0.4 ? 1 : 0), r, 1, { jitter: 0.02, y0: top });
            }
            if (i % 3 === 1) B.pad(x + w - 2, top, 3.6, 22 + d);
          }
          if (i < islands - 1) B.coinArc(x + w - 1, top + 2, x + w + 5, top + 2, 4, 4);
          if (i === 2 || i === 4 || i === 6) B.target(x + w / 2, top + 4.5, { r: 1.1 });
          if (last) {
            B.tower(x + 10, 3, 7, 1, { y0: top, explosiveAt: (r, c) => r === 3 && c === 1 });
            B.target(x + 4, top + 5, { r: 1.2, golden: true });
            B.setBounds({ endX: x + w + 6 });
          }
          x += w;
        }
      },
    },
    {
      id: 'labirinto', name: 'Labirinto Neon', unlock: 140000, warm: 90, emoji: '🌀',
      desc: 'Paredes, portas de caixas e barris no escuro.',
      theme: { sky: ['#0a0524', '#1d0f52', '#3b1a8a'], fog: '#2a1470', ground: '#2b3046', cap: '#38bdf8', hemiSky: '#b7a8ff', hemiGround: '#1a0f4a', sun: '#c9b8ff', sunI: 1.9, hemiI: 1.1, decor: 'neon', card: ['#38bdf8', '#ff3d6e'] },
      build(B, rng, d) {
        B.setBounds({ endX: 128, killY: -12 });
        B.ground(-20, 132, { color: '#2a1d6e', capColor: '#38bdf8' });
        B.block(60, 24, 200, 8, { color: '#20145a', capColor: '#ff3d6e', cap: false });
        const neon = ['#ff3d6e', '#38bdf8', '#ffd23f', '#a98bff'];
        for (let i = 0; i < 7; i++) {
          const wx = 18 + i * 13;
          const type = i === 0 ? 'mid' : B.pick(['mid', 'top', 'bottom', 'mid']);
          const col = neon[i % 4];
          const th = 1.4;
          if (type === 'mid') {
            const gl = i === 0 ? 3.5 : B.rr(3.5, 6), gu = gl + (i === 0 ? 11 : B.rr(6, 8) - d * 0.4);
            B.block(wx, gl / 2, th, gl, { color: '#3b2aa8', capColor: col, glow: true });
            B.block(wx, (gu + 20) / 2, th, 20 - gu, { color: '#3b2aa8', capColor: col, cap: false, glow: true });
            if (i % 2 === 0 && i > 0) for (let k = 0; k < Math.floor((gu - gl) / 2); k++) B.crate(wx + 0.1, gl + 0.5 + k, 1, { color: B.crateColor() });
          } else if (type === 'top') {
            const gu = B.rr(11, 13);
            B.block(wx, gu / 2, th, gu, { color: '#3b2aa8', capColor: col, glow: true });
          } else {
            const gl = B.rr(6.5, 8);
            B.block(wx, (gl + 20) / 2, th, 20 - gl, { color: '#3b2aa8', capColor: col, cap: false, glow: true });
            if (i % 2 === 0) for (let k = 0; k < Math.floor(gl / 2); k++) B.crate(wx, 0.5 + k, 1, { color: B.crateColor() });
          }
          B.coinLine(wx - 1.2, type === 'top' ? 15 : 7.5, 0, 0, 1);
          B.barrel(wx - 4, 0.55, { explosive: i < 2 || i % 2 === 1 });
          B.crate(wx - 6, 0.5, 1, {}); B.crate(wx - 6, 1.5, 1, { color: '#a98bff' });
          if (i % 2 === 1) B.mover(wx + 6.5, 9, 5, 0.5, (t) => [wx + 6.5, 9, t * (i % 4 === 1 ? 1.8 : -1.8)], { color: '#ff3d6e', stripes: true, glow: true });
          if (i === 2 || i === 5) B.target(wx + 6.5, 14, { r: 1 });
        }
        B.tower(118, 3, 6, 1, { explosiveAt: (r, c) => r === 2 && c === 1 });
        B.target(112, 7, { r: 1.2, golden: true });
        B.coinArc(20, 8, 34, 8, 4, 6);
      },
    },
  ];

  // ---- desafios: objetivos específicos ----
  // tipos: crates (caixas derrubadas), target (alvos), distance (m), barrels (barris explodidos), moved (objetos movidos), coins, score
  CT.CHALLENGES = [
    { id: 1, scn: 0, seed: 101, diff: 0, type: 'crates', n: 20, text: 'Derrube 20 caixas' },
    { id: 2, scn: 0, seed: 102, diff: 1, type: 'target', n: 1, text: 'Acerte 1 alvo' },
    { id: 3, scn: 1, seed: 103, diff: 0, type: 'crates', n: 15, text: 'Derrube 15 caixas' },
    { id: 4, scn: 1, seed: 104, diff: 1, type: 'target', n: 1, text: 'Acerte 1 alvo' },
    { id: 5, scn: 2, seed: 105, diff: 0, type: 'distance', n: 110, text: 'Alcance 110 m' },
    { id: 6, scn: 2, seed: 106, diff: 1, type: 'coins', n: 10, text: 'Colete 10 moedas' },
    { id: 7, scn: 3, seed: 107, diff: 0, type: 'barrels', n: 3, text: 'Exploda 3 barris' },
    { id: 8, scn: 3, seed: 108, diff: 1, type: 'moved', n: 40, text: 'Mova 40 objetos' },
    { id: 9, scn: 4, seed: 109, diff: 0, type: 'distance', n: 60, text: 'Alcance 60 m' },
    { id: 10, scn: 4, seed: 110, diff: 1, type: 'target', n: 1, text: 'Acerte 1 alvo' },
    { id: 11, scn: 5, seed: 111, diff: 0, type: 'distance', n: 40, text: 'Alcance 40 m' },
    { id: 12, scn: 5, seed: 112, diff: 1, type: 'barrels', n: 1, text: 'Exploda 1 barril' },
  ];

  // ---- eventos aleatórios controlados (determinísticos pela semente; nunca injustos) ----
  CT.applyEvent = function (B, rng, L, spec) {
    if (spec.noEvent) return;
    const r = rng();
    const endX = L.endX;
    const isIslands = L.scn.id === 'ilhas';
    if (r < 0.34) return; // sem evento
    if (r < 0.5) {
      B.wind(8, endX * 0.65, 8);
      B.announce('wind', 'VENTO A FAVOR!');
    } else if (r < 0.62) {
      B.lowgrav(10, endX * 0.7, 0.55);
      B.announce('lowgrav', 'GRAVIDADE LUNAR!');
    } else if (r < 0.76 && L.scn.id !== 'labirinto') {
      const x0 = 24 + rng() * 20;
      for (let i = 0; i < 8; i++) {
        const c = B.crate(x0 + i * 1.7 + rng(), 26 + (i % 3) * 3, 1, { color: B.crateColor() });
        B.dormant(c, x0 - 14);
      }
      B.announce('rain', 'CHUVA DE CAIXAS!');
    } else if (r < 0.88) {
      B.target(18 + rng() * (endX * 0.5), 9 + rng() * 6, { r: 1, golden: true });
      B.announce('golden', 'ALVO DOURADO NO AR!');
    } else if (!isIslands && L.scn.id !== 'labirinto' && L.scn.id !== 'trampolim') {
      for (let i = 0; i < 3; i++) B.pad(18 + i * 22 + rng() * 6, 0, 4, 20 + rng() * 6);
      B.announce('bumpers', 'TRAMPOLINS SURPRESA!');
    }
  };

  // ---- sobrevivência: trechos infinitos gerados sob demanda ----
  CT.survivalChunk = function (B, x0, diff, rng, idx) {
    const R = (a, b) => a + rng() * (b - a);
    const types = ['flat', 'crates', 'pit'];
    if (diff >= 1) types.push('barrels', 'pad', 'crates');
    if (diff >= 2) types.push('piston', 'explosive', 'pit');
    if (diff >= 3) types.push('swing', 'piston', 'barrels');
    let type = idx < 2 ? 'flat' : types[Math.floor(rng() * types.length)];
    if (type === 'pit' && B._last === 'pit') type = 'flat';
    B._last = type;
    let len = 18;
    const gc = { color: undefined };
    switch (type) {
      case 'flat':
        B.ground(x0, x0 + len, gc);
        B.coinLine(x0 + 4, 1.2, 1.6, 0, 6);
        break;
      case 'crates': {
        B.ground(x0, x0 + len, gc);
        const cols = rng() < 0.4 ? 2 : 1, rows = 2 + Math.floor(rng() * Math.min(3, 1 + diff));
        B.tower(x0 + 10, cols, rows, 1, { jitter: 0 });
        if (rng() < 0.5) B.tower(x0 + 15, 1, 2 + Math.floor(rng() * 2), 1, { jitter: 0 });
        B.coinArc(x0 + 6, 1.5, x0 + 15, 1.5, 3, 5);
        break;
      }
      case 'pit': {
        const pw = R(4, 5.5) + Math.min(diff, 4) * 0.35;
        B.ground(x0, x0 + 6, gc);
        B.ground(x0 + 6 + pw, x0 + 6 + pw + 12, gc);
        B.coinArc(x0 + 4.5, 2.5, x0 + 7.5 + pw, 2.5, 4, 6);
        len = 18 + pw;
        break;
      }
      case 'barrels': {
        B.ground(x0, x0 + len, gc);
        const n = 1 + Math.floor(rng() * Math.min(3, 1 + diff));
        for (let i = 0; i < n; i++) {
          const b = B.barrel(x0 + 14 + i * 2.6, 0.55, { explosive: false });
          B.dormant(b, x0 - 6 - i * 0.5);
          b.kickVx = -(8 + diff * 0.8);
        }
        B.coinLine(x0 + 3, 4, 1.4, 0, 5);
        break;
      }
      case 'pad':
        B.ground(x0, x0 + len, gc);
        B.pad(x0 + 6, 0, 4.4, 24);
        B.coinArc(x0 + 8, 4, x0 + 17, 4, 11, 8);
        break;
      case 'piston': {
        B.ground(x0, x0 + len, gc);
        const ph = rng() * 6, sp = 2.0 + diff * 0.18;
        const px = x0 + 10;
        B.mover(px, 10, 2.2, 8, (t) => [px, 10 + 4.6 * Math.sin(t * sp + ph), 0], { color: '#ff3d6e', stripes: true, glow: true });
        B.coinLine(x0 + 3, 1.2, 1.5, 0, 4);
        break;
      }
      case 'explosive':
        B.ground(x0, x0 + len, gc);
        B.barrel(x0 + 9, 0.55, { explosive: true });
        B.barrel(x0 + 10.2, 0.55, { explosive: true });
        B.tower(x0 + 13, 1, 3, 1, { jitter: 0 });
        B.coinLine(x0 + 3, 1.2, 1.5, 0, 4);
        break;
      case 'swing': {
        B.ground(x0, x0 + len, gc);
        const px = x0 + 10, dir = rng() < 0.5 ? 1 : -1, sp = 1.8 + diff * 0.12;
        B.mover(px, 4.2, 7.5, 0.5, (t) => [px, 4.2, t * sp * dir], { color: '#ff8a1f', stripes: true });
        B.coinArc(x0 + 3, 1.3, x0 + 8, 1.3, 1, 4);
        break;
      }
    }
    return len;
  };
})();
