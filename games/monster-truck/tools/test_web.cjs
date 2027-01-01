// Testa a estrada e a física sem navegador: node tools/test_web.cjs caminho/three.cjs [parte 0-5]
global.THREE = require(require('path').resolve(process.argv[2])); global.Settings = require('../web/settings.js'); global.RoadData = require('../web/road-data.js');
const Road = require('../web/road.js'), P = require('../web/physics.js'), { M } = Road, V = (x, y, z) => new THREE.Vector3(x, y, z); let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA ') + m); if (!c) bad++; }, part = process.argv[3], v = Road.physics, T = Settings.truck, G = Settings.gravity;
const pilot = exports.pilot = (b, skill = 1) => { // mira à frente no meio da faixa livre e freia conforme a curva
  const h = Road.locate(b.p.x, b.p.z), s = h.s, look = s + 26 + Math.max(b.speed, 0) * 0.34, lane = t => (Road.right(t) - Road.left(t)) / 2, o = Road.point(look, lane(look)).setY(b.p.y).sub(b.p).applyQuaternion(b.q.clone().conjugate());
  let target = 160; for (let d = 0; d < 190; d += 20) target = Math.min(target, Math.sqrt(105 / Math.max(Math.abs(Road.bend(s + d)), 0.0006) + 70 * d)); target *= skill;
  const g = Road.gaps.find(g => s < g.b && s > g.a - 75 * M), turbo = !!(g && g.w > 15 * M && s > g.a - 60 * M); if (g) target = Math.max(target, 70);
  // Preso no paredão: dá ré um instante, como faria quem joga
  b.jam = Math.abs(b.speed) < 3 ? (b.jam || 0) + 1 : b.back > 0 ? b.jam : 0; if (b.jam > 60) { b.back = 70; b.jam = 0; } if (b.back > 0) { b.back--; return { throttle: -1, steer: -Math.sign(o.x), turbo: false, locked: false }; }
  return { throttle: b.speed > target + 8 ? -0.6 : b.speed > target ? 0 : 1, steer: Math.max(-1, Math.min(1, Math.atan2(o.x, -o.z) * 2.4)), turbo: turbo && b.speed < target + 30, locked: false };
};
if (!part) {
  console.log('estrada', Math.round(Road.LENGTH / M), 'm; buracos', Road.gaps.map(g => Math.round(g.a / M) + ':' + g.w / M).join(' '), '| desabamentos', Road.slides.length, '| cascatas', Road.falls.length, '| pedras', Road.rocks.length, '| ônibus', Road.buses.length);
  ok(Road.gaps.length === Settings.stages.reduce((n, t) => n + t.gaps.length, 0), 'todos os buracos couberam');
  let worst = 0; for (let s = 50; s < Road.LENGTH - 50; s += 97) for (const u of [-25, 0, 15]) { const p = Road.point(s, u), h = Road.locate(p.x, p.z); worst = Math.max(worst, Math.abs(h.s - s), Math.abs(h.u - u)); } ok(worst < 6, 'ida e volta entre mapa e estrada: erro ' + worst.toFixed(2));
  let t = Date.now(); for (let i = 0; i < 1e5; i++) v.height(Road.X[i % Road.N] + 3, Road.Z[i % Road.N]); console.log('100 mil alturas em', Date.now() - t, 'ms');
  { const o = Road.pose(300 * M), b = P.body(o.p, o.yaw); for (let i = 0; i < 240; i++) P.step(b, { throttle: 0, steer: 0 }, T, G, 1 / 60, v); ok(b.v.length() < 1 && b.grounded === 4, 'parado na descida: ' + b.v.length().toFixed(2)); }
  { const o = Road.pose(300 * M), b = P.body(o.p, o.yaw - 0.9); let deep = 0; for (let i = 0; i < 300; i++) { P.step(b, { throttle: 1, steer: 1 }, T, G, 1 / 60, v); const h = Road.locate(b.p.x, b.p.z); deep = Math.max(deep, h.u + 4 - Road.right(h.s)); } ok(deep < 0.1, 'não entra no paredão: ' + deep.toFixed(2)); }
  { const o = Road.pose(300 * M), b = P.body(o.p, o.yaw + 1.3); let i = 0; for (; i < 600; i++) { P.step(b, { throttle: 1, steer: 0 }, T, G, 1 / 60, v); const h = Road.locate(b.p.x, b.p.z); if (b.p.y < Road.level(h.s) - 12 * M) break; } ok(i < 600, 'quem sai pela esquerda cai: ' + (i / 60).toFixed(1) + ' s'); }
  for (const speed of [25, 40]) { const g = Road.gaps[2], o = Road.pose(g.a - 14 * M), b = P.body(o.p, o.yaw); b.v.copy(V(0, 0, -speed).applyQuaternion(b.q)); let out = false; for (let i = 0; i < 360; i++) { P.step(b, { throttle: 0.2, steer: 0 }, T, G, 1 / 60, v); const h = Road.locate(b.p.x, b.p.z); if (h.s > g.b + 2 * M && b.p.y > Road.level(h.s)) out = true; } ok(!out, `devagar (${speed}) não atravessa o buraco`); }
} else {
  const st = Road.stages[+part], o = Road.pose(st.from + 12 * M), b = P.body(o.p, o.yaw); let time = 0, falls = [], tip = 0, sunk = 0, air = 0, top = 0, safe = o;
  while (time < 400) { P.step(b, pilot(b), T, G, 1 / 60, v); time += 1 / 60; const h = Road.locate(b.p.x, b.p.z), y = Road.level(h.s); top = Math.max(top, b.v.length()); if (!b.grounded) air += 1 / 60;
    if (h.s > st.to - 3 * M) break; const over = V(0, 1, 0).applyQuaternion(b.q).y < 0.2 && b.v.length() < 20; tip = over ? tip + 1 / 60 : 0;
    if (b.p.y < y - 8 * M || tip > 1.5) { falls.push(Math.round(h.s / M) + (tip > 1.5 ? 'capotou' : '')); const g = Road.gaps.find(g => h.s > g.a - 20 * M && h.s < g.b + 40 * M), q = Road.pose(g ? g.a - 75 * M : h.s - 20 * M); Object.assign(b, P.body(q.p, q.yaw)); tip = 0; if (falls.length > 8) break; } }
  ok(falls.length === 0, `trecho ${+part + 1}: ${time.toFixed(0)} s, quedas [${falls}], no ar ${air.toFixed(1)} s, máxima ${Math.round(top)}`);
}
process.exitCode = bad ? 1 : 0;
