/* CAOS TOTAL — personagens (visual 3D cartoon + atributos + ícones 2D) */
(function () {
  'use strict';
  const CT = window.CT;

  CT.CHARS = [
    { id: 'robot', name: 'Robô Desengonçado', cost: 0, power: 1.0, bounce: 0.28, mass: 3.0, turbo: 1.0, hard: 1.2, r: 0.62,
      blurb: 'Pesado e teimoso. Quebra tudo o que encontra.', bars: { Força: 0.8, Quique: 0.3, Peso: 0.9 } },
    { id: 'inflavel', name: 'Boneco Inflável', cost: 120, power: 0.95, bounce: 0.72, mass: 1.3, turbo: 1.0, hard: 0.85, r: 0.66,
      blurb: 'Leve e saltitante. Quica pra tudo quanto é lado!', bars: { Força: 0.55, Quique: 0.85, Peso: 0.35 } },
    { id: 'alien', name: 'Alien Atrapalhado', cost: 300, power: 1.08, bounce: 0.38, mass: 1.9, turbo: 1.4, hard: 1.0, r: 0.6,
      blurb: 'Lançamento potente e turbo extra no ar.', bars: { Força: 0.9, Quique: 0.4, Peso: 0.55 } },
    { id: 'gelatina', name: 'Gelatina Maluca', cost: 650, power: 0.92, bounce: 0.88, mass: 1.0, turbo: 1.0, hard: 0.8, r: 0.64,
      blurb: 'Quique máximo e bônus de ricochete.', bars: { Força: 0.45, Quique: 1.0, Peso: 0.25 } },
    { id: 'foto', name: 'Meu Personagem', cost: 0, photo: true, power: 1.0, bounce: 0.5, mass: 2.2, turbo: 1.15, hard: 1.1, r: 0.62,
      blurb: 'Seu rosto vira o herói do caos! A foto fica só no seu aparelho.', bars: { Força: 0.7, Quique: 0.55, Peso: 0.6 } },
  ];
  CT.charById = (id) => CT.CHARS.find((c) => c.id === id) || CT.CHARS[0];
  CT.charName = (id) => (id === 'foto' ? ((CT.Save && CT.Save.data.photoName) || 'Meu Personagem') : CT.charById(id).name);

  // ---- foto personalizada (fica só no aparelho) ----
  CT.photoCanvas = null; CT.photoVer = 0;
  CT.setPhotoFromDataURL = function (url, cb) {
    if (!url) { CT.photoCanvas = null; CT.photoVer++; if (cb) cb(false); return; }
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      cv.getContext('2d').drawImage(img, 0, 0, 256, 256);
      CT.photoCanvas = cv; CT.photoVer++;
      if (cb) cb(true);
    };
    img.onerror = () => { CT.photoCanvas = null; CT.photoVer++; if (cb) cb(false); };
    img.src = url;
  };
  CT.photoTexture = function () {
    if (!CT.photoCanvas) return null;
    if (!CT._ptex || CT._ptexVer !== CT.photoVer) {
      if (CT._ptex) CT._ptex.dispose();
      const t = new window.THREE.CanvasTexture(CT.photoCanvas);
      t.colorSpace = window.THREE.SRGBColorSpace; t.anisotropy = 4;
      CT._ptex = t; CT._ptexVer = CT.photoVer;
    }
    return CT._ptex;
  };

  // ================= 3D =================
  // normal map procedural de "poros"/imperfeições, compartilhado por todos os personagens
  CT.skinNormal = function () {
    if (CT._skinN) return CT._skinN;
    const W = 128, cv = document.createElement('canvas'); cv.width = cv.height = W;
    const g = cv.getContext('2d'), im = g.createImageData(W, W), h = new Float32Array(W * W);
    const r = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), m = (a) => ((a % 16) + 16) % 16; const a = r(m(xi), m(yi)), b = r(m(xi + 1), m(yi)), c = r(m(xi), m(yi + 1)), d = r(m(xi + 1), m(yi + 1)); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) h[y * W + x] = vn(x / 8, y / 8) * 0.6 + vn(x / 3, y / 3) * 0.4;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const a = (xx, yy) => h[((yy + W) % W) * W + ((xx + W) % W)];
      const nx = -(a(x + 1, y) - a(x - 1, y)) * 2.2, ny = (a(x, y + 1) - a(x, y - 1)) * 2.2, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
      im.data[i] = (nx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
    return (CT._skinN = t);
  };

  CT.makeCharacter = function (id) {
    const THREE = window.THREE;
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const M = (color, o) => new THREE.MeshPhysicalMaterial(Object.assign({ color, roughness: 0.5, metalness: 0.0 }, o || {}));
    const skin = CT.skinNormal();
    const OUTLINE = false; // visual realista: sem contorno de desenho
    const dark = new THREE.MeshBasicMaterial({ color: 0x1a0b33, side: THREE.BackSide });
    const G = CT._charGeo || (CT._charGeo = (function () {
      const cz = new THREE.CylinderGeometry(1, 1, 1, 40); cz.rotateX(Math.PI / 2);
      return { sph: new THREE.SphereGeometry(1, 28, 18), box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cap: new THREE.CapsuleGeometry(0.5, 1, 6, 12), cylZ: cz, torus: new THREE.TorusGeometry(0.62, 0.06, 8, 40) };
    })());
    const sph = G.sph, box = G.box, cyl = G.cyl, cap = G.cap;
    if (id === 'foto' && !CT.photoCanvas) id = 'robot';

    function S(geo, mat, sx, sy, sz, x, y, z, parent, outline) {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true;
      (parent || body).add(m);
      if (outline && OUTLINE) {
        const o = new THREE.Mesh(geo, dark);
        const t = 0.07;
        o.scale.set(1 + t / sx, 1 + t / sy, 1 + t / sz);
        m.add(o);
      }
      return m;
    }

    const white = M(0xf4f1ea, { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03 });
    const black = M(0x0b0614, { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 });
    const mouthMat = M(0x4a0b22, { roughness: 0.45, clearcoat: 0.5 });
    const parts = {};

    function face(parent, ex, ey, ez, er, py) {
      const eyeL = S(sph, white, er, er * 1.15, er * 0.7, -ex, ey, ez, parent, false);
      const eyeR = S(sph, white, er, er * 1.15, er * 0.7, ex, ey, ez, parent, false);
      const pupL = S(sph, black, er * 0.5, er * 0.55, er * 0.4, -ex, ey, ez + er * 0.55, parent, false);
      const pupR = S(sph, black, er * 0.5, er * 0.55, er * 0.4, ex, ey, ez + er * 0.55, parent, false);
      const mouth = S(sph, mouthMat, 0.2, 0.1, 0.12, 0, py, ez + 0.02, parent, false);
      parts.eyeL = eyeL; parts.eyeR = eyeR; parts.pupL = pupL; parts.pupR = pupR; parts.mouth = mouth;
      parts.er = er; parts.ex = ex; parts.ey = ey; parts.ez = ez; parts.py = py;
    }

    function limb(parent, x, y, mat, len, rad) {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      const m = S(cap, mat, rad, len, rad, 0, -len * 0.5, 0, pivot, true);
      parent.add(pivot);
      return pivot;
    }

    parts.id = id;
    if (id === 'foto') {
      const rim = M(0xff8a1f, { roughness: 0.3, metalness: 0.7, clearcoat: 0.6 });
      const yellow = M(0xffd23f, { roughness: 0.25, metalness: 0.8, clearcoat: 0.6 });
      const faceMat = new THREE.MeshPhysicalMaterial({ map: CT.photoTexture(), roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.1 });
      const backMat = M(0x7c3aed);
      const coin = S(G.cylZ, [rim, faceMat, backMat], 0.62, 0.62, 0.34, 0, 0, 0, body, true);
      const ring = new THREE.Mesh(G.torus, yellow);
      ring.position.z = 0.17; ring.castShadow = true; body.add(ring);
      parts.pmouth = S(sph, mouthMat, 0.001, 0.001, 0.05, 0, -0.26, 0.2, body, false);
      parts.armL = limb(body, -0.66, 0.0, yellow, 0.5, 0.12);
      parts.armR = limb(body, 0.66, 0.0, yellow, 0.5, 0.12);
      parts.legL = limb(body, -0.26, -0.58, rim, 0.34, 0.14);
      parts.legR = limb(body, 0.26, -0.58, rim, 0.34, 0.14);
      parts.coin = coin;
    } else if (id === 'robot') {
      const metal = M(0x5a49e8, { metalness: 0.85, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15, normalMap: skin, normalScale: new THREE.Vector2(0.25, 0.25) });
      const light = M(0xe4e9f5, { metalness: 0.9, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2, normalMap: skin, normalScale: new THREE.Vector2(0.2, 0.2) });
      const orange = M(0xff8a1f, { emissive: 0xff5a00, emissiveIntensity: 1.2, roughness: 0.3 });
      const rivet = M(0x2a2a32, { metalness: 1, roughness: 0.3 });
      S(box, metal, 0.95, 0.8, 0.8, 0, -0.18, 0, body, true);
      for (const [rx, ry] of [[-0.4, 0.12], [0.4, 0.12], [-0.4, -0.48], [0.4, -0.48]]) S(sph, rivet, 0.045, 0.045, 0.03, rx, ry, 0.41, body, false);
      S(box, rivet, 0.7, 0.03, 0.02, 0, -0.45, 0.405, body, false);
      const head = new THREE.Group();
      head.position.set(0, 0.5, 0);
      body.add(head);
      S(box, light, 0.82, 0.62, 0.72, 0, 0, 0, head, true);
      face(head, 0.2, 0.05, 0.36, 0.13, -0.16);
      S(cyl, light, 0.04, 0.35, 0.04, 0, 0.45, 0, head, false);
      parts.ant = S(sph, orange, 0.1, 0.1, 0.1, 0, 0.66, 0, head, true);
      parts.head = head;
      S(cyl, orange, 0.18, 0.2, 0.18, -0.55, -0.1, 0, body, false).rotation.z = Math.PI / 2;
      S(cyl, orange, 0.18, 0.2, 0.18, 0.55, -0.1, 0, body, false).rotation.z = Math.PI / 2;
      parts.armL = limb(body, -0.62, -0.05, metal, 0.5, 0.13);
      parts.armR = limb(body, 0.62, -0.05, metal, 0.5, 0.13);
      parts.legL = limb(body, -0.26, -0.55, light, 0.4, 0.13);
      parts.legR = limb(body, 0.26, -0.55, light, 0.4, 0.13);
      S(box, orange, 0.5, 0.18, 0.05, 0, -0.2, 0.42, body, false);
    } else if (id === 'inflavel') {
      const orange = M(0xff8a1f, { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4, sheenColor: new THREE.Color(0xffd0a0), normalMap: skin, normalScale: new THREE.Vector2(0.12, 0.12) });
      const yellow = M(0xffd23f, { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1, normalMap: skin, normalScale: new THREE.Vector2(0.1, 0.1) });
      S(sph, orange, 0.66, 0.66, 0.62, 0, 0, 0, body, true);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.1, 10, 28), yellow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.22;
      ring.scale.set(1, 1, 1);
      ring.castShadow = true;
      body.add(ring);
      S(sph, yellow, 0.2, 0.17, 0.2, 0, 0.64, 0, body, true);
      face(body, 0.22, 0.14, 0.58, 0.15, -0.2);
      parts.mouth.scale.set(0.26, 0.13, 0.12);
      parts.armL = limb(body, -0.62, 0.15, yellow, 0.62, 0.11);
      parts.armR = limb(body, 0.62, 0.15, yellow, 0.62, 0.11);
      parts.legL = limb(body, -0.25, -0.58, orange, 0.28, 0.17);
      parts.legR = limb(body, 0.25, -0.58, orange, 0.28, 0.17);
    } else if (id === 'alien') {
      const green = M(0x6fd04d, { roughness: 0.38, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xc8ff9a), clearcoat: 0.35, clearcoatRoughness: 0.4, normalMap: skin, normalScale: new THREE.Vector2(0.7, 0.7) });
      const green2 = M(0x45a832, { roughness: 0.42, sheen: 0.8, sheenColor: new THREE.Color(0xa6f080), clearcoat: 0.3, normalMap: skin, normalScale: new THREE.Vector2(0.7, 0.7) });
      const glow = M(0xffd23f, { emissive: 0xffa800, emissiveIntensity: 1.6, roughness: 0.2 });
      S(sph, green2, 0.38, 0.4, 0.34, 0, -0.45, 0, body, true);
      S(sph, green, 0.62, 0.52, 0.55, 0, 0.12, 0, body, true);
      face(body, 0.23, 0.2, 0.46, 0.2, -0.12);
      parts.pupL.material = parts.pupR.material = black;
      parts.mouth.scale.set(0.12, 0.07, 0.1);
      for (const sx of [-1, 1]) {
        const stalk = S(cyl, green2, 0.03, 0.32, 0.03, sx * 0.25, 0.7, 0, body, false);
        stalk.rotation.z = -sx * 0.4;
        S(sph, glow, 0.09, 0.09, 0.09, sx * 0.33, 0.88, 0, body, true);
      }
      parts.armL = limb(body, -0.5, -0.3, green2, 0.45, 0.07);
      parts.armR = limb(body, 0.5, -0.3, green2, 0.45, 0.07);
      parts.legL = limb(body, -0.14, -0.78, green2, 0.28, 0.09);
      parts.legR = limb(body, 0.14, -0.78, green2, 0.28, 0.09);
    } else {
      // gelatina
      const jelly = M(0xff3d9e, { roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.86, emissive: 0x8a1058, emissiveIntensity: 0.4, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.45, specularIntensity: 1, sheen: 0.5, sheenColor: new THREE.Color(0xffa0d8) });
      const bub = M(0xffd0ec, { roughness: 0.04, transparent: true, opacity: 0.8, clearcoat: 1 });
      parts.jelly = S(sph, jelly, 0.66, 0.6, 0.62, 0, 0, 0, body, false);
      S(sph, bub, 0.1, 0.1, 0.1, -0.3, -0.25, 0.15, body, false);
      S(sph, bub, 0.07, 0.07, 0.07, 0.34, -0.3, 0.1, body, false);
      S(sph, bub, 0.12, 0.12, 0.12, 0.28, 0.3, -0.2, body, false);
      S(sph, M(0xffe9a8, { emissive: 0xffd23f, emissiveIntensity: 0.8, roughness: 0.2 }), 0.18, 0.18, 0.14, 0, -0.38, -0.2, body, false);
      face(body, 0.22, 0.12, 0.54, 0.15, -0.14);
      parts.mouth.scale.set(0.22, 0.12, 0.1);
    }

    // estado de animação
    const st = { t: 0, sq: 0, expr: 'idle', exprT: 0, charge: 0, eyeS: 1, mouthW: 0.2, mouthH: 0.1, look: 0 };

    const ch = {
      group: root,
      parts,
      squash(a) { st.sq = Math.min(1, Math.max(st.sq, a)); },
      setExpr(e, hold) { if (e !== st.expr) { st.expr = e; st.exprT = hold || 0; } },
      setCharge(p) { st.charge = p; },
      update(dt, speed, vx, vy) {
        st.t += dt;
        const t = st.t;
        const fl = Math.min(1.25, 0.12 + speed / 13);
        const swing = Math.sin(t * (8 + speed * 0.35));
        if (parts.armL) {
          const flying = speed > 4;
          parts.armL.rotation.z = flying ? 2.3 + swing * 0.9 * fl : 0.25 + Math.sin(t * 2) * 0.1 + st.charge * 1.6;
          parts.armR.rotation.z = flying ? -2.3 - Math.sin(t * (8 + speed * 0.35) + 1.3) * 0.9 * fl : -0.25 - Math.sin(t * 2.2) * 0.1 - st.charge * 1.6;
          parts.legL.rotation.z = Math.sin(t * (9 + speed * 0.3) + 2) * 0.9 * fl;
          parts.legR.rotation.z = -Math.sin(t * (9 + speed * 0.3) + 0.6) * 0.9 * fl;
        }
        if (parts.ant) parts.ant.scale.setScalar(0.1 + Math.sin(t * 6) * 0.015);
        if (parts.head) parts.head.rotation.z = Math.sin(t * 9) * 0.18 * fl;

        // squash & stretch
        st.sq = Math.max(0, st.sq - dt * 4.2);
        const stretch = Math.min(0.28, speed / 90);
        let sy = 1 - 0.32 * st.sq + stretch - st.charge * 0.18;
        let sx = 1 + 0.26 * st.sq - stretch * 0.5 + st.charge * 0.1;
        if (id === 'gelatina') {
          const w = Math.sin(t * 15) * 0.08 * Math.min(1, speed / 6 + 0.25 + st.sq);
          sx += w;
          sy -= w;
        }
        body.scale.set(sx, sy, sx);

        // expressões
        if (st.exprT > 0) { st.exprT -= dt; if (st.exprT <= 0) st.expr = speed > 6 ? 'fly' : 'idle'; }
        let eyeS = 1, mw = 0.2, mh = 0.1, lookX = 0, lookY = 0;
        switch (st.expr) {
          case 'aim': eyeS = 0.85; mw = 0.14; mh = 0.05; lookX = 0.05; break;
          case 'fly': eyeS = 1.25; mw = 0.17; mh = 0.2; break;
          case 'hit': eyeS = 0.35; mw = 0.26; mh = 0.2; break;
          case 'dizzy': eyeS = 1.0; mw = 0.12; mh = 0.12; lookX = Math.cos(t * 12) * 0.07; lookY = Math.sin(t * 12) * 0.07; break;
          case 'win': eyeS = 0.55; mw = 0.3; mh = 0.2; break;
          default: mw = 0.2; mh = 0.09 + Math.sin(t * 2) * 0.01; if (Math.sin(t * 1.7) > 0.985) eyeS = 0.1;
        }
        if (parts.pmouth) {
          let tw = 0.001, th = 0.001;
          switch (st.expr) { case 'fly': tw = 0.15; th = 0.2; break; case 'hit': tw = 0.22; th = 0.27; break; case 'dizzy': tw = 0.1; th = 0.1; break; case 'win': tw = 0.24; th = 0.12; break; case 'aim': tw = 0.09; th = 0.03; break; }
          st.pw = CT.damp(st.pw || 0.001, tw, 22, dt); st.ph = CT.damp(st.ph || 0.001, th, 22, dt);
          parts.pmouth.scale.set(st.pw, st.ph, 0.05);
          parts.coin.rotation.y = Math.sin(t * 28) * 0.35 * st.sq;
        }
        if (parts.eyeL) {
          st.eyeS = CT.damp(st.eyeS, eyeS, 25, dt);
          st.mouthW = CT.damp(st.mouthW, mw, 18, dt);
          st.mouthH = CT.damp(st.mouthH, mh, 18, dt);
          const er = parts.er;
          parts.eyeL.scale.set(er, er * 1.15 * st.eyeS, er * 0.7);
          parts.eyeR.scale.set(er, er * 1.15 * st.eyeS, er * 0.7);
          const pe = st.eyeS < 0.5 ? 0.0001 : 1;
          parts.pupL.scale.set(er * 0.5 * pe, er * 0.55 * Math.min(1, st.eyeS) * pe, er * 0.4);
          parts.pupR.scale.copy(parts.pupL.scale);
          parts.pupL.position.set(-parts.ex + lookX, parts.ey + lookY, parts.ez + er * 0.55);
          parts.pupR.position.set(parts.ex + lookX, parts.ey + lookY, parts.ez + er * 0.55);
          const m = parts.mouth;
          m.scale.set(st.mouthW * (id === 'alien' ? 0.7 : 1), st.mouthH * (id === 'alien' ? 0.8 : 1), 0.12);
        }
      },
    };
    return ch;
  };

  // ================= ícones 2D (cartas, cartão de compartilhamento) =================
  CT.drawCharIcon = function (c, id, cx, cy, r) {
    c.save();
    c.translate(cx, cy);
    const lw = Math.max(2, r * 0.07);
    c.lineWidth = lw;
    c.strokeStyle = '#1a0b33';
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const grad = (a, b) => {
      const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      return g;
    };
    const eyes = (ex, ey, er) => {
      c.fillStyle = '#fff';
      for (const s of [-1, 1]) {
        c.beginPath(); c.ellipse(s * ex, ey, er, er * 1.15, 0, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#1a0b33';
        c.beginPath(); c.arc(s * ex + er * 0.12, ey + er * 0.1, er * 0.5, 0, 7); c.fill();
        c.fillStyle = '#fff';
      }
    };
    const mouth = (y, w, h) => {
      c.fillStyle = '#5b0f2a';
      c.beginPath(); c.ellipse(0, y, w, h, 0, 0, 7); c.fill(); c.stroke();
    };
    if (id === 'foto') {
      c.fillStyle = '#ffd23f';
      c.beginPath(); c.arc(0, 0, r * 1.0, 0, 7); c.fill(); c.stroke();
      c.save(); c.beginPath(); c.arc(0, 0, r * 0.88, 0, 7); c.clip();
      if (CT.photoCanvas) c.drawImage(CT.photoCanvas, -r * 0.88, -r * 0.88, r * 1.76, r * 1.76);
      else { c.fillStyle = '#4b2fa6'; c.fillRect(-r, -r, r * 2, r * 2); c.fillStyle = '#fff'; c.font = Math.round(r) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('📷', 0, 0); }
      c.restore();
      c.beginPath(); c.arc(0, 0, r * 0.88, 0, 7); c.stroke();
    } else if (id === 'robot') {
      c.fillStyle = '#ff8a1f';
      c.beginPath(); c.arc(0, -r * 1.02, r * 0.1, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(0, -r * 0.95); c.stroke();
      c.fillStyle = grad('#9d8cff', '#5b45e0');
      c.beginPath(); c.roundRect(-r * 0.85, -r * 0.8, r * 1.7, r * 1.6, r * 0.3); c.fill(); c.stroke();
      c.fillStyle = '#e6ecff';
      c.beginPath(); c.roundRect(-r * 0.62, -r * 0.5, r * 1.24, r * 0.95, r * 0.2); c.fill(); c.stroke();
      eyes(r * 0.25, -r * 0.12, r * 0.17);
      mouth(r * 0.22, r * 0.2, r * 0.07);
    } else if (id === 'inflavel') {
      c.fillStyle = grad('#ffb056', '#ff7a00');
      c.beginPath(); c.arc(0, 0, r * 0.95, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = '#ffd23f'; c.lineWidth = r * 0.22;
      c.beginPath(); c.arc(0, r * 0.1, r * 0.8, 0.35, Math.PI - 0.35); c.stroke();
      c.strokeStyle = '#1a0b33'; c.lineWidth = lw;
      c.fillStyle = '#ffd23f';
      c.beginPath(); c.ellipse(0, -r * 0.95, r * 0.2, r * 0.16, 0, 0, 7); c.fill(); c.stroke();
      eyes(r * 0.3, -r * 0.2, r * 0.2);
      mouth(r * 0.25, r * 0.28, r * 0.15);
    } else if (id === 'alien') {
      c.strokeStyle = '#1a0b33';
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(s * r * 0.3, -r * 0.7); c.lineTo(s * r * 0.55, -r * 1.05); c.stroke();
        c.fillStyle = '#ffd23f';
        c.beginPath(); c.arc(s * r * 0.58, -r * 1.1, r * 0.12, 0, 7); c.fill(); c.stroke();
      }
      c.fillStyle = grad('#a4f27f', '#3fae2e');
      c.beginPath(); c.ellipse(0, 0, r * 1.0, r * 0.88, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#1a0b33';
      for (const s of [-1, 1]) {
        c.beginPath(); c.ellipse(s * r * 0.36, -r * 0.05, r * 0.26, r * 0.34, s * 0.35, 0, 7); c.fill();
        c.fillStyle = '#fff';
        c.beginPath(); c.arc(s * r * 0.3, -r * 0.15, r * 0.08, 0, 7); c.fill();
        c.fillStyle = '#1a0b33';
      }
      mouth(r * 0.42, r * 0.12, r * 0.06);
    } else {
      c.fillStyle = grad('#ff9ad0', '#e0268a');
      c.beginPath(); c.ellipse(0, r * 0.05, r * 1.0, r * 0.88, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.beginPath(); c.ellipse(-r * 0.45, -r * 0.5, r * 0.22, r * 0.12, -0.6, 0, 7); c.fill();
      c.beginPath(); c.arc(r * 0.55, r * 0.45, r * 0.09, 0, 7); c.fill();
      eyes(r * 0.3, -r * 0.1, r * 0.18);
      mouth(r * 0.25, r * 0.2, r * 0.12);
    }
    c.restore();
  };
})();
