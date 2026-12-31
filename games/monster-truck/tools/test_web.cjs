// Compara a física do navegador com tools/simulate. Rode: node tools/test_web.cjs <pasta do three>
const fs = require('fs'), path = require('path');
global.THREE = require(process.argv[2] || 'three');
const web = f => path.join(__dirname, '../web', f), json = f => JSON.parse(fs.readFileSync(web(f)));
const P = require(web('physics.js')), cfg = json('config.json'), track = P.course(cfg);
const solids = json('world.json').filter(r => r.h).map(r => { const s = P.solid(r); if (r.n === 'Lataria') { s.h[1] = 0.65; s.y = 0.65; } return s; });
let bad = 0; const check = (ok, m) => { console.log((ok ? 'ok    ' : 'FALHA ') + m); if (!ok) bad++; };
const DT = 1 / 60, G = cfg.gravity, V = (x, y, z) => new THREE.Vector3(x, y, z), up = b => V(0, 1, 0).applyQuaternion(b.q).y;
let b = P.body(V(0, 7, 95), 0);
for (let i = 0; i < 240; i++) P.step(b, { throttle: 0, steer: 0 }, cfg.trucks.Trovao, G, DT, solids);
check(Math.abs(b.p.y - 5.6) < 0.3 && b.v.length() < 0.3, `assenta em y=${b.p.y.toFixed(2)}`);
for (const [id, skill, expected] of [['Trovao', 0.8, 52.5], ['Dino', 1, 42.3]]) {
  const s = track.pose(-20, 0, 7); b = P.body(s.p, s.yaw);
  let gone = 0, last = track.length - 20, t = 0;
  while (gone < track.length * 2 + 20 && t < 120) {
    P.step(b, P.bot(b, track, skill, 0), cfg.trucks[id], G, DT, solids); t += DT;
    const d = track.project(b.p), L = track.length; gone += ((d - last + L * 1.5) % L) - L / 2; last = d;
  }
  check(Math.abs(t - expected) < 3, `corrida ${id}: ${t.toFixed(1)} s (Roblox simulado: ${expected} s)`);
}
for (const [id, expected] of [['Trovao', 50.9], ['Dino', 69.4]]) {
  b = P.body(V(cfg.jumpStart, 6, cfg.laneZ), -Math.PI / 2);
  let m = 0;
  for (let i = 0; i < 1200 && !m; i++) { P.step(b, { throttle: 1, steer: 0, turbo: b.p.x > -300 }, cfg.trucks[id], G, DT, solids); if (b.p.x > cfg.jumpLip + 12 && b.grounded) m = (b.p.x - cfg.jumpLip) / 3; }
  for (let i = 0; i < 120; i++) P.step(b, { throttle: 0, steer: 0 }, cfg.trucks[id], G, DT, solids);
  check(Math.abs(m - expected) < 3 && up(b) > 0.8, `salto ${id}: ${m.toFixed(1)} m (Roblox simulado: ${expected} m)`);
}
process.exit(bad ? 1 : 0);
