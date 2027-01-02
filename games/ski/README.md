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
| Agachar | W | arrastar os dois para cima | R2 |
| Girar no ar | A e D | segurar um lado | analógico |
| Mortal | S ou W, no ar | arrastar para baixo ou para cima | analógico |
| Voltar no tempo | segurar R | segurar ◂◂ | segurar △ |
| Mapa das pistas | M | ícone da montanha | touchpad |

Passar pelo pórtico de uma pista começa a contar o tempo; o melhor de cada uma fica guardado no navegador.
Chegar devagar na estação de baixo de um teleférico leva ao topo.

## Arquivos

| Arquivo | O que tem |
|---|---|
| `tools/build_mountain.py` | gera `web/maps/alva.js`: relevo com erosão, pistas que procuram a própria descida, teleféricos, mata, parque de saltos |
| `web/world.js` | alturas, pistas, rampas, obstáculos e sombra do sol; não desenha |
| `web/physics.js` | o esquiador: borda, freio, salto, giro, pouso, corrimão e queda |
| `web/terrain.js` | a neve: malha por distância, listras da máquina e marcas que ficam |
| `web/light.js` | sol, céu, neblina e peças para montar modelos |
| `web/scenery.js`, `skier.js`, `powder.js`, `sound.js` | cenário, esquiadores, pó de neve e sons feitos na hora |
| `web/game.js` | entrada, câmera, teleférico, tempos, pontos, mapa e telas |

Outra montanha: mude `SEED`, `RIDGES`, `RUNS` e `LIFTS` em `build_mountain.py` e o nome do arquivo de saída.

## Testes

```sh
node tools/test_ski.cjs  caminho/three.min.js      # todas as pistas, saltos e corrimãos, sem navegador
node tools/test_game.cjs caminho/three.min.js      # joga no navegador: teclas, toque, tempos, teleféricos, telas
node tools/shot.cjs      caminho/three.min.js pasta roteiro.json   # fotos
```

O `three.min.js` é o do pacote `three@0.160.0`.
