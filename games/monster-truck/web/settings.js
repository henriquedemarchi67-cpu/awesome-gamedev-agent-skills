// Números do jogo. Mexa aqui para mudar o caminhão, a largura da estrada, os buracos e as metas.
const Settings = {
  meter: 3.5,        // unidades do jogo em um metro de verdade
  gravity: 90,
  halfWidth: 10.4,   // metade da largura da estrada, do meio até a beira; o caminhão tem 13,2 de largura
  bay: 27.5,         // largura mínima onde passa ônibus, para caberem os dois
  truck: { speed: 112, accel: 66, grip: 1.6 },
  // Seis trechos, de cima para baixo. gaps = largura dos buracos em metros; 21 ou mais pede turbo. gold = segundos para a terceira estrela
  stages: [
    { name: 'Neblina', gaps: [9, 11], falls: 1, slides: 1, rocks: 1, buses: 2, gold: 125 },
    { name: 'Cascatas', gaps: [11, 13], falls: 4, slides: 1, rocks: 1, buses: 2, gold: 125 },
    { name: 'Balcão', gaps: [12, 14, 16], falls: 1, slides: 2, rocks: 2, buses: 2, gold: 125 },
    { name: 'Desabamentos', gaps: [13, 15, 17], falls: 1, slides: 4, rocks: 3, buses: 2, gold: 125 },
    { name: 'Paredão', gaps: [14, 18, 21], falls: 2, slides: 2, rocks: 3, buses: 3, gold: 125 },
    { name: 'Vale', gaps: [15, 19, 21, 24], falls: 1, slides: 2, rocks: 2, buses: 3, gold: 125 },
  ],
};
if (typeof module !== 'undefined') module.exports = Settings;
