// A garagem sem desenho: o que você tem, o que está usando, quanto custa, quanto as peças ajudam, prêmios e manobras.
const Garage = (() => {
  const cfg = Settings.garage, pay = Settings.coins, KINDS = ['color', 'finish', 'art', 'alt', 'rim', 'metal', 'tyre'], clamp = THREE.MathUtils.clamp, MAX = cfg.price.length;
  const list = kind => cfg[kind === 'color' || kind === 'alt' ? 'colors' : kind], cost = (kind, i) => kind === 'alt' ? 0 : list(kind)[i][kind === 'color' ? 2 : 1];
  // Aceita qualquer coisa que estiver guardada e devolve uma garagem válida
  function clean(o) {
    const g = { coins: clamp(Math.floor(+o?.coins) || 0, 0, 9999999), parts: {}, own: {}, wear: {} };
    for (const p of cfg.parts) g.parts[p.id] = clamp(Math.floor(+o?.parts?.[p.id]) || 0, 0, MAX);
    for (const k of KINDS) { const n = list(k).length, had = Array.isArray(o?.own?.[k]) ? o.own[k] : []; g.own[k] = [...Array(n).keys()].filter(i => !cost(k, i) || had.includes(i)); const w = o?.wear?.[k]; g.wear[k] = g.own[k].includes(w) ? w : k === 'alt' ? 1 : 0; }
    return g;
  }
  const next = (g, id) => cfg.price[g.parts[id]] || 0; // 0: já está no máximo
  function upgrade(g, id) { const c = next(g, id); if (!c || g.coins < c) return false; g.coins -= c; g.parts[id]++; return true; }
  function buy(g, kind, i) { if (g.own[kind].includes(i)) { g.wear[kind] = i; return true; } const c = cost(kind, i); if (g.coins < c) return false; g.coins -= c; g.own[kind].push(i); g.wear[kind] = i; return true; }
  // Quanto cada número do caminhão cresce com as peças (1 = de fábrica)
  function stats(g) { const o = { speed: 1, accel: 1, grip: 1, ride: 1, tank: 1 }; for (const p of cfg.parts) for (const k in p.gain) o[k] += p.gain[k] * g.parts[p.id] / MAX; return o; }
  const tier = g => cfg.parts.reduce((s, p) => s + g.parts[p.id], 0) / (MAX * cfg.parts.length);
  const prize = (place, diff, stages) => place > 0 ? Math.round((pay.place[place - 1] || 0) * pay.level[diff] * stages / 5) * 5 : 0;

  // Manobras: soma quanto o caminhão girou no ar, em cada eixo dele. Só vale se pousar e ficar sobre as rodas
  const NAMES = { flip: ['Mortal', 'Mortal duplo', 'Mortal triplo'], spin: ['Giro', 'Giro duplo', 'Giro triplo'], roll: ['Parafuso', 'Parafuso duplo', 'Parafuso triplo'] };
  function tricks() {
    const t = {}, w = new THREE.Vector3(), q = new THREE.Quaternion(), reset = () => { Object.assign(t, { air: 0, flip: 0, spin: 0, roll: 0, land: 0, rub: 0, down: 0 }); }; reset();
    const turns = a => Math.floor((Math.abs(a) + 0.7) / (Math.PI * 2)); // 40 graus de folga: a pista não é plana
    function step(b, dt) { // devolve { text, coins } no pouso, ou nada
      const up = w.set(0, 1, 0).applyQuaternion(b.q).y;
      if (!b.grounded && !t.down) { t.air += dt; w.copy(b.w).applyQuaternion(q.copy(b.q).conjugate()); t.flip += w.x * dt; t.spin += w.y * dt; t.roll += w.z * dt; if (b.scrape > 0) { t.down = dt; } return null; }
      if (!t.air) return null; t.down += dt; // tocou o chão: tem pouco mais de um segundo para ficar sobre as quatro rodas
      if (up < 0.1 || t.down > 1.3) { const was = t.down; reset(); if (b.grounded < 2 && was) t.air = 0; return null; }
      if (b.grounded < 3 || up < 0.75) { t.land = 0; return null; } if ((t.land += dt) < 0.2) return null;
      const got = []; let coins = 0; for (const k of ['flip', 'spin', 'roll']) { const n = turns(t[k]); if (n && t.air > 0.5) { got.push(NAMES[k][Math.min(n, 3) - 1]); coins += pay[k] * n + pay.more * (n - 1); } } if (got.length > 1) coins += pay.more; reset();
      return coins ? { text: got.join(' e '), coins } : null;
    }
    return { step, reset, get now() { return { flip: turns(t.flip), spin: turns(t.spin), roll: turns(t.roll) }; } };
  }
  return { KINDS, MAX, list, cost, clean, next, upgrade, buy, stats, tier, prize, tricks };
})();
if (typeof module !== 'undefined') module.exports = Garage;
