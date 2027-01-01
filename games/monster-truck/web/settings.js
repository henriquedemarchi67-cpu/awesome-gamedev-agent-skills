// Números do jogo. Mexa aqui para mudar o caminhão, as pistas, os perigos e as metas.
const Settings = {
  meter: 3.5,        // unidades do jogo em um metro de verdade
  gravity: 90,
  halfWidth: 10.4,   // metade da largura da estrada, do meio até a beira; o caminhão tem 13,2 de largura
  truck: { speed: 112, accel: 66, grip: 1.6 },
  levels: [ // width: largura da pista; free: folga mínima ao lado do entulho, em metros; gap: buracos; more: perigos; time: medalha
    { id: 'facil', name: 'Fácil', free: 1.5, width: 1.36, gap: 0.68, more: 0.45, time: 1.3, about: 'Pista larga, buracos curtos e poucos perigos' },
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
    dunas: {
      name: 'Mar de Areia', place: 'Deserto dos Emirados Árabes', about: 'Uma duna atrás da outra, com saltos o tempo todo', traffic: 'jeep', bay: 30, width: 1.55, goal: 'Você atravessou o deserto',
      open: true, slip: 0.2, swell: 1, jump: { h: [2.4, 4.6], big: 8.5, face: 0.3, lee: 6.6, flat: [3, 9] }, // dunas uma atrás da outra: altura em metros, a gigante, rampa na crista, metros de descida para cada metro de altura e folga entre elas
      stages: [
        { name: 'Primeiras dunas', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 0, gold: 84 },
        { name: 'Crista', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 0, gold: 84 },
        { name: 'Montanha-russa', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 0, gold: 84 },
        { name: 'Areia fofa', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 0, gold: 84 },
        { name: 'Pôr do sol', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 0, gold: 84 },
      ],
    },
    neve: {
      name: 'Lago Congelado', place: 'Alpes do Japão', about: 'Gelo para fazer drift, um trem no caminho e um Yeti de mau humor', traffic: 'truck', train: 1, bay: 30, width: 1.4, goal: 'Você atravessou o gelo',
      open: true, slip: 0.3, swell: 0.7, lakeWide: 5, // slip: quanto a neve escorrega (1 = gelo); lakeWide: metros a mais de cada lado no gelo
      stages: [ // ice: manchas de gelo na neve
        { name: 'Lago', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 0, gold: 82 },
        { name: 'Neve fofa', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 3, ice: 3, gold: 84 },
        { name: 'Gelo quebrado', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 2, ice: 11, gold: 82 },
        { name: 'Último lago', gaps: [], falls: 0, slides: 0, rocks: 0, buses: 0, humps: 0, ice: 4, gold: 84 },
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
