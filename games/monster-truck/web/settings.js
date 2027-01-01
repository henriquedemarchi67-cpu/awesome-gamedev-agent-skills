// Números do jogo. Mexa aqui para mudar o caminhão, as pistas, os perigos e as metas.
const Settings = {
  meter: 3.5,        // unidades do jogo em um metro de verdade
  gravity: 90,
  halfWidth: 10.4,   // metade da largura da estrada, do meio até a beira; o caminhão tem 13,2 de largura
  truck: { speed: 112, accel: 66, grip: 1.6 },
  // width: largura da estrada; gap: largura dos buracos; more: quantidade de perigos; time: folga na meta de tempo
  levels: [ // width: largura da pista; free: folga mínima ao lado do entulho, em metros; gap: buracos; more: perigos; time: medalha
    { id: 'normal', name: 'Normal', free: 0.9, width: 1, gap: 1, more: 1, time: 1, about: 'A estrada de verdade, com buracos' },
    { id: 'dificil', name: 'Difícil', free: 0.75, width: 0.92, gap: 1.14, more: 1.4, time: 0.95, about: 'Mais estreita, com mais perigos' },
    { id: 'extremo', name: 'Extremo', free: 0.6, width: 0.84, gap: 1.27, more: 1.9, time: 0.9, about: 'Quase da largura do caminhão' },
  ],
  sizes: [{ id: 'curta', name: 'Curta', n: 1 }, { id: 'media', name: 'Média', n: 2 }, { id: 'longa', name: 'Longa', n: 3 }, { id: 'inteira', name: 'Inteira', n: 99 }],
  // stages: gaps = largura dos buracos em metros (21 ou mais pede turbo); gold = segundos para a terceira estrela.
  // bay = largura mínima onde dois veículos se cruzam. cover = estrada sob a pedra, em metros desde o começo da pista.
  tracks: {
    morte: {
      name: 'Estrada da Morte', place: 'Bolívia', about: 'Mata, neblina e cascatas na beira do abismo', traffic: 'bus', bay: 27.5, width: 1, base: 1700, falls: true, goal: 'Você saiu da Estrada da Morte',
      stages: [
        { name: 'Neblina', gaps: [9, 11], falls: 1, slides: 1, rocks: 1, buses: 2, gold: 125 },
        { name: 'Cascatas', gaps: [11, 13], falls: 4, slides: 1, rocks: 1, buses: 2, gold: 125 },
        { name: 'Balcão', gaps: [12, 14, 16], falls: 1, slides: 2, rocks: 2, buses: 2, gold: 125 },
        { name: 'Desabamentos', gaps: [13, 15, 17], falls: 1, slides: 4, rocks: 3, buses: 2, gold: 125 },
        { name: 'Paredão', gaps: [14, 18, 21], falls: 2, slides: 2, rocks: 3, buses: 3, gold: 125 },
        { name: 'Vale', gaps: [15, 19, 21, 24], falls: 1, slides: 2, rocks: 2, buses: 3, gold: 125 },
      ],
    },
    fadas: {
      name: 'Trilha das Fadas', place: 'Montanhas do Paquistão', about: 'Cascalho solto e pontes de madeira, sempre subindo', traffic: 'jeep', bay: 24.5, width: 0.97, goal: 'Você chegou ao alto da montanha',
      stages: [
        { name: 'Pó', gaps: [10], bridges: 1, falls: 0, slides: 1, rocks: 1, buses: 1, humps: 1, gold: 92 },
        { name: 'Encosta nua', gaps: [12], bridges: 1, falls: 0, slides: 2, rocks: 2, buses: 1, humps: 2, gold: 92 },
        { name: 'Pontes', gaps: [13], bridges: 3, falls: 0, slides: 1, rocks: 1, buses: 1, humps: 1, gold: 94 },
        { name: 'Beirada', gaps: [13, 16], bridges: 1, falls: 1, slides: 3, rocks: 2, buses: 1, humps: 2, gold: 94 },
        { name: 'Pico', gaps: [15, 19], bridges: 2, falls: 1, slides: 2, rocks: 2, buses: 1, humps: 2, gold: 96 },
      ],
    },
    teto: {
      name: 'Teto de Pedra', place: 'Himalaia, Índia', about: 'A rocha passa por cima da estrada, e chove', traffic: 'bus', bay: 27.5, width: 0.96, goal: 'Você atravessou o desfiladeiro',
      cover: { kind: 'half', part: 0.42, len: [90, 190], roof: 7.4 },
      stages: [
        { name: 'Entrada', gaps: [10], falls: 1, slides: 1, rocks: 1, buses: 1, gold: 86 },
        { name: 'Balcão baixo', gaps: [12, 13], falls: 2, slides: 1, rocks: 1, buses: 1, gold: 88 },
        { name: 'Garganta', gaps: [13, 15], falls: 2, slides: 2, rocks: 2, buses: 1, gold: 88 },
        { name: 'Pingueira', gaps: [14, 17], falls: 3, slides: 2, rocks: 2, buses: 1, gold: 90 },
        { name: 'Saída', gaps: [16, 21], falls: 1, slides: 2, rocks: 2, buses: 2, gold: 90 },
      ],
    },
    janelas: {
      name: 'Túnel das Janelas', place: 'Montanhas Taihang, China', about: 'Noite, farol aceso e janelas para o vazio', traffic: 'van', bay: 25.5, width: 0.98, goal: 'Você saiu da montanha', night: true,
      cover: { kind: 'tunnel', part: 0.5, len: [130, 300], roof: 6.6 },
      stages: [
        { name: 'Primeira janela', gaps: [10], falls: 0, slides: 1, rocks: 1, buses: 1, gold: 84 },
        { name: 'Galeria', gaps: [12, 13], falls: 0, slides: 1, rocks: 1, buses: 1, gold: 84 },
        { name: 'Paredão vermelho', gaps: [13, 15], falls: 0, slides: 2, rocks: 2, buses: 1, gold: 86 },
        { name: 'Por fora', gaps: [14, 18, 21], falls: 0, slides: 1, rocks: 2, buses: 1, gold: 88 },
      ],
    },
    curvas: {
      name: 'Treze Curvas', place: 'Montanhas do Mar Negro, Turquia', about: 'Curvas fechadas empilhadas na neblina', traffic: 'truck', bay: 26.5, width: 1, goal: 'Você desceu as treze curvas',
      stages: [
        { name: 'Alto da serra', gaps: [10], falls: 0, slides: 1, rocks: 1, buses: 1, humps: 2, gold: 90 },
        { name: 'Escada', gaps: [], falls: 0, slides: 1, rocks: 1, buses: 1, humps: 3, gold: 98 },
        { name: 'Zigue-zague', gaps: [11], falls: 1, slides: 1, rocks: 2, buses: 1, humps: 3, gold: 98 },
        { name: 'Floresta', gaps: [13, 17], falls: 1, slides: 2, rocks: 2, buses: 1, humps: 2, gold: 92 },
      ],
    },
  },
};
if (typeof module !== 'undefined') module.exports = Settings;
