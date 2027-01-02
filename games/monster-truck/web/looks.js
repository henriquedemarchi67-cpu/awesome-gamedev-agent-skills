// O clima, as cores e as plantas de cada pista. Cores de pedra, terra e mato multiplicam as texturas; moods são os climas,
// misturados do começo ao fim: céu, névoa, densidade, sol, luz do céu, nuvens, chuva, molhado, farol, cor quente e fria.
{
  const T = Settings.tracks;
  T.morte.look = { sound: 'lama', coat: 0.3, sat: 1.1, grime: [0.05, 0.022, 0.009], dust: '#7d5f45', splash: '#4a3222', chip: '#4d3a2b', sunUp: 0.5, scat: [0.9, 0.62, 0.36, 0.12], rock: 'strata', soil: 'mud', dirt: [1.35, 1.2, 1.1], mud: 0.85, river: [0.05, 0.12, 0.11], ground: '#26331f', land: [0.8, 0.86, 0.8], green: [0.92, 1, 0.82], flora: {}, moods: [
    { top: '#9fb0b8', low: '#dfe5e4', fog: '#cfd8d8', dens: 0.0007, sun: '#fff1dc', pow: 1.7, hemi: 1.5, cover: 1.2, rain: 1, wet: 0.5, lamp: 0.5, warm: [1.02, 1, 0.97], cool: [0.93, 1, 1.05], expo: 1.02 },
    { top: '#7f9db2', low: '#dbe3e1', fog: '#c3d0d2', dens: 0.00026, sun: '#fff0d6', pow: 3.3, hemi: 1.35, cover: 0.85, rain: 0.25, wet: 0.38, lamp: 0.25, warm: [1.03, 1, 0.96], cool: [0.93, 1, 1.05], expo: 1.02 },
    { top: '#2f6fb5', low: '#b9d3e2', fog: '#9dbdd0', dens: 0.000085, sun: '#fff0d2', pow: 5, hemi: 1.15, cover: 0.5, rain: 0, wet: 0.14, lamp: 0, warm: [1.04, 1, 0.95], cool: [0.92, 0.99, 1.07], expo: 1 },
    { top: '#4a86bb', low: '#d8e0de', fog: '#bccdd1', dens: 0.00012, sun: '#ffeaca', pow: 4.6, hemi: 1.2, cover: 0.62, rain: 0, wet: 0.2, lamp: 0, warm: [1.05, 1, 0.94], cool: [0.92, 0.99, 1.07], expo: 1 },
    { top: '#4b7fae', low: '#ecd9bd', fog: '#d6c9b2', dens: 0.00011, sun: '#ffdca6', pow: 5, hemi: 1.1, cover: 0.5, rain: 0, wet: 0.1, lamp: 0, warm: [1.08, 1, 0.9], cool: [0.9, 0.98, 1.1], expo: 1 },
    { top: '#56749f', low: '#f6cd9a', fog: '#dfb78d', dens: 0.00012, sun: '#ffc27a', pow: 4.9, hemi: 1.05, cover: 0.55, rain: 0, wet: 0.08, lamp: 0.3, warm: [1.1, 1, 0.86], cool: [0.88, 0.97, 1.13], expo: 1 },
  ] };
  T.dunas.look = { sound: 'areia', coat: 0.5, sat: 1.06, clear: 0.55, // sol a pino que vira pôr do sol, com areia voando
    sunUp: 0.44, scat: [1.1, 0.5, 0.2, 0.5], glint: 0, heat: 1, rock: 'dune', soil: 'dune', dirt: [1.04, 0.95, 0.84], cover: 'dune', sand: 1, open: 1, lush: 0, grit: 0.75, worn: 0.16, ground: '#a9804f', land: [1, 1, 1], splat: [0.12, 1, 1], mist: 0, stones: 0, poles: ['sand', 22], blow: ['#e6bd84', 1], dust: '#dcb27a', chip: '#c99c62', grime: [0.52, 0.34, 0.17],
    flora: { field: [[], 0], verge: [[], 0], edge: [[], 0], foot: [[], 0], vine: [[], 0], wall: [[], 0], top: [[], 0], drop: [[], 0], deep: [[], 0], wood: [[], 0] },
    moods: [
      { top: '#2b78c8', low: '#e9dcc0', fog: '#e3cda6', dens: 0.00006, sun: '#fff2da', pow: 4.4, hemi: 0.72, cover: 0.12, rain: 0, wet: 0, lamp: 0, mist: 0.1, warm: [1.06, 1, 0.92], cool: [0.95, 0.98, 1.06], expo: 0.86 },
      { top: '#3b7fc0', low: '#ecd5a8', fog: '#e4c48f', dens: 0.00014, sun: '#ffe9c0', pow: 4.4, hemi: 0.66, cover: 0.2, rain: 0, wet: 0, lamp: 0, mist: 0.2, warm: [1.08, 1, 0.9], cool: [0.95, 0.98, 1.06], expo: 0.88 },
      { top: '#4a6fa6', low: '#f4bd7c', fog: '#e6a468', dens: 0.0001, sun: '#ffc27c', pow: 4.6, hemi: 0.58, cover: 0.35, rain: 0, wet: 0, lamp: 0.45, mist: 0.2, warm: [1.12, 1, 0.84], cool: [0.9, 0.96, 1.12], expo: 0.94 } ] };
  T.neve.look = { sound: 'neve', coat: 0.72, sat: 1.12, clear: 1, // manhã clara, nevasca leve e fim de tarde rosado
    sunUp: 0.4, scat: [0.42, 0.66, 1, 0.6], glint: 0.3, rock: 'snowwall', stone: [0.74, 0.7, 0.68], soil: 'ice', dirt: [0.9, 0.86, 0.84], cover: 'snow', green: [0.84, 0.86, 0.88], ice: 1, lush: 0, ground: '#9fb0c4', land: [1, 1, 1], splat: [1, 1, 1], mist: 0, stones: 0, poles: ['snow', 16], blow: ['#f4f8ff', 1], dust: '#eef3fa', chip: '#dfe8f2', splash: '#f2f6fc', grime: [0.5, 0.55, 0.62],
    flora: { field: [['snowfir', 'snowpine', 'snowfir', 'bare'], 15], verge: [[], 0], edge: [[], 0], foot: [[], 0], vine: [[], 0], wall: [[], 0], top: [[], 0], drop: [[], 0], deep: [[], 0], wood: [['snowfir', 'snowpine', 'snowfir', 'snowpine', 'bare'], 190] },
    moods: [
      { top: '#3f84c9', low: '#dbe8f2', fog: '#cfdfec', dens: 0.00006, sun: '#fff3e0', pow: 3.4, hemi: 0.95, cover: 0.3, rain: 0.25, wet: 0, lamp: 0, mist: 0.2, warm: [1.04, 1, 0.95], cool: [0.94, 0.99, 1.06], expo: 0.84 },
      { top: '#8ba3b8', low: '#dfe6ec', fog: '#cfd9e2', dens: 0.0005, sun: '#f6f1ea', pow: 2, hemi: 1.15, cover: 0.95, rain: 1, wet: 0, lamp: 0.5, mist: 0.4, warm: [1.02, 1, 0.98], cool: [0.92, 1, 1.07], expo: 0.92 },
      { top: '#6f95bb', low: '#e7e2e4', fog: '#d2d8e2', dens: 0.0002, sun: '#ffe6cc', pow: 2.9, hemi: 1, cover: 0.6, rain: 0.6, wet: 0, lamp: 0.2, mist: 0.3, warm: [1.06, 1, 0.94], cool: [0.93, 0.99, 1.06], expo: 0.94 },
      { top: '#4b6ea6', low: '#f6c9b4', fog: '#dcbfc4', dens: 0.0001, sun: '#ffbf94', pow: 3.3, hemi: 0.9, cover: 0.45, rain: 0.25, wet: 0, lamp: 0.3, mist: 0.2, warm: [1.1, 1, 0.9], cool: [0.88, 0.96, 1.14], expo: 0.84 } ] };
  T.curvas.look = { sound: 'terra', coat: 0.3, sat: 1.14, bends: 1, village: 1, // outono dourado: pedra azulada, capim cor de palha, vila na encosta e mar de névoa no vale
    grime: [0.15, 0.1, 0.06], sunUp: 0.4, scat: [1.05, 0.68, 0.3, 0.2], rock: 'cliff', stone: [0.6, 0.68, 0.8], soil: 'soil', dirt: [1.38, 1.24, 1.02], mud: 0.7, river: [0.04, 0.15, 0.17], green: [1.8, 1, 0.42], band: 0.3, lush: 0.85, ground: '#6b5a34', land: [1.12, 0.92, 0.66], splat: [1, 1, 1], snow: 2450,
    flora: { field: [['dry', 'grass', 'dry', 'flower', 'dry', 'fall'], 230], verge: [['dry', 'grass', 'flower'], 180], edge: [['fall', 'dry', 'flower'], 28], foot: [['dry', 'grass', 'flower'], 95], vine: [['vine'], 0], wall: [['fall', 'dry', 'fall', 'dry'], 64], top: [['fall', 'fall', 'fir', 'fall'], 66], drop: [['fall', 'bush', 'dry'], 76], deep: [['fall', 'fir', 'fall'], 110], wood: [['fall', 'fir', 'fall', 'fall'], 150] },
    moods: [
      { top: '#3d7fc2', low: '#f0dfc0', fog: '#dfd5bd', dens: 0.00013, sun: '#ffe7b8', pow: 4.7, hemi: 1.05, cover: 0.4, rain: 0, wet: 0.08, lamp: 0, mist: 1.3, warm: [1.07, 1, 0.9], cool: [0.9, 0.98, 1.1], expo: 0.98 },
      { top: '#9fb2bd', low: '#ece3cf', fog: '#d6d2c4', dens: 0.00085, sun: '#fff0cf', pow: 2.4, hemi: 1.4, cover: 0.95, rain: 0, wet: 0.3, lamp: 0.8, mist: 1.4, warm: [1.06, 1, 0.93], cool: [0.92, 1, 1.06], expo: 1.04 },
      { top: '#6f9cc2', low: '#f2dfba', fog: '#dccfb2', dens: 0.00026, sun: '#ffe2ab', pow: 4, hemi: 1.2, cover: 0.6, rain: 0, wet: 0.2, lamp: 0.2, mist: 1.4, warm: [1.08, 1, 0.9], cool: [0.9, 0.98, 1.1], expo: 1 },
      { top: '#4d64a0', low: '#ffbe85', fog: '#e9ad83', dens: 0.00018, sun: '#ffab62', pow: 5, hemi: 0.95, cover: 0.55, rain: 0, wet: 0.24, lamp: 0.45, mist: 1.3, warm: [1.13, 1, 0.84], cool: [0.86, 0.95, 1.16], expo: 1 } ] };
}
