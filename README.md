# 🎮 CAOS TOTAL

Jogo de navegador: **mire, lance, derrube tudo e cause o caos**. Três.js (3D) + cannon-es (física) + Web Audio (sons e música sintetizados) + LocalStorage (progresso). Sem instalação, sem cadastro, sem servidor.

## ▶ Como jogar (executar)

**Jeito mais fácil:** dê dois cliques em `index.html` (ou em `caos-total-single.html`, que é tudo em um arquivo só). Funciona direto do disco em Chrome, Edge, Firefox e Safari.

**Com servidor local (recomendado para celular/rede):**
```bash
cd caos-total
python3 -m http.server 8080      # ou: npx serve .
# abra http://localhost:8080  (no celular: http://IP-DO-SEU-PC:8080)
```

## 🌐 Como publicar (grátis)

| Opção | Passos |
|---|---|
| **Netlify Drop** | Acesse app.netlify.com/drop e arraste a pasta `caos-total` (ou só `caos-total-single.html` renomeado para `index.html`). |
| **GitHub Pages** | Suba a pasta num repositório → *Settings → Pages → Deploy from branch → main / root*. |
| **Vercel / Cloudflare Pages** | Importe o repositório; sem build, diretório de saída = raiz. |
| **Qualquer hospedagem** | Envie todos os arquivos mantendo a pasta `lib/`. O Web Share (compartilhar) só funciona em HTTPS. |

## 🕹 Controles

| | Mouse | Toque | Teclado |
|---|---|---|---|
| Mirar e definir força | arraste **para trás** do boneco | idem | setas / WASD |
| Lançar | solte | solte | Espaço / Enter |
| Turbo no ar (1x) / pular (Sobrevivência) | clique | toque | Espaço |
| Pausar / reiniciar / mudo | botão ⏸ | botão ⏸ | P (ou Esc) / R / M |

**Lançamento rápido (1 toque):** *Ajustes → Lançamento rápido* — ângulo e força oscilam sozinhos, basta tocar.

## 🧩 Modos
- **Caos** – 60 s (o relógio começa no 1º lançamento); a fase se renova a cada lançamento e fica mais difícil.
- **Desafio** – 12 desafios (derrubar caixas, acertar alvos, distância, barris, moedas), 3 lançamentos, até 3 estrelas.
- **Sobrevivência** – corra, pule (duplo) e escape da serra que acelera.
- **Recorde** – mesma fase fixa, tentativas ilimitadas, mostra a diferença para o seu melhor.

**Cenários (desbloqueio por pontos totais):** Torre Instável (0) · Fábrica Caótica (8.000) · Pista de Trampolins (25.000) · Arena de Bolas e Barris (50.000) · Plataformas Suspensas (90.000) · Labirinto Neon (140.000).
**Personagens (moedas):** Robô Desengonçado (grátis) · Boneco Inflável (120) · Alien Atrapalhado (300) · Gelatina Maluca (650). Diferenças são de atributos equilibrados; nada é pago.

## 🔗 Social (tudo local e real)
- **Compartilhar**: Web Share API (com a imagem do cartão) → se indisponível, copia o texto.
- **Desafio diário**: mesma semente para todos no dia (cenário e obstáculos idênticos).
- **Códigos de desafio** `CT-<cenário><semente>-<pontos>`: cole o código de um amigo em *🔑 Código* para jogar a mesma sequência de fases e tentar superar a pontuação.
- **Replay** do melhor momento da rodada, em câmera lenta no clímax.
- Não há ranking online: seria necessário um servidor, então foi deixado de fora de propósito.

## 🗂 Arquivos
```
index.html  style.css  game.js        interface, modos, pontuação, entrada, compartilhamento
world.js                              motor: Three.js + cannon-es (física 2.5D), partículas, câmera, replay
levels.js                             cenários, desafios, eventos aleatórios, trechos da Sobrevivência
characters.js  audio.js  storage.js  util.js
lib/vendor.min.js                     Three.js + cannon-es empacotados (offline)
tools/build-single.py                 gera caos-total-single.html
```
Dica: para criar um novo cenário, adicione um objeto em `CT.SCENARIOS` (levels.js) usando a API `B.*` (crate, barrel, target, pad, mover…).

## ⚙ Desempenho
Qualidade **Automática** reduz resolução, sombras e partículas se o FPS cair. A aba inativa pausa o jogo e o áudio. Erros (ex.: sem WebGL) aparecem numa tela clara com botão de recarregar.


## Novidades

- **Mundo persistente no modo Caos:** o que você destrói continua destruído entre os lançamentos. A fase só é trocada quando você limpa ~70% (**FASE LIMPA!** +400 pontos) ou depois de 6 lançamentos (**NOVA FASE!**). O modo Recorde continua recomeçando a cada tentativa, de propósito (mesma fase = comparação justa).
- **Personagem com foto:** em *Personagens → Meu Personagem* escolha uma foto, ajuste no círculo (arraste + zoom), dê um nome e pronto. A foto é reduzida para 256×256 e guardada apenas no LocalStorage do seu aparelho; nada é enviado para servidor algum. Ela também aparece no cartão de compartilhamento. Use fotos de pessoas que topam a brincadeira.

## Visual realista (v3)

- Iluminação PBR com tone mapping ACES, reflexos de ambiente gerados do céu de cada cenário, sombras suaves e névoa atmosférica.
- Pós-processamento: bloom (qualidade média e alta) e oclusão ambiente GTAO (só na alta). Em aparelhos fracos a qualidade automática desliga os efeitos.
- Texturas 100% procedurais com cor, relevo (normal map) e rugosidade: madeira, concreto, grama, metal escovado, barril.
- Cenário Torre e Trampolins com montanhas em camadas, pinheiros, pedras, nuvens e sol; os demais ganharam cores e materiais mais realistas.
- Personagens com materiais físicos: metal pintado, vinil brilhante, pele com poros e gelatina translúcida.
- A versão cartoon anterior está em `caos-total-cartoon.html`.
