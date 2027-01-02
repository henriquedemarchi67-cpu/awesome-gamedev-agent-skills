# Monster Truck Maluco (Roblox)

Corridas e desafios de monster truck em visual low-poly, com cores suaves e olhos esbugalhados.
O estilo é inspirado em jogos como o Totally Accurate Battle Simulator; os modelos são originais.

## Jogar

1. Abra `MonsterTruck.rbxl` no Roblox Studio.
2. Aperte **Play** (F5).

| Ação | Teclado | Controle | Celular |
|---|---|---|---|
| Dirigir | WASD ou setas | Analógico esquerdo | Direcional |
| Turbo | Espaço ou Shift | A | TURBO |
| Desvirar | R | Y | Virar |
| Mortal para trás, no ar | S | Analógico para trás | Direcional para trás |
| Giro, no ar | A / D | Analógico para os lados | Direcional para os lados |

## Modos

- **Corrida:** 2 voltas, até 4 pilotos. Robôs completam o grid.
- **Esmaga-Carros:** quantos carros você amassa em 60 segundos?
- **Salto Longo:** uma rampa e a maior distância possível.
- **Manobras:** 60 segundos de mortais e giros. Só vale se pousar sobre as rodas.

Moedas compram três caminhões na garagem. Para salvar o progresso, publique o jogo; no Studio, ligue
também *Enable Studio Access to API Services* em um jogo de teste.

## Versão de navegador

`web/` é outro jogo por enquanto: quatro pistas extremas, em vez do estádio. O Roblox ainda tem o mapa, a
física e os modos antigos; a adaptação vem depois que esta versão for aprovada.

| Pista | Inspirada em | Clima e perigos próprios |
|---|---|---|
| Estrada da Morte (18 km) | Camino de la Muerte, Bolívia | mata, garoa, cascatas, ônibus |
| Mar de Areia (10 km) | dunas do Liwa, Emirados Árabes | sol que vira fim de tarde, areia voando, só areia, sem árvores, e um campo de dunas gigantes de 46 a 97 m com a crista cruzando a pista na diagonal |
| Lago Congelado (8 km) | Alpes do Japão | neve caindo, lagos de gelo para fazer drift, neve fofa, um trem que cruza a pista e um Yeti |
| Treze Curvas (8 km) | Derebaşı, Turquia | outono dourado, uma vila na encosta, neblina, curvas fechadas numeradas e caminhões |

Quem joga escolhe a pista, o tamanho (1, 2 ou 3 trechos, ou inteira), a dificuldade (Normal, Difícil ou Extremo) e
o trecho de saída. Os recordes são guardados por pista, dificuldade e trecho.

**Moedas e garagem:** você ganha moedas pela posição na corrida (mais no Difícil e no Extremo) e por mortal ou giro, só se pousar sobre
as rodas. Na garagem, motor, borracha, suspensão e turbo têm cinco níveis cada e melhoram até 15%; com tudo no máximo, o piloto
automático fica uns 7% mais rápido, e os robôs, 2,5%. Também há cores, acabamentos, desenhos, aros e pneus; na neve, o pneu de pregos
continua. Preços e prêmios ficam em `coins` e `garage`, em `settings.js`.

**Veículos:** caminhão, quadriciclo, motocross e kart, de graça na aba Veículo da garagem ou no menu da pista. Tamanho, peso e inclinação
ficam em `RIGS`, em `physics.js`; velocidade, arrancada e aderência em `rides`, em `settings.js`. Nos leves, `hold` faz o bico seguir
o caminho, para não serpentear. Motos e karts correm nas mesmas pistas, com as mesmas peças.

**Adversários:** quatro robôs, cada um com seu jeito e seu veículo (Jamanta empurra, de caminhão; Faísca abusa do turbo, de moto; Gavião faz a curva perfeita, de kart; Tatu acelera nas retas, de quadriciclo), com a mesma física do seu veículo, e o fantasma do seu melhor tempo; no menu dá para correr só com
um deles ou sozinho. O ritmo dos robôs por dificuldade fica em `PACE`, em `rivals.js`: são rápidos em todos os níveis, e quanto maior
a dificuldade, menos esperam por você. A batida entre caminhões empurra os dois; na estrada estreita, o empurrão para o lado vale metade.
O fantasma grava dez poses por segundo e fica no navegador, por pista, dificuldade e trecho.

Traçado, altitudes, relevo e foto do mapa vêm de dados reais. São do jogo: a largura da pista, os buracos, as pontes,
os tetos, os desabamentos, o trânsito, as pedras, as cascatas e os nomes. Os dois lagos congelados são inventados, sobre a estrada real.
No deserto, as dunas são inventadas, e a estrada real teve as viradas suavizadas para cruzar o vento.

Do lado da montanha não há parede invisível: `rockFace`, em `road.js`, calcula o corte da pedra uma vez, a malha desenha esses pontos
e a física usa os mesmos (`rockH` para o pé, onde a roda sobe, e `rockU` para a parte íngreme, onde ela bate).

Areia e neve são pistas abertas (`open` em `settings.js`): não têm paredão nem abismo. Em todas as pistas, quem sai da
estrada tem cinco segundos para voltar (`AWAY` em `game.js`); passou disso, conta uma queda e recomeça onde saiu. Quem cai
no penhasco ou no buraco volta ao último checkpoint (`Road.checks`), marcado por dois postes e duas linhas de luz, amarelos antes de passar e verdes depois. Na areia, as
dunas gigantes saem da classe `Dunes` em `tools/build_tracks.py` (`ridges`: altura menor, maior e campeã, rampa da subida e da descida):
um campo só, com o mesmo vento no mapa todo. A pista guarda de cada crista a altura e o ângulo, e `road.js` refaz a mesma conta.

A imagem usa, em todas as pistas: ruído no chão, marca de pneu que afunda, brilho do molhado e do gelo, sombra de contato
embaixo do caminhão, céu de fim de tarde, sol baixo (`sunUp` em `looks.js`), reflexo do cenário em poça, gelo e rio, luz
espalhada na neve e na areia (`scat`), partículas, facho dos faróis, desfoque de movimento e cor de cinema. No Leve ficam
de fora o reflexo, o desfoque, o ar quente do deserto e o acabamento de cor.

Freio de mão: C ou E no teclado, bolinha, quadrado, L1 ou R1 no controle (B, X, LB ou RB no Xbox), a alavanca na tela. No gelo o caminhão desliza sozinho. Fora dele, o drift só existe enquanto o freio de mão está apertado: a traseira solta, o volante para dentro abre o ângulo e o contra-esterço segura. Virar para um lado e jogar para o outro faz o peso balançar e a traseira solta mais rápido (`b.sway` e `b.flick` em `physics.js`). Soltou, o pneu agarra. Andar de lado soma pontos e enche o turbo.

| Arquivo | O que tem |
|---|---|
| `settings.js` | força do caminhão, gravidade, dificuldades, tamanhos e os trechos de cada pista |
| `looks.js` | clima, cores e plantas de cada pista |
| `maps/` | traçado, relevo com erosão hidráulica, água, mata e foto de satélite; gerados por `tools/build_tracks.py` |
| `road.js` | monta uma pista em metros: distância, lado, altura, paredão, buracos, túneis |
| `physics.js` | suspensão, pneus e batidas |
| `terrain.js` | a serra: geometry clipmaps e texture splatting |
| `wild.js` | o trem e o Yeti da pista da neve |
| `vehicles.js` | quadriciclo, motocross e kart, com piloto |
| `rivals.js` | os quatro robôs que correm contra você e o fantasma do seu melhor tempo |
| `truck.js`, `world.js` | caminhão, trânsito, placas, pontes, túneis, mata e cascatas; só desenha o que os morros deixam ver |
| `fx.js`, `tex/` | materiais, marcas de pneu, luz, desfoque e cor, em três níveis; o chão vem de fotos (`tools/build_photos.py`), o gelo, a neve, a areia e a pedra em camadas de imagens do ForgeGUI (`tools/build_forge.py`), as plantas de `tools/build_plants.cjs` e `.py`, o resto de `tools/build_textures.py` |
| `garage.js` | moedas, preços, peças e manobras que pagam |
| `sound.js`, `sounds.js` | motor com marchas, chão de cada pista, batidas e buzinas; gravações livres misturadas com som fabricado no código |
| `img/` | fotos do próprio jogo para o menu de pistas |
| `game.js` | direção, quedas, trânsito, câmera, garagem, dicas da primeira corrida e telas |

Confira com `node tools/test_web.cjs <three.cjs> <pista> <0 a 3>` (estrutura) e, com mais um número, o piloto
automático num trecho (`RIDE=moto`, `quad` ou `kart` troca o veículo). As pistas são `morte`, `dunas`, `neve` e `curvas`. Para abrir, sirva `web/` por HTTP.

**Texturas de foto (CC0, Poly Haven):** rock_face_03 (Dario Barresi e Rico Cilliers), mossy_rock (Rob Tuytel),
rocky_trail (Amal Kumar), leafy_grass (Charlotte Baglioni), brown_mud_leaves_01, coast_sand_01 e snow_02.
**Plantas:** EZ-Tree, de Daniel Greenheck (MIT). A licença está em `web/tex/LICENCAS.txt`.

**Créditos dos dados, que precisam continuar visíveis no jogo:** estrada © colaboradores do OpenStreetMap
(ODbL), via Overture Maps; relevo Terrain Tiles, no AWS Open Data; foto com dados Copernicus Sentinel modificados.

## Mudar o jogo

`src/shared/Config.luau` reúne velocidade, preços, metas, prêmios, sons e o traçado da pista. O som do
motor está vazio de propósito: cole em `Sounds.Engine` o áudio que você escolher na Creator Store.

Com [Rojo](https://rojo.space) 7.7 e [Lune](https://github.com/lune-org/lune) 0.11:

```bash
lune run tools/build_assets   # refaz o mapa e os caminhões
lune run tools/simulate       # física, corridas e saltos (cerca de 1 minuto)
lune run tools/test_server    # regras, prêmios e salvamento
rojo build default.project.json -o MonsterTruck.rbxl
```

O mapa é gerado: mudanças feitas nele pelo Studio somem ao rodar `build_assets` e `rojo build` de novo.

**Rios:** `rivers()` em `tools/build_tracks.py` segue a água morro abaixo pelo relevo, junta os afluentes, escava o leito e grava `maps/<pista>-r.png` (distância até o meio do rio, largura e queda). O shader desenha a margem, a correnteza e a espuma. Areia e neve não têm rio.

**Sujeira:** `grime` em `looks.js` é a cor do chão de cada pista. A lataria suja de baixo para cima e o pneu suja por inteiro; em cima do gelo limpo, não suja.

O caminhão se veste para a pista (`dressTruck` em `game.js`; `coat` e `clear` em `looks.js`): na neve usa pneu com pregos e junta neve por cima, no deserto junta poeira, e em todas recebe a luz que volta do chão. Com controle, o direcional escolhe nos menus, X confirma, triângulo volta para a estrada e Options pausa.
