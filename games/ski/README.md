# Alva

Esqui livre em mundo aberto, para o navegador. Uma montanha inteira, 13 pistas, tela limpa. A inspiração é o
Grand Mountain Adventure 2; montanha, modelos, código, sons e nomes são próprios.

## Jogar

Abra `web/index.html` por um servidor (`python3 -m http.server -d games/ski/web`). Precisa de WebGL 2.

| Ação | Teclado | Toque | Controle |
|---|---|---|---|
| Virar | A e D, ou setas | segurar um lado | analógico esquerdo |
| Saltar | segurar Espaço e soltar | segurar os dois lados e soltar | segurar ✕ (A) e soltar |
| Frear | S | arrastar para baixo | L2 ou ○ |
| Acelerar | W ou Shift | botão » (segurar, ou um toque para deixar ligado) | R2 |
| Girar no ar | A e D | segurar um lado | analógico |
| Mortal | segurar S ou W, no ar | arrastar para baixo ou para cima e segurar | analógico |
| Segurar o esqui | Espaço, no ar | segurar os dois lados, no ar | ✕ (A), no ar |
| Voltar no tempo | segurar R | segurar ◂◂ | segurar △ |
| Mapa das pistas | M | ícone da montanha | touchpad |

Triplo mortal: pegue velocidade acelerando, segure o salto até a ponta de uma rampa grande, solte e segure S.
Solte o comando na última meia volta e o esquiador abre o corpo para pousar.

Nas ondulações das pistas o esqui sai do chão a partir de uns 70 km/h. Agachar ou frear segura na neve.
Duas balizas laranja fora da pista marcam um salto natural.

Passar pelo pórtico de uma pista começa a contar o tempo; o melhor de cada uma fica guardado no navegador.
Chegar devagar na estação de baixo de um teleférico leva ao topo.

## Arquivos

| Arquivo | O que tem |
|---|---|
| `tools/build_mountain.py` | gera `web/maps/alva.js`: relevo com erosão, pistas que procuram a própria descida, teleféricos, mata, parque de saltos |
| `tools/rig_skier.py` | gera `web/models/skier.js` a partir do personagem em GLB: separa esquis e bastões, põe 16 ossos e faz três níveis de detalhe |
| `tools/build_tracks.cjs` | gera `web/maps/alva-tracks.js`: bots descem a montanha e o rastro deles fica na neve |
| `tools/build_lips.cjs` | gera `web/maps/alva-lips.js`: saltos naturais fora das pistas, só onde um piloto salta e pousa bem |
| `web/world.js` | alturas, pistas, rampas, obstáculos e sombra do sol; não desenha |
| `web/physics.js` | o esquiador: curva que sai da inclinação e da força da borda, freio, patinada, salto, impulso de giro, pouso, corrimão e queda. Vale para o jogador e para os bots |
| `web/skier.js` | o corpo: ossos, pernas que buscam a neve, bastões, queda solta e levantada |
| `web/bots.js` | os outros esquiadores: só decidem o que apertar; física e corpo são os do jogador |
| `web/terrain.js` | a neve: malha por distância, listras da máquina |
| `web/tracks.js` | marcas na neve: uma fita contínua por esqui, com sulco e borda, em três níveis de detalhe |
| `web/light.js` | sol, céu, neblina e peças para montar modelos |
| `web/scenery.js`, `powder.js`, `sound.js` | cenário, pó de neve e sons feitos na hora |
| `web/game.js` | entrada, câmera, teleférico, tempos, pontos, mapa e telas |

Outra montanha: mude `SEED`, `RIDGES`, `RUNS` e `LIFTS` em `build_mountain.py` e o nome do arquivo de saída.

## Testes

```sh
node tools/test_ski.cjs  caminho/three.min.js      # todas as pistas, saltos e corrimãos, sem navegador
node tools/test_bots.cjs caminho/three.min.js      # 8 bots em cada pista: chegam, quase não caem, fazem manobra
node tools/test_game.cjs caminho/three.min.js      # joga no navegador: teclas, toque, tempos, teleféricos, telas
node tools/shot.cjs      caminho/three.min.js pasta roteiro.json   # fotos
```

O `three.min.js` é o do pacote `three@0.160.0`.
