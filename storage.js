/* CAOS TOTAL — progresso salvo em LocalStorage (com fallback em memória) */
(function () {
  'use strict';
  const CT = window.CT;
  const KEY = 'caostotal.save.v1';

  function defaults() {
    return {
      coins: 0,
      totalScore: 0,
      unlockedChars: ['robot'],
      selectedChar: 'robot',
      selectedScn: 0,
      mode: 'caos',
      best: {}, // "modo:cenario" -> pontuação
      top: [], // melhores partidas
      challenges: {}, // id -> estrelas
      daily: { date: '', best: 0 },
      settings: { master: 0.8, music: 0.45, mute: false, vibrate: true, quick: false, quality: 'auto', shake: true },
      missions: { list: [], done: 0 },
      stats: { games: 0, crates: 0, barrels: 0, coins: 0, targets: 0, maxCombo: 0, maxDist: 0 },
      tutorialSeen: false,
      photo: '',
      photoName: 'Meu Personagem',
    };
  }

  function merge(base, o) {
    if (!o || typeof o !== 'object') return base;
    for (const k in base) {
      if (!(k in o)) continue;
      const b = base[k];
      if (b && typeof b === 'object' && !Array.isArray(b)) {
        base[k] = merge(b, o[k]);
      } else if (typeof o[k] === typeof b || b === null) {
        base[k] = o[k];
      }
    }
    // chaves dinâmicas (best, challenges)
    if (o.best && base.best !== undefined && typeof base.best === 'object') Object.assign(base.best, o.best);
    if (o.challenges && base.challenges !== undefined && typeof base.challenges === 'object') Object.assign(base.challenges, o.challenges);
    return base;
  }

  let data = defaults();
  let persistent = true;

  const Save = (CT.Save = {
    get data() {
      return data;
    },
    get persistent() {
      return persistent;
    },
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) data = merge(defaults(), JSON.parse(raw));
      } catch (e) {
        persistent = false;
      }
      if (!data.unlockedChars.includes('robot')) data.unlockedChars.push('robot');
    },
    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
      } catch (e) {
        persistent = false;
      }
    },
    reset() {
      data = defaults();
      Save.save();
    },
  });
})();
