// Testa a física da versão de navegador, sem tela. Rode: node tools/test_web.cjs <caminho do three.cjs>
const path = require('path');
global.THREE = require(process.argv[2] || 'three');
const web = f => require(path.join(__dirname, '../web', f));
const S = web('settings.js'), P = web('physics.js'), T = web('terrain.js');
let bad = 0; const check = (ok, m) => { console.log((ok ? 'ok    ' : 'FALHA ') + m); if (!ok) bad++; };
const DT = 1 / 60, V = (x, y, z) => new THREE.Vector3(x, y, z), up = b => V(0, 1, 0).applyQuaternion(b.q).y;
const go = (b, i, v, id = 'Trovao') => P.step(b, { throttle: 0, steer: 0, turbo: false, locked: false, ...i }, S.trucks[id], S.gravity, DT, v);
// Quanto a roda entrou no chão ou na parede
function sunk(b, v) {
  let worst = 0; const f = V(0, 0, -1).applyQuaternion(b.q), r = V(1, 0, 0).applyQuaternion(b.q);
  P.HUBS.forEach((h, i) => {
    const c = V(h.x, h.y - b.lengths[i], h.z).applyQuaternion(b.q).add(b.p), w = v.wall(c.x, c.z);
    worst = Math.max(worst, P.R * Math.abs(w.x * f.x + w.z * f.z) + 1.6 * Math.abs(w.x * r.x + w.z * r.z) - w.d);
    for (let a = 0; a < 12; a++) { const q = V(0, -Math.cos(a / 12 * 6.283), Math.sin(a / 12 * 6.283)).multiplyScalar(P.R).applyQuaternion(b.q).add(c); worst = Math.max(worst, v.height(q.x, q.z) - q.y); }
  });
  return worst;
}
for (const name of ['show', 'race', 'jump', 'stunt']) {
  const t0 = Date.now(), v = T.get(name), ms = Date.now() - t0, b = P.body(v.home.p, v.home.yaw);
  for (let i = 0; i < 240; i++) go(b, {}, v);
  check(b.v.length() < 0.5 && up(b) > 0.95, `${name}: assenta parado (terreno em ${ms} ms)`);
}
// Bate em tudo a toda velocidade, por todos os ângulos
for (const name of ['show', 'stunt', 'race']) {
  const v = T.get(name); let worst = 0, sum = 0, n = 0, out = 0;
  for (let a = 0; a < 16; a++) {
    const b = P.body(v.home.p, a / 16 * Math.PI * 2);
    for (let i = 0; i < 420; i++) { go(b, { throttle: 1, turbo: true, steer: Math.sin(i / 50 + a) * 0.4 }, v); if (up(b) < 0.5) continue; const s = sunk(b, v); worst = Math.max(worst, s); sum += Math.max(s, 0); n++; if (v.wall(b.p.x, b.p.z).d < 0) out++; }
  }
  check(out === 0 && sum / n < 0.25, `${name}: rodas encostam (média ${(sum / n).toFixed(2)}, pior ${worst.toFixed(2)} studs para dentro), fora da arena ${out}`);
}
{ const v = T.get('show'), b = P.body(V(0, 6, 110), Math.PI); let w = 0; for (let i = 0; i < 300; i++) { go(b, { throttle: 1 }, v); w = Math.max(w, sunk(b, v)); } check(w < 1 && up(b) > 0.9, `acelerar contra a parede: entra no máximo ${w.toFixed(2)}, de pé`); }
{ const v = T.get('race'), t = v.track; console.log('volta:', Math.round(t.length), 'portões:', v.gates.length);
  for (const [id, skill, side] of [['Trovao', 0.8, -14], ['Trovao', 0.98, 14], ['Dino', 0.9, 0], ['Dino', 1, 0]]) {
    const s = t.pose(-20, side, 7), b = P.body(s.p, s.yaw); let gone = 0, last = t.length - 20, time = 0, wide = 0, flip = 0, air = 0;
    while (gone < t.length * 2 + 20 && time < 200) { go(b, P.bot(b, t, skill, side), v, id); time += DT; const q = t.project(b.p.x, b.p.z), L = t.length; gone += ((q.t - last + L * 1.5) % L) - L / 2; last = q.t; wide = Math.max(wide, Math.abs(q.s)); if (up(b) < 0.2) flip += DT; if (!b.grounded) air += DT; if (flip > 3) { console.log('  capotou em', b.p.toArray().map(Math.round)); break; } }
    check(time < 200 && flip < 1, `corrida ${id} ${skill}: ${time.toFixed(1)} s, desvio ${wide.toFixed(0)}, no ar ${air.toFixed(1)} s, capotado ${flip.toFixed(1)} s`);
  } }
for (const id of S.order) for (const turbo of [false, true]) {
  const v = T.get('jump'), b = P.body(v.home.p, v.home.yaw); let m = 0;
  for (let i = 0; i < 1500 && !m; i++) { go(b, { throttle: 1, turbo: turbo && b.p.x > -330 }, v, id); if (b.p.x > v.lip + 16 && (b.grounded || b.scrape)) m = (b.p.x - v.lip) / 3; }
  for (let i = 0; i < 150; i++) go(b, {}, v, id);
  check(m > 0 && up(b) > 0.8, `salto ${id}${turbo ? ' com turbo' : ''}: ${m.toFixed(1)} m`);
}
{ let best = 0; const v = T.get('stunt'); for (let hold = 0.4; hold < 2.2; hold += 0.1) { const b = P.body(v.home.p, v.home.yaw); let air = 0, turn = 0; for (let i = 0; i < 600; i++) { go(b, { throttle: air > 0 && air < hold ? -1 : air ? 0 : 1, turbo: !air }, v); if (!b.grounded && b.p.x > -30) { air += DT; turn += b.w.clone().applyQuaternion(b.q.clone().conjugate()).x * DT; } } if (up(b) > 0.8) best = Math.max(best, turn / 6.283); } check(best > 0.8, `mortal no treino: ${best.toFixed(2)} volta e pousa de pé`); }
{ const v = T.get('show'); let worst = 0; for (const roll of [1.57, -1.57, 2.6]) { const b = P.body(V(40, 9, 90), 0); b.q.setFromAxisAngle(V(0, 0, 1), roll); for (let i = 0; i < 180; i++) { go(b, {}, v); if (i > 60) worst = Math.max(worst, sunk(b, v)); } } check(worst < 0.8, `tombado de lado: rodas entram no máximo ${worst.toFixed(2)}`); }
for (const n of ['show', 'race', 'jump', 'stunt']) { const v = T.get(n); let hi = 0; for (const [a, b, rx, rz] of v.puddles) for (let k = 0; k < 24; k++) hi = Math.max(hi, Math.abs(v.height(a + Math.cos(k) * rx, b + Math.sin(k) * rz))); check(hi < 0.6, `${n}: poças em chão plano (${hi.toFixed(2)})`); }
{ const v = T.get('race'), t = v.track; console.log('sólidos', v.solids.length, 'placas', v.props.length); check(v.solids.every(o => Math.abs(t.project(o.x, o.z).s) > 32 || o.kind === 'post'), 'nenhum sólido na pista');
  let deep = 0, through = 0; for (const o of v.solids) for (let a = 0; a < 6; a++) { const d = a / 6 * 6.283 + 0.2, b = P.body(V(o.x + Math.sin(d) * 24, v.height(o.x + Math.sin(d) * 24, o.z + Math.cos(d) * 24) + 6, o.z + Math.cos(d) * 24), d); b.v.set(-Math.sin(d) * 90, 0, -Math.cos(d) * 90); for (let i = 0; i < 40; i++) { go(b, { throttle: 1, turbo: true }, v); const c = P.circle(P.flat(b, P.BOX), o.x, o.z, o.r); if (c && b.p.y - 5 < o.y + o.h) { deep = Math.max(deep, c.depth); if (Math.hypot(b.p.x - o.x, b.p.z - o.z) < 4) through++; } } }
  check(deep < 2.4 && !through, `árvore e poste param o caminhão (entra ${deep.toFixed(2)}, atravessou ${through})`); }
{ const v = T.get('show'); let worst = 0, hard = 0, fell = 0; for (let k = 0; k < 12; k++) { const a = P.body(V(-60, 6, 105), -Math.PI / 2 + (k % 3 - 1) * 0.2), b = P.body(V(20, 6, 105 + (k - 6) * 1.5), k * 0.6); a.v.set(110, 0, 0); for (let i = 0; i < 150; i++) { go(a, { throttle: 1 }, v); go(b, {}, v); hard = Math.max(hard, P.bump(a, b)); const c = P.boxes(P.flat(a, P.BOX), P.flat(b, P.BOX)); if (c && Math.abs(a.p.y - b.p.y) < 4) worst = Math.max(worst, c.depth); } if (up(b) < 0.5 || up(a) < 0.5) fell++; } check(worst < 0.8 && fell < 4, `caminhão contra caminhão: sobra ${worst.toFixed(2)}, força ${hard.toFixed(0)}, tombos ${fell}/12`); }
process.exit(bad ? 1 : 0);
