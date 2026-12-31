// Números do jogo. Mexa aqui para mudar velocidade, preços, metas e regras.
const Settings = {
  gravity: 90,
  order: ['Trovao', 'Tubarao', 'Touro', 'Dino'],
  trucks: {
    Trovao: { label: 'Trovão', price: 0, speed: 108, accel: 64, grip: 1.5, color: '#d8463f' },
    Tubarao: { label: 'Tubarão', price: 500, speed: 114, accel: 66, grip: 1.6, color: '#2f7fc4' },
    Touro: { label: 'Touro', price: 1500, speed: 117, accel: 78, grip: 1.6, color: '#7d4bb0' },
    Dino: { label: 'Dino', price: 3500, speed: 124, accel: 80, grip: 1.75, color: '#7fb52e' },
  },
  race: { laps: 2, grid: 4, timeout: 240, rewards: [200, 130, 80, 50], names: ['Bigorna', 'Pé de Chumbo', 'Dona Marreta'] },
  challenges: {
    crush: { label: 'Esmaga-carros', seconds: 60, unit: 'pontos', goals: [10, 20, 35], hint: 'Eles vêm até você. Passe por cima!' },
    jump: { label: 'Salto longo', seconds: 40, unit: 'm', goals: [45, 65, 85], hint: 'Pé embaixo! Guarde o turbo para a rampa.' },
    stunt: { label: 'Treino de manobras', seconds: 0, unit: 'pontos', goals: [], hint: 'Sem tempo e sem pressa. No ar: ré dá mortal, os lados giram.' },
  },
  medals: ['bronze', 'prata', 'ouro'], medalRewards: [50, 110, 200],
  // Carros do esmaga-carros. chance é o peso no sorteio.
  cars: {
    comum: { points: 1, chance: 50, speed: 34, colors: ['#4d8fc9', '#e0a13a', '#5aa77c', '#d9d2c0', '#c9705a'] },
    medroso: { points: 2, chance: 26, speed: 42, colors: ['#f0e08a'] },
    valentao: { points: 3, chance: 18, speed: 50, colors: ['#8e2440'] },
    dourado: { points: 10, chance: 6, speed: 58, colors: ['#ffc21f'] },
  },
};
if (typeof module !== 'undefined') module.exports = Settings;
