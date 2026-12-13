/* CAOS TOTAL — utilidades compartilhadas */
(function () {
  'use strict';
  const CT = (window.CT = window.CT || {});

  CT.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  CT.lerp = (a, b, t) => a + (b - a) * t;
  CT.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  CT.$ = (id) => document.getElementById(id);

  // PRNG determinístico (mulberry32) — base do desafio diário e dos códigos de desafio
  CT.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  CT.fmt = (n) => Math.round(n).toLocaleString('pt-BR');

  CT.todayStr = function () {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  };
  CT.dailySeed = () => parseInt(CT.todayStr().replace(/-/g, ''), 10);

  CT.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  CT.PHRASES = {
    epic: [
      'Isso foi cinema! Os móveis pedem demissão.',
      'Destruição nível profissional. Meu CEP mudou.',
      'Fui um meteoro com wi-fi ruim. Mas que meteoro!',
      'A física hoje trabalhou de graça e eu agradeço.',
      'Eu só queria dar um oi e acabei com a cidade.',
    ],
    good: [
      'Voei, quebrei, ri. Recomendo 10/10.',
      'Meu plano era elegância. Saiu caos mesmo.',
      'Acho que o chão me deve uma desculpa.',
      'Sem querer querendo derrubei tudo.',
      'Performance digna de um boneco de posto.',
    ],
    meh: [
      'Eu bati. A parede venceu. Mas eu tentei!',
      'Cheguei, vi e rolei pro lado errado.',
      'O personagem gostou, o chão nem tanto.',
      'Foi só o aquecimento. Juro.',
      'Aterrissagem perfeita... de cabeça.',
    ],
    record: [
      'NOVO RECORDE! Chama a imprensa!',
      'Quebrei meu próprio recorde e umas caixas também.',
      'Hoje o caos é meu. Tenta me superar!',
    ],
    close: [
      'Faltaram só {n} pontos. A revanche já está chamando.',
      'Quase! A diferença foi de {n} pontos.',
    ],
    fail: [
      'Plano: 1) voar 2) arrasar. Executei só o "voar".',
      'Caí tão bonito que ninguém reclamou.',
      'O chão e eu temos um relacionamento complicado.',
      'A gravidade venceu de novo. Revanche!',
    ],
  };
  CT.phrase = function (cat, vars) {
    let s = CT.pick(CT.PHRASES[cat] || CT.PHRASES.meh);
    if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
    return s;
  };
})();
