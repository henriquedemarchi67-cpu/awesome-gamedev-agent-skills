// Números do jogo. Mexa aqui para mudar o caminhão, as pistas, os perigos e as metas.
const Settings = {
  meter: 3.5,        // unidades do jogo em um metro de verdade
  gravity: 90,
  halfWidth: 10.4,   // metade da largura da estrada, do meio até a beira; o caminhão tem 13,2 de largura
  truck: { speed: 112, accel: 66, grip: 1.6 },
  // Os veículos. speed, accel, grip e turn multiplicam os números acima; cam: distância da câmera; note: tom do motor
  rides: {
    truck: { name: 'Caminhão', about: 'Pesado e firme. Empurra todo mundo', speed: 1, accel: 1, grip: 1, turn: 1, cam: 1, note: 1 },
    quad: { name: 'Quadriciclo', about: 'Ágil e equilibrado', speed: 1.01, accel: 1.12, grip: 1.05, turn: 1, cam: 0.74, note: 1.3 },
    moto: { name: 'Motocross', about: 'Arranca forte e voa alto, mas é leve na batida', speed: 1.03, accel: 1.25, grip: 1.06, turn: 1, cam: 0.74, note: 1.65 },
    kart: { name: 'Kart', about: 'Gruda nas curvas e fica colado no chão', speed: 1.03, accel: 1.1, grip: 1.1, turn: 1.05, cam: 0.66, note: 1.5 },
  },
  levels: [ // width: largura da pista; free: folga mínima ao lado do entulho, em metros; gap: buracos; more: perigos; time: medalha
    { id: 'normal', name: 'Normal', free: 0.9, width: 1, gap: 1, more: 1, time: 1, about: 'Do tamanho da estrada de verdade' },
    { id: 'dificil', name: 'Difícil', free: 0.75, width: 0.92, gap: 1.14, more: 1.4, time: 0.95, about: 'Mais estreita, com mais perigos' },
    { id: 'extremo', name: 'Extremo', free: 0.6, width: 0.84, gap: 1.27, more: 1.9, time: 0.9, about: 'Quase da largura do caminhão' },
  ],
  sizes: [{ id: 'curta', name: 'Curta', n: 1 }, { id: 'media', name: 'Média', n: 2 }, { id: 'longa', name: 'Longa', n: 3 }, { id: 'inteira', name: 'Inteira', n: 99 }],
  // Moedas: prêmio por posição em cada trecho corrido com robôs, e por manobra pousada sobre as rodas
  coins: { place: [150, 90, 55, 30, 20], level: [1, 1.4, 1.9], flip: 15, spin: 12, roll: 20, more: 10 }, // more: a mais por volta extra no mesmo salto
  // Garagem. Cada peça tem cinco níveis; no quinto o ganho é o que está em gain (0,1 = 10%)
  garage: {
    price: [75, 125, 200, 300, 425],
    botGain: 0.025, // com tudo no máximo, os robôs andam isto a mais
    parts: [
      { id: 'motor', name: 'Motor', about: 'Mais arrancada e velocidade final', gain: { speed: 0.1, accel: 0.15 } },
      { id: 'pneu', name: 'Borracha', about: 'Segura mais nas curvas', gain: { grip: 0.15 } },
      { id: 'mola', name: 'Suspensão', about: 'Pousa firme e balança menos', gain: { ride: 0.15 } },
      { id: 'turbo', name: 'Turbo', about: 'Dura mais e enche mais depressa', gain: { tank: 0.15 } },
    ],
    colors: [['#c5231b', 'Vermelho', 0], ['#eceae2', 'Branco', 0], ['#17191c', 'Preto', 0], ['#e0620e', 'Laranja', 80], ['#f0b400', 'Amarelo', 80], ['#5f9e1c', 'Limão', 80], ['#0d5c3a', 'Verde', 80], ['#0e8f97', 'Turquesa', 80], ['#1a58b0', 'Azul', 80], ['#2b2372', 'Índigo', 80], ['#7c1fa0', 'Roxo', 80], ['#d83a86', 'Rosa', 80]],
    finish: [['Brilhante', 0, 0.2, 0.2], ['Fosco', 250, 0.68, 0], ['Metálico', 400, 0.27, 0.72]], // brilho e metal
    art: [['Lisa', 0], ['Faixas', 200], ['Xadrez', 300], ['Chamas', 400], ['Raios', 400], ['Camuflada', 500]],
    rim: [['Seis raios', 0], ['Estrela', 200], ['Fechada', 300], ['Turbina', 350]],
    metal: [['Cromada', 0, '#d5d9dd', 0.14, 1], ['Preta', 100, '#1d1f22', 0.35, 0.4], ['Grafite', 150, '#5a6068', 0.25, 0.9], ['Dourada', 300, '#d9a13a', 0.2, 1]],
    tyre: [['Lama', 0], ['Blocos', 250], ['Pás', 400]],
  },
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
      name: 'Mar de Areia', place: 'Deserto dos Emirados Árabes', about: 'Um mar de dunas gigantes, e um voo em cada crista', traffic: 'jeep', bay: 30, width: 2.1, goal: 'Você atravessou o deserto',
      open: true, slip: 0.2, swell: 0.35,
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
    curvas: {
      name: 'Treze Curvas', place: 'Mar Negro, Turquia', about: 'Outono dourado, uma vila na encosta e treze curvas empilhadas', traffic: 'truck', bay: 26.5, width: 1, goal: 'Você desceu as treze curvas',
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
