# CAOS TOTAL

Jogo casual 3D de navegador, em português, com Three.js, física arcade própria, pontuação, combos, recorde local, efeitos sonoros sintetizados e compartilhamento.

## Executar
1. Extraia `caos-total.zip`.
2. Abra `index.html` em um navegador moderno com conexão à internet (o Three.js e a fonte são carregados por CDN).
3. Clique em **JOGAR AGORA**.
   - Arraste o mouse/dedo para trás para mirar e definir a força.
   - Solte para lançar.
   - `P` ou `Esc` pausa.
   - Use o botão ♫ para ligar/desligar efeitos sonoros.

Se o navegador restringir recursos ao abrir o arquivo diretamente, rode um servidor estático local:
- Python: `python3 -m http.server 8000`
- Acesse `http://localhost:8000`.

## Publicar
Envie `index.html`, `style.css` e `game.js` para GitHub Pages, Netlify ou outro host estático. Não precisa de backend para a partida local, recordes ou compartilhamento de texto.

## Observações
- Recorde e moedas ficam no `localStorage` do navegador.
- Compartilhamento usa Web Share API quando disponível e tenta copiar o texto como alternativa.
- O código de desafio é um identificador local para compartilhar a tentativa; não existe ranking online.
- O cenário 3D usa Three.js via CDN. Para uso offline, baixe a versão correspondente de Three.js e ajuste o caminho do script no `index.html`.
- Esta é uma primeira versão jogável focada no modo principal de 60 segundos; os modos adicionais e replays ainda não estão implementados.
