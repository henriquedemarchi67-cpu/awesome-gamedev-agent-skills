// Testa a montanha e a física sem navegador: node tools/test_ski.cjs caminho/three.min.js [pista]
global.THREE = require(require('path').resolve(process.argv[2])); require('../web/maps/alva.js');
const makeWorld = require('../web/world.js'), Ski = require('../web/physics.js'); let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) bad++; };
(async () => {
  let t0 = Date.now(); const w = await makeWorld(Mountains.alva); console.log('montanha pronta em', Date.now() - t0, 'ms');
  const idle = () => ({ steer: 0, pitch: 0, tuck: 0, brake: 0, jump: false }), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  for (const r of w.runs) {
    if (process.argv[3] && r.id !== process.argv[3]) continue;
    const a = r.at(6), b = Ski.body(a.x, w.height(a.x, a.z), a.z, Math.atan2(a.dx, a.dz)); w.normal(a.x, a.z, b.n); let s = 6, time = 0, top = 0, falls = {}, air = 0, longest = 0, still = 0, off = 0, hits = 0;
    while (time < 420 && s < r.length - 14) { // mira à frente no eixo da pista e freia conforme a curva
      let best = 1e9; for (let d = -12; d < 24; d += 2) { const p = r.at(s + d), e = Math.hypot(p.x - b.p.x, p.z - b.p.z); if (e < best) { best = e; var ns = s + d; } } s = Math.max(ns, 0); off = Math.max(off, best);
      const look = r.at(s + 10 + b.speed * 0.75), want = Math.atan2(look.x - b.p.x, look.z - b.p.z), go = b.speed > 2 ? Math.atan2(b.v.x, b.v.z) : b.yaw, d1 = r.at(s + 5), d2 = r.at(s + 15 + b.speed * 1.6), bend = Math.abs(wrap(Math.atan2(d2.dx, d2.dz) - Math.atan2(d1.dx, d1.dz)));
      const i = idle(); if (b.grounded) { i.steer = Math.max(-1, Math.min(1, -wrap(want - b.yaw) * 2.2)); i.brake = b.speed > 23 - 9 * Math.min(bend, 1.2) ? 0.7 : 0; }
      if (b.down) still += 1 / 60; Ski.step(b, i, 1 / 60, w); for (const e of b.events) { if (e.type === 'crash') falls[e.why] = (falls[e.why] || 0) + 1; if (e.type === 'rest') Ski.stand(b, w); if (e.type === 'land') longest = Math.max(longest, e.dist); if (e.type === 'hit') hits++; }
      if (!b.grounded) air += 1 / 60; top = Math.max(top, b.speed); time += 1 / 60; if (!isFinite(b.p.x)) break;
    }
    const n = Object.values(falls).reduce((a, b) => a + b, 0); ok(time < 419 && n <= 1 && isFinite(b.p.x), `${r.name.padEnd(14)} ${time.toFixed(0).padStart(3)} s, média ${(r.length / time * 3.6).toFixed(0)} km/h, máxima ${(top * 3.6).toFixed(0)}, no ar ${air.toFixed(1)} s, maior salto ${longest.toFixed(0)} m, longe do eixo ${off.toFixed(0)} m, quedas ${JSON.stringify(falls)}`);
  }
  if (!process.argv[3]) {
    // parado no plano, não escorrega nem treme; saltos dão altura; mortal completo pousa em pé
    const park = w.runs.find(r => r.id === 'parque'), jumps = w.feats.filter(f => f.kind === 'jump' && f.h >= 1.5); let good = 0, flips = 0, far = [];
    for (const f of jumps) for (const mode of ['reto', 'mortal']) { const x = f.x - f.dx * 30, z = f.z - f.dz * 30, b = Ski.body(x, w.height(x, z), z, f.yaw); w.normal(x, z, b.n); b.v.set(f.dx, 0, f.dz).multiplyScalar(13 + f.h * 2); let flown = 0, res = null; for (let k = 0; k < 480 && !res; k++) { const i = idle(); if (!b.grounded && mode === 'mortal' && b.sumFlip < 4.9 && flown > 0.05) i.pitch = 1; if (!b.grounded) flown += 1 / 60; Ski.step(b, i, 1 / 60, w); for (const e of b.events) { if (e.type === 'land' && e.air > 0.6) res = e; if (e.type === 'crash') res = e; } } if (res?.type === 'land') { good++; if (mode === 'reto') far.push(Math.round(res.dist)); if (mode === 'mortal' && Math.abs(res.flip) > 5.6) flips++; } else if (mode === 'reto') console.log('   salto', f.id, 'h', f.h, res?.why || 'não voou'); }
    ok(flips >= jumps.length * 0.5, `saltos ${jumps.length}: ${good} de ${jumps.length * 2} pousos bons, ${flips} mortais completos, distâncias ${far.join(' ')}`);
    let round = 0; for (const f of jumps) { const x = f.x - f.dx * 30, z = f.z - f.dz * 30, b = Ski.body(x, w.height(x, z), z, f.yaw); w.normal(x, z, b.n); b.v.set(f.dx, 0, f.dz).multiplyScalar(13 + f.h * 2); for (let k = 0; k < 480; k++) { const i = idle(); if (!b.grounded && Math.abs(b.sumSpin) < 5.3) i.steer = 1; Ski.step(b, i, 1 / 60, w); const e = b.events.find(e => e.type === 'land' && e.air > 0.5 || e.type === 'crash'); if (e) { if (e.type === 'land' && Math.abs(e.spin) > 5.5) round++; break; } } } ok(round >= jumps.length * 0.4, `giros de 360 completos: ${round} de ${jumps.length}`);
    const rails = w.feats.filter(f => f.kind !== 'jump'); let slid = 0; for (const f of rails) { const x = f.x - f.dx * 14, z = f.z - f.dz * 14, b = Ski.body(x, w.height(x, z), z, f.yaw); w.normal(x, z, b.n); b.v.set(f.dx, 0, f.dz).multiplyScalar(9); for (let k = 0; k < 300; k++) { Ski.step(b, idle(), 1 / 60, w); if (b.events.some(e => e.type === 'grind')) { slid++; break; } } } ok(slid >= rails.length * 0.8, `corrimãos e caixas: deslizou em ${slid} de ${rails.length}`);
    t0 = Date.now(); let z = 0; for (let i = 0; i < 2e5; i++) z += w.height(1500 + i % 400, 500 + i % 1900); console.log('200 mil alturas em', Date.now() - t0, 'ms');
  }
  process.exitCode = bad ? 1 : 0;
})();
