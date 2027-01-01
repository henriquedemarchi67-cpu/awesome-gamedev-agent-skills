// O clima, as cores e as plantas de cada pista. Cores de pedra, terra e mato multiplicam as texturas; moods são os climas,
// misturados do começo ao fim: céu, névoa, densidade, sol, luz do céu, nuvens, chuva, molhado, farol, cor quente e fria.
{
  const T = Settings.tracks;
  T.morte.look = { ground: '#26331f', land: [0.82, 0.84, 0.84], green: [1, 1, 1], flora: {}, moods: [
    { top: '#9fb0b8', low: '#dfe5e4', fog: '#cfd8d8', dens: 0.0007, sun: '#fff1dc', pow: 1.7, hemi: 1.5, cover: 1.2, rain: 1, wet: 0.5, lamp: 0.5, warm: [1.02, 1, 0.97], cool: [0.93, 1, 1.05], expo: 1.02 },
    { top: '#7f9db2', low: '#dbe3e1', fog: '#c3d0d2', dens: 0.00026, sun: '#fff0d6', pow: 3.3, hemi: 1.35, cover: 0.85, rain: 0.25, wet: 0.38, lamp: 0.25, warm: [1.03, 1, 0.96], cool: [0.93, 1, 1.05], expo: 1.02 },
    { top: '#2f6fb5', low: '#b9d3e2', fog: '#9dbdd0', dens: 0.000085, sun: '#fff0d2', pow: 5, hemi: 1.15, cover: 0.5, rain: 0, wet: 0.14, lamp: 0, warm: [1.04, 1, 0.95], cool: [0.92, 0.99, 1.07], expo: 1 },
    { top: '#4a86bb', low: '#d8e0de', fog: '#bccdd1', dens: 0.00012, sun: '#ffeaca', pow: 4.6, hemi: 1.2, cover: 0.62, rain: 0, wet: 0.2, lamp: 0, warm: [1.05, 1, 0.94], cool: [0.92, 0.99, 1.07], expo: 1 },
    { top: '#4b7fae', low: '#ecd9bd', fog: '#d6c9b2', dens: 0.00011, sun: '#ffdca6', pow: 5, hemi: 1.1, cover: 0.5, rain: 0, wet: 0.1, lamp: 0, warm: [1.08, 1, 0.9], cool: [0.9, 0.98, 1.1], expo: 1 },
    { top: '#56749f', low: '#f6cd9a', fog: '#dfb78d', dens: 0.00012, sun: '#ffc27a', pow: 4.9, hemi: 1.05, cover: 0.55, rain: 0, wet: 0.08, lamp: 0.3, warm: [1.1, 1, 0.86], cool: [0.88, 0.97, 1.13], expo: 1 },
  ] };
  T.fadas.look = { // sol forte, poeira e pico nevado ao fundo
    rock: 'cliff', stone: [0.98, 0.84, 0.74], dirt: [1.28, 1.16, 1.02], green: [1.2, 0.98, 0.62], band: 0.75, lush: 0.12, wind: 1.5, ground: '#8a755e', land: [0.8, 0.77, 0.78], splat: [1, 1.15, 0.8], snow: 3900, mist: 0,
    flora: { verge: [['dry'], 46], edge: [['dry', 'thorn'], 12], foot: [['dry', 'dry', 'thorn'], 34], vine: [['thorn'], 0], wall: [['thorn', 'dry'], 26], top: [['thorn', 'thorn', 'fir'], 20], drop: [['thorn', 'dry'], 34], deep: [['fir', 'thorn'], 34], wood: [['fir', 'pine'], 110] },
    moods: [
      { top: '#2f74bd', low: '#e3d3ba', fog: '#d9c3a2', dens: 0.000075, sun: '#fff0d4', pow: 4.6, hemi: 1.15, cover: 0.3, rain: 0, wet: 0, lamp: 0, mist: 0.35, warm: [1.06, 1, 0.92], cool: [0.94, 0.98, 1.06], expo: 0.98 },
      { top: '#4f83b4', low: '#e6cfa8', fog: '#d8bb92', dens: 0.00016, sun: '#ffe7bd', pow: 4.1, hemi: 1.2, cover: 0.35, rain: 0, wet: 0, lamp: 0, mist: 0.8, warm: [1.09, 1, 0.88], cool: [0.95, 0.97, 1.05], expo: 1 },
      { top: '#2767b4', low: '#c9dbe6', fog: '#b9cad6', dens: 0.00005, sun: '#fff3de', pow: 4.8, hemi: 1.1, cover: 0.42, rain: 0, wet: 0, lamp: 0, mist: 0.3, warm: [1.04, 1, 0.95], cool: [0.9, 0.98, 1.1], expo: 0.98 } ] };
  T.teto.look = { // monção: chuva, pedra escorrendo e rio branco no fundo
    rock: 'cliff', stone: [0.9, 0.84, 0.76], dirt: [1, 0.97, 0.92], green: [0.95, 1.02, 0.85], band: 0.55, lush: 0.5, wind: 1.3, ground: '#3c4436', land: [0.84, 0.86, 0.86], splat: [1, 1, 1], snow: 4300,
    flora: { verge: [['grass'], 130], edge: [['fern', 'grass'], 34], foot: [['grass', 'fern'], 60], vine: [['vine'], 40], wall: [['bush', 'fern', 'grass'], 60], top: [['fir', 'pine', 'bush'], 60], drop: [['bush', 'fern'], 80], deep: [['fir', 'pine', 'tree'], 110], wood: [['fir', 'pine', 'pine'], 130] },
    moods: [
      { top: '#7d919c', low: '#cdd7d8', fog: '#b6c3c6', dens: 0.0003, sun: '#f4efe2', pow: 2.5, hemi: 1.35, cover: 1, rain: 0.55, wet: 0.48, lamp: 0.5, warm: [1.01, 1, 0.98], cool: [0.92, 1, 1.06], expo: 1.04 },
      { top: '#6b7f8c', low: '#bcc9cc', fog: '#a6b6bb', dens: 0.00045, sun: '#eef0ea', pow: 1.8, hemi: 1.3, cover: 1.15, rain: 1, wet: 0.62, lamp: 0.8, warm: [1, 1, 1], cool: [0.9, 0.99, 1.09], expo: 1.08 },
      { top: '#6f93ad', low: '#dfe2d8', fog: '#bccacb', dens: 0.00018, sun: '#fff0d2', pow: 3.8, hemi: 1.25, cover: 0.8, rain: 0.3, wet: 0.45, lamp: 0.3, warm: [1.04, 1, 0.95], cool: [0.91, 0.99, 1.08], expo: 1.02 } ] };
  T.janelas.look = { // noite de lua, lampiões no túnel e farol aceso
    rock: 'cliff', stone: [1.06, 0.78, 0.68], dirt: [0.96, 0.86, 0.8], green: [0.9, 0.95, 0.7], band: 0.9, lush: 0.35, ground: '#0a0d14', land: [0.95, 0.84, 0.8], splat: [1.1, 1, 1], stars: 1.6, spot: 1,
    flora: { verge: [['dry', 'grass'], 60], edge: [['thorn', 'dry'], 14], foot: [['dry', 'grass'], 40], vine: [['vine'], 26], wall: [['bush', 'thorn', 'fall'], 44], top: [['tree', 'bush', 'fall'], 50], drop: [['bush', 'thorn'], 54], deep: [['tree', 'fall', 'tree'], 90], wood: [['tree', 'fall', 'tree', 'pine'], 90] },
    moods: [
      { top: '#060b1a', low: '#1d2b45', fog: '#141f33', dens: 0.00016, sun: '#9db8e8', pow: 1.3, hemi: 0.72, cover: 0.35, rain: 0, wet: 0.32, lamp: 1, mist: 0.5, warm: [1.06, 1, 0.92], cool: [0.84, 0.96, 1.18], expo: 1.25 },
      { top: '#050914', low: '#18243a', fog: '#111a2b', dens: 0.00026, sun: '#9db8e8', pow: 1.15, hemi: 0.66, cover: 0.5, rain: 0, wet: 0.4, lamp: 1, mist: 0.7, warm: [1.06, 1, 0.92], cool: [0.84, 0.96, 1.18], expo: 1.28 },
      { top: '#17213f', low: '#9a5f4c', fog: '#4b3a45', dens: 0.00015, sun: '#d9a68c', pow: 1.2, hemi: 0.75, cover: 0.5, rain: 0, wet: 0.3, lamp: 1, mist: 0.6, warm: [1.1, 1, 0.9], cool: [0.84, 0.95, 1.18], expo: 1.2 } ] };
  T.curvas.look = { // outono na neblina
    rock: 'cliff', stone: [0.82, 0.84, 0.84], dirt: [1.22, 1.2, 1.14], green: [1.15, 1, 0.68], band: 0.3, lush: 0.75, ground: '#4a4c3c', land: [0.86, 0.84, 0.82], splat: [1, 1, 1], snow: 2450,
    flora: { verge: [['dry', 'grass', 'flower'], 170], edge: [['fall', 'dry', 'flower'], 26], foot: [['dry', 'grass', 'flower'], 90], vine: [['vine'], 0], wall: [['fall', 'bush', 'dry', 'dry'], 70], top: [['fir', 'pine', 'fall', 'fir'], 56], drop: [['fall', 'bush', 'dry'], 70], deep: [['fir', 'pine', 'fall'], 100], wood: [['fir', 'pine', 'fir', 'fall'], 140] },
    moods: [
      { top: '#8fb0c6', low: '#e9e4d6', fog: '#d3d8d6', dens: 0.0002, sun: '#fff0d2', pow: 3.8, hemi: 1.25, cover: 0.7, rain: 0, wet: 0.18, lamp: 0.1, warm: [1.05, 1, 0.94], cool: [0.92, 0.99, 1.07], expo: 1 },
      { top: '#a7b3b8', low: '#dcdfdd', fog: '#c9cfcf', dens: 0.0011, sun: '#fbf1e0', pow: 1.7, hemi: 1.45, cover: 1.15, rain: 0, wet: 0.36, lamp: 0.9, warm: [1.03, 1, 0.97], cool: [0.93, 1, 1.05], expo: 1.02 },
      { top: '#9fb0b9', low: '#e2e1da', fog: '#cdd3d1', dens: 0.00062, sun: '#fff0d6', pow: 2.4, hemi: 1.4, cover: 0.95, rain: 0.15, wet: 0.34, lamp: 0.5, warm: [1.04, 1, 0.95], cool: [0.93, 1, 1.06], expo: 1.02 } ] };
}
