// Física do caminhão: suspensão, pneus, controle no ar e contato com terreno e paredes.
// O "lugar" (venue) responde height(x, z), normal(x, z) e wall(x, z) -> { d, x, z } (distância até a parede e para onde ela empurra).
const Physics = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = THREE.MathUtils.clamp;
  const SIZE = V(7, 3.4, 15), R = 3.2, HALF = 1.6, TRAVEL = 2.6, SAG = 1.2;
  const HUBS = [V(-5, -1, -5.2), V(5, -1, -5.2), V(-5, -1, 5.2), V(5, -1, 5.2)];
  const MASS = SIZE.x * SIZE.y * SIZE.z;
  const INERTIA = V(SIZE.y ** 2 + SIZE.z ** 2, SIZE.x ** 2 + SIZE.z ** 2, SIZE.x ** 2 + SIZE.y ** 2).multiplyScalar(MASS / 12);
  // Pontos da banda do pneu que tocam o chão: ao longo do rolamento e nas duas bordas.
  const TREAD = []; for (const z of [0, -0.45, 0.45, -0.8, 0.8]) for (const x of [-1.2, 1.2]) TREAD.push([x, z * R, Math.sqrt(R * R - (z * R) ** 2)]);
  // Lataria: para-choques, caçamba e teto.
  const HULL = [[3.3, -1.5, 7.8], [3.3, 1.9, 7.6], [2.7, 5.2, 2.4]].flatMap(([x, y, z]) => [V(-x, y, -z), V(x, y, -z), V(-x, y, z), V(x, y, z)]);

  // Com o caminhão tombado, quem toca o chão são as rodas de lado.
  const SIDES = HUBS.flatMap(h => [[0, 3.1], [0, -3.1], [2.2, 2.2], [2.2, -2.2], [-2.2, 2.2], [-2.2, -2.2]].map(([y, z]) => V(h.x * 1.3, h.y - 1.4 + y, h.z + z)));
  const body = (p, yaw) => ({ p: p.clone(), q: new THREE.Quaternion().setFromAxisAngle(UP, yaw), v: V(), w: V(), lengths: [1.4, 1.4, 1.4, 1.4], grounded: 4, impact: 0, scrape: 0, hit: 0, speed: 0, angle: 0 });
  const steerAngle = (steer, speed) => steer * (0.44 - 0.3 * clamp(Math.abs(speed) / 110, 0, 1));

  function impulse(b, arm, n, j, inv) {
    b.v.addScaledVector(n, j / MASS);
    b.w.add(arm.clone().cross(n).multiplyScalar(j).applyQuaternion(inv).divide(INERTIA).applyQuaternion(b.q));
  }
  // Impulso que cancela a aproximação num ponto, com atrito de raspão. Devolve a força da batida.
  function collide(b, arm, n, inv, bounce, friction) {
    const pv = b.w.clone().cross(arm).add(b.v), vn = pv.dot(n);
    if (vn >= 0) return 0;
    const a = arm.clone().cross(n).applyQuaternion(inv), k = 1 / MASS + a.x ** 2 / INERTIA.x + a.y ** 2 / INERTIA.y + a.z ** 2 / INERTIA.z;
    impulse(b, arm, n, -vn * (1 + bounce) / k, inv);
    b.v.addScaledVector(pv.addScaledVector(n, -vn), -friction);
    return -vn;
  }

  // Comprimento da suspensão com o pneu encostado no chão, e onde ele encosta.
  function probe(b, hub, venue, up, fwd, right) {
    const mount = hub.clone().applyQuaternion(b.q).add(b.p), out = { length: TRAVEL, x: 0, z: 0, hit: false };
    if (up.y <= 0.2) return out;
    for (const [x, z, sag] of TREAD) {
      const ox = mount.x + right.x * x - fwd.x * z, oy = mount.y + right.y * x - fwd.y * z, oz = mount.z + right.z * x - fwd.z * z;
      let t = sag + 1.4; // distância do eixo até o chão, por aproximação
      for (let n = 0; n < 4; n++) t += (oy - up.y * t - venue.height(ox - up.x * t, oz - up.z * t)) / Math.max(up.y, 0.5) * 0.9;
      if (t - sag < out.length) Object.assign(out, { length: t - sag, x: ox - up.x * t, z: oz - up.z * t, hit: true });
    }
    return out;
  }

  function step(b, input, stats, gravity, dt, venue) {
    const world = v => v.clone().applyQuaternion(b.q); let inv = b.q.clone().conjugate(), local = v => v.clone().applyQuaternion(inv);
    const up = world(UP), fwd = world(V(0, 0, -1)), right = world(V(1, 0, 0)), share = MASS / 4, speed = b.v.dot(fwd);
    const angle = steerAngle(input.steer, speed) * (stats.turn || 1), force = V(), torque = V(), normals = V();
    const drag = venue.drag ? venue.drag(b.p.x, b.p.z) : 0;
    const top = stats.speed * (input.turbo ? 1.35 : 1) * (1 - drag * 0.45), power = stats.accel * (input.turbo ? 1.8 : 1) * (1 - drag * 0.3);
    const k = share * gravity / SAG, c = 1.25 * Math.sqrt(k * share);
    let grounded = 0;

    HUBS.forEach((hub, i) => {
      const { length: free, x: hx, z: hz, hit } = probe(b, hub, venue, up, fwd, right), length = Math.max(free, 0), n = hit ? venue.normal(hx, hz) : UP;
      if (!hit) return;
      grounded++; normals.add(n);
      const arm = V(hx, venue.height(hx, hz), hz).sub(b.p), pv = b.w.clone().cross(arm).add(b.v);
      const load = clamp(k * (TRAVEL - length) - c * pv.dot(n), 0, share * gravity * (length === 0 ? 9 : 5));
      const spring = n.clone().multiplyScalar(load);
      force.add(spring); torque.add(arm.clone().cross(spring));
      const a = i < 2 ? -angle : angle * 0.6;
      const head = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, -Math.sin(a));
      head.addScaledVector(n, -head.dot(n)).normalize();
      const side = head.clone().cross(n), along = pv.dot(head), across = pv.dot(side);
      let accel;
      if (input.locked) accel = clamp(-along / dt * 0.25, -120, 120);
      else if (Math.abs(input.throttle) < 0.05) accel = -along * (Math.abs(speed) < 4 ? 14 : 0.7); // quase parado, freio de mão
      else if (input.throttle * along < -4) accel = input.throttle * 95;
      else accel = input.throttle * power * clamp((1 - Math.abs(along) / (input.throttle > 0 ? top : 45)) * 2.5, -0.5, 1);
      const limit = share * gravity * stats.grip;
      const tire = head.multiplyScalar(accel * share).addScaledVector(side, clamp(-across * share * 0.22 / dt, -limit, limit));
      arm.addScaledVector(up, arm.dot(up) * -0.8);
      force.add(tire); torque.add(arm.cross(tire));
    });

    const spin = local(b.w), assist = V();
    if (grounded >= 2) {
      const lean = local(up.clone().cross(normals.normalize()));
      assist.set(lean.x * 14 - spin.x * 2, -spin.y * 0.6, lean.z * 22 - spin.z * 3);
    } else {
      const lean = up.y > -0.2 ? local(up.clone().cross(UP)) : V();
      let pitch = -spin.x * 0.8, yaw = -spin.y * 1.2;
      if (input.throttle < -0.3 && !input.locked) pitch = (7.6 - spin.x) * 6; else pitch += lean.x * 7 - spin.x * 1.2;
      if (!input.locked) yaw -= input.steer * 7;
      assist.set(pitch, yaw, lean.z * 9 - spin.z * 2);
    }
    const falling = b.v.y;
    b.v.addScaledVector(force, dt / MASS); b.v.y -= gravity * dt;
    b.w.addScaledVector(world(local(torque).divide(INERTIA).add(assist)), dt);

    b.p.addScaledVector(b.v, dt);
    const w = b.w.length();
    if (w > 9) b.w.multiplyScalar(9 / w);
    if (w > 1e-6) b.q.premultiply(new THREE.Quaternion().setFromAxisAngle(b.w.clone().normalize(), Math.min(w, 9) * dt)).normalize();
    inv = b.q.clone().conjugate(); fwd.copy(world(V(0, 0, -1))); right.copy(world(V(1, 0, 0)));

    // Lataria contra o chão
    b.scrape = 0; b.hit = 0;
    for (const h of up.y < 0.55 ? [...HULL, ...SIDES] : HULL) {
      const arm = world(h), x = b.p.x + arm.x, z = b.p.z + arm.z, depth = venue.height(x, z) - b.p.y - arm.y;
      if (depth <= 0) continue;
      const n = venue.normal(x, z);
      b.scrape = Math.max(b.scrape, collide(b, arm, n, inv, 0, 0.03), 0.01);
      b.p.addScaledVector(n, Math.min(depth * n.y, 1) * 0.35);
    }
    // Rodas e para-choques contra a parede: encostam e escorregam, nunca atravessam.
    const touch = (arm, reach) => {
      const w = venue.wall(b.p.x + arm.x, b.p.z + arm.z);
      if (w.d > 6) return;
      const n = V(w.x, 0, w.z), deep = (typeof reach === 'function' ? reach(n) : reach) - w.d;
      if (deep <= 0) return;
      arm.y *= 0.15; // batida não derruba o caminhão
      b.hit = Math.max(b.hit, collide(b, arm, n, inv, 0.15, 0.02));
      b.p.addScaledVector(n, deep);
    };
    if (venue.wall(b.p.x, b.p.z).d < 18) {
      HUBS.forEach((hub, i) => touch(world(V(hub.x, hub.y - b.lengths[i], hub.z)), n => R * Math.abs(n.dot(fwd)) + HALF * Math.abs(n.dot(right)) + 0.1));
      for (const h of HULL) touch(world(h), 0.1);
    }

    // A roda não afunda: o que passar do batente levanta o caminhão.
    up.copy(world(UP)); fwd.copy(world(V(0, 0, -1))); right.copy(world(V(1, 0, 0)));
    HUBS.forEach((hub, i) => {
      const c = probe(b, hub, venue, up, fwd, right); b.lengths[i] = Math.max(c.length, 0);
      if (c.length < 0) b.p.addScaledVector(venue.normal(c.x, c.z), Math.min(-c.length, 2) * 0.45);
    });
    b.impact = b.grounded === 0 && grounded > 0 ? Math.max(-falling, 0) : 0;
    b.grounded = grounded; b.speed = speed; b.angle = angle;
  }

  // Dois caminhões se empurram: cada um vale duas esferas, frente e traseira.
  function bump(a, b) {
    if (a.p.distanceTo(b.p) > 26) return 0;
    let hard = 0;
    for (const za of [-4.5, 4.5]) for (const zb of [-4.5, 4.5]) {
      const pa = V(0, 0, za).applyQuaternion(a.q).add(a.p), n = V(0, 0, zb).applyQuaternion(b.q).add(b.p).sub(pa), gap = n.length();
      if (gap > 12 || gap < 0.01) continue;
      n.divideScalar(gap); n.y *= 0.3;
      const closing = a.v.clone().sub(b.v).dot(n);
      a.p.addScaledVector(n, (gap - 12) * 0.15); b.p.addScaledVector(n, (12 - gap) * 0.15);
      if (closing > 0) { a.v.addScaledVector(n, -closing * 0.6); b.v.addScaledVector(n, closing * 0.6); hard = Math.max(hard, closing); }
    }
    return hard;
  }

  // Piloto automático: mira à frente e freia conforme a curva.
  function bot(b, track, skill, side) {
    const here = track.project(b.p.x, b.p.z).t, aim = track.pose(here + 24 + Math.max(b.speed, 0) * 0.32, side, 0).p;
    const o = aim.sub(b.p).applyQuaternion(b.q.clone().conjugate()), angle = Math.atan2(o.x, -o.z);
    let target = 150, bend = 0;
    for (let gap = 0; gap <= 150; gap += 25) {
      const n = track.at(here + gap), l = track.at(here + gap + 45), turn = Math.acos(clamp(n.dx * l.dx + n.dz * l.dz, -1, 1)) / 45;
      bend = Math.max(bend, turn); target = Math.min(target, Math.sqrt(120 / Math.max(turn, 0.001) + 90 * gap));
    }
    target *= skill;
    return { throttle: b.speed > target + 8 ? -0.6 : b.speed > target ? 0 : 1, steer: clamp(angle * 2.4, -1, 1), turbo: skill >= 0.95 && bend < 0.004 && b.speed > 50, locked: false };
  }

  return { HUBS, R, TRAVEL, body, step, bump, bot };
})();
if (typeof module !== 'undefined') module.exports = Physics;
