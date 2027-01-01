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

`web/` é outro jogo por enquanto: só a **Estrada da Morte** (Camino de la Muerte, Yungas, Bolívia), em seis
trechos e 18 km, com saltos sobre buracos, desabamentos, ônibus, pedras e cascatas. O Roblox ainda tem o
mapa, a física e os modos antigos; a adaptação vem depois que esta versão for aprovada.

O traçado, as altitudes, o relevo em volta e a foto do mapa são reais. São do jogo: a pista mais larga
(uns 6 m, com recuos para cruzar com os ônibus), os buracos, os desabamentos, as posições de ônibus, pedras e cascatas e os nomes dos trechos.

| Arquivo | O que tem |
|---|---|
| `settings.js` | força do caminhão, gravidade e a lista de trechos com seus obstáculos |
| `road-data.js`, `sat.jpg` | traçado, relevo e foto de satélite; gerados por `tools/build_road.py` |
| `visibility.js` | o que os morros deixam ver de cada trecho de 100 m; gerado por `tools/build_visibility.cjs <three.min.js>` (uns 3 minutos). Refaça sempre que mudar a estrada, o relevo ou o `world.js` |
| `road.js` | a estrada em metros: distância, lado, altura, paredão, buracos |
| `physics.js` | suspensão, pneus e batidas |
| `truck.js`, `world.js` | caminhão, ônibus, placas, mata, cascatas, serra e clima |
| `fx.js`, `tex/` | materiais, marcas de pneu, luz, desfoque e cor, em três níveis; texturas de `tools/build_textures.py` |
| `game.js` | direção, quedas, trânsito, câmera, sons e telas |

Confira com `node tools/test_web.cjs <caminho do three.cjs> [trecho 0 a 5]`. Para abrir, sirva `web/` por HTTP.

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
