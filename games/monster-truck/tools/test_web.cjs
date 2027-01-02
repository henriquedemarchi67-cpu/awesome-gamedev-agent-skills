// Testa as estradas e a física sem navegador: node tools/test_web.cjs caminho/three.cjs <pista> <nível 0-2> [trecho, a partir de 0]
global.THREE = require(require('path').resolve(process.argv[2])); global.Settings = require('../web/settings.js'); require('./maps.cjs')(process.argv[3]);
const Road = require('../web/road.js')(process.argv[3], +process.argv[4]), P = require('../web/physics.js'), { M } = Road, V = (x, y, z) => new THREE.Vector3(x, y, z); let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) bad++; }, part = process.argv[5], v = Road.physics, RIDE = process.env.RIDE || 'truck', rig = P.RIGS[RIDE], more = Settings.rides[RIDE], T = { speed: Settings.truck.speed * more.speed, accel: Settings.truck.accel * more.accel, grip: Settings.truck.grip * more.grip, turn: more.turn }, G = Settings.gravity, name = process.argv[3] + '/' + Road.hard.id;
v.solids = []; const posts = Road.pillars.flatMap(p => { const o = [], r = 0.8 * M; for (let s = p.a + r; s <= p.b - r + 0.1; s += Math.max((p.b - p.a - 2 * r) / 2, 0.5)) { const q = Road.point(s, p.side * (Road.half(s, p.side) + r + 0.25 * M)); o.push({ s, x: q.x, z: q.z, y: Road.level(s), r, h: p.roof }); } return o; });
const pilot = (b, skill = 1) => { // mira à frente no meio da faixa livre e freia conforme a curva
  const h = Road.locate(b.p.x, b.p.z), s = h.s, tight = Math.abs(Road.bend(s + 20)), look = s + Math.min(26 + Math.max(b.speed, 0) * 0.34, 0.9 / Math.max(tight, 0.004)), lane = t => (Road.right(t) - Road.left(t)) / 2, o = Road.point(look, lane(look)).setY(b.p.y).sub(b.p).applyQuaternion(b.q.clone().conjugate());
  let target = 160; for (let d = 0; d < 190; d += 10) target = Math.min(target, Math.sqrt(105 / Math.max(Math.abs(Road.bend(s + d)), 0.0006) + 70 * d)); target *= skill;
  const g = Road.gaps.find(g => s < g.b && s > g.a - 75 * M), turbo = !!(g && g.w > 15 * M && s > g.a - 60 * M); if (g) target = Math.max(target, 70);
  // Preso no paredão: dá ré um instante, como faria quem joga
  b.jam = Math.abs(b.speed) < 3 ? (b.jam || 0) + 1 : b.back > 0 ? b.jam : 0; if (b.jam > 60) { b.back = 70; b.jam = 0; } if (b.back > 0) { b.back--; return { throttle: -1, steer: -Math.sign(o.x), turbo: false, locked: false }; }
  return { throttle: b.speed > target + 8 ? -0.6 : b.speed > target ? 0 : 1, steer: Math.max(-1, Math.min(1, Math.atan2(o.x, -o.z) * 2.4)), turbo: turbo && b.speed < 125, locked: false };
};
if (part === undefined) {
  const m = v => Math.round(v / M);
  console.log(name, m(Road.LENGTH), 'm; buracos', Road.gaps.map(g => m(g.a) + ':' + g.w / M).join(' '), '| desabamentos', Road.slides.length, '| cascatas', Road.falls.length, '| pedras', Road.rocks.length, '| veículos', Road.buses.length, '| pontes', Road.bridges.map(g => m(g.a) + ':' + m(g.w)).join(' '), '| entulho', Road.humps.length, '| cobertos', Road.covers.map(c => `${m(c.a)}-${m(c.b)}${c.side < 0 ? 'e' : 'd'}`).join(' '));
  ok(Road.gaps.length === Road.stages.reduce((n, t) => n + t.gaps.length, 0), 'todos os buracos couberam: ' + Road.gaps.length); ok(Road.bridges.length === Road.stages.reduce((n, t) => n + (t.bridges || 0), 0), 'pontes: ' + Road.bridges.length);
  let worst = 0, where = 0; for (let s = 50; s < Road.LENGTH - 50; s += 37) for (const u of [-8, 0, 8]) { const p = Road.point(s, u), h = Road.locate(p.x, p.z), e = Math.max(Math.abs(h.s - s), Math.abs(h.u - u)); if (e > worst) { worst = e; where = s; } } ok(worst < 6, 'ida e volta entre mapa e estrada: erro ' + worst.toFixed(2) + ' em ' + m(where));
  let small = 1e9, e0 = 0; for (let s = 0; s < Road.LENGTH; s += Road.DS) { const e = Math.min(Road.extent(s, 1) - Road.right(s), Road.extent(s, -1) - Road.left(s)); if (e < small) { small = e; e0 = s; } } ok(small > 1.5 * M, `menor encosta entre duas pernas: ${(small / M).toFixed(1)} m em ${m(e0)}`);
  let jump = 0, js = 0; for (let s = 5; s < Road.LENGTH; s += 1) { if (Road.gaps.some(g => s > g.a - 2 && s < g.b + 2)) continue; const d = Math.abs(Road.level(s + 1) - Road.level(s)); if (d > jump) { jump = d; js = s; } } ok(jump < 0.6, `maior degrau ${jump.toFixed(2)} em ${m(js)}`);
  const t = Date.now(); for (let i = 0; i < 1e5; i++) v.height(Road.X[i % Road.N] + 3, Road.Z[i % Road.N]); console.log('100 mil alturas em', Date.now() - t, 'ms');
} else {
  const st = Road.stages[+part], o = Road.pose(st.from + 12 * M), b = P.body(o.p, o.yaw, rig); let time = 0, falls = [], tip = 0, air = 0, top = 0, hits = 0, still = 0, drift = 0, angle = 0;
  while (time < 400) { const h0 = Road.locate(b.p.x, b.p.z).s; v.solids = posts.filter(p => Math.abs(p.s - h0) < 40 * M); Road.sway.t = time; P.step(b, pilot(b), T, G, 1 / 60, v); time += 1 / 60; const h = Road.locate(b.p.x, b.p.z), y = Road.level(h.s); top = Math.max(top, b.v.length()); if (!b.grounded) air += 1 / 60; if (Math.abs(b.slide || 0) > 0.2) drift += 1 / 60; angle = Math.max(angle, Math.abs(b.slide || 0)); if (b.hit > 12) hits++;
    if (h.s > st.to - 3 * M) break; still = b.v.length() < 2 ? still + 1 / 60 : 0; const over = V(0, 1, 0).applyQuaternion(b.q).y < 0.2 && b.v.length() < 20; tip = over ? tip + 1 / 60 : 0;
    if (b.p.y < y - 7 * M || tip > 1.5 || still > 9 || !isFinite(b.p.x)) { falls.push(Math.round(h.s / M) + (tip > 1.5 ? 'capotou' : still > 9 ? 'preso' : '')); const g = Road.gaps.find(g => h.s > g.a - 20 * M && h.s < g.b + 40 * M), q = Road.pose(g ? g.a - 75 * M : h.s + (still > 9 ? 15 : -20) * M); Object.assign(b, P.body(q.p, q.yaw, rig)); tip = still = 0; if (falls.length > 8) break; } }
  ok(falls.length === 0 && time < 399, `${name} trecho ${+part + 1}: ${time.toFixed(0)} s, quedas [${falls}], batidas ${hits}, no ar ${air.toFixed(1)} s, de lado ${drift.toFixed(1)} s (até ${Math.round(angle * 57.3)}°), máxima ${Math.round(top)}`);
}
process.exitCode = bad ? 1 : 0;
