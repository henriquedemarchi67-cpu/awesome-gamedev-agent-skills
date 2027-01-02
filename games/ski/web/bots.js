// Os outros esquiadores. Cada um é um corpo igual ao do jogador (physics.js e skier.js); aqui fica só a cabeça:
// para onde olhar, quando virar, frear, saltar e que manobra tentar. Mudou a física, mudou para todos.
const makePilot = (world, rnd = Math.random) => {
  const clamp = world.clamp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), PACE = { verde: 9, azul: 12, vermelha: 15, preta: 13, parque: 14.5 };
  // saltos e corrimãos de cada pista: onde começam e a que distância do eixo ficam
  const stunts = world.runs.map(r => { const l = []; for (const f of world.feats) { let best = 1e9, at = 0, lat = 0; for (let s = 0; s < r.length; s += 2) { const p = r.at(s), d = Math.hypot(p.x - f.x, p.z - f.z); if (d < best) { best = d; at = s; lat = -(f.x - p.x) * p.dz + (f.z - p.z) * p.dx; } } const p = r.at(at); if (best < r.half && p.dx * f.dx + p.dz * f.dz > 0.8) l.push({ f, s: at, lat }); } return l.sort((a, b) => a.s - b.s); });
  // postes, máquinas e pedras no meio da pista
  const poles = world.runs.map(r => { const l = []; const solid = new Set(); for (let s = 0; s < r.length; s += 8) for (let u = -r.half; u <= r.half; u += 8) { const p = r.at(s, u); world.near(p.x, p.z, o => { solid.add(o); return false; }); } for (const o of solid) { let best = 1e9, at = 0, lat = 0; for (let s = 0; s < r.length; s += 3) { const p = r.at(s), d = Math.hypot(p.x - o.x, p.z - o.z); if (d < best) { best = d; at = s; lat = -(o.x - p.x) * p.dz + (o.z - p.z) * p.dx; } } if (best < r.half + 2) l.push({ o, s: at, lat, w: 2.1 + o.r }); } return l; });
  const person = () => ({ skill: 0.55 + rnd() * 0.5, brave: rnd(), wave: 20 + rnd() * 20, swing: 0.24 + rnd() * 0.40, side: (rnd() - 0.5) * 1.1, ph: rnd() * 6.3 });
  const start = (o, r, s, lat = 0) => { o.r = r; o.s = s; o.lane = lat; o.dodge = 0; o.next = null; o.skip = null; o.plan = null; o.wait = 0; o.done = false; };
  const input = { steer: 0, pitch: 0, tuck: 0, brake: 0, jump: false };

  // o: { r, s, ... person() }, b: corpo; others: gente por perto
  function think(o, b, dt, others = []) {
    const i = Object.assign(input, { steer: 0, pitch: 0, tuck: 0, brake: 0, jump: false }), r = o.r; if (b.down) { o.plan = null; return i; }
    let best = 1e9, ns = o.s; for (let d = -8; d < 16; d += 2) { const p = r.at(o.s + d), e = (p.x - b.p.x) ** 2 + (p.z - b.p.z) ** 2; if (e < best) { best = e; ns = o.s + d; } } o.s = clamp(ns, 0, r.length); best = Math.sqrt(best); if (o.s > r.length - 30) o.done = true; if (o.done) { i.brake = 1; return i; }

    if (!b.grounded && !b.rail) { // no ar: a manobra foi escolhida ao sair do chão, conforme o tempo de voo
      if (!o.plan) { const T = b.T, p = o.plan = { flips: 0, spins: 0, dir: rnd() < 0.5 ? -1 : 1, end: rnd() < 0.7 ? 1 : -1, slip: (rnd() - 0.5) * (1.15 - o.skill) * 1.0, grab: false }; if (T > 0.85 && o.air) { const c = rnd() * (0.5 + o.brave); if (c > 0.85 && T > 1.1) p.flips = T > 1.75 && o.skill > 0.8 ? 2 : 1; else if (c > 0.35) p.spins = clamp(Math.floor((T - 0.45) / 0.42 * (0.5 + 0.5 * rnd())), 0, 4); else p.grab = true; } }
      const p = o.plan; if (p.flips && Math.abs(b.sumFlip) < p.flips * 6.283 - 2.4 + p.slip) i.pitch = p.end; if (p.spins && Math.abs(b.sumSpin) < p.spins * Math.PI - 1.1 + p.slip * 0.5) i.steer = p.dir; if (p.grab) i.jump = true; return i;
    } o.plan = null;

    // próximo salto: uns passam por ele, outros desviam
    const list = stunts[r.index]; if (!o.next || o.next.s + 6 < o.s) { o.next = list.find(k => k.s > o.s + 3 && k !== o.skip); if (o.next && (rnd() > 0.25 + 0.75 * o.brave || o.next.f.kind !== 'jump' && o.skill < 0.8)) { o.skip = o.next; o.next = null; } }
    const gap = o.next ? o.next.s - o.s : 1e9, aim = o.next && gap < 42, lip = aim ? (b.p.x - o.next.f.x) * o.next.f.dx + (b.p.z - o.next.f.z) * o.next.f.dz : 0; o.air = !!aim && o.next.f.kind === 'jump';
    if (o.air && lip > -10 && lip < o.next.f.run - 0.7 && Math.abs(-(b.p.x - o.next.f.x) * o.next.f.dz + (b.p.z - o.next.f.z) * o.next.f.dx) < o.next.f.half) i.jump = o.brave > 0.3;

    // curvas de um lado a outro: quem vai rápido demais fecha mais a curva, quem vai devagar abre
    const pace = Math.min(Math.max(PACE[r.colour] * (0.55 + 0.6 * o.skill), o.chase || 0), o.cap || 99), fast = b.speed / pace; o.ph += b.speed * dt / o.wave * 6.283; let lane = o.side * r.half * 0.55, weave = aim ? 0 : o.swing * clamp(fast * 1.25 - 0.3, 0.15, 1.35) * clamp(b.speed / 6, 0, 1); if (aim) lane = o.next.lat;
    for (const k of others) { const X = k.p.x - b.p.x, Z = k.p.z - b.p.z, d = Math.hypot(X, Z); if (d > 15 || d < 0.01) continue; const front = (X * Math.sin(b.yaw) + Z * Math.cos(b.yaw)) / d; if (front < -0.2 && d > 5) continue; const at = -X * Math.cos(b.yaw) + Z * Math.sin(b.yaw); o.dodge += (at > 0 ? -1 : 1) * dt * 9 * (1 - d / 15); if (d < 5 && front > 0.5) i.brake = 0.5; } o.dodge = clamp(o.dodge, -6, 6) * (1 - Math.min(dt * 0.5, 1)); lane = clamp(lane + o.dodge, -r.half + 2.5, r.half - 2.5); const here = r.at(o.s), now = -(b.p.x - here.x) * here.dz + (b.p.z - here.z) * here.dx; let rush = 0.8; for (const k of poles[r.index]) { const d = k.s - o.s; if (d < -3 || d > 14 + b.speed * 2) continue; if (Math.abs(lane - k.lat) < k.w + 1 || Math.abs(now - k.lat) < k.w || (now - k.lat) * (lane - k.lat) < 0) { let side = Math.sign(now - k.lat) || 1; if (Math.abs(k.lat + side * k.w) > r.half + 1) side = -side; if ((lane - k.lat) * side < k.w + 1) lane = k.lat + side * (k.w + 1); weave *= 0.25; rush = 2.5; } } o.lane += (lane - o.lane) * Math.min(dt * rush, 1);
    const ahead = 9 + b.speed * 0.75, q = aim && gap < ahead ? { x: o.next.f.x + o.next.f.dx * (ahead - gap + 2), z: o.next.f.z + o.next.f.dz * (ahead - gap + 2) } : r.at(o.s + ahead, o.lane), edge = smoothEdge(best / r.half), want = Math.atan2(q.x - b.p.x, q.z - b.p.z) + Math.sin(o.ph) * weave * (1 - edge); i.steer = clamp(-wrap(want - b.yaw) * 2.1, -1, 1);
    // e, se mesmo assim algo sólido está na linha do movimento, desvia na hora
    if (b.speed > 2) for (const k of poles[r.index]) { const X = k.o.x - b.p.x, Z = k.o.z - b.p.z, vx = b.v.x / b.speed, vz = b.v.z / b.speed, d = X * vx + Z * vz; if (d < 0 || d > 6 + b.speed * 1.5) continue; const left = X * vz - Z * vx, room = k.w - 0.8 + d * 0.03; if (Math.abs(left) < room) { i.steer = (left > 0 ? 1 : -1) * Math.max(0.55, 1 - d / (8 + b.speed * 1.5)); if (d < b.speed * 0.8) i.brake = 0.6; i.tuck = 0; } }
    const a = r.at(o.s + 4), c = r.at(o.s + 14 + b.speed * 1.5), bend = Math.min(Math.abs(wrap(Math.atan2(c.dx, c.dz) - Math.atan2(a.dx, a.dz))), 1.2), limit = (aim ? 11.5 + o.next.f.h * 2 : pace * 1.25) * (1 - 0.42 * bend); if (b.speed > limit) i.brake = Math.max(i.brake, clamp((b.speed - limit) / 4, 0.25, 0.85)); else if (b.speed < pace * 0.72 && bend < 0.5) i.tuck = 1;
    return i;
  }
  const smoothEdge = x => clamp((x - 0.75) / 0.25, 0, 1);
  return { think, start, person, stunts };
};

const makeCrowd = (world, bodies, terrain, powder, count) => {
  const pilot = makePilot(world), rnd = Math.random, WEAR = [['#e4572e', '#22283a', '#f4f4f8'], ['#f2b21d', '#2b2f3d', '#d8362f'], ['#2a9d8f', '#1c2b33', '#f2b21d'], ['#8e5bd0', '#2a2440', '#e8e8ee'], ['#e35d8f', '#33283c', '#29b3c4'], ['#3b6fe0', '#e6e8ee', '#22283a'], ['#e9ecf2', '#9a2f3a', '#e4572e'], ['#39414f', '#c9a227', '#f2b21d'], ['#7fbf4d', '#26323a', '#22283a'], ['#b8322f', '#1d2028', '#e8e8ee'], ['#27c0c9', '#3a3f4c', '#e35d8f']];
  const all = Array.from({ length: count }, (_, i) => { const w = WEAR[i % WEAR.length], body = bodies.make(); body.paint({ jacket: w[0], pants: w[1], ski: w[2] }); return { ...pilot.person(), i, b: Ski.body(0, 0, 0, 0), body, pens: [terrain.pen(), terrain.pen()], skip: 0, owed: 0, live: false, p: null, r: world.runs[0], s: 0 }; }), eye = new THREE.Vector3(), sph = new THREE.Sphere(eye, 3);
  let mine = null, mineS = 0, look = 0; // a pista em que o jogador está, e onde
  function locate(me) { const k = world.onRun(me.p.x, me.p.z).run; if (k >= 0) mine = world.runs[k]; if (!mine) return; let best = 1e9; for (let s = 0; s < mine.length; s += 8) { const p = mine.at(s), d = (p.x - me.p.x) ** 2 + (p.z - me.p.z) ** 2; if (d < best) { best = d; mineS = s; } } if (best > 90 * 90) mine = null; }
  // Nasce fora da vista. Mais da metade vem para a pista do jogador: uns à frente, para alcançar; outros atrás, mais rápidos, que passam por ele.
  function spawn(o, me, first) {
    const with_ = mine && o.i % 5 < 3, back = with_ && !first && o.i % 5 === 0; o.chase = o.cap = 0;
    if (with_) for (let k = 0; k < 10; k++) { const s = first ? mineS + 30 + rnd() * 260 : back ? mineS - 28 - rnd() * 45 : mineS + 150 + rnd() * 170; if (s < 12 || s > mine.length - 60) continue; const a = mine.at(s, (rnd() - 0.5) * mine.half * 1.3), d = Math.hypot(a.x - me.p.x, a.z - me.p.z); if (d < 24) continue; if (!first && d < 210) { sph.radius = 3; sph.center.set(a.x, world.height(a.x, a.z) + 1, a.z); if (o.cam.intersectsSphere(sph)) continue; } put(o, mine, s, a); if (!back && !first) o.cap = Math.max(me.speed * 0.7, 7); if (back) { o.chase = Math.min(Math.max(me.speed * 1.15, 11), 21); o.b.v.multiplyScalar(Math.max(me.speed, 7) / 7); } return; }
    for (let k = 0; k < 24; k++) { const r = world.runs[Math.floor(rnd() * world.runs.length)], s = 20 + rnd() * (r.length - 220), a = r.at(s, (rnd() - 0.5) * r.half), d = Math.hypot(a.x - me.p.x, a.z - me.p.z); if (d < (first ? 28 : 75) || d > 380) continue; if (!first && d < 260 && o.cam) { sph.radius = 3; sph.center.set(a.x, world.height(a.x, a.z) + 1, a.z); if (o.cam.intersectsSphere(sph)) continue; } return put(o, r, s, a); }
    o.live = false; o.body.hide(); o.retry = 1 + rnd() * 2;
  }
  function put(o, r, s, a) { const b = o.b = Ski.body(a.x, world.height(a.x, a.z), a.z, Math.atan2(a.dx, a.dz)); world.normal(a.x, a.z, b.n); Ski.stance(b, b.q); b.v.set(a.dx, 0, a.dz).multiplyScalar(7); b.speed = 7; pilot.start(o, r, s); o.live = true; o.fell = 0; o.quiet = 0; o.pens.forEach(p => p.lift()); o.body.reset(b); }
  const step = 1 / 60, near = [];
  function update(dt, me, frustum, onHit) {
    if ((look -= dt) <= 0) { look = 0.5; locate(me); }
    for (const o of all) {
      o.cam = frustum; if (!o.live) { if ((o.retry = (o.retry ?? 0) - dt) <= 0) spawn(o, me, !o.r2); o.r2 = true; if (!o.live) continue; }
      const b = o.b; let d = Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z); if (d > 460 || (o.quiet > 5 && d > 40) || d > 130 && o.i % 5 < 3 && mine && (o.r !== mine || o.s < mineS) && !frustum.intersectsSphere((sph.radius = 3, sph.center.copy(b.p), sph))) { spawn(o, me); if (!o.live) continue; d = Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z); }
      near.length = 0; if (d < 15) near.push(me); for (const k of all) if (k !== o && k.live && Math.abs(k.b.p.x - b.p.x) < 15 && Math.abs(k.b.p.z - b.p.z) < 15) near.push(k.b);
      o.skip += dt; let n = 0; while (o.skip >= step && n++ < 6) { o.skip -= step; const i = pilot.think(o, b, step, near); Ski.step(b, i, step, world); for (const e of b.events) { if (e.type === 'rest') { Ski.stand(b, world); o.hold = 0.9; } else if (e.type === 'crash' && d < 130) powder.burst(b.p, b.v, 26, 3.5); else if (e.type === 'land' && e.hard > 3 && d < 110) powder.burst(b.p, b.v, 14, 2); else if (e.type === 'edge') o.live = false; } if (o.hold > 0) { o.hold -= step; b.v.set(0, 0, 0); } } if (o.skip > step * 6) o.skip = 0; o.quiet = b.speed < 1 && !b.down ? o.quiet + dt : 0;
      // quem bate por trás cai sozinho; quem é batido só balança
      if (!me.down && !b.down && me.speed > 0.5 && d < 0.85 && Math.abs(b.p.y - me.p.y) < 1.4) { const hit = Math.hypot(b.v.x - me.v.x, b.v.z - me.v.z); if (hit > 4) { const mineFault = (b.p.x - me.p.x) * me.v.x + (b.p.z - me.p.z) * me.v.z > 0 && me.speed > b.speed; Ski.crash(b, 'esquiador', 0.7); onHit(mineFault ? hit : 0); } }

      sph.center.copy(b.p); sph.center.y += 1; sph.radius = 14; const seen = d < 300 && frustum.intersectsSphere(sph); o.owed += dt; if (!seen) { o.body.hide(); } else { const detail = d < 42 ? 2 : d < 130 ? 1 : 0; if (detail === 2 || o.owed > (detail ? 1 / 40 : 1 / 20) || !o.body.mesh.visible) { o.body.update(b, o.owed, { detail }); o.owed = 0; } }
      if (d < 260) { powderNear(b, d, dt); if (seen && d < 130) { o.pens.forEach((p, i) => p.ski(b, o.body.feet[i])); } else o.pens.forEach((p, i) => p.plain(b, i)); } else o.pens.forEach(p => p.lift());
    }
  }
  const powderNear = (b, d, dt) => { if (d < 95) powder.trail(b, dt * (d < 45 ? 0.7 : 0.35), d < 32); };
  const place = (me, f) => locate(me) || all.forEach(o => { o.r2 = false; o.cam = f; spawn(o, me, true); });
  return { all, update, place, put, pilot };
};
if (typeof module !== 'undefined') module.exports = { makePilot };
