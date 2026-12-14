/* CAOS TOTAL — motor: cena 3D (Three.js), física 2.5D (cannon-es), partículas, câmera, replay */
(function () {
  'use strict';
  const CT = window.CT, THREE = window.THREE, CANNON = window.CANNON;
  const E = (CT.Engine = {});
  const FIXED = 1 / 90, DEPTH = 1.4, GRAV = 30;
  const clamp = CT.clamp;

  let renderer, scene, camera, sun, hemi, canvasEl;
  let L = null;
  let geoBox, geoSphere, geoCylZ, geoRing;
  const matCache = {};
  const tex = {};
  let debris, puffs, aimDots;
  const D = { max: 240, n: 0, p: [] }, P = { max: 120, n: 0, p: [] };
  const rings = [];
  const dummy = new THREE.Object3D();
  const tmpV = new THREE.Vector3();
  const Q = { name: 'high', dpr: 2, shadow: 2048, part: 1, outline: false, bloom: true, ao: true };
  let pmrem = null;
  let composer = null, bloomPass = null, aoPass = null, fxKey = '';
  const AIMN = 30;

  E.quality = Q;
  E.cam = { x: 0, y: 6, tx: 0, ty: 6, d: 26, shake: 0, punch: 0, fovKick: 0, speed: 0, halfW: 16 };
  E.onEvent = function () {};
  E.get = () => L;
  E.FIXED = FIXED;

  // ---------------------------------------------------------------- init
  E.init = function (canvas) {
    canvasEl = canvas;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, 1, 1, 600);
    hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6a4c93, 0.55);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff1d6, 3.2);
    sun.castShadow = true;
    const sc = sun.shadow.camera;
    sc.left = -34; sc.right = 34; sc.top = 30; sc.bottom = -22; sc.near = 1; sc.far = 120;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);

    geoBox = new THREE.BoxGeometry(1, 1, 1);
    geoSphere = new THREE.SphereGeometry(1, 24, 16);
    geoCylZ = new THREE.CylinderGeometry(1, 1, 1, 24);
    geoCylZ.rotateX(Math.PI / 2); // eixo no Z (barris rolam de lado)
    geoRing = new THREE.RingGeometry(0.82, 1, 56);
    makeTextures();
    makeParticles();
    makeAimDots();
    E.setQuality('high');
    E.resize();
  };

  const PRESETS = {
    high: { dpr: 2, shadow: 2048, part: 1, outline: false, bloom: true, ao: true },
    med: { dpr: 1.5, shadow: 1024, part: 0.6, outline: false, bloom: true, ao: false },
    low: { dpr: 1, shadow: 0, part: 0.3, outline: false, bloom: false, ao: false },
  };
  E.setQuality = function (name) {
    if (!PRESETS[name]) name = 'med';
    Object.assign(Q, PRESETS[name], { name });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dpr));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    const sh = Q.shadow > 0;
    renderer.shadowMap.enabled = sh;
    sun.castShadow = sh;
    if (sh) {
      sun.shadow.mapSize.set(Q.shadow, Q.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    for (const k in matCache) matCache[k].needsUpdate = true;
    buildComposer();
    debris.count = Math.max(10, Math.floor(D.max * Q.part));
    puffs.count = Math.max(10, Math.floor(P.max * Q.part));
  };

  function buildComposer() {
    const FX = window.THREE_FX;
    if (composer) { composer.dispose && composer.dispose(); composer = null; }
    bloomPass = aoPass = null;
    if (!FX || !(Q.bloom || Q.ao) || !scene) return;
    try {
      const w = window.innerWidth, h = window.innerHeight, pr = renderer.getPixelRatio();
      const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: Q.ao ? 0 : 4 });
      composer = new FX.EffectComposer(renderer, rt);
      composer.setPixelRatio(pr); composer.setSize(w, h);
      composer.addPass(new FX.RenderPass(scene, camera));
      if (Q.ao && FX.GTAOPass) {
        aoPass = new FX.GTAOPass(scene, camera, w, h);
        aoPass.output = FX.GTAOPass.OUTPUT.Default;
        aoPass.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
        aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
        composer.addPass(aoPass);
      }
      if (Q.bloom) { bloomPass = new FX.UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.55, 0.88); composer.addPass(bloomPass); }
      composer.addPass(new FX.OutputPass());
    } catch (e) { console.warn('pós-processamento indisponível:', e); composer = null; }
  }

  E.resize = function () {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  E.render = function () { if (composer) composer.render(); else renderer.render(scene, camera); };
  E.dispose = function () { renderer && renderer.dispose(); };

  // ---------------------------------------------------------------- texturas procedurais
  function mkTex(w, h, fn) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  // ---- gerador de texturas PBR procedurais (cor + relevo + rugosidade) ----
  function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 144665) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function vnoise(x, y, p, s) { // ruído de valor periódico (p = período da grade)
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const m = (a) => ((a % p) + p) % p;
    const a = hash2(m(xi), m(yi), s), b = hash2(m(xi + 1), m(yi), s), c = hash2(m(xi), m(yi + 1), s), d = hash2(m(xi + 1), m(yi + 1), s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, p, s, oct) {
    let a = 0.5, f = 1, t = 0, n = 0;
    for (let i = 0; i < (oct || 3); i++) { t += a * vnoise(x * f, y * f, p * f, s + i * 17); n += a; a *= 0.5; f *= 2; }
    return t / n;
  }
  // fn(x,y,W,H) -> [r,g,b (0..1), altura (0..1), rugosidade (0..1)]
  function pbrTex(W, H, fn, o) {
    o = o || {};
    const col = document.createElement('canvas'), rgh = document.createElement('canvas'), nrm = document.createElement('canvas');
    col.width = rgh.width = nrm.width = W; col.height = rgh.height = nrm.height = H;
    const cc = col.getContext('2d'), rc = rgh.getContext('2d'), nc = nrm.getContext('2d');
    const ci = cc.createImageData(W, H), ri = rc.createImageData(W, H), ni = nc.createImageData(W, H);
    const hh = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const r = fn(x, y, W, H), i = (y * W + x) * 4;
      ci.data[i] = r[0] * 255; ci.data[i + 1] = r[1] * 255; ci.data[i + 2] = r[2] * 255; ci.data[i + 3] = 255;
      const q = r[4] * 255; ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = q; ri.data[i + 3] = 255;
      hh[y * W + x] = r[3];
    }
    const k = o.strength || 3.5, wrap = o.wrap !== false;
    const at = (x, y) => hh[(wrap ? (y + H) % H : Math.max(0, Math.min(H - 1, y))) * W + (wrap ? (x + W) % W : Math.max(0, Math.min(W - 1, x)))];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const nx = -(at(x + 1, y) - at(x - 1, y)) * k, ny = (at(x, y + 1) - at(x, y - 1)) * k, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * W + x) * 4;
      ni.data[i] = (nx / l * 0.5 + 0.5) * 255; ni.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; ni.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; ni.data[i + 3] = 255;
    }
    cc.putImageData(ci, 0, 0); rc.putImageData(ri, 0, 0); nc.putImageData(ni, 0, 0);
    const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    return { map: mk(col, true), rough: mk(rgh, false), normal: mk(nrm, false) };
  }

  function makeTextures() {
    // caixa de madeira: moldura, tábuas, travessas em X, pregos metálicos
    const cr = pbrTex(256, 256, (x, y, W, H) => {
      const F = 30, edge = x < F || x >= W - F || y < F || y >= H - F;
      const diag = Math.abs(x - y) < 14 || Math.abs(x + y - W) < 14;
      const inFrame = edge || diag;
      const plankIdx = Math.floor((y - F) / ((H - 2 * F) / 4));
      const gap = !inFrame && Math.abs(((y - F) % ((H - 2 * F) / 4))) < 2.2;
      let gx = x * 0.012, gy = y * 0.2;
      if (inFrame && (x < F || x >= W - F)) { gx = x * 0.2; gy = y * 0.012; }
      const grain = fbm(gx, gy, 16, 3, 4), ring = Math.sin((gy + grain * 3) * 6.28) * 0.5 + 0.5;
      const tone = 0.82 + (grain - 0.5) * 0.35 + (ring - 0.5) * 0.08 + (inFrame ? 0 : ((plankIdx * 37) % 5) * 0.025 - 0.05);
      let r = inFrame ? 0.62 : 0.86, g = inFrame ? 0.42 : 0.64, b = inFrame ? 0.22 : 0.38;
      r *= tone; g *= tone; b *= tone;
      let h = inFrame ? 0.78 + (grain - 0.5) * 0.08 : 0.5 + (grain - 0.5) * 0.12;
      let rough = 0.72 + grain * 0.2;
      if (gap) { r *= 0.3; g *= 0.3; b *= 0.3; h = 0.05; rough = 1; }
      // arranhões
      const sc = vnoise(x * 0.09, y * 0.011, 32, 9); if (sc > 0.86) { r *= 1.15; g *= 1.12; b *= 1.05; h -= 0.04; }
      for (const [nx, ny] of [[15, 15], [W - 15, 15], [15, H - 15], [W - 15, H - 15], [W / 2, 15], [W / 2, H - 15], [15, H / 2], [W - 15, H / 2]]) {
        const d = Math.hypot(x - nx, y - ny);
        if (d < 5.5) { const t = 0.28 + (5.5 - d) * 0.03; r = g = t; b = t + 0.02; h = 1; rough = 0.35; }
        else if (d < 7.5) { r *= 0.55; g *= 0.55; b *= 0.55; h = 0.45; }
      }
      return [Math.min(1, r), Math.min(1, g), Math.min(1, b), Math.max(0, Math.min(1, h)), Math.min(1, rough)];
    }, { wrap: false, strength: 4.5 });
    tex.crate = cr.map; tex.crateN = cr.normal; tex.crateR = cr.rough;

    // tábua lisa de madeira
    const pl = pbrTex(256, 64, (x, y, W, H) => {
      const grain = fbm(x * 0.018, y * 0.3, 16, 5, 4), ring = Math.sin((y * 0.3 + grain * 3) * 6.28) * 0.5 + 0.5;
      const t = 0.82 + (grain - 0.5) * 0.4 + (ring - 0.5) * 0.1;
      const knot = Math.hypot((x - 170) * 0.5, y - 34) < 7 ? 0.7 : 1;
      return [0.86 * t * knot, 0.64 * t * knot, 0.38 * t * knot, 0.5 + (grain - 0.5) * 0.15, 0.7 + grain * 0.2];
    }, { wrap: false, strength: 3 });
    tex.plank = pl.map; tex.plankN = pl.normal; tex.plankR = pl.rough;

    // concreto/pedra: ruído, poros e juntas
    const tl = pbrTex(256, 256, (x, y, W, H) => {
      const n = fbm(x / 22, y / 22, 12, 1, 4), m = fbm(x / 5, y / 5, 52, 7, 2), blot = fbm(x / 70, y / 70, 4, 11, 2);
      let t = 0.82 + (n - 0.5) * 0.28 + (m - 0.5) * 0.12 + (blot - 0.5) * 0.12;
      let h = 0.55 + (n - 0.5) * 0.25 + (m - 0.5) * 0.15;
      const e = Math.min(x, y, W - 1 - x, H - 1 - y);
      let rough = 0.82 + m * 0.15;
      if (e < 3) { t *= 0.55 + e * 0.12; h = 0.1 + e * 0.1; rough = 1; }
      if (m > 0.8) { t *= 0.8; h -= 0.12; }
      return [t, t * 0.99, t * 0.97, Math.max(0, Math.min(1, h)), Math.min(1, rough)];
    }, { repeat: true, strength: 3.2 });
    tex.tile = tl.map; tex.tileN = tl.normal; tex.tileR = tl.rough;
    tex.tile.wrapS = tex.tile.wrapT = tex.tileN.wrapS = tex.tileN.wrapT = tex.tileR.wrapS = tex.tileR.wrapT = THREE.RepeatWrapping;


    // grama: variação de tons + relevo de folhas (neutra para ser tingida pela cor do tema)
    const gr = pbrTex(256, 256, (x, y, W, H) => {
      const n = fbm(x / 18, y / 18, 14, 41, 3), bl = fbm(x * 0.5, y * 0.05, 128, 43, 2), tuft = fbm(x / 6, y / 6, 42, 47, 2);
      const t = 0.7 + (n - 0.5) * 0.45 + (bl - 0.5) * 0.3 + (tuft - 0.5) * 0.15;
      return [t * 0.95, t, t * 0.9, 0.5 + (bl - 0.5) * 0.5 + (tuft - 0.5) * 0.2, 0.9];
    }, { repeat: true, strength: 5 });
    tex.grass = gr.map; tex.grassN = gr.normal; tex.grassR = gr.rough;

    // metal escovado (barris explosivos, hélices)
    const mt = pbrTex(128, 128, (x, y, W, H) => {
      const br = fbm(x * 0.02, y * 1.2, 8, 21, 3), sc = vnoise(x * 0.4, y * 0.05, 32, 4);
      const t = 0.78 + (br - 0.5) * 0.25 - (sc > 0.9 ? 0.2 : 0);
      const rib = Math.abs(y - H * 0.5) < 3 || y < 4 || y >= H - 4;
      return [t, t, t, 0.5 + (br - 0.5) * 0.12 + (rib ? 0.3 : 0), 0.36 + br * 0.3];
    }, { repeat: true, strength: 3 });
    tex.metal = mt.map; tex.metalN = mt.normal; tex.metalR = mt.rough;

    // barril de madeira (aduelas verticais + cintas de aço)
    const st = pbrTex(128, 128, (x, y, W, H) => {
      const sx = (x % 16), gap = sx < 1.5;
      const grain = fbm(x * 0.05, y * 0.01 + Math.floor(x / 16) * 3.1, 12, 31, 3);
      const t = 0.75 + (grain - 0.5) * 0.4 + (hash2(Math.floor(x / 16), 0, 8) - 0.5) * 0.12;
      const hoop = (y > 10 && y < 20) || (y > 108 && y < 118) || (y > 58 && y < 68);
      if (hoop) { const c = 0.34 + (grain - 0.5) * 0.1; return [c, c, c * 1.04, 0.9, 0.4]; }
      return [0.74 * t * (gap ? 0.3 : 1), 0.5 * t * (gap ? 0.3 : 1), 0.28 * t * (gap ? 0.3 : 1), gap ? 0.05 : 0.5 + (grain - 0.5) * 0.1, 0.78];
    }, { repeat: true, strength: 4 });
    tex.stave = st.map; tex.staveN = st.normal; tex.staveR = st.rough;

    const capTex = (base, rim, mark) => mkTex(128, 128, (c, w, h) => {
      c.fillStyle = base; c.beginPath(); c.arc(64, 64, 64, 0, 7); c.fill();
      c.strokeStyle = rim; c.lineWidth = 9; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.stroke();
      c.lineWidth = 4;
      c.beginPath(); c.arc(64, 64, 38, 0, 7); c.stroke();
      c.fillStyle = rim;
      mark(c);
    });
    tex.barrel = capTex('#c98a4b', '#6a3f16', (c) => {
      c.strokeStyle = '#8a5424'; c.lineWidth = 3;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(64 + i * 14, 24); c.lineTo(64 + i * 14, 104); c.stroke(); }
    });
    tex.barrelExp = capTex('#e8284f', '#ffd23f', (c) => {
      c.fillStyle = '#ffd23f';
      c.beginPath(); c.moveTo(64, 30); c.lineTo(94, 88); c.lineTo(34, 88); c.closePath(); c.fill();
      c.fillStyle = '#7a0f26'; c.fillRect(61, 48, 6, 24); c.beginPath(); c.arc(64, 79, 4, 0, 7); c.fill();
    });
    const tgt = (cols) => mkTex(128, 128, (c) => {
      const r = [64, 52, 40, 28, 16];
      r.forEach((rad, i) => { c.fillStyle = cols[i % cols.length]; c.beginPath(); c.arc(64, 64, rad, 0, 7); c.fill(); });
      c.strokeStyle = '#1a0b33'; c.lineWidth = 3; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.stroke();
    });
    tex.target = tgt(['#ff3d6e', '#ffffff', '#ff3d6e', '#ffffff', '#ffd23f']);
    tex.targetGold = tgt(['#ffcf2e', '#fff6c2', '#ffb300', '#fff6c2', '#ff6b00']);
    tex.ball = mkTex(256, 128, (c, w, h) => {
      const cols = ['#7c3aed', '#ffd23f', '#38bdf8', '#ff8a1f', '#ffffff', '#ff3d6e'];
      const n = 12;
      for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(i * w / n, 0, w / n + 1, h); }
    });
    tex.coin = mkTex(64, 64, (c) => {
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(32, 32, 31, 0, 7); c.fill();
      c.fillStyle = '#ffae00'; c.beginPath(); c.arc(32, 32, 24, 0, 7); c.fill();
      c.fillStyle = '#fff2a8'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', 32, 34);
    });
  }

  function mat(key, params) {
    if (!matCache[key]) { const ph = params.phys; if (ph) { params = Object.assign({}, params); delete params.phys; } matCache[key] = ph ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params); }
    return matCache[key];
  }
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a0b33, side: THREE.BackSide });

  function addOutline(mesh, sx, sy, sz, t) {
    if (!Q.outline) return;
    const o = new THREE.Mesh(mesh.geometry, outlineMat);
    o.scale.set(1 + t / sx, 1 + t / sy, 1 + t / sz);
    mesh.add(o);
  }

  // ---------------------------------------------------------------- partículas
  function makeParticles() {
    debris = new THREE.InstancedMesh(geoBox, new THREE.MeshLambertMaterial({ color: 0xffffff }), D.max);
    debris.frustumCulled = false;
    debris.castShadow = false;
    puffs = new THREE.InstancedMesh(geoSphere, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), P.max);
    puffs.frustumCulled = false;
    const c = new THREE.Color(1, 1, 1);
    dummy.scale.setScalar(0); dummy.updateMatrix();
    for (let i = 0; i < D.max; i++) { debris.setMatrixAt(i, dummy.matrix); debris.setColorAt(i, c); D.p.push({ life: 0 }); }
    for (let i = 0; i < P.max; i++) { puffs.setMatrixAt(i, dummy.matrix); puffs.setColorAt(i, c); P.p.push({ life: 0 }); }
    scene.add(debris, puffs);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(geoRing, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false;
      scene.add(m);
      rings.push({ m, t: 1, dur: 0.5, size: 8 });
    }
  }
  const col = new THREE.Color();
  E.burst = function (x, y, o) {
    const n = Math.floor((o.n || 8) * (Q.part > 0.5 ? 1 : 0.6));
    col.set(o.color || '#ffd23f');
    for (let k = 0; k < n; k++) {
      const i = D.n; D.n = (D.n + 1) % Math.floor(debris.count);
      const p = D.p[i];
      const a = Math.random() * Math.PI * 2, s = (o.speed || 8) * (0.35 + Math.random());
      p.x = x + (Math.random() - 0.5) * (o.spread || 0.4); p.y = y + (Math.random() - 0.5) * (o.spread || 0.4); p.z = (Math.random() - 0.5) * 0.8;
      p.vx = Math.cos(a) * s + (o.vx || 0); p.vy = Math.sin(a) * s + (o.up || 3); p.vz = (Math.random() - 0.5) * 3;
      p.r = Math.random() * 6; p.rv = (Math.random() - 0.5) * 18;
      p.life = p.max = (o.life || 1.1) * (0.6 + Math.random() * 0.7);
      p.size = (o.size || 0.2) * (0.6 + Math.random() * 0.8);
      p.g = o.g === undefined ? 1 : o.g;
      debris.setColorAt(i, o.rainbow ? col.setHSL(Math.random(), 0.9, 0.58) : col);
    }
    if (debris.instanceColor) debris.instanceColor.needsUpdate = true;
  };
  E.puff = function (x, y, o) {
    const n = Math.max(1, Math.floor((o.n || 3) * (Q.part > 0.5 ? 1 : 0.5)));
    col.set(o.color || '#ffffff');
    for (let k = 0; k < n; k++) {
      const i = P.n; P.n = (P.n + 1) % Math.floor(puffs.count);
      const p = P.p[i];
      p.x = x + (Math.random() - 0.5) * (o.spread || 0.6); p.y = y + (Math.random() - 0.5) * (o.spread || 0.6); p.z = (Math.random() - 0.5) * 0.6 + 0.3;
      const a = Math.random() * 6.28, s = (o.speed || 2) * Math.random();
      p.vx = Math.cos(a) * s + (o.vx || 0); p.vy = Math.sin(a) * s + (o.vy || 0.5); p.vz = 0;
      p.life = p.max = (o.life || 0.7) * (0.7 + Math.random() * 0.6);
      p.size = (o.size || 0.6) * (0.7 + Math.random() * 0.6);
      puffs.setColorAt(i, col);
    }
    if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
  };
  E.ring = function (x, y, color, size, dur) {
    const r = rings.find((q) => q.t >= 1) || rings[0];
    r.t = 0; r.dur = dur || 0.55; r.size = size || 8;
    r.m.position.set(x, y, 0.8);
    r.m.material.color.set(color || '#ffd23f');
    r.m.visible = true;
  };

  function updateParticles(dt) {
    let any = false;
    for (let i = 0; i < debris.count; i++) {
      const p = D.p[i];
      if (p.life <= 0) continue;
      p.life -= dt; any = true;
      if (p.life <= 0) { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0); }
      else {
        p.vy -= 28 * p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.rv * dt;
        if (p.y < 0.1 && p.vy < 0 && L && L.groundBounce) { p.y = 0.1; p.vy *= -0.4; p.vx *= 0.7; }
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.r, p.r * 0.7, p.r * 0.4);
        dummy.scale.setScalar(p.size * Math.min(1, p.life / (p.max * 0.35)));
      }
      dummy.updateMatrix();
      debris.setMatrixAt(i, dummy.matrix);
    }
    if (any) debris.instanceMatrix.needsUpdate = true;
    any = false;
    for (let i = 0; i < puffs.count; i++) {
      const p = P.p[i];
      if (p.life <= 0) continue;
      p.life -= dt; any = true;
      if (p.life <= 0) { dummy.position.set(0, -999, 0); dummy.scale.setScalar(0); }
      else {
        const a = 1 - p.life / p.max;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.97;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(p.size * (0.35 + Math.sin(Math.min(1, a * 1.6) * Math.PI * 0.5) * 0.9) * (1 - a * a));
      }
      dummy.updateMatrix();
      puffs.setMatrixAt(i, dummy.matrix);
    }
    if (any) puffs.instanceMatrix.needsUpdate = true;
    for (const r of rings) {
      if (r.t >= 1) { r.m.visible = false; continue; }
      r.t += dt / r.dur;
      const k = Math.min(1, r.t);
      r.m.scale.setScalar(0.5 + k * r.size);
      r.m.material.opacity = (1 - k) * 0.85;
    }
  }

  function makeAimDots() {
    aimDots = new THREE.InstancedMesh(geoSphere, new THREE.MeshBasicMaterial({ color: 0xffffff }), AIMN);
    aimDots.frustumCulled = false;
    aimDots.visible = false;
    const c = new THREE.Color();
    for (let i = 0; i < AIMN; i++) { c.setHSL(0.12 - (i / AIMN) * 0.04, 1, 0.6); aimDots.setColorAt(i, c); }
    scene.add(aimDots);
  }
  E.showAim = function (pts) {
    if (!pts) { aimDots.visible = false; return; }
    aimDots.visible = true;
    for (let i = 0; i < AIMN; i++) {
      const p = pts[i];
      if (p) {
        dummy.position.set(p[0], p[1], 0.6);
        dummy.scale.setScalar(0.2 - i * 0.004);
      } else dummy.scale.setScalar(0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      aimDots.setMatrixAt(i, dummy.matrix);
    }
    aimDots.instanceMatrix.needsUpdate = true;
  };

  // ---------------------------------------------------------------- tema / céu / decoração
  function skyTexture(stops) {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const envCache = {};
  function themeEnv(th) {
    const key = th.sky.join(',') + th.sun;
    if (envCache[key]) return envCache[key];
    const es = new THREE.Scene();
    const skyT = skyTexture(th.sky);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide }));
    es.add(dome);
    // chão claro para luz rebatida + sol forte (HDR) na direção da luz direcional
    const floor = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(th.ground).multiplyScalar(0.55) }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2; es.add(floor);
    const sunB = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(th.sun).multiplyScalar(14) }));
    sunB.position.set(16, 36, 24).normalize().multiplyScalar(40); es.add(sunB);
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(es, 0.03);
    skyT.dispose(); dome.geometry.dispose(); floor.geometry.dispose(); sunB.geometry.dispose();
    return (envCache[key] = rt.texture);
  }

  function applyTheme(th) {
    if (scene.background && scene.background.dispose) scene.background.dispose();
    scene.background = skyTexture(th.sky);
    scene.fog = new THREE.Fog(th.fog, 70, 260);
    scene.environment = themeEnv(th);
    scene.environmentIntensity = th.envI || 0.85;
    hemi.color.set(th.hemiSky); hemi.groundColor.set(th.hemiGround); hemi.intensity = (th.hemiI || 1.25) * 0.45;
    sun.color.set(th.sun); sun.intensity = (th.sunI || 2.4) * 1.35;
  }

  function decorMat(c, o) { return mat('d' + c + JSON.stringify(o || {}), Object.assign({ color: c, roughness: 0.92, flatShading: false }, o || {})); }
  function deco(parent, geo, c, sx, sy, sz, x, y, z, o) {
    const m = new THREE.Mesh(geo, o && o.basic ? new THREE.MeshBasicMaterial({ color: c, transparent: !!o.op, opacity: o.op || 1 }) : decorMat(c, o));
    m.scale.set(sx, sy, sz); m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function buildDecor(th, rng, endX) {
    const g = new THREE.Group();
    const R = (a, b) => a + rng() * (b - a);
    const x0 = -70, x1 = endX + 90;
    const type = th.decor;
    if (type === 'hills') {
      const fogC = new THREE.Color(th.fog);
      const span = x1 - x0;
      // cordilheiras em camadas com névoa atmosférica (mais longe = mais clara/azulada)
      const layers = [
        { z: -150, h: 48, base: '#7f9cc4', amp: 1.0, f: 0.012, hz: 0.55 },
        { z: -105, h: 36, base: '#5f8fa8', amp: 1.0, f: 0.018, hz: 0.4 },
        { z: -70, h: 24, base: '#3f8a78', amp: 1.0, f: 0.026, hz: 0.25 },
        { z: -46, h: 15, base: '#2c7a4e', amp: 1.0, f: 0.04, hz: 0.12 },
      ];
      layers.forEach((ly, li) => {
        const N = Math.ceil(span / 3), pos = [], idx = [], col = [];
        const base = new THREE.Color(ly.base).lerp(fogC, ly.hz * 0.6);
        const seed = li * 31 + 5;
        for (let i = 0; i <= N; i++) {
          const x = x0 + (i / N) * span;
          const hgt = ly.h * (0.35 + 0.65 * (0.6 * vnoise(x * ly.f, seed, 4096, seed) + 0.3 * vnoise(x * ly.f * 2.7, seed + 3, 4096, seed + 1) + 0.1 * vnoise(x * ly.f * 7, seed + 9, 4096, seed + 2)));
          pos.push(x, -8, ly.z, x, hgt - 8, ly.z);
          const top = base.clone().lerp(new THREE.Color('#ffffff'), 0.08), bot = base.clone().lerp(fogC, 0.55);
          col.push(bot.r, bot.g, bot.b, top.r, top.g, top.b);
          if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geo.setIndex(idx); geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
        m.frustumCulled = false; g.add(m);
      });
      // terreno de fundo (o chão continua atrás da pista, com árvores plantadas nele)
      const gm = mat('bgground', { color: th.cap, map: tex.grass, normalMap: tex.grassN, roughnessMap: tex.grassR, roughness: 1, normalScale: new THREE.Vector2(1, 1) });
      if (!gm.userData.rep) { gm.userData.rep = 1; for (const t of [gm.map, gm.normalMap, gm.roughnessMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(span / 8, 16); } }
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(span, 140), gm);
      bg.rotation.x = -Math.PI / 2; bg.position.set((x0 + x1) / 2, -0.55, -74); bg.receiveShadow = true; g.add(bg);
      // árvores (pinheiros e arbustos) no plano de fundo próximo
      const trunkM = mat('trunk', { color: '#5a3d22', roughness: 1, normalMap: tex.plankN });
      const leafs = ['#1f6b3a', '#2a7d45', '#2f8d4c', '#1a5c34'].map((c) => mat('leaf' + c, { color: c, roughness: 0.9, normalMap: tex.grassN, normalScale: new THREE.Vector2(0.8, 0.8) }));
      const coneG = new THREE.ConeGeometry(1, 1, 9, 1), trunkG = new THREE.CylinderGeometry(0.14, 0.2, 1, 7);
      for (let x = x0; x < x1; x += R(5, 11)) {
        const z = R(-32, -14), s = R(1.6, 3.2), lm = leafs[Math.floor(rng() * leafs.length)];
        const t = new THREE.Mesh(trunkG, trunkM); t.scale.set(s, s * 1.6, s); t.position.set(x, -0.3 + s * 0.8, z); t.castShadow = true; g.add(t);
        for (let k = 0; k < 4; k++) {
          const c = new THREE.Mesh(coneG, lm);
          c.scale.set(s * (1.7 - k * 0.32), s * 1.7, s * (1.7 - k * 0.32)); c.position.set(x, -0.3 + s * 1.5 + k * s * 0.95, z); c.castShadow = true; g.add(c);
        }
      }
      for (let x = x0; x < x1; x += R(3, 7)) {
        const z = R(-24, -10), s = R(0.7, 1.4);
        const r = new THREE.Mesh(geoSphere, mat('rock', { color: '#8a8a92', roughness: 0.95, normalMap: tex.tileN, normalScale: new THREE.Vector2(1.5, 1.5) }));
        r.scale.set(s * R(1, 1.6), s * R(0.6, 1), s); r.position.set(x, -0.5 + s * 0.3, z); r.rotation.y = rng() * 3; r.castShadow = true; g.add(r);
      }
      const sunCv = document.createElement('canvas'); sunCv.width = sunCv.height = 256;
      const sg = sunCv.getContext('2d'), sr = sg.createRadialGradient(128, 128, 6, 128, 128, 126);
      sr.addColorStop(0, 'rgba(255,252,235,1)'); sr.addColorStop(0.12, 'rgba(255,240,190,.95)'); sr.addColorStop(0.35, 'rgba(255,214,140,.35)'); sr.addColorStop(1, 'rgba(255,200,120,0)');
      sg.fillStyle = sr; sg.fillRect(0, 0, 256, 256);
      const sunSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sunCv), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sunSp.scale.set(90, 90, 1); sunSp.position.set(40, 40, -165); g.add(sunSp);
      // nuvens volumétricas suaves
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const cg = cv.getContext('2d'), rg = cg.createRadialGradient(64, 64, 4, 64, 64, 62);
      rg.addColorStop(0, 'rgba(255,255,255,.95)'); rg.addColorStop(0.5, 'rgba(255,255,255,.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      cg.fillStyle = rg; cg.fillRect(0, 0, 128, 128);
      const puffT = new THREE.CanvasTexture(cv); puffT.colorSpace = THREE.SRGBColorSpace;
      for (let x = x0; x < x1; x += R(30, 55)) {
        const y = R(28, 52), z = R(-135, -90), s = R(14, 26);
        for (let k = 0; k < 6; k++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, transparent: true, opacity: R(0.55, 0.85), depthWrite: false, fog: false }));
          sp.scale.set(s * R(1, 1.6), s * R(0.55, 0.9), 1); sp.position.set(x + (k - 3) * s * 0.55, y + R(-2, 2), z); g.add(sp);
        }
      }
    } else if (type === 'candy') {
      const cols = ['#ff9ad0', '#9ad8ff', '#ffe08a', '#c9a5ff'];
      for (let x = x0; x < x1; x += R(16, 26)) deco(g, geoSphere, cols[Math.floor(rng() * cols.length)], R(16, 28), R(8, 18), R(10, 16), x, -2, R(-70, -45), { roughness: 0.5 });
      for (let x = x0; x < x1; x += R(26, 40)) {
        const y = R(20, 40), z = R(-80, -40), s = R(4, 8);
        for (let k = 0; k < 4; k++) deco(g, geoSphere, '#ffffff', s * R(0.7, 1.1), s * 0.6, s * 0.6, x + k * s * 0.7, y + (k % 2) * s * 0.2, z, { roughness: 1 });
      }
      deco(g, geoSphere, type === 'hills' ? '#fff3a8' : '#ffe9f4', 9, 9, 1, 40, 38, -150, { basic: true });
      if (type === 'candy') {
        for (let x = x0; x < x1; x += R(24, 38)) {
          const s = R(2, 3.5), y = R(10, 26), z = R(-35, -20);
          deco(g, geoSphere, ['#ff3d6e', '#ffd23f', '#38bdf8', '#7c3aed'][Math.floor(rng() * 4)], s, s * 1.2, s, x, y, z, { roughness: 0.4, flatShading: false });
          deco(g, geoBox, '#ffffff', 0.05, 5, 0.05, x, y - s * 1.2 - 2.5, z);
        }
      }
    } else if (type === 'factory') {
      L.spin = L.spin || [];
      for (let x = x0; x < x1; x += R(10, 18)) {
        const w = R(8, 15), h = R(12, 34), z = R(-60, -35);
        deco(g, geoBox, ['#4a4e5e', '#3c4050', '#575c70'][Math.floor(rng() * 3)], w, h, 8, x, h / 2 - 2, z);
        for (let k = 0; k < 6; k++) deco(g, geoBox, '#ffb347', 0.9, 1.2, 0.2, x + R(-w / 2.4, w / 2.4), R(2, h - 2), z + 4.1, { basic: true, op: 0.9 });
        if (rng() < 0.4) {
          deco(g, geoCylZ, '#2a1d52', 1.3, 1.3, 1, x + w / 3, h + 4, z).rotation.x = Math.PI / 2;
          deco(g, geoCylZ, '#2a1d52', 1.3, 8, 1.3, x + w / 3, h + 4, z).rotation.x = 0;
          for (let k = 0; k < 3; k++) deco(g, geoSphere, '#8e82b8', 2 + k, 1.6 + k, 2 + k, x + w / 3 + k * 1.5, h + 10 + k * 3, z, { roughness: 1, flatShading: false });
        }
      }
      for (let x = x0 + 10; x < x1; x += R(30, 50)) {
        const m = deco(g, geoCylZ, '#ff8a1f', R(4, 7), R(4, 7), 1.2, x, R(14, 30), R(-32, -26), { roughness: 0.6, flatShading: false });
        m.userData.sp = (rng() < 0.5 ? -1 : 1) * R(0.3, 0.8);
        L.spin.push(m);
        for (let k = 0; k < 6; k++) {
          const t = deco(m, geoBox, '#ff8a1f', 0.28, 0.22, 1, 0, 0, 0, { roughness: 0.6, flatShading: false });
          t.position.set(Math.cos(k * 1.047) * 1.05, Math.sin(k * 1.047) * 1.05, 0);
          t.rotation.z = k * 1.047;
        }
      }
    } else if (type === 'arena') {
      for (let x = x0; x < x1; x += 12) {
        const c = ['#7c3aed', '#38bdf8', '#ff8a1f', '#ffd23f'][Math.floor(rng() * 4)];
        for (let r = 0; r < 4; r++) deco(g, geoBox, r % 2 ? '#4c2aa6' : '#3a1f86', 12, 3, 4, x, 2 + r * 3, -22 - r * 3.5);
        deco(g, geoBox, c, 5, 1.6, 0.3, x, 14, -19);
        const lx = x + 6;
        deco(g, geoBox, '#2a1d52', 0.5, 26, 0.5, lx, 13, -28);
        deco(g, geoBox, '#fff4c2', 3, 1.6, 0.6, lx, 26.5, -28, { basic: true });
      }
      for (let x = x0; x < x1; x += R(10, 20)) deco(g, geoSphere, ['#ff3d6e', '#ffd23f', '#38bdf8'][Math.floor(rng() * 3)], 0.5, 0.5, 0.5, x, R(8, 24), R(-30, -15), { basic: true, op: 0.8 });
    } else if (type === 'void') {
      for (let i = 0; i < 90; i++) deco(g, geoSphere, '#ffffff', 0.18, 0.18, 0.18, R(x0, x1), R(-5, 70), R(-150, -90), { basic: true });
      deco(g, geoSphere, '#ffe9f4', 14, 14, 2, 30, 48, -180, { basic: true });
      for (let x = x0; x < x1; x += R(10, 20)) {
        const s = R(2, 7);
        const m = deco(g, geoSphere, ['#5b3aa8', '#7a4fd6', '#3c2a7a'][Math.floor(rng() * 3)], s, s * 0.7, s * 0.8, x, R(-6, 30), R(-70, -35));
        m.rotation.set(rng(), rng(), rng());
      }
      for (let k = 0; k < 4; k++) deco(g, geoBox, ['#38bdf8', '#7c3aed', '#ff3d6e'][k % 3], 60, 30, 0.2, x0 + k * 90, 40, -140, { basic: true, op: 0.12 });
    } else {
      // neon (labirinto)
      for (let x = x0; x < x1; x += 7) {
        const h = R(6, 38), c = ['#ff3d6e', '#38bdf8', '#ffd23f', '#7c3aed'][Math.floor(rng() * 4)];
        deco(g, geoBox, '#150a35', 4, h, 4, x, h / 2 - 2, R(-50, -35));
        deco(g, geoBox, c, 0.25, h, 0.25, x + 2.1, h / 2 - 2, -34, { basic: true });
      }
      for (let k = 0; k < 14; k++) deco(g, geoBox, '#38bdf8', 400, 0.12, 0.12, 0, -1.5 + k * 1.8, -33, { basic: true, op: 0.35 });
    }
    return g;
  }

  // ---------------------------------------------------------------- construção de fase
  E.clearLevel = function () {
    if (!L) return;
    scene.remove(L.root);
    L.root.traverse((o) => { if (o.material && o.material.map && o.material.userData && o.material.userData.own) o.material.dispose(); });
    L.world = null;
    L = null;
    E.showAim(null);
    for (const p of D.p) p.life = 0;
    for (const p of P.p) p.life = 0;
    for (const r of rings) { r.t = 1; r.m.visible = false; }
  };

  E.buildLevel = function (spec) {
    E.clearLevel();
    const scn = CT.SCENARIOS[spec.scn];
    const theme = scn.theme;
    const rng = CT.rng(spec.seed >>> 0);
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -GRAV, 0) });
    world.allowSleep = true;
    world.solver.iterations = 14;
    world.solver.tolerance = 0.0005;
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.defaultContactMaterial.friction = 0.4;
    world.defaultContactMaterial.restitution = 0.1;

    const root = new THREE.Group();
    scene.add(root);
    L = {
      spec, scn, theme, world, root, rng, diff: spec.diff || 0,
      objs: [], rec: [], movers: [], triggers: [], dormants: [], winds: [], lowgs: [], spin: [], fuses: [],
      pendDestroy: [], pendExp: [], pendBoost: [],
      t: 0, killY: -14, endX: 140, groundBounce: true, warm: true, frozen: !!spec.replay,
      anchor: { x: -3.4, y: 4.6 }, platTop: 3, player: null, announce: [],
      stats: { cratesTotal: 0, cratesDown: 0, barrels: 0, targets: 0, targetsHit: 0, coins: 0, coinsGot: 0, dynTotal: 0, moved: 0 },
      survival: null, sling: null, nextCheck: 0,
    };
    applyTheme(theme);

    const mG = new CANNON.Material('g'), mO = new CANNON.Material('o'), mP = new CANNON.Material('p'), mPad = new CANNON.Material('pad');
    L.mats = { g: mG, o: mO, p: mP, pad: mPad };
    const cm = (a, b, f, r) => world.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction: f, restitution: r }));
    cm(mG, mO, 0.7, 0.12); cm(mO, mO, 0.5, 0.12); cm(mPad, mO, 0.2, 0.9); cm(mPad, mP, 0.2, 0.9); cm(mG, mG, 0.5, 0);

    world.addEventListener('preStep', preStep);

    const B = makeBuilder(L, world, rng, spec);
    L.B = B;
    makeSling(L);

    if (spec.survival) {
      L.survival = { x: -14, wall: -20, speed: 8, chunks: 0 };
      L.endX = 1e9; L.killY = -16;
      L.groundBounce = true;
      L.root.add(buildDecor(theme, CT.rng(spec.seed + 7), 600));
      B.ground(-30, 14, {});
      L.anchor = { x: -3, y: 2 };
      E.survivalExtend(20);
    } else {
      B.platform(-9, -1, L.platTop, 3.2, { cap: true });
      scn.build(B, rng, L.diff, spec);
      if (!spec.noEvent) CT.applyEvent(B, rng, L, spec);
      L.root.add(buildDecor(theme, CT.rng(spec.seed + 99), L.endX));
    }

    // assentar as pilhas antes de começar (não vale para replay)
    if (!spec.replay) {
      // assenta com amortecimento forte até ficar calmo; depois "dorme": nada cai sozinho antes do lançamento
      const dyn = L.objs.filter((o) => o.body && o.dynamic);
      const saved = dyn.map((o) => [o.body.linearDamping, o.body.angularDamping]);
      dyn.forEach((o) => { o.body.linearDamping = 0.6; o.body.angularDamping = 0.8; });
      const minSteps = scn.warm || 90;
      for (let i = 0; i < 700; i++) {
        world.step(FIXED);
        if (i < minSteps) continue;
        let fast = 0;
        for (const o of dyn) { const v = o.body.velocity, a = o.body.angularVelocity; if (v.x * v.x + v.y * v.y > 0.04 || Math.abs(a.z) > 0.3) fast++; }
        if (!fast) break;
      }
      dyn.forEach((o, i) => { o.body.linearDamping = saved[i][0]; o.body.angularDamping = saved[i][1]; });
    }
    L.t = 0; L.warm = false;
    for (const o of L.objs) if (o.body && o.dynamic) o.init = { x: o.body.position.x, y: o.body.position.y };
    for (const o of L.objs) if (o.body && o.dynamic) {
      o.body.velocity.set(0, 0, 0); o.body.angularVelocity.set(0, 0, 0);
      if (!spec.replay && o.kind !== 'player' && o.kind !== 'ball') o.body.sleep();
    }
    L.stats.dynTotal = L.objs.filter((o) => o.dynamic && o.kind !== 'player').length;
    syncAll(true);
    return L;
  };

  // ---------- estilingue ----------
  function makeSling(Lv) {
    const g = new THREE.Group();
    const wood = mat('wood', { color: 0x8a5a2b, roughness: 0.8 });
    const rubber = mat('rubber', { color: 0xff3d6e, roughness: 0.5 });
    const x = Lv.anchor.x, base = Lv.platTop;
    const post = (dx) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.9, 8), wood);
      m.position.set(x + dx, base + 0.95, 0); m.rotation.z = -dx * 0.12; m.castShadow = true; g.add(m);
      const tip = new THREE.Mesh(geoSphere, mat('tip', { color: 0xffd23f }));
      tip.scale.setScalar(0.2); tip.position.set(x + dx * 1.12, base + 1.92, 0); g.add(tip);
    };
    post(-0.5); post(0.5);
    const baseM = new THREE.Mesh(geoBox, wood);
    baseM.scale.set(1.8, 0.35, 1); baseM.position.set(x, base + 0.17, 0); baseM.castShadow = true; g.add(baseM);
    const bandGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
    const b1 = new THREE.Mesh(bandGeo, rubber), b2 = new THREE.Mesh(bandGeo, rubber);
    g.add(b1, b2);
    Lv.sling = { group: g, b1, b2, tipL: [x - 0.56, base + 1.92], tipR: [x + 0.56, base + 1.92], snap: 0, px: x, py: Lv.anchor.y };
    Lv.root.add(g);
    E.updateSling(x, Lv.anchor.y);
  }
  function band(m, ax, ay, bx, by, z, th) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 0.001;
    m.position.set((ax + bx) / 2, (ay + by) / 2, z);
    m.scale.set(th, len, th);
    m.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
  }
  E.updateSling = function (px, py) {
    if (!L || !L.sling) return;
    const s = L.sling;
    s.px = px; s.py = py;
    band(s.b1, s.tipL[0], s.tipL[1], px - 0.3, py + 0.1, -0.35, 0.09);
    band(s.b2, s.tipR[0], s.tipR[1], px + 0.3, py + 0.1, 0.35, 0.09);
  };

  // ---------- construtor de objetos (API para os cenários) ----------
  function makeBuilder(Lv, world, rng, spec) {
    const B = { diff: Lv.diff, theme: Lv.theme, _cx: 0 };
    const KIN = CANNON.Body.KINEMATIC, DYN = CANNON.Body.DYNAMIC, STA = CANNON.Body.STATIC;
    B.rng = rng;
    B.rr = (a, b) => a + rng() * (b - a);
    B.ri = (a, b) => Math.floor(a + rng() * (b - a + 1));
    B.pick = (arr) => arr[Math.floor(rng() * arr.length)];

    function mkBody(o) {
      const b = new CANNON.Body({
        mass: o.mass || 0, type: o.type !== undefined ? o.type : (o.mass ? DYN : STA),
        position: new CANNON.Vec3(o.x, o.y, 0), shape: o.shape, material: o.mat,
        allowSleep: o.sleep !== false, sleepSpeedLimit: 0.3, sleepTimeLimit: 0.5,
        linearDamping: o.ld === undefined ? 0.01 : o.ld, angularDamping: o.ad === undefined ? 0.1 : o.ad,
      });
      b.linearFactor.set(1, 1, 0);
      b.angularFactor.set(0, 0, 1);
      if (o.angle) b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), o.angle);
      world.addBody(b);
      return b;
    }
    Lv._mkBody = mkBody;

    function reg(o) {
      o.id = Lv.objs.length;
      o.alive = true;
      o.cx = B._cx;
      Lv.objs.push(o);
      if (o.body) o.body.userData = o;
      if (o.rec) { o.slot = Lv.rec.length; Lv.rec.push(o); }
      if (o.dynamic && o.body) o.body.addEventListener('collide', (ev) => onCollide(o, ev));
      return o;
    }
    Lv._reg = reg;

    const tint = (c) => mat('t' + c, { color: c, roughness: 0.6 });

    // ---- estáticos ----
    B.block = function (x, y, w, h, o) {
      o = o || {};
      const body = mkBody({ x, y, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, 3)), mat: o.pad ? Lv.mats.pad : Lv.mats.g, angle: o.angle });
      const th = Lv.theme;
      const color = o.color || th.ground;
      const m = new THREE.Mesh(geoBox, o.mat || mat('g' + color + (o.glow ? 'g' : ''), { color, roughness: 1, map: tex.tile, normalMap: tex.tileN, roughnessMap: tex.tileR, normalScale: new THREE.Vector2(1.1, 1.1), emissive: o.glow ? color : 0x000000, emissiveIntensity: o.glow ? 0.35 : 0 }));
      m.scale.set(w, h, 6); m.position.set(x, y, 0); m.rotation.z = o.angle || 0;
      m.castShadow = true; m.receiveShadow = true;
      if (m.material.map) {
        // repetição por tamanho (material clonado só quando preciso)
        const key = 'tile' + color + Math.round(w) + 'x' + Math.round(h) + (o.glow ? 'g' : '');
        if (!matCache[key]) {
          const mm = m.material.clone();
          const rp = [Math.max(1, w / 3), Math.max(1, h / 3)];
          mm.map = tex.tile.clone(); mm.normalMap = tex.tileN.clone(); mm.roughnessMap = tex.tileR.clone();
          for (const t of [mm.map, mm.normalMap, mm.roughnessMap]) { t.needsUpdate = true; t.repeat.set(rp[0], rp[1]); }
          matCache[key] = mm;
        }
        m.material = matCache[key];
      }
      Lv.root.add(m);
      if (o.cap !== false && w > 2.5 && Math.abs(o.angle || 0) < 0.01) {
        const gz = th.decor === 'hills' || th.grassCap;
        const cm = gz
          ? mat('cg' + (o.capColor || th.cap), { color: o.capColor || th.cap, map: tex.grass, normalMap: tex.grassN, roughnessMap: tex.grassR, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) })
          : mat('c' + (o.capColor || th.cap), { color: o.capColor || th.cap, roughness: 0.85, normalMap: tex.tileN, normalScale: new THREE.Vector2(0.6, 0.6) });
        if (gz && !cm.userData.rep) { cm.userData.rep = 1; for (const t of [cm.map, cm.normalMap, cm.roughnessMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 2); } }
        const c = new THREE.Mesh(geoBox, cm);
        c.scale.set(w + 0.1, 0.28, 6.1); c.position.set(0, h / 2 - 0.1, 0); c.receiveShadow = true;
        m.add(c);
        c.scale.set(1 + 0.1 / w, 0.28 / h, 1.02);
        c.position.set(0, 0.5 - 0.1 / h, 0);
      }
      return reg({ kind: o.kind || 'static', body, mesh: m, w, h, x, y, dynamic: false });
    };
    B.ground = function (x0, x1, o) { Lv.groundX = [x0, x1]; return B.block((x0 + x1) / 2, -5, x1 - x0, 10, Object.assign({ kind: 'ground' }, o)); };
    B.platform = function (x0, x1, top, thick, o) { return B.block((x0 + x1) / 2, top - (thick || 3) / 2, x1 - x0, thick || 3, Object.assign({ kind: 'platform' }, o)); };
    B.setBounds = function (o) { if (o.endX !== undefined) Lv.endX = o.endX; if (o.killY !== undefined) Lv.killY = o.killY; };

    B.lava = function (y) {
      const m = new THREE.Mesh(geoBox, new THREE.MeshBasicMaterial({ color: 0xff4a1c }));
      m.scale.set(500, 1, 30); m.position.set(Lv.endX / 2, y, -4);
      Lv.root.add(m);
      const g = new THREE.Mesh(geoBox, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.55 }));
      g.scale.set(500, 0.5, 30); g.position.set(Lv.endX / 2, y + 0.75, -4);
      Lv.root.add(g);
      Lv.lava = { y, m, g };
    };

    // ---- dinâmicos ----
    B.box = function (x, y, w, h, o) {
      o = o || {};
      const mass = o.mass || w * h * (o.density || 1);
      const body = mkBody({ x, y, mass, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, DEPTH / 2)), mat: Lv.mats.o, angle: o.angle, ad: 0.12 });
      const kind = o.kind || 'crate';
      const color = o.color || '#ffffff';
      const m = new THREE.Mesh(geoBox, kind === 'plank'
        ? mat('pl' + color, { color, map: tex.plank, normalMap: tex.plankN, roughnessMap: tex.plankR, roughness: 1 })
        : mat('cr' + color, { color, map: tex.crate, normalMap: tex.crateN, roughnessMap: tex.crateR, roughness: 1, normalScale: new THREE.Vector2(1, 1) }));
      m.scale.set(w, h, DEPTH); m.position.set(x, y, 0); m.castShadow = true; m.receiveShadow = true;
      addOutline(m, w, h, DEPTH, 0.09);
      Lv.root.add(m);
      const obj = reg({ kind, body, mesh: m, w, h, mass, hp: o.hp !== undefined ? o.hp : (kind === 'plank' ? 2.4 : 3), breakSpeed: o.breakSpeed || 5.2, breakable: o.breakable !== false, dynamic: true, rec: true, color, init: { x, y }, hard: 1 });
      if (kind === 'crate') Lv.stats.cratesTotal++;
      return obj;
    };
    B.crate = (x, y, s, o) => B.box(x, y, s || 1, s || 1, Object.assign({ kind: 'crate' }, o));
    B.plank = (x, y, w, h, o) => B.box(x, y, w, h || 0.4, Object.assign({ kind: 'plank', color: '#c98a4b' }, o));

    B.barrel = function (x, y, o) {
      o = o || {};
      const r = o.r || 0.55, expl = !!o.explosive;
      const body = mkBody({ x, y, mass: r * r * 3.2, shape: new CANNON.Sphere(r), mat: Lv.mats.o, ad: 0.05 });
      const t = expl ? tex.barrelExp : tex.barrel;
      const sideCol = expl ? '#c91f44' : (o.color || '#b8793a');
      const sideM = expl
        ? mat('bs' + sideCol, { color: sideCol, map: tex.metal, normalMap: tex.metalN, roughnessMap: tex.metalR, roughness: 1, metalness: 0.55, phys: true, clearcoat: 0.6, clearcoatRoughness: 0.35 })
        : mat('bs' + sideCol, { color: o.color || '#ffffff', map: tex.stave, normalMap: tex.staveN, roughnessMap: tex.staveR, roughness: 1 });
      const capM = mat('bc' + (expl ? 'e' : 'n') + (o.color || ''), { color: o.color && !expl ? o.color : '#ffffff', map: t, roughness: expl ? 0.4 : 0.75, metalness: expl ? 0.4 : 0.0 });
      const m = new THREE.Mesh(geoCylZ, [sideM, capM, capM]);
      m.scale.set(r, DEPTH * 0.82, r);
      m.scale.set(r, r, DEPTH * 0.82);
      m.position.set(x, y, 0); m.castShadow = true; m.receiveShadow = true;
      addOutline(m, r, r, DEPTH * 0.82, 0.09);
      Lv.root.add(m);
      Lv.stats.barrels += expl ? 1 : 0;
      return reg({ kind: 'barrel', explosive: expl, body, mesh: m, r, mass: body.mass, hp: expl ? 1.4 : 99, breakSpeed: 4.6, breakable: expl, dynamic: true, rec: true, init: { x, y }, hard: 1 });
    };
    B.ball = function (x, y, r, o) {
      o = o || {};
      r = r || 0.6;
      const body = mkBody({ x, y, mass: r * r * 1.6, shape: new CANNON.Sphere(r), mat: Lv.mats.o, ad: 0.05 });
      const m = new THREE.Mesh(geoSphere, mat('ba' + (o.color || 'w'), { color: o.color || '#ffffff', map: tex.ball, roughness: 0.28, phys: true, clearcoat: 1, clearcoatRoughness: 0.08 }));
      m.scale.setScalar(r); m.position.set(x, y, 0); m.castShadow = true; m.receiveShadow = true;
      addOutline(m, r, r, r, 0.08);
      Lv.root.add(m);
      const obj = reg({ kind: 'ball', body, mesh: m, r, mass: body.mass, hp: 99, breakable: false, dynamic: true, rec: true, init: { x, y }, hard: 1 });
      obj.body.material = Lv.mats.o;
      body.shapes[0].material = Lv.mats.o;
      return obj;
    };

    // ---- gatilhos ----
    B.target = function (x, y, o) {
      o = o || {};
      const r = o.r || 0.95, gold = !!o.golden;
      const g = new THREE.Group();
      const disc = new THREE.Mesh(geoCylZ, [mat('tg' + gold, { color: 0xffffff, roughness: 0.5 }), mat('tt' + gold, { color: 0xffffff, map: gold ? tex.targetGold : tex.target, roughness: 0.45, emissive: gold ? 0xffa800 : 0x000000, emissiveIntensity: gold ? 0.5 : 0 }), mat('tt' + gold, { color: 0xffffff, map: gold ? tex.targetGold : tex.target, roughness: 0.45 })]);
      disc.scale.set(r, r, 0.35); disc.castShadow = true;
      addOutline(disc, r, r, 0.35, 0.09);
      g.add(disc);
      g.position.set(x, y, 0);
      Lv.root.add(g);
      Lv.stats.targets++;
      const obj = reg({ kind: 'target', mesh: g, r, x, y, golden: gold, trigger: true, rec: true, hit: false, minD: 99, phase: rng() * 6 });
      Lv.triggers.push(obj);
      return obj;
    };
    B.coin = function (x, y) {
      const m = new THREE.Mesh(geoCylZ, [mat('co', { color: 0xffc933, roughness: 0.22, metalness: 1, emissive: 0x6a4400, emissiveIntensity: 0.35 }), mat('cf', { color: 0xffffff, map: tex.coin, roughness: 0.35, emissive: 0x553300, emissiveIntensity: 0.4 }), mat('cf', { color: 0xffffff, map: tex.coin })]);
      m.scale.set(0.42, 0.42, 0.09); m.position.set(x, y, 0); m.castShadow = true;
      Lv.root.add(m);
      Lv.stats.coins++;
      const obj = reg({ kind: 'coin', mesh: m, r: 0.5, x, y, trigger: true, rec: true, phase: rng() * 6 });
      Lv.triggers.push(obj);
      return obj;
    };
    B.coinArc = function (x0, y0, x1, y1, peak, n) {
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        B.coin(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * peak);
      }
    };
    B.coinLine = function (x, y, dx, dy, n) { for (let i = 0; i < n; i++) B.coin(x + dx * i, y + dy * i); };

    B.pad = function (x, y, w, power) {
      const body = mkBody({ x, y: y + 0.25, shape: new CANNON.Box(new CANNON.Vec3(w / 2, 0.25, 3)), mat: Lv.mats.pad });
      const g = new THREE.Group();
      const baseM = new THREE.Mesh(geoBox, mat('padb', { color: 0x3a1f86, roughness: 0.6 }));
      baseM.scale.set(w * 0.94, 0.3, 2.4); baseM.position.set(0, -0.1, 0); baseM.castShadow = true; g.add(baseM);
      const top = new THREE.Mesh(geoBox, mat('padt', { color: 0xff3d9a, roughness: 0.35, emissive: 0x6a0a3a, emissiveIntensity: 0.5 }));
      top.scale.set(w, 0.22, 2.6); top.position.set(0, 0.17, 0); top.castShadow = true; g.add(top);
      addOutline(top, w, 0.22, 2.6, 0.1);
      const stripe = new THREE.Mesh(geoBox, mat('pads', { color: 0xffd23f, emissive: 0xaa8800, emissiveIntensity: 0.6 }));
      stripe.scale.set(w * 0.6, 0.05, 2.7); stripe.position.set(0, 0.29, 0); g.add(stripe);
      g.position.set(x, y, 0);
      Lv.root.add(g);
      return reg({ kind: 'pad', body, mesh: g, top, w, power: power || 24, x, y, dynamic: false, squash: 0 });
    };

    B.mover = function (x, y, w, h, fn, o) {
      o = o || {};
      const body = mkBody({ x, y, mass: 0, type: KIN, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, DEPTH / 2 + 0.2)), mat: Lv.mats.o, sleep: false });
      const color = o.color || '#ff8a1f';
      const m = new THREE.Mesh(geoBox, mat('mv' + color, { color, map: tex.metal, normalMap: tex.metalN, roughnessMap: tex.metalR, roughness: 1, metalness: 0.65, emissive: o.glow ? color : 0x000000, emissiveIntensity: o.glow ? 0.35 : 0 }));
      m.scale.set(w, h, DEPTH + 0.4); m.position.set(x, y, 0); m.castShadow = true; m.receiveShadow = true;
      addOutline(m, w, h, DEPTH + 0.4, 0.09);
      if (o.stripes) {
        const s = new THREE.Mesh(geoBox, mat('mvs', { color: 0x1a0b33 }));
        s.scale.set(1.01, 0.18, 1.02); s.position.set(0, 0.15, 0);
        m.add(s);
      }
      Lv.root.add(m);
      const obj = reg({ kind: 'mover', body, mesh: m, w, h, fn, ang: 0, dynamic: false, rec: true, kin: true });
      Lv.movers.push(obj);
      return obj;
    };

    // ---- conjuntos ----
    const WOODS = ['#ffffff', '#f2c48a', '#e7a35a', '#ffd9a6'];
    const PAINT = ['#a98bff', '#6ec6ff', '#ffb066'];
    B.crateColor = function () { return rng() < 0.22 ? B.pick(PAINT) : B.pick(WOODS); };
    B.tower = function (x, cols, rows, s, o) {
      o = o || {};
      s = s || 1;
      let topY = 0;
      const list = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const off = r % 2 ? s * 0.5 : 0;
          const cx = x + (c - (cols - 1) / 2) * s + (cols > 1 ? off - s * 0.25 : 0) + (rng() - 0.5) * (o.jitter === undefined ? 0.05 : o.jitter);
          const cy = (o.y0 || 0) + s / 2 + r * s + 0.002 * r;
          let ob;
          if (o.explosiveAt && o.explosiveAt(r, c)) ob = B.barrel(cx, cy - s / 2 + 0.55, { explosive: true });
          else ob = B.crate(cx, cy, s, { color: B.crateColor() });
          list.push(ob);
        }
        topY = (r + 1) * s;
      }
      return { top: topY, list };
    };
    B.pyramid = function (x, base, s, o) {
      for (let r = 0; r < base; r++) for (let c = 0; c < base - r; c++) B.crate(x + (c - (base - r - 1) / 2) * s, s / 2 + r * s, s, { color: B.crateColor() });
    };
    B.wind = function (x0, x1, ax) { Lv.winds.push({ x0, x1, ax }); };
    B.lowgrav = function (x0, x1, f) { Lv.lowgs.push({ x0, x1, f }); };
    B.dormant = function (o, triggerX) {
      o.body.type = STA; o.body.mass = 0; o.body.updateMassProperties(); o.dormant = true; o.triggerX = triggerX;
      Lv.dormants.push(o);
    };
    B.announce = function (name, text) { Lv.announce.push({ name, text }); };
    return B;
  }

  // ---------------------------------------------------------------- física: callbacks
  function preStep() {
    const Lv = L;
    if (!Lv) return;
    if (!Lv.warm && !Lv.hold) Lv.t += FIXED;
    const t = Lv.warm ? 0 : Lv.t;
    for (const m of Lv.movers) {
      if (!m.alive) continue;
      const p = m.fn(t);
      const b = m.body;
      if (Lv.warm || Lv.hold) { b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); continue; }
      b.velocity.set((p[0] - b.position.x) / FIXED, (p[1] - b.position.y) / FIXED, 0);
      const na = p[2] || 0;
      b.angularVelocity.set(0, 0, (na - m.ang) / FIXED);
      m.ang = na;
    }
    const pl = Lv.player;
    if (pl && pl.alive && pl.flying) {
      const b = pl.body;
      for (const w of Lv.winds) if (b.position.x > w.x0 && b.position.x < w.x1) b.applyForce(new CANNON.Vec3(w.ax * b.mass, 0, 0));
      for (const g of Lv.lowgs) if (b.position.x > g.x0 && b.position.x < g.x1) b.applyForce(new CANNON.Vec3(0, GRAV * g.f * b.mass, 0));
      if (pl.grounded) {
        const k = Math.exp(-0.9 * FIXED);
        b.velocity.x *= k;
        b.angularVelocity.z *= Math.exp(-1.2 * FIXED);
      }
      const sp = Math.hypot(b.velocity.x, b.velocity.y);
      if (sp > 46) { b.velocity.x *= 46 / sp; b.velocity.y *= 46 / sp; }
      if (Lv.run) {
        const target = Lv.run.speed;
        const k = pl.grounded ? 1 : 0.4;
        const f = clamp((target - b.velocity.x) * 5, -12, 40);
        b.applyForce(new CANNON.Vec3(f * b.mass * k, 0, 0));
        b.angularVelocity.z = clamp(-b.velocity.x / pl.R, -22, 22) * (pl.grounded ? 1 : 0.5) * 0.9 + b.angularVelocity.z * 0.1;
      }
    }
  }

  function onCollide(a, ev) {
    if (!L || L.warm || !a.alive) return;
    const b = ev.body.userData;
    if (!b || !b.alive) return;
    if (b.dynamic && b.id < a.id) return;
    const v = Math.abs(ev.contact.getImpactVelocityAlongNormal());
    if (v < 1.2) return;
    const x = a.body.position.x, y = a.body.position.y;
    if (b.kind === 'pad') {
      if (a.kind === 'barrel' || a.kind === 'ball' || a.kind === 'player' || a.kind === 'crate') L.pendBoost.push({ o: a, pad: b });
      return;
    }
    const aP = a.kind === 'player', bP = b.kind === 'player';
    if (aP || bP) {
      const pl = aP ? a : b, other = aP ? b : a;
      pl.hitCount = (pl.hitCount || 0) + 1;
      pl.ch.squash(clamp(v / 18, 0.25, 1));
      if (v > 5) pl.ch.setExpr('hit', 0.45);
      const ground = other.kind === 'ground' || other.kind === 'platform' || other.kind === 'static';
      E.onEvent('hit', { obj: other, speed: v, x, y, ground, player: pl });
      if (!ground) {
        other.touched = true;
        damage(other, pl, v);
        if (other.kind === 'crate' || other.kind === 'plank') E.burst(x, y, { n: 3, color: other.color && other.color !== '#ffffff' ? other.color : '#e0a050', speed: 4, size: 0.14, life: 0.7 });
      }
      return;
    }
    // objeto x objeto
    a.touched = true;
    if (b.dynamic) b.touched = true;
    if (v > 3.5) E.onEvent('chain', { speed: v, x, y, a, b });
    damage(a, b, v);
    if (b.dynamic) damage(b, a, v);
  }

  function damage(o, by, v) {
    if (!o.alive || !o.breakable) return;
    if (o.kind === 'ground' || o.kind === 'static') return;
    const thr = o.breakSpeed || 5;
    const byG = by.kind === 'ground' || by.kind === 'platform' || by.kind === 'static' || by.kind === 'mover';
    if (v < thr + (byG ? 3.5 : 0)) return;
    const bm = by.mass || 8;
    const mf = clamp(bm / (o.mass || 1), 0.5, 3.2) * (by.kind === 'player' ? by.def.hard : 1) * (byG ? 0.35 : 1);
    o.hp -= (v - thr * 0.6) * 0.34 * mf;
    if (o.hp <= 0) {
      if (o.explosive) queueExplosion(o, 0);
      else if (L.pendDestroy.indexOf(o) < 0) L.pendDestroy.push(o);
    }
  }

  function queueExplosion(o, delay) {
    if (o.fused || !o.alive) return;
    o.fused = true;
    L.fuses.push({ o, t: delay || 0 });
  }

  function wakeNear(x, y, r) {
    for (const o of L.objs) if (o.dynamic && o.alive && o.body && o.body.sleepState !== 0) {
      const dx = o.body.position.x - x, dy = o.body.position.y - y;
      if (dx * dx + dy * dy < r * r) o.body.wakeUp();
    }
  }

  function destroyObj(o, byExp) {
    if (!o.alive) return;
    o.alive = false;
    const x = o.body.position.x, y = o.body.position.y;
    L.world.removeBody(o.body);
    o.mesh.visible = false;
    wakeNear(x, y, 3.2);
    const c = o.color && o.color !== '#ffffff' ? o.color : '#e0a050';
    E.burst(x, y, { n: 12, color: c, speed: 9, size: 0.22, life: 1.1 });
    E.burst(x, y, { n: 4, color: '#7a4a1e', speed: 6, size: 0.16, life: 1.0 });
    E.puff(x, y, { n: 2, color: '#e9d7b8', size: 0.9, life: 0.6 });
    if (L.rec2) L.rec2.events.push({ t: L.rec2.t, type: 'break', x, y, c });
    E.onEvent('destroy', { obj: o, byExp: !!byExp, x, y });
  }

  function explode(o) {
    if (!o.alive) return;
    o.alive = false;
    const x = o.body.position.x, y = o.body.position.y;
    L.world.removeBody(o.body);
    o.mesh.visible = false;
    const R = 8.5;
    E.ring(x, y, '#ffd23f', R * 1.5, 0.5);
    E.ring(x, y, '#ff6b1c', R * 1.0, 0.35);
    E.burst(x, y, { n: 26, color: '#ff8a1f', speed: 16, size: 0.3, life: 1.0, up: 4 });
    E.burst(x, y, { n: 14, color: '#ffd23f', speed: 12, size: 0.22, life: 0.9, up: 4 });
    E.puff(x, y, { n: 8, color: '#ff9a3a', size: 2.4, life: 0.7, speed: 5 });
    E.puff(x, y, { n: 6, color: '#3a2a55', size: 3.0, life: 1.2, speed: 3, vy: 1.5 });
    if (L.rec2) L.rec2.events.push({ t: L.rec2.t, type: 'boom', x, y });
    wakeNear(x, y, R + 2);
    let hit = 0;
    for (const q of L.objs) {
      if (!q.alive || !q.dynamic || q === o || !q.body) continue;
      const dx = q.body.position.x - x, dy = q.body.position.y - y;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const f = 1 - d / R;
      const nx = d < 0.01 ? 0 : dx / d, ny = d < 0.01 ? 1 : dy / d;
      const dv = (q.kind === 'player' ? 24 : 30) * f;
      q.body.wakeUp();
      q.body.velocity.x += nx * dv;
      q.body.velocity.y += ny * dv + dv * 0.45;
      q.body.angularVelocity.z += (Math.random() - 0.5) * 14 * f;
      q.touched = true;
      if (q.kind === 'player') q.ch.setExpr('hit', 0.8);
      else hit++;
      if (q.kind !== 'player' && q.breakable) {
        if (q.explosive) queueExplosion(q, 0.1 + d * 0.012);
        else if (d < R * 0.55) { q.hp = -1; if (L.pendDestroy.indexOf(q) < 0) L.pendDestroy.push(q); }
      }
    }
    E.onEvent('explode', { x, y, hit, obj: o });
  }

  // ---------------------------------------------------------------- jogador
  E.spawnPlayer = function (charId, x, y) {
    const def = CT.charById(charId), R = def.r;
    const world = L.world;
    const mP = L.mats.p;
    const cm = (a, b, f, r) => world.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction: f, restitution: r }));
    cm(mP, L.mats.g, 0.5, def.bounce * 0.9);
    cm(mP, L.mats.o, 0.35, def.bounce * 0.5);
    const body = L._mkBody({ x: x === undefined ? L.anchor.x : x, y: y === undefined ? L.anchor.y : y, mass: 0, type: CANNON.Body.KINEMATIC, shape: new CANNON.Sphere(R), mat: mP, sleep: false, ld: 0.02, ad: 0.3 });
    const ch = CT.makeCharacter(charId);
    ch.group.scale.setScalar(R / 0.62);
    ch.group.position.set(body.position.x, body.position.y, 0.1);
    L.root.add(ch.group);
    ch.group.traverse((m) => { if (m.isMesh) { m.castShadow = true; } });
    const obj = L._reg({ kind: 'player', body, mesh: ch.group, ch, def, R, mass: def.mass, dynamic: true, rec: true, flying: false, armed: true, grounded: false, turbo: 1, hitCount: 0 });
    L.player = obj;
    return obj;
  };

  E.launch = function (vx, vy) {
    const p = L.player;
    p.armed = false; p.flying = true; L.hold = false;
    p.body.type = CANNON.Body.DYNAMIC;
    p.body.mass = p.def.mass;
    p.body.updateMassProperties();
    p.body.velocity.set(vx, vy, 0);
    p.body.angularVelocity.set(0, 0, -vx * 0.08);
    p.body.wakeUp();
    p.ch.setCharge(0);
    p.ch.setExpr('fly', 0);
    p.ch.squash(0.5);
    L.sling.snap = 0.18;
    E.updateSling(L.anchor.x, L.anchor.y + 0.1);
    E.puff(p.body.position.x, p.body.position.y, { n: 6, color: '#ffffff', size: 0.7, speed: 3 });
  };

  E.resetPlayer = function () {
    const p = L.player, b = p.body;
    b.type = CANNON.Body.KINEMATIC; b.mass = 0; b.updateMassProperties();
    b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    b.position.set(L.anchor.x, L.anchor.y, 0);
    b.quaternion.set(0, 0, 0, 1);
    p.armed = true; p.flying = false; p.grounded = false; p.turbo = 1; p.hitCount = 0;
    p.mesh.position.set(L.anchor.x, L.anchor.y, 0.1);
    p.mesh.rotation.set(0, 0, 0);
    p.ch.setExpr('idle', 0);
    E.updateSling(L.anchor.x, L.anchor.y);
  };

  E.startRun = function (speed) { // modo sobrevivência
    const p = L.player;
    p.armed = false; p.flying = true;
    p.body.type = CANNON.Body.DYNAMIC; p.body.mass = p.def.mass * 0.9; p.body.updateMassProperties();
    p.body.velocity.set(speed, 0, 0);
    p.body.linearDamping = 0.0;
    L.run = { speed };
    p.jumps = 2;
    p.ch.setExpr('fly', 0);
  };

  E.turbo = function () {
    const p = L.player;
    if (!p || !p.flying || p.turbo <= 0) return false;
    p.turbo--;
    const b = p.body, k = p.def.turbo;
    b.velocity.x = Math.max(b.velocity.x, 0) + 10 * k;
    if (b.velocity.y < 0) b.velocity.y *= 0.3;
    b.velocity.y += p.grounded ? 9 : 3.5;
    p.ch.setExpr('fly', 0.6);
    p.ch.squash(0.4);
    E.puff(b.position.x, b.position.y - 0.2, { n: 7, color: '#9ae7ff', size: 0.8, speed: 4, vx: -6, vy: 0 });
    E.burst(b.position.x, b.position.y, { n: 6, color: '#ffd23f', speed: 7, size: 0.15, life: 0.5, g: 0 });
    return true;
  };

  E.jump = function () {
    const p = L.player;
    if (!p || !p.flying) return false;
    if (p.grounded) p.jumps = 2;
    if (p.jumps <= 0) return false;
    p.jumps--;
    const b = p.body;
    b.velocity.y = 13.5;
    b.velocity.x = Math.max(b.velocity.x, L.run ? L.run.speed * 0.9 : 0);
    p.ch.squash(0.5);
    p.ch.setExpr('fly', 0.5);
    E.puff(b.position.x, b.position.y - 0.5, { n: 4, color: '#ffffff', size: 0.6, speed: 2.5 });
    return true;
  };

  E.setPlayerPos = function (x, y) {
    const p = L.player;
    p.body.position.set(x, y, 0);
    p.body.velocity.set(0, 0, 0);
    p.mesh.position.set(x, y, 0.1);
  };

  // ---------------------------------------------------------------- passo de simulação
  E.step = function (dt) {
    const Lv = L;
    if (!Lv || Lv.frozen) return;
    Lv.world.step(FIXED, dt, 6);
    postStep(dt);
  };

  function postStep(dt) {
    const Lv = L;
    const pl = Lv.player;
    // refletir saltos / pads
    for (const bst of Lv.pendBoost) {
      const o = bst.o;
      if (!o.alive) continue;
      const pw = bst.pad.power;
      o.body.velocity.y = Math.max(o.body.velocity.y, pw);
      o.body.velocity.x += o.kind === 'player' ? 3 : 0;
      bst.pad.squash = 1;
      E.puff(o.body.position.x, bst.pad.y + 0.5, { n: 4, color: '#ff9ad0', size: 0.7, speed: 3 });
      E.onEvent('pad', { x: o.body.position.x, y: bst.pad.y, obj: o, power: pw });
    }
    Lv.pendBoost.length = 0;

    // fusíveis -> explosões
    for (let i = Lv.fuses.length - 1; i >= 0; i--) {
      const f = Lv.fuses[i];
      f.t -= dt;
      if (f.t <= 0) { Lv.fuses.splice(i, 1); explode(f.o); }
    }
    for (const o of Lv.pendDestroy) destroyObj(o, false);
    Lv.pendDestroy.length = 0;

    // chão
    if (pl && pl.alive) {
      pl.grounded = false;
      const cs = Lv.world.contacts;
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        if (c.bi === pl.body) { if (c.ni.y < -0.55) { pl.grounded = true; break; } }
        else if (c.bj === pl.body) { if (c.ni.y > 0.55) { pl.grounded = true; break; } }
      }
      if (pl.grounded) pl.lastGround = Lv.t;
      if (pl.flying && Lv.run && pl.grounded) pl.jumps = 2;

      // gatilhos
      const px = pl.body.position.x, py = pl.body.position.y;
      for (const o of Lv.triggers) {
        if (!o.alive) continue;
        const d = Math.hypot(o.x - px, o.y - py);
        if (o.kind === 'coin') {
          if (d < o.r + pl.R + 0.1) {
            o.alive = false; o.mesh.visible = false;
            Lv.stats.coinsGot++;
            E.burst(o.x, o.y, { n: 6, color: '#ffd23f', speed: 6, size: 0.14, life: 0.5, g: 0.2 });
            if (Lv.rec2) Lv.rec2.events.push({ t: Lv.rec2.t, type: 'coin', x: o.x, y: o.y });
            E.onEvent('coin', { x: o.x, y: o.y });
          }
        } else if (o.kind === 'target') {
          if (d < o.r + pl.R * 0.85) {
            o.alive = false; o.hit = true; o.mesh.visible = false;
            Lv.stats.targetsHit++;
            E.ring(o.x, o.y, o.golden ? '#ffd23f' : '#ff3d6e', 9, 0.5);
            E.burst(o.x, o.y, { n: 24, speed: 12, size: 0.22, life: 1.2, rainbow: true, up: 4 });
            if (Lv.rec2) Lv.rec2.events.push({ t: Lv.rec2.t, type: 'target', x: o.x, y: o.y });
            E.onEvent('target', { obj: o, golden: o.golden, x: o.x, y: o.y });
          } else {
            if (d < o.minD) o.minD = d;
            if (!o.missed && px > o.x + 2 && o.minD < o.r + pl.R + 1.7) { o.missed = true; E.onEvent('nearmiss', { obj: o, x: o.x, y: o.y }); }
          }
        }
      }
      // caixas dormentes (chuva de caixas)
      for (const d of Lv.dormants) {
        if (d.dormant && d.alive && px > d.triggerX) {
          d.dormant = false;
          d.body.type = CANNON.Body.DYNAMIC; d.body.mass = d.mass; d.body.updateMassProperties(); d.body.wakeUp();
          if (d.kickVx) d.body.velocity.set(d.kickVx, 0, 0);
          else d.body.velocity.set(0, -4, 0);
        }
      }
    }

    // contagem de caixas derrubadas (barato: a cada 0.25 s)
    Lv.nextCheck -= dt;
    if (Lv.nextCheck <= 0) {
      Lv.nextCheck = 0.25;
      let down = 0, moved = 0;
      for (const o of Lv.objs) {
        if (!o.dynamic || o.kind === 'player' || !o.init) continue;
        let m = false;
        if (!o.alive) m = true;
        else if (o.body) { const dx = o.body.position.x - o.init.x, dy = o.body.position.y - o.init.y; m = dx * dx + dy * dy > 2.25; }
        if (m) { moved++; if (o.kind === 'crate' || o.kind === 'plank') down++; }
      }
      Lv.stats.cratesDown = down;
      Lv.stats.moved = moved;
    }

    // animações de elementos
    if (Lv.sling && Lv.sling.snap > 0) {
      Lv.sling.snap -= dt;
      if (Lv.sling.snap <= 0) E.updateSling(L.anchor.x, L.anchor.y);
    }
  }

  // ---------------------------------------------------------------- sincronizar malhas
  function angleOf(q) { return 2 * Math.atan2(q.z, q.w); }
  function syncAll(force) {
    for (const o of L.rec) {
      if (!o.alive || !o.body) continue;
      if (!force && o.body.sleepState === 2 && o.kind !== 'player') continue;
      o.mesh.position.x = o.body.position.x;
      o.mesh.position.y = o.body.position.y;
      o.mesh.rotation.z = angleOf(o.body.quaternion);
    }
  }
  E.syncAll = syncAll;

  E.frame = function (dt, state) {
    // dt = tempo de simulação já escalado
    if (!L) return;
    const Lv = L, t = performance.now() / 1000;
    if (!Lv.frozen) {
      syncAll(false);
      const pl = Lv.player;
      if (pl && pl.alive) {
        const sp = Math.hypot(pl.body.velocity.x, pl.body.velocity.y);
        pl.mesh.position.z = 0.1;
        if (pl.armed) { /* posição já definida pelo jogo */ }
        pl.ch.update(dt, pl.armed ? 0 : sp, pl.body.velocity.x, pl.body.velocity.y);
        if (pl.flying && sp > 14 && Math.random() < 0.5) E.puff(pl.body.position.x - 0.3, pl.body.position.y, { n: 1, color: '#ffffff', size: 0.5, life: 0.4, speed: 0.5 });
      }
    }
    for (const o of Lv.triggers) {
      if (!o.alive) continue;
      if (o.kind === 'coin') { o.mesh.rotation.y = t * 3 + o.phase; o.mesh.position.y = o.y + Math.sin(t * 3 + o.phase) * 0.15; }
      else { o.mesh.position.y = o.y + Math.sin(t * 1.6 + o.phase) * 0.12; o.mesh.rotation.z = Math.sin(t * 1.2 + o.phase) * 0.08; }
    }
    for (const o of Lv.objs) if (o.kind === 'pad' && o.squash > 0) {
      o.squash = Math.max(0, o.squash - dt * 3.5);
      o.top.scale.y = 0.22 * (1 - 0.7 * o.squash);
      o.top.position.y = 0.17 - 0.1 * o.squash;
    }
    for (const m of Lv.spin) m.rotation.z += (m.userData.sp || 0) * dt;
    updateParticles(dt);
  };

  // ---------------------------------------------------------------- câmera
  E.camSnap = function (x, y) { const c = E.cam; c.x = c.tx = x; c.y = c.ty = y; };
  E.camUpdate = function (dt, realDt) {
    const c = E.cam;
    const k = 4.2;
    c.x = CT.damp(c.x, c.tx, k, realDt);
    c.y = CT.damp(c.y, c.ty, k * 0.9, realDt);
    c.shake = Math.max(0, c.shake - realDt * 2.2);
    c.punch = Math.max(0, c.punch - realDt * 2.8);
    const aspect = camera.aspect;
    const fov = 45 + c.fovKick * 0;
    const th = Math.tan((fov * Math.PI) / 360);
    const baseD = 22 + Math.min(c.speed * 0.12, 5);
    const minW = aspect < 1 ? 20 : 0;
    let d = Math.max(baseD, minW ? minW / (2 * th * aspect) : 0);
    d *= 1 - c.punch * 0.07;
    c.halfW = d * th * aspect;
    const sh = c.shake * c.shake * 1.6;
    const sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;
    camera.position.set(c.x + sx, c.y + 3.2 + sy, d);
    camera.lookAt(c.x + sx, c.y + sy, 0);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    // luz acompanha a câmera
    const lx = Math.round(c.x / 4) * 4;
    sun.position.set(lx + 16, 36, 24);
    sun.target.position.set(lx, 4, 0);
    sun.target.updateMatrixWorld();
  };
  E.shake = function (a) { E.cam.shake = Math.min(1.3, Math.max(E.cam.shake, a)); };
  E.punch = function (a) { E.cam.punch = Math.max(E.cam.punch, a); };
  E.worldToScreen = function (x, y) {
    tmpV.set(x, y, 0).project(camera);
    return { x: (tmpV.x * 0.5 + 0.5) * window.innerWidth, y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight, behind: tmpV.z > 1 };
  };
  // ponto do mundo -> altura da câmera usada para mirar (conversão px→mundo aproximada)
  E.pxPerUnit = function () {
    const c = E.cam;
    const a = E.worldToScreen(c.x, c.y), b = E.worldToScreen(c.x + 1, c.y);
    return Math.abs(b.x - a.x) || 30;
  };

  // ---------------------------------------------------------------- sobrevivência
  E.survivalExtend = function (untilX) {
    const S = L.survival;
    const B = L.B;
    while (S.x < untilX) {
      B._cx = S.x;
      const len = CT.survivalChunk(B, S.x, L.diff + Math.floor(S.chunks / 4), L.rng, S.chunks);
      S.x += len;
      S.chunks++;
    }
  };
  E.survivalCull = function (behindX) {
    const keep = [];
    for (const o of L.objs) {
      if (o.cx !== undefined && o.cx + 24 < behindX) {
        if (o.alive && o.body) L.world.removeBody(o.body);
        if (o.mesh && o.mesh.parent) o.mesh.parent.remove(o.mesh);
        o.alive = false;
        if (o.kin) { const i = L.movers.indexOf(o); if (i >= 0) L.movers.splice(i, 1); }
      } else keep.push(o);
    }
    if (keep.length !== L.objs.length) {
      L.objs = keep;
      L.rec = keep.filter((o) => o.rec);
      L.triggers = L.triggers.filter((o) => o.alive);
      L.dormants = L.dormants.filter((o) => o.alive);
    }
  };

  // ---------------------------------------------------------------- gravação / replay
  E.recStart = function () { L.rec2 = { t: 0, acc: 0, frames: [], events: [], step: 1 / 30 }; };
  E.recTick = function (dt) {
    const r = L && L.rec2;
    if (!r) return;
    r.t += dt; r.acc += dt;
    if (r.acc >= r.step) {
      r.acc -= r.step;
      const n = L.rec.length, f = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const o = L.rec[i];
        if (o.body) { f[i * 4] = o.body.position.x; f[i * 4 + 1] = o.body.position.y; f[i * 4 + 2] = angleOf(o.body.quaternion); }
        else { f[i * 4] = o.mesh.position.x; f[i * 4 + 1] = o.mesh.position.y; f[i * 4 + 2] = o.mesh.rotation.z; }
        f[i * 4 + 3] = o.alive ? 1 : 0;
      }
      r.frames.push(f);
    }
  };
  E.recStop = function () { const r = L && L.rec2; if (L) L.rec2 = null; return r; };

  E.replayApply = function (rec, t) {
    const f = t / rec.step;
    const i = clamp(Math.floor(f), 0, rec.frames.length - 1), j = Math.min(i + 1, rec.frames.length - 1);
    const k = clamp(f - i, 0, 1);
    const A = rec.frames[i], Bf = rec.frames[j];
    const n = L.rec.length;
    for (let s = 0; s < n && s * 4 < A.length; s++) {
      const o = L.rec[s];
      const vis = A[s * 4 + 3] > 0.5;
      o.mesh.visible = vis;
      if (!vis) continue;
      o.mesh.position.x = A[s * 4] + (Bf[s * 4] - A[s * 4]) * k;
      o.mesh.position.y = A[s * 4 + 1] + (Bf[s * 4 + 1] - A[s * 4 + 1]) * k;
      o.mesh.rotation.z = A[s * 4 + 2] + (Bf[s * 4 + 2] - A[s * 4 + 2]) * k;
    }
    const pl = L.player;
    return pl ? { x: pl.mesh.position.x, y: pl.mesh.position.y } : { x: 0, y: 0 };
  };
})();
