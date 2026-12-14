/* CAOS TOTAL — lógica principal: modos, pontuação, UI, entrada, compartilhamento, replay */
(function () {
  'use strict';
  const CT = window.CT, E = CT.Engine, Save = CT.Save, A = CT.Audio, $ = CT.$;
  const clamp = CT.clamp, fmt = CT.fmt;

  const MODES = {
    caos: { name: 'Caos', emoji: '🔥', desc: '60 segundos para somar o máximo de pontos. Lance quantas vezes conseguir!' },
    desafio: { name: 'Desafio', emoji: '🎯', desc: 'Objetivos específicos em 3 lançamentos. Vença cedo e ganhe mais estrelas.' },
    sobrev: { name: 'Sobrevivência', emoji: '🏃', desc: 'Corra, pule e escape da serra que te persegue. Cada vez mais difícil!' },
    recorde: { name: 'Recorde', emoji: '🏆', desc: 'Mesmo cenário, tentativas ilimitadas. Supere a sua melhor pontuação.' },
  };
  const AIM_MIN = 0.05, AIM_MAX = 1.45;

  const S = {
    state: 'boot', prev: null, mode: 'caos', scn: 0, time: 0, timeScale: 1, slow: null, slowCd: 0,
    aim: { angle: 0.85, power: 0.72, dragging: false, sx: 0, sy: 0, cx: 0, cy: 0, quickT: 0, enter: 0 },
    keys: {}, demo: { t: 0, launched: false, n: 0 }, hidden: false, over: false,
    fps: 60, lowT: 0, autoQ: true,
  };
  let run = null;
  let lastReplayBtn = false;

  // ======================================================================= util UI
  const el = {};
  function cacheEls() {
    ['gl', 'fx', 'hud', 'hudScore', 'hudMult', 'hudBest', 'hudCombo', 'hudComboBar', 'hudComboTxt', 'hudTimer', 'hudTimerBar', 'hudObjective', 'hudInfo',
      'btnPause', 'btnMute', 'turboBadge', 'chaser', 'powerWrap', 'powerFill', 'powerTxt', 'hint', 'floaters', 'banner', 'tutorial', 'tutTxt', 'flash', 'toasts',
      'scMenu', 'menuCoins', 'btnMuteMenu', 'modePills', 'modeDesc', 'btnPlay', 'btnScn', 'btnChar', 'btnDaily', 'btnCode', 'btnMissions', 'btnRecords', 'btnSettings', 'menuBest',
      'scPause', 'btnResume', 'btnRestart', 'btnPauseSettings', 'btnQuit', 'scResult', 'resTitle', 'resBadge', 'resScore', 'resDiff', 'resStars', 'resStats', 'resPhrase', 'resNotes',
      'shareCanvas', 'resCode', 'btnAgain', 'btnNext', 'btnShare', 'btnReplay', 'btnResMenu', 'replayBar', 'btnReplayClose',
      'mdScenarios', 'scnCards', 'mdChars', 'charCards', 'mdChallenges', 'chalCards', 'mdMissions', 'missionList', 'mdRecords', 'recordsBody', 'mdCode', 'codeInput', 'codeMsg', 'btnCodeGo',
      'mdSettings', 'mdPhoto', 'setMaster', 'setMusic', 'setMute', 'setVibrate', 'rowVibrate', 'setQuick', 'setShake', 'setQuality', 'btnReset', 'scError', 'errMsg', 'btnReload', 'scLoading',
    ].forEach((id) => (el[id] = $(id)));
  }
  const show = (id) => el[id].classList.remove('hidden');
  const hide = (id) => el[id].classList.add('hidden');
  function hideScreens() { ['scMenu', 'scPause', 'scResult'].forEach(hide); }
  function openModal(id) { show(id); }
  function closeModals() { document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden')); }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    el.toasts.appendChild(t);
    setTimeout(() => t.remove(), 3300);
  }

  let bannerUntil = 0, bannerPrio = 0;
  function banner(text, kind, prio) {
    const now = performance.now();
    prio = prio || 1;
    if (now < bannerUntil && prio < bannerPrio) return;
    bannerPrio = prio; bannerUntil = now + 650;
    const b = el.banner;
    b.className = 'banner k-' + (kind || 'combo');
    b.textContent = text;
    void b.offsetWidth;
    b.classList.add('show');
  }

  const floaters = [];
  let flIdx = 0, flBudget = 0;
  function floatText(text, x, y, cls) {
    if (flBudget <= 0) return;
    flBudget--;
    const p = E.worldToScreen(x, y);
    if (p.behind) return;
    let f = floaters[flIdx];
    if (!f) { f = document.createElement('div'); el.floaters.appendChild(f); floaters[flIdx] = f; }
    flIdx = (flIdx + 1) % 16;
    f.className = 'fl' + (cls ? ' ' + cls : '');
    f.textContent = text;
    f.style.left = clamp(p.x, 30, window.innerWidth - 30) + 'px';
    f.style.top = clamp(p.y, 90, window.innerHeight - 90) + 'px';
    f.style.animation = 'none'; void f.offsetWidth; f.style.animation = '';
  }

  function vib(p) { if (Save.data.settings.vibrate && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* ignore */ } } }
  function flash() { const f = el.flash; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  function sfx(n, a) { A.play(n, a); }

  // ======================================================================= erros
  function showError(msg) {
    if (!el.scError) { alert(msg); return; }
    el.errMsg.textContent = msg;
    show('scError');
  }
  window.addEventListener('error', (e) => { console.error(e.error || e.message); if (S.state !== 'boot' || el.scLoading) showError('Algo deu errado: ' + (e.message || 'erro desconhecido') + '. Tente recarregar o jogo.'); });
  window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); });

  // ======================================================================= missões
  const MISSIONS = [
    { id: 'crates', text: 'Derrube 40 caixas', t: 40, r: 60, k: 'sum' },
    { id: 'combo', text: 'Faça um combo de 10', t: 10, r: 70, k: 'max' },
    { id: 'coins', text: 'Colete 30 moedas', t: 30, r: 50, k: 'sum' },
    { id: 'barrels', text: 'Exploda 4 barris', t: 4, r: 80, k: 'sum' },
    { id: 'dist', text: 'Alcance 90 m em um lançamento', t: 90, r: 70, k: 'max' },
    { id: 'targets', text: 'Acerte 4 alvos', t: 4, r: 80, k: 'sum' },
    { id: 'games', text: 'Jogue 5 partidas', t: 5, r: 40, k: 'sum' },
    { id: 'score', text: 'Faça 3.000 pontos em uma partida', t: 3000, r: 90, k: 'max' },
  ];
  function ensureMissions() {
    const m = Save.data.missions;
    m.list = m.list.filter((x) => MISSIONS.find((d) => d.id === x.id));
    while (m.list.length < 3) {
      const free = MISSIONS.filter((d) => !m.list.find((x) => x.id === d.id));
      m.list.push({ id: free[Math.floor(Math.random() * free.length)].id, p: 0 });
    }
  }
  function missionEvent(id, v) {
    const m = Save.data.missions;
    let changed = false;
    m.list.forEach((x, i) => {
      if (x.id !== id) return;
      const d = MISSIONS.find((q) => q.id === id);
      const old = x.p;
      x.p = d.k === 'sum' ? x.p + v : Math.max(x.p, v);
      if (x.p !== old) changed = true;
      if (x.p >= d.t) {
        Save.data.coins += d.r; m.done++;
        toast('⭐ Missão cumprida: ' + d.text + ' (+' + d.r + ' 🪙)');
        sfx('unlock');
        const free = MISSIONS.filter((q) => !m.list.find((y) => y.id === q.id));
        m.list[i] = { id: free[Math.floor(Math.random() * free.length)].id, p: 0 };
      }
    });
    return changed;
  }

  // ======================================================================= progresso
  const unlockedScn = (i) => Save.data.totalScore >= CT.SCENARIOS[i].unlock;
  const bestKey = (mode, scn) => mode + ':' + scn;
  const getBest = (mode, scn) => Save.data.best[bestKey(mode, scn)] || 0;

  // ======================================================================= menu
  function refreshMenu() {
    const d = Save.data;
    el.menuCoins.textContent = fmt(d.coins);
    el.modePills.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.mode));
    el.modeDesc.textContent = MODES[S.mode].desc;
    const sc = CT.SCENARIOS[S.scn], ch = CT.charById(d.selectedChar);
    el.btnScn.textContent = sc.emoji + ' ' + sc.name;
    el.btnChar.textContent = '🙂 ' + CT.charName(ch.id);
    el.btnScn.style.display = S.mode === 'desafio' ? 'none' : '';
    const b = getBest(S.mode, S.scn);
    el.menuBest.textContent = S.mode === 'desafio'
      ? 'Desafios concluídos: ' + Object.keys(d.challenges).length + '/' + CT.CHALLENGES.length
      : (b ? 'Seu recorde aqui: ' + fmt(b) : 'Sem recorde ainda — seja o primeiro!');
    const dl = d.daily.date === CT.todayStr() ? d.daily.best : 0;
    el.btnDaily.textContent = '📅 Diário' + (dl ? ' · ' + fmt(dl) : '');
    el.btnMuteMenu.textContent = d.settings.mute ? '🔇' : '🔊';
    el.btnMute.textContent = d.settings.mute ? '🔇' : '🔊';
  }

  function goMenu() {
    S.over = false;
    closeModals(); hideScreens(); hide('hud'); hide('replayBar'); hide('tutorial');
    el.banner.className = 'banner';
    run = null;
    S.state = 'menu';
    A.setMood('menu');
    refreshMenu();
    show('scMenu');
    startDemo();
  }

  // ---------------------------------------------------------------- demonstração (fundo do menu: ensina a mecânica)
  function startDemo() {
    let scn = S.scn;
    if (S.mode === 'desafio') scn = 0;
    if (!unlockedScn(scn)) scn = 0;
    E.buildLevel({ scn, seed: 4242 + S.demo.n * 31, diff: 1, noEvent: true });
    E.spawnPlayer(Save.data.selectedChar);
    E.camSnap(E.get().anchor.x + aimOffset(), 6);
    E.cam.tx = E.get().anchor.x + aimOffset(); E.cam.ty = 6;
    S.demo.t = 0; S.demo.launched = false;
    S.demo.angle = 0.7 + Math.random() * 0.2; S.demo.power = 0.7 + Math.random() * 0.25;
    S.demo.n++;
    E.showAim(null);
  }
  function demoTick(sd, dt) {
    const L = E.get(), pl = L.player;
    S.demo.t += dt;
    E.step(sd);
    if (!S.demo.launched) {
      // anima o puxão do estilingue
      const k = clamp((S.demo.t - 0.6) / 1.2, 0, 1), pw = S.demo.power * k;
      const dx = -Math.cos(S.demo.angle) * pw * 2.4, dy = -Math.sin(S.demo.angle) * pw * 2.4;
      E.setPlayerPos(L.anchor.x + dx, L.anchor.y + dy);
      E.updateSling(L.anchor.x + dx, L.anchor.y + dy);
      pl.ch.setCharge(pw); pl.ch.setExpr('aim', 0.2);
      E.cam.tx = L.anchor.x + aimOffset(); E.cam.ty = 6;
      if (S.demo.t > 2.1) {
        const sp = (11 + 30 * S.demo.power) * pl.def.power;
        E.setPlayerPos(L.anchor.x, L.anchor.y);
        E.launch(Math.cos(S.demo.angle) * sp, Math.sin(S.demo.angle) * sp);
        S.demo.launched = true; S.demo.t = 0;
      }
    } else {
      const b = pl.body;
      E.cam.tx = b.position.x + 5; E.cam.ty = clamp(b.position.y * 0.6 + 2, 5, 30);
      E.cam.speed = Math.hypot(b.velocity.x, b.velocity.y);
      const sp = Math.hypot(b.velocity.x, b.velocity.y);
      if (S.demo.t > 8 || b.position.y < L.killY || (S.demo.t > 2 && sp < 0.8)) startDemo();
    }
  }

  // ======================================================================= corridas
  function dailyInfo() {
    const seed = CT.dailySeed();
    return { seed, scn: seed % CT.SCENARIOS.length };
  }

  function startRun(o) {
    closeModals(); hideScreens(); hide('replayBar');
    A.unlock();
    A.setMood('game');
    const mode = o.mode || S.mode;
    const d = Save.data;
    S.over = false;
    const scn = o.scn !== undefined ? o.scn : S.scn;
    run = {
      mode, scn, seedBase: o.seed !== undefined ? o.seed : (mode === 'recorde' ? 5000 + scn * 13 : (Math.floor(Math.random() * 1e6) + 1)),
      daily: !!o.daily, code: !!o.code, target: o.target || 0, chal: o.chal || null,
      launchIdx: 0, levelIdx: 0, launchesInLevel: 0, score: 0, timeLeft: 60, timerOn: false, ending: false, over: false,
      coinsGot: 0, combo: { count: 0, timer: 0, shown: 0 }, launch: null,
      stats: { maxDist: 0, hits: 0, crates: 0, barrels: 0, coins: 0, targets: 0, maxCombo: 0, launches: 0, time: 0, expl: 0, chaos: 0, near: 0 },
      best: o.daily ? (d.daily.date === CT.todayStr() ? d.daily.best : 0) : getBest(mode, scn),
      bestRec: null, ptsLog: [], launchesLeft: 3, attempt: 0, notes: [], t0: Date.now(),
    };
    d.stats.games++;
    missionEvent('games', 1);
    el.hudScore.textContent = '0'; run.shown = 0;
    show('hud');
    el.hudMult.classList.add('hidden');
    el.hudCombo.classList.add('hidden');
    el.chaser.classList.add('hidden');
    el.hudTimer.classList.remove('low');
    if (mode === 'sobrev') { startSurvival(); return; }
    nextLaunch(true);
  }

  function specFor() {
    const r = run;
    if (r.mode === 'desafio') return { scn: r.chal.scn, seed: r.chal.seed, diff: r.chal.diff, noEvent: true, mode: 'desafio' };
    if (r.mode === 'recorde') return { scn: r.scn, seed: r.seedBase, diff: 1, mode: 'recorde' };
    return { scn: r.scn, seed: (r.seedBase + r.levelIdx * 7919) >>> 0, diff: Math.min(4, r.levelIdx), mode: 'caos' };
  }

  // No modo Caos a fase PERSISTE entre lançamentos (a destruição fica). Só vira outra fase quando ela é "limpa".
  function levelCleared() {
    const L = E.get(), s = L.stats;
    if (s.cratesTotal >= 8) return s.cratesDown >= s.cratesTotal * 0.7;
    return s.moved >= s.dynTotal * 0.6;
  }
  function nextLaunch(first) {
    const r = run;
    let fresh = true, cleared = false;
    if (!first && E.get() && (r.mode === 'desafio' || r.mode === 'caos')) {
      cleared = r.mode === 'caos' && levelCleared();
      fresh = r.mode === 'caos' && (cleared || r.launchesInLevel >= 6);
    }
    if (!fresh) {
      E.resetPlayer();
      r.launchesInLevel++;
    } else {
      if (!first && r.mode === 'caos') r.levelIdx++;
      r.launchesInLevel = 1;
      const spec = specFor();
      r.spec = spec;
      E.buildLevel(spec);
      E.spawnPlayer(Save.data.selectedChar);
      flash();
      if (!first && r.mode === 'caos') {
        banner(cleared ? 'FASE LIMPA!' : 'NOVA FASE!', cleared ? 'gold' : 'combo', 4);
        if (cleared) { addScore(400, undefined, undefined, { noMult: true, min: 9e9 }); sfx('target'); }
      }
    }
    const L = E.get();
    if (!first) { r.launchIdx++; }
    r.attempt++;
    r.launch = { t: 0, startX: L.anchor.x, maxX: L.anchor.x, slowT: 0, bounces: [], destroyedT: [], chainT: [], pts: 0, active: true, chaosCd: 0, epicCd: 0, rec: fresh && r.mode !== 'desafio' };
    r.ptsLog = [];
    L.player.def = CT.charById(Save.data.selectedChar);
    S.state = 'aim'; S.aim.enter = S.time; S.aim.dragging = false;
    E.camSnap(L.anchor.x + aimOffset(), 6); E.cam.tx = L.anchor.x + aimOffset(); E.cam.ty = 6;
    for (const a of L.announce) banner(a.text, 'chaos', 3);
    setHudMode();
    el.turboBadge.classList.add('hidden');
    el.powerWrap.classList.remove('hidden');
    updateTutorial();
    hintFor();
  }

  function aimOffset() { return clamp(E.cam.halfW - 4, 4, 9); }

  function hintFor() {
    const q = Save.data.settings.quick;
    if (run.attempt <= 2 && run.mode !== 'sobrev') el.hint.textContent = q ? 'TOQUE para lançar!' : 'Arraste PARA TRÁS e solte!';
    else el.hint.textContent = '';
  }

  function updateTutorial() {
    const t = el.tutorial;
    if (Save.data.tutorialSeen || S.state !== 'aim' || run.mode === 'sobrev') { t.classList.add('hidden'); return; }
    t.classList.remove('hidden');
    t.classList.toggle('quick', !!Save.data.settings.quick);
    el.tutTxt.textContent = Save.data.settings.quick ? 'TOQUE PARA LANÇAR!' : 'ARRASTE PARA TRÁS E SOLTE!';
    const L = E.get(), p = E.worldToScreen(L.anchor.x, L.anchor.y);
    t.style.left = p.x + 'px'; t.style.top = p.y + 'px';
  }

  function setHudMode() {
    const m = run.mode;
    el.hudTimerBar.style.display = m === 'caos' ? '' : 'none';
    el.hudTimer.style.display = m === 'recorde' ? 'none' : '';
    el.hudObjective.classList.toggle('hidden', m !== 'desafio');
    el.chaser.classList.toggle('hidden', m !== 'sobrev');
    if (m === 'desafio') el.hudObjective.textContent = run.chal.text;
  }

  // ======================================================================= lançamento
  function trajectory(angle, power) {
    const L = E.get(), def = L.player.def;
    const sp = (11 + 30 * power) * def.power;
    let x = L.anchor.x, y = L.anchor.y, vx = Math.cos(angle) * sp, vy = Math.sin(angle) * sp;
    const pts = [];
    const sub = 6, h = 0.07 / sub, damp = Math.pow(1 - 0.02, h);
    for (let i = 0; i < 30; i++) {
      for (let s = 0; s < sub; s++) { vy -= 30 * h; vx *= damp; vy *= damp; x += vx * h; y += vy * h; }
      pts.push([x, y]);
      if (y < -0.5) break;
    }
    return pts;
  }

  function doLaunch(angle, power) {
    if (S.state !== 'aim') return;
    const L = E.get(), pl = L.player;
    power = clamp(power, 0.12, 1);
    const sp = (11 + 30 * power) * pl.def.power;
    E.setPlayerPos(L.anchor.x, L.anchor.y);
    E.launch(Math.cos(angle) * sp, Math.sin(angle) * sp);
    S.aim.dragging = false; S.aim.angle = angle; S.aim.power = power;
    S.state = 'flying';
    run.timerOn = run.mode === 'caos' ? true : run.timerOn;
    run.stats.launches++;
    run.launch.startX = L.anchor.x; run.launch.maxX = L.anchor.x;
    if (run.launch.rec) E.recStart();
    Save.data.tutorialSeen = true; hide('tutorial'); el.hint.textContent = '';
    el.powerWrap.classList.add('hidden'); E.showAim(null); clearFx();
    sfx('launch', power); vib(25);
    E.shake(0.25); E.punch(0.4);
    banner('', 'info', 0);
    updateTurboBadge();
  }

  function updateTurboBadge() {
    const L = E.get();
    const t = el.turboBadge;
    if (!L || !L.player || S.state !== 'flying' || run.mode === 'sobrev') { t.classList.add('hidden'); return; }
    if (L.player.turbo > 0) { t.classList.remove('hidden'); t.textContent = '⚡ TURBO: toque!'; }
    else t.classList.add('hidden');
  }

  // ======================================================================= pontuação / combos
  function multiplier() { return Math.min(6, 1 + Math.floor(run.combo.count / 3) * 0.5); }

  function addCombo(n) {
    const c = run.combo;
    const before = Math.floor(c.count);
    c.count += n; c.timer = 2.0;
    run.stats.maxCombo = Math.max(run.stats.maxCombo, Math.floor(c.count));
    const now = Math.floor(c.count);
    for (const th of [6, 12, 20, 32, 50]) {
      if (before < th && now >= th) {
        banner(th >= 20 ? 'COMBO x' + now + '!!' : 'COMBO!', th >= 20 ? 'epic' : 'combo', 2);
        sfx('combo', th >= 20 ? 3 : th >= 12 ? 2 : 1);
      }
    }
  }
  function addScore(pts, x, y, o) {
    o = o || {};
    if (!run || run.over) return 0;
    const m = o.noMult ? 1 : multiplier();
    const v = Math.round(pts * m);
    run.score += v;
    if (run.launch) { run.launch.pts += v; run.ptsLog.push({ t: run.launch.t, v }); }
    if (x !== undefined && v >= (o.min || 30)) floatText('+' + fmt(v), x, y + 1, o.cls);
    return v;
  }

  function slowmo(dur, scale) {
    if (S.slow && S.slow.scale < scale && S.slow.t < S.slow.dur * 0.7) return;
    if (S.slowCd > 0 && dur < 0.9) return;
    S.slow = { t: 0, dur, scale };
    S.slowCd = 2.2;
    sfx('slowmo');
  }
  function updateSlow(dt) {
    S.slowCd = Math.max(0, S.slowCd - dt);
    if (!S.slow) { S.timeScale = 1; return; }
    const s = S.slow;
    s.t += dt;
    const k = s.t / s.dur;
    if (k >= 1) { S.slow = null; S.timeScale = 1; return; }
    S.timeScale = k < 0.35 ? s.scale : s.scale + (1 - s.scale) * ((k - 0.35) / 0.65);
  }

  // ======================================================================= eventos do motor
  E.onEvent = function (type, d) {
    if (S.demo && S.state === 'menu') {
      if (type === 'hit' && d.speed > 14) E.shake(0.15);
      return;
    }
    if (!run || run.over || !run.launch || S.state === 'aim') return;
    const lau = run.launch;
    switch (type) {
      case 'hit': {
        if (d.ground) {
          if (d.speed > 6) {
            sfx('boing', clamp(d.speed / 25, 0.3, 1));
            E.puff(d.x, d.obj.kind === 'platform' ? d.y - 0.4 : 0.1, { n: 3, color: '#e9d7b8', size: 0.8, speed: 2 });
            E.shake(clamp(d.speed / 70, 0, 0.25));
            lau.bounces.push(lau.t);
            const recent = lau.bounces.filter((t) => lau.t - t < 3.2).length;
            if (recent >= 4 && lau.t - (lau.ricT || -9) > 4) {
              lau.ricT = lau.t;
              addScore(150 * (CT.charById(Save.data.selectedChar).id === 'gelatina' ? 1.5 : 1), d.x, d.y, { cls: 'big', noMult: true });
              banner('RICOCHETE!', 'near', 2);
            }
          } else if (d.speed > 2.5) sfx('hit', 0.3);
          break;
        }
        if (d.speed < 3) break;
        run.stats.hits++;
        addCombo(1);
        addScore(10 + d.speed * 2, d.x, d.y);
        sfx('hit', clamp(d.speed / 16, 0.4, 1.4));
        E.shake(clamp(d.speed / 38, 0.1, 0.8));
        E.punch(clamp(d.speed / 40, 0, 0.7));
        vib(clamp(d.speed * 2, 10, 50));
        E.puff(d.x, d.y, { n: 2, color: '#ffffff', size: 0.7, speed: 3 });
        if (d.speed > 17 && lau.t - lau.epicCd > 1.2) {
          lau.epicCd = lau.t;
          banner('COLISÃO ÉPICA!', 'epic', 3);
          addScore(120, d.x, d.y, { cls: 'big' });
          slowmo(0.9, 0.28); flash(); sfx('epic');
          E.ring(d.x, d.y, '#ffffff', 9, 0.4);
        }
        break;
      }
      case 'chain': {
        if (d.speed > 5) { addCombo(0.25); addScore(4, undefined, undefined, { min: 9e9 }); }
        lau.chainT.push(lau.t);
        const n = lau.chainT.filter((t) => lau.t - t < 1.4).length;
        const L = E.get();
        const need = Math.max(9, Math.min(16, L.stats.dynTotal * 0.12));
        if (n >= need && lau.t - lau.chaosCd > 6) {
          lau.chaosCd = lau.t;
          run.stats.chaos++;
          banner('CAOS ABSOLUTO!', 'chaos', 4);
          addScore(500, d.x, d.y, { cls: 'big', noMult: true });
          slowmo(1.1, 0.25); flash(); sfx('epic'); vib([40, 30, 80]);
          E.shake(0.9);
          E.burst(d.x, d.y, { n: 20, speed: 12, size: 0.24, rainbow: true, life: 1.4, up: 6 });
        }
        break;
      }
      case 'destroy': {
        run.stats.crates++;
        Save.data.stats.crates++;
        missionEvent('crates', 1);
        addCombo(0.4);
        addScore(25, d.x, d.y);
        sfx('crate');
        lau.destroyedT.push(lau.t);
        const n = lau.destroyedT.filter((t) => lau.t - t < 1.3).length;
        if (n >= 6 && lau.t - (lau.destT || -9) > 4) {
          lau.destT = lau.t;
          banner('DESTRUIÇÃO TOTAL!', 'epic', 3);
          addScore(300, d.x, d.y, { cls: 'big', noMult: true });
          E.shake(0.6);
        }
        break;
      }
      case 'explode': {
        run.stats.barrels++; run.stats.expl++;
        Save.data.stats.barrels++;
        missionEvent('barrels', 1);
        addCombo(3);
        addScore(300 + d.hit * 15, d.x, d.y, { cls: 'big' });
        banner('BOOM!', 'boom', 3);
        sfx('boom'); vib([30, 30, 70]);
        E.shake(1); E.punch(0.8);
        slowmo(0.9, 0.3); flash();
        break;
      }
      case 'coin': {
        run.stats.coins++; run.coinsGot++;
        Save.data.stats.coins++;
        missionEvent('coins', 1);
        addScore(10, d.x, d.y, { noMult: true, min: 9e9 });
        sfx('coin');
        break;
      }
      case 'target': {
        run.stats.targets++;
        Save.data.stats.targets++;
        missionEvent('targets', 1);
        addCombo(2);
        const base = d.golden ? 1250 : 250;
        addScore(base, d.x, d.y, { cls: 'big' });
        banner(d.golden ? 'ALVO DOURADO! x5' : 'NA MOSCA!', d.golden ? 'gold' : 'combo', 3);
        sfx('target'); vib(40);
        slowmo(0.7, 0.4);
        E.shake(0.4);
        break;
      }
      case 'pad': {
        sfx('boing', 1);
        addScore(20, d.x, d.y, { noMult: true, min: 9e9 });
        E.shake(0.2);
        break;
      }
      case 'nearmiss': {
        run.stats.near++;
        banner('QUASE!', 'near', 2);
        addScore(40, d.x, d.y, { noMult: true });
        sfx('tick');
        break;
      }
    }
  };

  // ======================================================================= fluxo de voo
  function peakWindow(log) {
    let best = 0, t = 0;
    for (let i = 0; i < log.length; i++) {
      let sum = 0;
      for (let j = i; j < log.length && log[j].t - log[i].t < 1.6; j++) sum += log[j].v;
      if (sum > best) { best = sum; t = log[i].t + 0.7; }
    }
    return { value: best, t };
  }

  function endLaunch(reason) {
    if (S.state !== 'flying') return;
    const L = E.get(), pl = L.player, lau = run.launch;
    S.state = 'between';
    lau.endReason = reason; lau.between = 0;
    el.turboBadge.classList.add('hidden');
    pl.flying = false;
    pl.ch.setExpr('dizzy', 3);
    if (reason === 'fall') { banner(L.lava ? 'ELIMINADO!' : 'CAIU!', 'near', 2); sfx('lose'); }
    else if (reason === 'stop') sfx('hit', 0.4);
    // replay do melhor momento
    const rec = E.recStop();
    if (rec && rec.frames.length > 10) {
      const pk = peakWindow(run.ptsLog);
      if (!run.bestRec || pk.value > run.bestRec.value) {
        run.bestRec = { rec, value: pk.value, peakT: pk.t > 0 ? pk.t : rec.t * 0.5, spec: run.spec, char: Save.data.selectedChar, scnName: CT.SCENARIOS[run.spec.scn].name };
      }
    }
    // distância
    const dist = Math.max(0, Math.floor(lau.maxX - lau.startX));
    run.stats.maxDist = Math.max(run.stats.maxDist, dist);
    Save.data.stats.maxDist = Math.max(Save.data.stats.maxDist, dist);
    missionEvent('dist', dist);
  }

  function flyTick(sd, dt) {
    const L = E.get(), pl = L.player, b = pl.body, lau = run.launch;
    E.step(sd);
    E.recTick(sd);
    lau.t += sd; run.stats.time += sd;
    const x = b.position.x, y = b.position.y;
    const sp = Math.hypot(b.velocity.x, b.velocity.y);
    if (x > lau.maxX) {
      const m0 = Math.floor(lau.maxX - lau.startX), m1 = Math.floor(x - lau.startX);
      lau.maxX = x;
      if (m1 > m0 && m1 > 0) {
        addScore((m1 - m0) * 4, undefined, undefined, { noMult: true, min: 9e9 });
        run.stats.maxDist = Math.max(run.stats.maxDist, m1);
        if (m1 % 50 === 0 && m1 > 0) { floatText(m1 + ' m!', x, y + 2, 'big'); sfx('combo', 1); }
      }
    }
    E.cam.tx = x + clamp(b.velocity.x * 0.3, -2, 9) + 3;
    E.cam.ty = clamp(y * 0.65 + 2.2, 5, 80);
    E.cam.speed = sp;
    // fim de lançamento
    if (y < L.killY || x < -30) { endLaunch('fall'); return; }
    if (lau.t > 1.0 && sp < 1.0) lau.slowT += sd; else lau.slowT = 0;
    if (lau.slowT > 1.1) { endLaunch('stop'); return; }
    if (lau.t > 24) endLaunch('timeout');
  }

  function betweenTick(sd, dt) {
    const L = E.get(), lau = run.launch, pl = L.player;
    E.step(sd);
    E.recTick(sd);
    lau.t += sd; lau.between += dt;
    // câmera: segue o monte de destroços
    E.cam.tx = pl.body.position.x + 3; E.cam.ty = clamp(pl.body.position.y * 0.5 + 3, 5, 40);
    const wait = run.mode === 'recorde' ? 1.0 : run.mode === 'desafio' ? 0.9 : 1.15;
    if (checkChallenge()) return;
    if (lau.between > wait) afterLaunch();
  }

  function afterLaunch() {
    const r = run;
    if (r.mode === 'caos') {
      if (r.ending || r.timeLeft <= 0) finishRun('time');
      else { E.recStop(); nextLaunch(false); }
    } else if (r.mode === 'recorde') finishRun('attempt');
    else if (r.mode === 'desafio') {
      r.launchesLeft--;
      if (r.launchesLeft <= 0) finishRun('lose');
      else nextLaunch(false);
    }
  }

  // ---------------------------------------------------------------------- desafio
  function challengeProgress() {
    const c = run.chal, L = E.get();
    switch (c.type) {
      case 'crates': return L.stats.cratesDown;
      case 'target': return L.stats.targetsHit;
      case 'distance': return run.stats.maxDist;
      case 'barrels': return run.stats.barrels;
      case 'moved': return L.stats.moved;
      case 'coins': return L.stats.coinsGot;
    }
    return 0;
  }
  function checkChallenge() {
    if (run.mode !== 'desafio' || run.over || run.won) return false;
    if (challengeProgress() >= run.chal.n) {
      run.won = true;
      banner('DESAFIO CUMPRIDO!', 'gold', 5);
      slowmo(1.0, 0.3); flash(); sfx('target');
      setTimeout(() => { if (run && run.won && !run.over) finishRun('win'); }, 1100);
      return true;
    }
    return false;
  }

  // ======================================================================= sobrevivência
  let saw = null;
  function startSurvival() {
    const spec = { scn: S.scn, seed: Math.floor(Math.random() * 1e6) + 1, diff: 0, survival: true, noEvent: true };
    if (!unlockedScn(spec.scn)) spec.scn = 0;
    run.scn = spec.scn;
    run.spec = spec;
    run.best = getBest('sobrev', run.scn);
    E.buildLevel(spec);
    const L = E.get();
    L.anchor = { x: -3, y: 2 };
    const pl = E.spawnPlayer(Save.data.selectedChar, 0, 0.9);
    makeSaw();
    run.surv = { wallX: -26, t: 0, startX: 0, lastCull: 0, lastDist: 0, lastSec: 0 };
    run.launch = { t: 0, startX: 0, maxX: 0, slowT: 0, bounces: [], destroyedT: [], chainT: [], pts: 0, active: true, chaosCd: 0, epicCd: 0, rec: false };
    run.timerOn = true;
    E.startRun(9);
    S.state = 'flying';
    E.camSnap(6, 5); E.cam.tx = 6; E.cam.ty = 5;
    setHudMode();
    el.powerWrap.classList.add('hidden');
    el.hint.textContent = 'TOQUE / ESPAÇO para pular (pulo duplo!)';
    setTimeout(() => { if (run && run.mode === 'sobrev') el.hint.textContent = ''; }, 4200);
    el.hudTimerBar.style.display = 'none';
  }
  function makeSaw() {
    const T = window.THREE, L = E.get();
    const g = new T.Group();
    const dark = new T.MeshStandardMaterial({ color: 0x3a0f2a, roughness: 0.6 });
    const red = new T.MeshStandardMaterial({ color: 0xff3d6e, emissive: 0xaa1030, emissiveIntensity: 0.6, roughness: 0.4 });
    const steel = new T.MeshStandardMaterial({ color: 0xd8dcf0, metalness: 0.6, roughness: 0.3 });
    const wall = new T.Mesh(new T.BoxGeometry(2.4, 60, 3), dark);
    wall.position.set(1.0, 14, -0.5);
    g.add(wall);
    g.userData.saws = [];
    for (let i = 0; i < 9; i++) {
      const s = new T.Group();
      const disc = new T.Mesh(new T.CylinderGeometry(2.1, 2.1, 0.5, 20), steel);
      disc.rotation.x = Math.PI / 2;
      s.add(disc);
      for (let k = 0; k < 10; k++) {
        const tooth = new T.Mesh(new T.ConeGeometry(0.42, 0.9, 4), red);
        const a = (k / 10) * Math.PI * 2;
        tooth.position.set(Math.cos(a) * 2.3, Math.sin(a) * 2.3, 0);
        tooth.rotation.z = a - Math.PI / 2;
        s.add(tooth);
      }
      s.position.set(2.3, -4 + i * 4.2, 0.2);
      s.userData.dir = i % 2 ? 1 : -1;
      g.add(s);
      g.userData.saws.push(s);
    }
    L.root.add(g);
    saw = g;
  }

  function survTick(sd, dt) {
    const L = E.get(), pl = L.player, b = pl.body, sv = run.surv, lau = run.launch;
    E.step(sd);
    sv.t += sd; run.stats.time += sd; lau.t += sd;
    const wallSpeed = Math.min(5 + sv.t * 0.14, 13.5);
    const runSpeed = Math.min(9.5 + sv.t * 0.1, 15.5);
    sv.wallX += wallSpeed * sd;
    L.run.speed = runSpeed;
    const x = b.position.x, y = b.position.y;
    const dist = Math.max(0, x - sv.startX);
    if (dist > sv.lastDist) {
      addScore((dist - sv.lastDist) * 3, undefined, undefined, { noMult: true, min: 9e9 });
      sv.lastDist = dist;
      run.stats.maxDist = Math.floor(dist);
    }
    if (sv.t - sv.lastSec >= 1) { sv.lastSec += 1; addScore(8, undefined, undefined, { noMult: true, min: 9e9 }); }
    if (x > sv.lastX) sv.lastX = x;
    E.survivalExtend(x + 75);
    if (sv.t - sv.lastCull > 0.6) { sv.lastCull = sv.t; E.survivalCull(sv.wallX - 14); }
    // serra
    if (saw) {
      saw.position.x = sv.wallX; saw.position.y = 0;
      for (const s of saw.userData.saws) s.rotation.z += s.userData.dir * 9 * dt;
    }
    const gap = x - sv.wallX;
    el.chaser.querySelector('i').style.width = clamp(100 - (gap - 2) * 4.5, 4, 100) + '%';
    if (gap < 1.4) { endSurvival('caught'); return; }
    if (y < L.killY) { endSurvival('fall'); return; }
    E.cam.tx = x + 7; E.cam.ty = clamp(y * 0.6 + 3, 5, 60); E.cam.speed = Math.hypot(b.velocity.x, b.velocity.y);
    if (b.velocity.x < 1.5 && gap < 9) { /* preso: a serra se aproxima */ }
  }
  function endSurvival(reason) {
    if (run.over) return;
    S.state = 'between'; run.launch.between = 0; run.launch.endReason = reason;
    const pl = E.get().player; pl.ch.setExpr('dizzy', 5);
    banner(reason === 'caught' ? 'A SERRA PEGOU!' : 'CAIU!', 'boom', 5);
    sfx('lose'); vib([60, 40, 100]); E.shake(1); flash();
    setTimeout(() => { if (run && !run.over) finishRun(reason); }, 1100);
  }

  // ======================================================================= fim de partida
  function finishRun(reason) {
    const r = run;
    if (!r || r.over) return;
    r.over = true;
    if (r.mode === 'desafio') {
      const won = reason === 'win';
      r.won = won;
      if (won) {
        const used = 3 - r.launchesLeft + 1;
        r.stars = clamp(4 - used, 1, 3);
        const last = r.launchesLeft === 1;
        if (last) { addScoreFinal(300); r.notes.push('VITÓRIA POR POUCO! +300'); }
        addScoreFinal(500 + r.stars * 100);
        r.notes.push('Objetivo cumprido! +' + (500 + r.stars * 100));
      }
    }
    if (r.mode === 'sobrev') r.score += 0;
    E.recStop();
    el.hud.classList.add('hidden');
    hide('hud'); hide('tutorial'); el.turboBadge.classList.add('hidden');
    el.banner.className = 'banner';
    S.state = 'result';

    const d = Save.data;
    const prevBest = r.daily ? r.best : getBest(r.mode, r.scn);
    const isRecord = r.mode !== 'desafio' && r.score > prevBest && r.score > 0;
    r.isRecord = isRecord; r.prevBest = prevBest;
    const oldTotal = d.totalScore;
    if (r.mode === 'desafio') {
      if (r.won) {
        const id = String(r.chal.id);
        const first = !d.challenges[id];
        d.challenges[id] = Math.max(d.challenges[id] || 0, r.stars);
        r.coinReward = 30 + r.stars * 15 + (first ? 40 : 0);
      } else r.coinReward = 5;
    } else r.coinReward = Math.floor(r.score / 250);
    const coinGain = r.coinsGot + r.coinReward;
    d.coins += coinGain; r.coinGain = coinGain;
    d.totalScore += Math.max(0, r.score);
    if (isRecord) {
      if (r.daily) d.daily = { date: CT.todayStr(), best: r.score };
      else d.best[bestKey(r.mode, r.scn)] = r.score;
    }
    if (r.daily && r.score > (d.daily.date === CT.todayStr() ? d.daily.best : 0)) d.daily = { date: CT.todayStr(), best: r.score };
    if (r.mode === 'caos' && !r.daily && isRecord) { /* já salvo */ }
    d.stats.maxCombo = Math.max(d.stats.maxCombo, r.stats.maxCombo);
    missionEvent('combo', r.stats.maxCombo);
    missionEvent('score', r.score);
    d.top.push({ mode: r.mode, scn: r.scn, score: r.score, ts: Date.now(), ch: d.selectedChar });
    d.top.sort((a, b) => b.score - a.score);
    d.top = d.top.slice(0, 10);
    // desbloqueios
    CT.SCENARIOS.forEach((s, i) => { if (oldTotal < s.unlock && d.totalScore >= s.unlock) { r.notes.push('🔓 Cenário desbloqueado: ' + s.name + '!'); } });
    ensureMissions();
    Save.save();
    if (r.notes.some((n) => n.startsWith('🔓'))) sfx('unlock');
    showResult(reason);
  }
  function addScoreFinal(v) { run.score += v; }

  // ======================================================================= tela de resultado
  function showResult(reason) {
    const r = run, d = Save.data;
    const sc = CT.SCENARIOS[r.scn];
    hideScreens(); hide('replayBar');
    el.resTitle.textContent = r.mode === 'desafio' ? (r.won ? 'DESAFIO CONCLUÍDO!' : 'NÃO FOI DESSA VEZ…')
      : r.mode === 'sobrev' ? (reason === 'caught' ? 'A SERRA PEGOU VOCÊ!' : 'VOCÊ CAIU!')
      : r.mode === 'caos' ? (r.daily ? 'DESAFIO DIÁRIO' : 'TEMPO ESGOTADO!') : 'TENTATIVA ' + r.attempt;
    el.resBadge.classList.toggle('hidden', !r.isRecord);
    if (r.isRecord) {
      const close = r.prevBest > 0 && r.score - r.prevBest <= Math.max(20, r.prevBest * 0.03);
      el.resBadge.textContent = close ? '🏆 NOVO RECORDE… POR POUCO!' : '🏆 NOVO RECORDE!';
      sfx('record');
    } else sfx(r.mode === 'desafio' && !r.won ? 'lose' : 'win');
    // contagem animada
    countUp(el.resScore, r.score);
    const diffEl = el.resDiff;
    diffEl.className = 'res-diff';
    if (r.mode === 'desafio') diffEl.textContent = r.won ? 'Estrelas conquistadas:' : 'Objetivo: ' + r.chal.text;
    else if (r.isRecord) { diffEl.textContent = r.prevBest ? '+' + fmt(r.score - r.prevBest) + ' acima do recorde anterior (' + fmt(r.prevBest) + ')' : 'Primeiro recorde!'; diffEl.classList.add('up'); }
    else { diffEl.textContent = 'Faltaram ' + fmt(r.prevBest - r.score) + ' para o recorde (' + fmt(r.prevBest) + ')'; diffEl.classList.add('down'); }
    el.resStars.classList.toggle('hidden', r.mode !== 'desafio');
    if (r.mode === 'desafio') el.resStars.textContent = r.won ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : '☆☆☆';
    const st = r.stats;
    const items = r.mode === 'sobrev'
      ? [['Distância', fmt(st.maxDist) + ' m'], ['Tempo', Math.floor(st.time) + ' s'], ['Combo máx.', 'x' + st.maxCombo], ['Moedas', '+' + r.coinGain]]
      : [['Distância', fmt(st.maxDist) + ' m'], ['Quebradas', st.crates], ['Barris', st.barrels], ['Combo máx.', 'x' + st.maxCombo], ['Alvos', st.targets], ['Moedas', '+' + r.coinGain]];
    el.resStats.innerHTML = items.map((i) => '<div><b>' + i[1] + '</b>' + i[0] + '</div>').join('');
    // frase engraçada
    let phrase;
    if (r.isRecord) phrase = CT.phrase('record');
    else if (r.mode !== 'desafio' && r.prevBest && r.score > r.prevBest * 0.75) phrase = CT.phrase('close', { n: fmt(r.prevBest - r.score) });
    else if (r.mode === 'desafio' && !r.won) phrase = CT.phrase('fail');
    else if (r.score >= 5000) phrase = CT.phrase('epic');
    else if (r.score >= 1800) phrase = CT.phrase('good');
    else phrase = CT.phrase(reason === 'caught' || reason === 'fall' ? 'fail' : 'meh');
    r.phrase = phrase;
    el.resPhrase.textContent = '“' + phrase + '”';
    el.resNotes.innerHTML = r.notes.map((n) => '<div>' + n + '</div>').join('');
    // código de desafio
    r.codeStr = (r.mode === 'caos') ? makeCode(r) : '';
    el.resCode.textContent = r.codeStr ? 'Código: ' + r.codeStr : '';
    drawShareCard(el.shareCanvas, r);
    el.btnReplay.classList.toggle('hidden', !(r.bestRec && r.mode !== 'sobrev' && r.mode !== 'desafio'));
    const hasNext = r.mode === 'desafio' && r.won && r.chal.id < CT.CHALLENGES.length;
    el.btnNext.classList.toggle('hidden', !hasNext);
    el.btnAgain.textContent = r.mode === 'desafio' ? (r.won ? '↻ REPETIR DESAFIO' : '↻ TENTAR DE NOVO') : r.mode === 'recorde' ? '↻ TENTAR DE NOVO' : '↻ JOGAR DE NOVO';
    show('scResult');
    A.setMood('menu');
  }

  function countUp(node, to) {
    const t0 = performance.now(), dur = 900;
    function f(t) {
      const k = clamp((t - t0) / dur, 0, 1);
      node.textContent = fmt(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && S.state === 'result') requestAnimationFrame(f); else node.textContent = fmt(to);
    }
    requestAnimationFrame(f);
  }

  function makeCode(r) { return 'CT-' + r.scn + (r.seedBase >>> 0).toString(36).toUpperCase() + '-' + Math.round(r.score); }
  function parseCode(s) {
    const m = /^CT-(\d)([0-9A-Z]{1,7})-(\d{1,8})$/.exec((s || '').trim().toUpperCase());
    if (!m) return null;
    const scn = parseInt(m[1], 10);
    if (scn < 0 || scn >= CT.SCENARIOS.length) return null;
    const seed = parseInt(m[2], 36);
    if (!isFinite(seed) || seed <= 0) return null;
    return { scn, seed, target: parseInt(m[3], 10) };
  }

  // ---------------------------------------------------------------------- cartão de compartilhamento
  function wrap(c, text, x, y, maxW, lh) {
    const words = text.split(' ');
    let line = '';
    const lines = [];
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
    lines.forEach((l, i) => c.fillText(l, x, y + i * lh));
    return lines.length;
  }
  function strokeFill(c, text, x, y, fill, sw) {
    c.lineJoin = 'round'; c.lineWidth = sw || 14; c.strokeStyle = '#1a0b33';
    c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y);
  }
  function drawShareCard(cv, r) {
    cv.width = 1080; cv.height = 1350;
    const c = cv.getContext('2d'), W = 1080, H = 1350;
    const sc = CT.SCENARIOS[r.scn];
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b1458'); g.addColorStop(0.55, '#6d2fe0'); g.addColorStop(1, sc.theme.card[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, 640);
    for (let i = 0; i < 18; i++) { c.rotate(Math.PI / 9); c.fillStyle = 'rgba(255,255,255,.06)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-90, -1200); c.lineTo(90, -1200); c.fill(); }
    c.restore();
    const FONT = 'ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.font = '900 150px ' + FONT;
    strokeFill(c, 'CAOS', W / 2, 190, '#ffd23f', 22);
    c.font = '900 120px ' + FONT;
    strokeFill(c, 'TOTAL', W / 2, 310, '#d9b3ff', 20);
    CT.drawCharIcon(c, Save.data.selectedChar, W / 2, 600, 190);
    c.font = '900 56px ' + FONT;
    strokeFill(c, 'PONTUAÇÃO', W / 2, 860, '#ffffff', 12);
    c.font = '900 200px ' + FONT;
    strokeFill(c, fmt(r.score), W / 2, 1030, '#ffd23f', 26);
    c.font = '800 44px ' + FONT;
    c.fillStyle = '#ffffff';
    c.fillText(MODES[r.mode].name + ' · ' + sc.name, W / 2, 1100);
    c.font = 'italic 800 42px ' + FONT;
    c.fillStyle = '#fff6c9';
    wrap(c, '“' + (r.phrase || '') + '”', W / 2, 1170, 900, 54);
    c.font = '900 40px ' + FONT;
    c.fillStyle = '#ffd23f';
    c.fillText(r.codeStr ? 'Código: ' + r.codeStr : 'Consegue me superar?', W / 2, 1300);
  }

  async function shareResult() {
    const r = run;
    if (!r) return;
    const url = location.protocol.startsWith('http') ? location.origin + location.pathname : '';
    const text = '🎮 CAOS TOTAL — fiz ' + fmt(r.score) + ' pontos! ' + (r.phrase || '') + (r.codeStr ? '\nTente me superar com o código: ' + r.codeStr : '\nConsegue me superar?') + (url ? '\n' + url : '');
    try {
      const blob = await new Promise((res) => el.shareCanvas.toBlob(res, 'image/png'));
      if (blob && navigator.canShare && window.File) {
        const file = new File([blob], 'caos-total.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, title: 'CAOS TOTAL' }); return; }
      }
      if (navigator.share) { await navigator.share(url ? { text, url, title: 'CAOS TOTAL' } : { text, title: 'CAOS TOTAL' }); return; }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    // alternativa: copiar texto
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
      } catch (e2) { ok = false; }
    }
    toast(ok ? '📋 Texto copiado! Cole onde quiser.' : 'Não foi possível copiar. Selecione o código na tela.');
  }

  // ======================================================================= replay
  let rp = null;
  function startReplay() {
    const br = run && run.bestRec;
    if (!br) return;
    hideScreens();
    S.state = 'replay';
    E.buildLevel(Object.assign({}, br.spec, { replay: true }));
    E.spawnPlayer(br.char);
    const L = E.get();
    L.frozen = true;
    const t0 = Math.max(0, br.peakT - 3.4), t1 = Math.min(br.rec.t - 0.05, br.peakT + 2.6);
    rp = { br, t: t0, t0, t1, ei: 0, px: 0, py: 0 };
    rp.events = br.rec.events.filter((e) => e.t >= t0);
    show('replayBar');
    E.camSnap(L.anchor.x + 9, 6);
    sfx('whoosh');
  }
  function replayTick(dt) {
    const br = rp.br;
    const near = Math.abs(rp.t - br.peakT) < 0.9;
    rp.t += dt * (near ? 0.35 : 1);
    const L = E.get();
    const p = E.replayApply(br.rec, rp.t);
    const pl = L.player;
    const spd = Math.hypot(p.x - rp.px, p.y - rp.py) / Math.max(dt, 0.001);
    rp.px = p.x; rp.py = p.y;
    pl.ch.update(dt, Math.min(spd, 40), 0, 0);
    while (rp.events.length && rp.events[0].t <= rp.t) {
      const ev = rp.events.shift();
      if (ev.type === 'break') { E.burst(ev.x, ev.y, { n: 12, color: ev.c, speed: 9, size: 0.22 }); sfx('crate'); }
      else if (ev.type === 'boom') { E.ring(ev.x, ev.y, '#ffd23f', 12, 0.5); E.burst(ev.x, ev.y, { n: 26, color: '#ff8a1f', speed: 16, size: 0.3 }); E.puff(ev.x, ev.y, { n: 8, color: '#ff9a3a', size: 2.4 }); sfx('boom'); E.shake(0.8); }
      else if (ev.type === 'coin') sfx('coin');
      else if (ev.type === 'target') { E.burst(ev.x, ev.y, { n: 20, rainbow: true, speed: 11 }); sfx('target'); }
    }
    E.cam.tx = p.x + 4; E.cam.ty = clamp(p.y * 0.65 + 2.2, 5, 80);
    E.cam.speed = spd;
    if (rp.t >= rp.t1) { rp.t = rp.t0; rp.events = br.rec.events.filter((e) => e.t >= rp.t0); }
  }
  function closeReplay() {
    rp = null;
    hide('replayBar');
    S.state = 'result';
    show('scResult');
  }

  // ======================================================================= tick principal
  let lastTs = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const now = ts / 1000;
    let dt = Math.min(0.05, now - lastTs || 0.016);
    lastTs = now;
    if (S.hidden) return;
    try { tick(dt); E.render(); } catch (e) { console.error(e); S.errCount = (S.errCount || 0) + 1; if (S.errCount === 3) showError('Erro no jogo: ' + e.message); }
  }

  function tick(dt) {
    S.time += dt;
    flBudget = Math.min(8, flBudget + dt * 14);
    monitorFps(dt);
    const st = S.state;
    if (st === 'boot') return;
    if (st === 'paused') { E.camUpdate(0, dt); return; }
    updateSlow(dt);
    const sd = dt * S.timeScale;
    const L = E.get();
    if (st === 'menu') demoTick(sd, dt);
    else if (st === 'replay') replayTick(dt);
    else if (run) {
      if (run.mode === 'caos' && run.timerOn && !run.over && (st === 'aim' || st === 'flying' || st === 'between')) {
        run.timeLeft -= dt;
        if (run.timeLeft <= 0) {
          run.timeLeft = 0;
          if (st === 'flying' && !run.ending) { run.ending = true; banner('ÚLTIMO LANÇAMENTO!', 'near', 4); }
          else if (st !== 'flying') { finishRun('time'); return; }
        }
      }
      if (st === 'aim') aimTick(sd, dt);
      else if (st === 'flying') run.mode === 'sobrev' ? survTick(sd, dt) : flyTick(sd, dt);
      else if (st === 'between') run.mode === 'sobrev' ? (E.step(sd), E.cam.tx = L.player.body.position.x + 4) : betweenTick(sd, dt);
      else if (st === 'result') E.step(sd);
      // combo
      if (run && !run.over) {
        const c = run.combo;
        if (c.timer > 0) { c.timer -= dt; if (c.timer <= 0) c.count = 0; }
        updateHud(dt);
        if (run.mode === 'desafio' && st === 'flying') checkChallenge();
      }
    }
    E.frame(sd, st);
    E.camUpdate(sd, dt);
    if (st === 'aim' || st === 'flying') {
      /* o motor ajusta luz e câmera; HUD no updateHud */
    }
  }

  // ---------------------------------------------------------------------- mira
  function aimTick(sd, dt) {
    const L = E.get(), pl = L.player, a = S.aim, K = S.keys;
    L.hold = true; // mexedores ficam parados enquanto você mira: nada cai antes do lançamento
    E.step(sd);
    E.cam.tx = L.anchor.x + aimOffset(); E.cam.ty = 6; E.cam.speed = 0;
    const quick = Save.data.settings.quick;
    if (quick) {
      a.quickT += dt;
      a.angle = 0.45 + 0.65 * (Math.sin(a.quickT * 1.7) * 0.5 + 0.5);
      a.power = 0.55 + 0.45 * (Math.sin(a.quickT * 2.4 + 1) * 0.5 + 0.5);
    } else if (!a.dragging) {
      if (K.ArrowUp || K.w) a.angle += dt * 0.9;
      if (K.ArrowDown || K.s) a.angle -= dt * 0.9;
      if (K.ArrowRight || K.d) a.power += dt * 0.7;
      if (K.ArrowLeft || K.a) a.power -= dt * 0.7;
      a.angle = clamp(a.angle, AIM_MIN, AIM_MAX); a.power = clamp(a.power, 0.12, 1);
    }
    const pw = a.power, an = a.angle;
    const pull = pw * 2.4;
    const px = L.anchor.x - Math.cos(an) * pull, py = L.anchor.y - Math.sin(an) * pull;
    const showPull = a.dragging || quick || true;
    E.setPlayerPos(px, py);
    E.updateSling(px, py);
    pl.ch.setCharge(pw); pl.ch.setExpr('aim', 0.2);
    E.showAim(trajectory(an, pw));
    el.powerFill.style.width = Math.round(pw * 100) + '%';
    el.powerTxt.textContent = 'FORÇA ' + Math.round(pw * 100) + '%  ·  ' + Math.round((an * 180) / Math.PI) + '°';
    if (a.dragging) drawFx(); else clearFx();
    updateTutorial();
  }

  // ---------------------------------------------------------------------- HUD
  function updateHud(dt) {
    const r = run;
    // pontuação animada
    const target = r.score;
    if (r.shown !== target) {
      const diff = target - r.shown;
      r.shown += Math.sign(diff) * Math.max(1, Math.ceil(Math.abs(diff) * Math.min(1, dt * 9)));
      if (Math.abs(target - r.shown) < 1) r.shown = target;
      el.hudScore.textContent = fmt(r.shown);
      if (!r.pulseT || performance.now() - r.pulseT > 200) { r.pulseT = performance.now(); el.hudScore.classList.remove('pulse'); void el.hudScore.offsetWidth; el.hudScore.classList.add('pulse'); }
    }
    // multiplicador / combo
    const m = multiplier(), c = r.combo;
    if (c.count >= 2) {
      el.hudMult.classList.remove('hidden');
      const txt = 'x' + (m % 1 ? m.toFixed(1) : m);
      if (el.hudMult.textContent !== txt) { el.hudMult.textContent = txt; el.hudMult.classList.remove('bump'); void el.hudMult.offsetWidth; el.hudMult.classList.add('bump'); }
      el.hudCombo.classList.remove('hidden');
      el.hudComboBar.style.width = clamp((c.timer / 2.0) * 100, 0, 100) + '%';
      el.hudComboTxt.textContent = 'COMBO ' + Math.floor(c.count);
    } else { el.hudMult.classList.add('hidden'); el.hudCombo.classList.add('hidden'); }
    // recorde
    const best = r.best || 0;
    if (r.mode === 'desafio') el.hudBest.textContent = '';
    else if (r.target && r.mode === 'caos') {
      const d2 = r.score - r.target;
      el.hudBest.textContent = '🎯 Meta do amigo: ' + fmt(r.target) + (d2 >= 0 ? '  (+' + fmt(d2) + ')' : '  (' + fmt(d2) + ')');
      el.hudBest.classList.toggle('up', d2 >= 0);
    } else if (best > 0) {
      const d2 = r.score - best;
      el.hudBest.textContent = 'Recorde: ' + fmt(best) + (d2 >= 0 ? '  (+' + fmt(d2) + ' 🔥)' : '  (' + fmt(d2) + ')');
      el.hudBest.classList.toggle('up', d2 >= 0);
    } else { el.hudBest.textContent = 'Primeiro recorde à vista!'; el.hudBest.classList.remove('up'); }
    // modos
    if (r.mode === 'caos') {
      const t = Math.ceil(r.timeLeft);
      el.hudTimer.textContent = t;
      el.hudTimer.classList.toggle('low', t <= 10 && r.timerOn);
      el.hudTimerBar.firstElementChild.style.transform = 'scaleX(' + clamp(r.timeLeft / 60, 0, 1) + ')';
      el.hudInfo.textContent = (r.timerOn ? '' : 'Tempo inicia ao lançar · ') + 'Lanç. ' + (r.launchIdx + 1);
    } else if (r.mode === 'desafio') {
      const L = E.get();
      el.hudTimer.textContent = '🚀 ' + r.launchesLeft;
      el.hudObjective.textContent = r.chal.text + ': ' + Math.min(fmt(challengeProgress()), r.chal.n) + '/' + r.chal.n;
      el.hudInfo.textContent = 'Lançamentos restantes';
    } else if (r.mode === 'sobrev') {
      el.hudTimer.textContent = fmt(r.stats.maxDist) + ' m';
      el.hudInfo.textContent = 'Tempo ' + Math.floor(r.stats.time) + ' s';
    } else el.hudInfo.textContent = 'Tentativa ' + r.attempt;
    if (S.state === 'flying' && r.mode !== 'sobrev') updateTurboBadge();
  }

  // ---------------------------------------------------------------------- entrada
  const fx = { ctx: null };
  function sizeFx() {
    el.fx.width = window.innerWidth; el.fx.height = window.innerHeight;
    fx.ctx = el.fx.getContext('2d');
  }
  function clearFx() { if (fx.ctx) fx.ctx.clearRect(0, 0, el.fx.width, el.fx.height); }
  function drawFx() {
    const c = fx.ctx, a = S.aim;
    if (!c) return;
    c.clearRect(0, 0, el.fx.width, el.fx.height);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(26,11,51,.7)'; c.lineWidth = 10;
    c.beginPath(); c.moveTo(a.sx, a.sy); c.lineTo(a.cx, a.cy); c.stroke();
    c.strokeStyle = '#ffd23f'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(a.sx, a.sy); c.lineTo(a.cx, a.cy); c.stroke();
    c.fillStyle = '#fff'; c.strokeStyle = '#1a0b33'; c.lineWidth = 4;
    c.beginPath(); c.arc(a.sx, a.sy, 10, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.arc(a.cx, a.cy, 16, 0, 7); c.fillStyle = '#ff8a1f'; c.fill(); c.stroke();
  }
  const maxDrag = () => Math.max(110, Math.min(window.innerWidth, window.innerHeight) * 0.3);

  function onDown(e) {
    A.unlock();
    if (e.button !== undefined && e.button > 0) return;
    const st = S.state;
    if (st === 'aim') {
      if (S.time - S.aim.enter < 0.12) return;
      if (Save.data.settings.quick) { doLaunch(S.aim.angle, S.aim.power); return; }
      const a = S.aim;
      a.dragging = true; a.sx = a.cx = e.clientX; a.sy = a.cy = e.clientY; a.id = e.pointerId;
      try { el.gl.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
      updateAimFromDrag();
    } else if (st === 'flying') {
      if (run.mode === 'sobrev') { if (E.jump()) sfx('boing', 0.5); }
      else if (E.turbo()) { sfx('whoosh'); vib(20); updateTurboBadge(); }
    }
  }
  function onMove(e) {
    const a = S.aim;
    if (!a.dragging || e.pointerId !== a.id) return;
    a.cx = e.clientX; a.cy = e.clientY;
    updateAimFromDrag();
  }
  function onUp(e) {
    const a = S.aim;
    if (!a.dragging || e.pointerId !== a.id) return;
    a.dragging = false;
    clearFx();
    const len = Math.hypot(a.sx - a.cx, a.sy - a.cy);
    if (len < 18) return; // toque curto = cancelar
    doLaunch(a.angle, a.power);
  }
  function updateAimFromDrag() {
    const a = S.aim;
    const dx = a.sx - a.cx, dy = a.cy - a.sy;
    const len = Math.hypot(dx, dy);
    a.power = clamp(len / maxDrag(), 0, 1);
    if (len > 8) a.angle = clamp(Math.atan2(dy, Math.max(dx, 0.001)), AIM_MIN, AIM_MAX);
    if (a.power < 0.12) a.power = 0.12;
    sfx('stretch', a.power);
  }

  function onKey(e, down) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    S.keys[k] = down;
    if (!down) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    A.unlock();
    if (e.repeat) return;
    if (k === 'm') toggleMute();
    if (S.state === 'menu') { if (k === 'Enter' && el.scMenu && !document.querySelector('.modal:not(.hidden)')) onPlay(); if (k === 'Escape') closeModals(); return; }
    if (k === 'Escape') { if (document.querySelector('.modal:not(.hidden)')) { closeModals(); return; } }
    if (S.state === 'aim') {
      if (k === ' ' || k === 'Enter') doLaunch(S.aim.angle, S.aim.power);
    } else if (S.state === 'flying') {
      if (k === ' ' || k === 'ArrowUp' || k === 'w') {
        if (run.mode === 'sobrev') { if (E.jump()) sfx('boing', 0.5); }
        else if (E.turbo()) { sfx('whoosh'); vib(20); updateTurboBadge(); }
      }
    } else if (S.state === 'result') {
      if (k === 'Enter' || k === ' ' || k === 'r') againRun();
    }
    if ((k === 'p' || k === 'Escape') && ['aim', 'flying', 'between'].includes(S.state)) pause();
    else if ((k === 'p' || k === 'Escape') && S.state === 'paused') resume();
    if (k === 'r' && ['aim', 'flying', 'between', 'paused'].includes(S.state)) restart();
  }

  // ---------------------------------------------------------------------- pausa / reinício
  function pause() {
    if (!['aim', 'flying', 'between'].includes(S.state)) return;
    S.prev = S.state; S.state = 'paused';
    S.aim.dragging = false; clearFx();
    show('scPause');
  }
  function resume() {
    if (S.state !== 'paused') return;
    hide('scPause'); closeModals();
    S.state = S.prev || 'aim';
    sfx('click');
  }
  function restart() {
    if (!run) return;
    hide('scPause');
    const o = { mode: run.mode, scn: run.scn, chal: run.chal, daily: run.daily, target: run.target };
    if (run.mode === 'caos' && (run.daily || run.code)) o.seed = run.seedBase;
    S.slow = null; S.timeScale = 1;
    startRun(o);
  }
  function againRun() {
    if (!run) return;
    hide('scResult');
    const o = { mode: run.mode, scn: run.scn, chal: run.chal, daily: run.daily, code: run.code, target: run.target };
    if (run.mode === 'caos' && (run.daily || run.code)) o.seed = run.seedBase;
    S.slow = null; S.timeScale = 1;
    startRun(o);
  }
  function toggleMute() {
    const s = Save.data.settings;
    s.mute = !s.mute;
    A.apply(s); Save.save(); refreshMenu();
    el.setMute.checked = s.mute;
  }

  // ======================================================================= entrada do menu
  function onPlay() {
    A.unlock(); sfx('click');
    if (S.mode === 'desafio') { buildChalCards(); openModal('mdChallenges'); return; }
    if (S.mode !== 'desafio' && !unlockedScn(S.scn)) { S.scn = 0; Save.data.selectedScn = 0; }
    startRun({ mode: S.mode, scn: S.scn });
  }

  function buildScnCards() {
    el.scnCards.innerHTML = '';
    CT.SCENARIOS.forEach((s, i) => {
      const open = unlockedScn(i);
      const card = document.createElement('button');
      card.className = 'card' + (i === S.scn ? ' sel' : '') + (open ? '' : ' locked');
      const b = Math.max(getBest('caos', i), getBest('recorde', i));
      card.innerHTML = '<div class="thumb" style="background:linear-gradient(135deg,' + s.theme.card[0] + ',' + s.theme.card[1] + ')">' + s.emoji + '</div><h3>' + s.name + '</h3>' +
        '<div>' + (open ? (b ? 'Melhor: ' + fmt(b) : s.desc) : '🔒 Faltam ' + fmt(s.unlock - Save.data.totalScore) + ' pts') + '</div>';
      card.onclick = () => {
        if (!open) { toast('🔒 Some mais ' + fmt(s.unlock - Save.data.totalScore) + ' pontos para desbloquear!'); sfx('tick'); return; }
        S.scn = i; Save.data.selectedScn = i; Save.save(); sfx('click');
        closeModals(); refreshMenu(); startDemo();
      };
      el.scnCards.appendChild(card);
    });
  }

  // ---------- personagem com foto ----------
  const PH = { img: null, x: 0, y: 0, zoom: 1, base: 1, drag: null, dirty: false };
  function photoDraw() {
    const cv = document.getElementById('photoCanvas'); if (!cv) return;
    const c = cv.getContext('2d'), W = cv.width;
    c.clearRect(0, 0, W, W);
    c.fillStyle = '#120826'; c.fillRect(0, 0, W, W);
    if (PH.img) {
      const sc = PH.base * PH.zoom, w = PH.img.width * sc, h = PH.img.height * sc;
      c.drawImage(PH.img, W / 2 - w / 2 + PH.x, W / 2 - h / 2 + PH.y, w, h);
    } else {
      c.fillStyle = '#b9a6ff'; c.font = '16px sans-serif'; c.textAlign = 'center';
      c.fillText('Toque em "Escolher foto"', W / 2, W / 2);
    }
    // máscara circular
    const R = W * 0.44;
    c.save(); c.fillStyle = 'rgba(10,4,24,.72)'; c.beginPath(); c.rect(0, 0, W, W); c.arc(W / 2, W / 2, R, 0, 7, true); c.fill('evenodd'); c.restore();
    c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.beginPath(); c.arc(W / 2, W / 2, R, 0, 7); c.stroke();
  }
  function photoClamp() {
    if (!PH.img) return;
    const W = 280, R = W * 0.44, sc = PH.base * PH.zoom;
    const mx = Math.max(0, (PH.img.width * sc) / 2 - R), my = Math.max(0, (PH.img.height * sc) / 2 - R);
    PH.x = Math.max(-mx, Math.min(mx, PH.x)); PH.y = Math.max(-my, Math.min(my, PH.y));
  }
  function photoSetImage(img) {
    PH.img = img; PH.x = 0; PH.y = 0; PH.zoom = 1;
    const W = 280, R = W * 0.44;
    PH.base = (R * 2) / Math.min(img.width, img.height); // cobre o círculo
    document.getElementById('photoZoom').value = 1;
    PH.dirty = true; photoDraw();
  }
  function openPhotoModal() {
    const d = Save.data;
    document.getElementById('photoName').value = d.photoName || 'Meu Personagem';
    PH.img = null; PH.dirty = false;
    if (d.photo) {
      const im = new Image();
      im.onload = () => { PH.img = im; PH.x = 0; PH.y = 0; PH.zoom = 1; PH.base = (280 * 0.88) / Math.min(im.width, im.height); PH.dirty = false; photoDraw(); };
      im.src = d.photo;
    }
    photoDraw();
    openModal('mdPhoto');
  }
  function photoLoadFile(file) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { toast('Imagem muito grande (máx. 25 MB).'); return; }
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); photoSetImage(im); };
    im.onerror = () => { URL.revokeObjectURL(url); toast('Não consegui abrir essa imagem. Tente JPG ou PNG.'); };
    im.src = url;
  }
  function photoSave() {
    const d = Save.data;
    const name = (document.getElementById('photoName').value || '').trim().slice(0, 18) || 'Meu Personagem';
    if (!PH.img) { toast('Escolha uma foto primeiro 📷'); return; }
    // recorta a área do círculo para 256x256
    const out = document.createElement('canvas'); out.width = out.height = 256;
    const c = out.getContext('2d'), W = 280, R = W * 0.44, k = 256 / (R * 2);
    const sc = PH.base * PH.zoom, w = PH.img.width * sc, h = PH.img.height * sc;
    c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256);
    c.drawImage(PH.img, (W / 2 - w / 2 + PH.x - (W / 2 - R)) * k, (W / 2 - h / 2 + PH.y - (W / 2 - R)) * k, w * k, h * k);
    let url = '';
    try { url = out.toDataURL('image/jpeg', 0.88); } catch (e) { toast('Não consegui processar essa imagem.'); return; }
    d.photo = url; d.photoName = name;
    d.selectedChar = 'foto';
    Save.save();
    CT.setPhotoFromDataURL(url, (ok) => {
      if (!ok) { toast('Não consegui usar essa imagem.'); return; }
      closeModals(); sfx('unlock'); toast('📸 ' + name + ' entrou no jogo!');
      buildCharCards(); openModal('mdChars'); refreshMenu(); startDemo();
    });
  }
  function removePhoto() {
    const d = Save.data;
    d.photo = ''; d.photoName = 'Meu Personagem';
    if (d.selectedChar === 'foto') d.selectedChar = 'robot';
    Save.save(); CT.setPhotoFromDataURL('');
    sfx('click'); buildCharCards(); refreshMenu(); startDemo(); toast('Foto removida.');
  }
  function bindPhoto() {
    const cv = document.getElementById('photoCanvas');
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (280 / r.width), y: (e.clientY - r.top) * (280 / r.height) }; };
    cv.addEventListener('pointerdown', (e) => { if (!PH.img) return; PH.drag = { p: pos(e), x: PH.x, y: PH.y }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', (e) => { if (!PH.drag) return; const p = pos(e); PH.x = PH.drag.x + (p.x - PH.drag.p.x); PH.y = PH.drag.y + (p.y - PH.drag.p.y); photoClamp(); photoDraw(); });
    const up = () => { PH.drag = null; cv.style.cursor = 'grab'; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const z = document.getElementById('photoZoom'); z.value = Math.max(1, Math.min(3, +z.value - Math.sign(e.deltaY) * 0.1)); z.oninput(); }, { passive: false });
    const z = document.getElementById('photoZoom');
    z.oninput = () => { PH.zoom = +z.value; photoClamp(); photoDraw(); };
    const f = document.getElementById('photoFile');
    document.getElementById('btnPhotoPick').onclick = () => { sfx('click'); f.value = ''; f.click(); };
    f.onchange = () => photoLoadFile(f.files && f.files[0]);
    document.getElementById('btnPhotoSave').onclick = photoSave;
  }

  function buildCharCards() {
    el.charCards.innerHTML = '';
    const d = Save.data;
    CT.CHARS.forEach((ch) => {
      const owned = ch.photo ? !!(d.photo && CT.photoCanvas) : d.unlockedChars.includes(ch.id);
      const card = document.createElement('div');
      card.className = 'card' + (d.selectedChar === ch.id ? ' sel' : '') + (owned ? '' : '');
      const cv = document.createElement('canvas');
      cv.width = 152; cv.height = 152;
      CT.drawCharIcon(cv.getContext('2d'), ch.id, 76, 82, 56);
      const bars = Object.keys(ch.bars).map((k) => '<div>' + k + '<div class="bar"><i style="width:' + ch.bars[k] * 100 + '%"></i></div></div>').join('');
      card.appendChild(cv);
      const h = document.createElement('h3'); h.textContent = CT.charName(ch.id); card.appendChild(h);
      const p = document.createElement('div'); p.textContent = ch.blurb; card.appendChild(p);
      const bw = document.createElement('div'); bw.className = 'bars'; bw.innerHTML = bars; card.appendChild(bw);
      const btn = document.createElement('button'); btn.className = 'btn';
      if (ch.photo) {
        const row = document.createElement('div'); row.className = 'row';
        if (!owned) {
          btn.textContent = '📷 Escolher foto'; btn.classList.add('primary');
          btn.onclick = () => { sfx('click'); openPhotoModal(); };
          row.appendChild(btn);
        } else {
          if (d.selectedChar === ch.id) { btn.textContent = '✔ Selecionado'; btn.disabled = true; }
          else { btn.textContent = 'Escolher'; btn.onclick = () => { d.selectedChar = ch.id; Save.save(); sfx('click'); buildCharCards(); refreshMenu(); startDemo(); }; }
          const b2 = document.createElement('button'); b2.className = 'btn'; b2.textContent = '✏ Editar';
          b2.onclick = () => { sfx('click'); openPhotoModal(); };
          const b3 = document.createElement('button'); b3.className = 'btn'; b3.textContent = '🗑';
          b3.title = 'Remover foto';
          b3.onclick = () => removePhoto();
          row.appendChild(btn); row.appendChild(b2); row.appendChild(b3);
        }
        card.appendChild(row); el.charCards.appendChild(card); return;
      }
      if (d.selectedChar === ch.id) { btn.textContent = '✔ Selecionado'; btn.disabled = true; }
      else if (owned) { btn.textContent = 'Escolher'; btn.onclick = () => { d.selectedChar = ch.id; Save.save(); sfx('click'); buildCharCards(); refreshMenu(); startDemo(); }; }
      else {
        btn.textContent = '🪙 ' + ch.cost + ' · Desbloquear';
        btn.classList.add('primary');
        btn.onclick = () => {
          if (d.coins < ch.cost) { toast('Faltam ' + (ch.cost - d.coins) + ' 🪙 — jogue mais partidas!'); sfx('tick'); return; }
          d.coins -= ch.cost; d.unlockedChars.push(ch.id); d.selectedChar = ch.id; Save.save();
          sfx('unlock'); toast('🎉 ' + ch.name + ' desbloqueado!');
          buildCharCards(); refreshMenu(); startDemo();
        };
      }
      card.appendChild(btn);
      el.charCards.appendChild(card);
    });
  }
  function buildChalCards() {
    el.chalCards.innerHTML = '';
    CT.CHALLENGES.forEach((c) => {
      const s = CT.SCENARIOS[c.scn];
      const open = unlockedScn(c.scn);
      const stars = Save.data.challenges[String(c.id)] || 0;
      const card = document.createElement('button');
      card.className = 'card' + (open ? '' : ' locked');
      card.innerHTML = '<div class="thumb" style="background:linear-gradient(135deg,' + s.theme.card[0] + ',' + s.theme.card[1] + ')">' + s.emoji + '</div><h3>#' + c.id + ' · ' + c.text + '</h3><div>' + s.name + '</div><div class="stars">' + (open ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '🔒') + '</div>';
      card.onclick = () => {
        if (!open) { toast('🔒 Desbloqueie o cenário "' + s.name + '" primeiro.'); return; }
        sfx('click'); startRun({ mode: 'desafio', chal: c, scn: c.scn });
      };
      el.chalCards.appendChild(card);
    });
  }
  function buildMissions() {
    ensureMissions();
    el.missionList.innerHTML = Save.data.missions.list.map((x) => {
      const d = MISSIONS.find((q) => q.id === x.id);
      return '<div class="mission">' + d.text + ' <small>(+' + d.r + ' 🪙)</small><div class="bar"><i style="width:' + clamp((x.p / d.t) * 100, 0, 100) + '%"></i></div><small>' + fmt(Math.min(x.p, d.t)) + ' / ' + fmt(d.t) + '</small></div>';
    }).join('') + '<p class="sub">Missões concluídas: ' + Save.data.missions.done + '</p>';
  }
  function buildRecords() {
    const d = Save.data;
    let h = '<table class="rec-table"><tr><th>Cenário</th><th>Caos</th><th>Recorde</th><th>Sobrev.</th></tr>';
    CT.SCENARIOS.forEach((s, i) => { h += '<tr><td>' + s.emoji + ' ' + s.name + '</td><td>' + (getBest('caos', i) ? fmt(getBest('caos', i)) : '—') + '</td><td>' + (getBest('recorde', i) ? fmt(getBest('recorde', i)) : '—') + '</td><td>' + (getBest('sobrev', i) ? fmt(getBest('sobrev', i)) : '—') + '</td></tr>'; });
    h += '</table><h3 class="sec">🏅 Melhores partidas</h3>';
    if (!d.top.length) h += '<p class="sub">Nenhuma partida ainda. Bora jogar!</p>';
    else {
      h += '<table class="rec-table"><tr><th>#</th><th>Modo · Cenário</th><th>Data</th><th>Pontos</th></tr>';
      d.top.forEach((t, i) => { h += '<tr><td>' + (i + 1) + '</td><td>' + MODES[t.mode].name + ' · ' + CT.SCENARIOS[t.scn].name + '</td><td>' + new Date(t.ts).toLocaleDateString('pt-BR') + '</td><td>' + fmt(t.score) + '</td></tr>'; });
      h += '</table>';
    }
    h += '<h3 class="sec">📊 Estatísticas</h3><p class="sub">Partidas: ' + d.stats.games + ' · Caixas quebradas: ' + fmt(d.stats.crates) + ' · Barris explodidos: ' + d.stats.barrels + ' · Maior combo: x' + d.stats.maxCombo + ' · Maior distância: ' + d.stats.maxDist + ' m · Pontos totais: ' + fmt(d.totalScore) + '</p>';
    if (!Save.persistent) h += '<p class="sub">⚠ O navegador bloqueou o armazenamento local: o progresso não será salvo.</p>';
    el.recordsBody.innerHTML = h;
  }
  function applySettingsUi() {
    const s = Save.data.settings;
    el.setMaster.value = s.master; el.setMusic.value = s.music; el.setMute.checked = s.mute; el.setVibrate.checked = s.vibrate;
    el.setQuick.checked = s.quick; el.setShake.checked = s.shake; el.setQuality.value = s.quality;
    el.rowVibrate.style.display = navigator.vibrate ? '' : 'none';
  }
  function applyQuality() {
    const q = Save.data.settings.quality;
    S.autoQ = q === 'auto';
    if (q === 'auto') {
      const weak = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.hardwareConcurrency || 4) <= 4;
      E.setQuality(S.curQ || (weak ? 'med' : 'high'));
      S.curQ = E.quality.name;
    } else { E.setQuality(q); S.curQ = q; }
  }
  function monitorFps(dt) {
    if (!S.autoQ || S.state === 'paused' || S.state === 'boot') return;
    S.fps = S.fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
    if (S.fps < 38) S.lowT += dt; else S.lowT = Math.max(0, S.lowT - dt);
    if (S.lowT > 2.5) {
      S.lowT = 0; S.fps = 60;
      if (S.curQ === 'high') { S.curQ = 'med'; E.setQuality('med'); }
      else if (S.curQ === 'med') { S.curQ = 'low'; E.setQuality('low'); }
    }
  }

  // ======================================================================= bind
  function bind() {
    const c = el.gl;
    c.addEventListener('pointerdown', onDown);
    c.addEventListener('pointermove', onMove);
    c.addEventListener('pointerup', onUp);
    c.addEventListener('pointercancel', onUp);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => onKey(e, true));
    window.addEventListener('keyup', (e) => onKey(e, false));
    window.addEventListener('resize', () => { E.resize(); sizeFx(); });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { S.hidden = true; A.suspend(); if (['aim', 'flying', 'between'].includes(S.state)) pause(); }
      else { S.hidden = false; lastTs = performance.now() / 1000; A.resume(); }
    });
    window.addEventListener('blur', () => { if (['aim', 'flying'].includes(S.state)) pause(); });

    document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => { sfx('click'); closeModals(); if (S.state === 'paused') show('scPause'); }));
    el.modePills.querySelectorAll('button').forEach((b) => (b.onclick = () => { A.unlock(); sfx('click'); S.mode = b.dataset.mode; Save.data.mode = S.mode; Save.save(); refreshMenu(); }));
    el.btnPlay.onclick = onPlay;
    el.btnScn.onclick = () => { A.unlock(); sfx('click'); buildScnCards(); openModal('mdScenarios'); };
    bindPhoto();
    el.btnChar.onclick = () => { A.unlock(); sfx('click'); buildCharCards(); openModal('mdChars'); };
    el.btnMissions.onclick = () => { A.unlock(); sfx('click'); buildMissions(); openModal('mdMissions'); };
    el.btnRecords.onclick = () => { A.unlock(); sfx('click'); buildRecords(); openModal('mdRecords'); };
    el.btnSettings.onclick = () => { A.unlock(); sfx('click'); applySettingsUi(); openModal('mdSettings'); };
    el.btnPauseSettings.onclick = () => { sfx('click'); hide('scPause'); applySettingsUi(); openModal('mdSettings'); };
    el.btnDaily.onclick = () => { A.unlock(); sfx('click'); const di = dailyInfo(); S.mode = 'caos'; startRun({ mode: 'caos', scn: di.scn, seed: di.seed, daily: true }); };
    el.btnCode.onclick = () => { A.unlock(); sfx('click'); el.codeMsg.textContent = ''; openModal('mdCode'); setTimeout(() => el.codeInput.focus(), 50); };
    el.btnCodeGo.onclick = () => {
      const p = parseCode(el.codeInput.value);
      if (!p) { el.codeMsg.textContent = 'Código inválido. Exemplo: CT-0ABC12-3500'; el.codeMsg.style.color = '#ffb4c2'; return; }
      sfx('click'); S.mode = 'caos';
      startRun({ mode: 'caos', scn: p.scn, seed: p.seed, target: p.target, code: true });
    };
    el.codeInput.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') el.btnCodeGo.onclick(); });
    el.codeInput.addEventListener('keyup', (e) => e.stopPropagation());
    el.btnPause.onclick = () => { A.unlock(); pause(); };
    el.btnMute.onclick = toggleMute;
    el.btnMuteMenu.onclick = () => { A.unlock(); toggleMute(); };
    el.btnResume.onclick = resume;
    el.btnRestart.onclick = () => { sfx('click'); restart(); };
    el.btnQuit.onclick = () => { sfx('click'); hide('scPause'); S.state = 'menu'; goMenu(); };
    el.btnAgain.onclick = () => { sfx('click'); againRun(); };
    el.btnNext.onclick = () => {
      sfx('click');
      const next = CT.CHALLENGES.find((q) => q.id === run.chal.id + 1);
      if (next && unlockedScn(next.scn)) { hide('scResult'); startRun({ mode: 'desafio', chal: next, scn: next.scn }); }
      else { toast('🔒 O próximo desafio está em um cenário ainda bloqueado.'); }
    };
    el.btnShare.onclick = shareResult;
    el.btnReplay.onclick = () => { sfx('click'); startReplay(); };
    el.btnReplayClose.onclick = () => { sfx('click'); closeReplay(); };
    el.btnResMenu.onclick = () => { sfx('click'); hide('scResult'); goMenu(); };
    el.btnReload.onclick = () => location.reload();
    el.btnReset.onclick = () => {
      if (confirm('Apagar todo o progresso (recordes, moedas, personagens)?')) {
        Save.reset(); S.scn = 0; S.mode = 'caos'; ensureMissions(); applySettingsUi(); closeModals(); refreshMenu(); startDemo(); toast('Progresso apagado.');
      }
    };
    const st = Save.data.settings;
    el.setMaster.oninput = () => { st.master = +el.setMaster.value; A.apply(st); Save.save(); };
    el.setMusic.oninput = () => { st.music = +el.setMusic.value; A.apply(st); Save.save(); };
    el.setMute.onchange = () => { st.mute = el.setMute.checked; A.apply(st); Save.save(); refreshMenu(); };
    el.setVibrate.onchange = () => { st.vibrate = el.setVibrate.checked; Save.save(); if (st.vibrate) vib(30); };
    el.setQuick.onchange = () => { st.quick = el.setQuick.checked; Save.save(); if (S.state === 'aim') { S.aim.quickT = 0; hintFor(); updateTutorial(); } };
    el.setShake.onchange = () => { st.shake = el.setShake.checked; Save.save(); };
    el.setQuality.onchange = () => { st.quality = el.setQuality.value; Save.save(); applyQuality(); };
    el.setMaster.addEventListener('change', () => sfx('click'));
  }

  // ======================================================================= boot
  function boot() {
    cacheEls();
    if (!window.THREE || !window.CANNON) { showError('Não foi possível carregar as bibliotecas do jogo (Three.js / cannon-es). Verifique se a pasta "lib" está junto do index.html.'); hide('scLoading'); return; }
    Save.load();
    ensureMissions();
    try {
      E.init(el.gl);
    } catch (e) {
      console.error(e);
      hide('scLoading');
      showError('Seu navegador não conseguiu iniciar os gráficos 3D (WebGL). Tente atualizar o navegador ou ativar a aceleração por hardware.');
      return;
    }
    // shake desativável
    const origShake = E.shake;
    E.shake = function (a) { if (Save.data.settings.shake) origShake(a); };
    S.mode = Save.data.mode || 'caos';
    if (!CT.SCENARIOS[Save.data.selectedScn] || !unlockedScn(Save.data.selectedScn)) Save.data.selectedScn = 0;
    S.scn = Save.data.selectedScn;
    if (Save.data.photo) CT.setPhotoFromDataURL(Save.data.photo, (ok) => { if (ok) { if (S.state === 'menu') startDemo(); } else if (Save.data.selectedChar === 'foto') { Save.data.selectedChar = 'robot'; Save.save(); refreshMenu(); } });
    else if (Save.data.selectedChar === 'foto') Save.data.selectedChar = 'robot';
    A.apply(Save.data.settings);
    applyQuality();
    sizeFx();
    bind();
    applySettingsUi();
    goMenu();
    hide('scLoading');
    requestAnimationFrame((t) => { lastTs = t / 1000; loop(t); });
    if (!Save.persistent) setTimeout(() => toast('⚠ Armazenamento bloqueado: o progresso não será salvo.'), 1500);
  }

  // ganchos para testes automatizados
  CT.debug = {
    S, get run() { return run; }, tick, startRun, doLaunch, endLaunch, finishRun, parseCode, makeCode, goMenu, pause, resume, restart, againRun,
    fast(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) tick(1 / 60); },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
