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

`web/` está à frente da versão do Roblox: é onde as ideias são testadas antes. Pistas em relevo de verdade,
colisão entre rodas, muros, árvores, placas, carros e caminhões, carros que vêm até você e explodem, e visual facetado. O Roblox ainda
usa o mapa, a física e as regras antigas; a adaptação vem depois que esta versão for aprovada.

| Arquivo | O que tem |
|---|---|
| `settings.js` | velocidade, preços, metas e tipos de carro |
| `terrain.js` | relevo, muros e traçado dos quatro lugares |
| `physics.js` | suspensão, pneus, batidas e piloto dos robôs |
| `models.js`, `scenery.js` | modelos, estádio, torcida, céu e luz |
| `fx.js` | barro, marcas de pneu, poças, luz, desfoque e cor, em três níveis |
| `game.js` | modos, carros, efeitos, câmera e telas |

Confira com `node tools/test_web.cjs <caminho do three.cjs>`. Para abrir, sirva a pasta `web/` por HTTP.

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
