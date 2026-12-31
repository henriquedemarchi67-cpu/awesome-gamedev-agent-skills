// Física do caminhão: a mesma conta de src/shared/TruckPhysics.luau, mais um corpo rígido simples.
// Quem mudar um lado deve mudar o outro.
const Physics = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const SIZE = V(7, 3.4, 15), R = 3.2, TRAVEL = 2.6, SAG = 1.2, LIFT = 2.5, RAY = LIFT + TRAVEL + R;
  const HUBS = [V(-5, -1, -5.2), V(5, -1, -5.2), V(-5, -1, 5.2), V(5, -1, 5.2)];
  const OFFSETS = [0, -0.65 * R, 0.65 * R];
  const MASS = SIZE.x * SIZE.y * SIZE.z;
  const INERTIA = V(SIZE.y ** 2 + SIZE.z ** 2, SIZE.x ** 2 + SIZE.z ** 2, SIZE.x ** 2 + SIZE.y ** 2).multiplyScalar(MASS / 12);
  const UP = V(0, 1, 0), clamp = THREE.MathUtils.clamp;

  // Sólido convexo: centro, matriz de rotação (linhas), meias medidas e se é rampa.
  function solid(record) {
    const m = record.m, half = record.s.map(x => x / 2);
    return { x: m[0], y: m[1], z: m[2], r: m.slice(3), h: half, wedge: record.k === 'Wedge', reach: Math.hypot(...half) };
  }

  // Primeira superfície no caminho do raio. Raio que nasce dentro da peça a ignora, como no Roblox.
  function raycast(o, d, solids) {
    let best = 1, found = null, bn = null;
    for (const s of solids) {
      const r = s.r, px = o.x - s.x, py = o.y - s.y, pz = o.z - s.z;
      const lo = [r[0] * px + r[3] * py + r[6] * pz, r[1] * px + r[4] * py + r[7] * pz, r[2] * px + r[5] * py + r[8] * pz];
      const ld = [r[0] * d.x + r[3] * d.y + r[6] * d.z, r[1] * d.x + r[4] * d.y + r[7] * d.z, r[2] * d.x + r[5] * d.y + r[8] * d.z];
      let enter = -Infinity, exit = Infinity, n = null;
      const plane = (nx, ny, nz, w) => {
        const dist = w - (nx * lo[0] + ny * lo[1] + nz * lo[2]), rate = nx * ld[0] + ny * ld[1] + nz * ld[2];
        if (Math.abs(rate) < 1e-9) { if (dist < 0) exit = -Infinity; }
        else if (rate < 0) { if (dist / rate > enter) { enter = dist / rate; n = [nx, ny, nz]; } }
        else exit = Math.min(exit, dist / rate);
      };
      plane(1, 0, 0, s.h[0]); plane(-1, 0, 0, s.h[0]); plane(0, 1, 0, s.h[1]);
      plane(0, -1, 0, s.h[1]); plane(0, 0, 1, s.h[2]); plane(0, 0, -1, s.h[2]);
      if (s.wedge) { const l = Math.hypot(s.h[2], s.h[1]); plane(0, s.h[2] / l, -s.h[1] / l, 0); }
      if (enter >= 0 && enter <= exit && enter < best) { best = enter; found = s; bn = n; }
    }
    if (!found) return null;
    const r = found.r;
    return {
      p: V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best),
      n: V(r[0] * bn[0] + r[1] * bn[1] + r[2] * bn[2], r[3] * bn[0] + r[4] * bn[1] + r[5] * bn[2], r[6] * bn[0] + r[7] * bn[1] + r[8] * bn[2]),
    };
  }

  const body = (p, yaw) => ({
    p: p.clone(), q: new THREE.Quaternion().setFromAxisAngle(UP, yaw), v: V(), w: V(),
    lengths: [1.4, 1.4, 1.4, 1.4], grounded: 4, impact: 0,
  });
  const steerAngle = (steer, speed) => steer * (0.42 - 0.3 * clamp(Math.abs(speed) / 110, 0, 1));

  function step(b, input, stats, gravity, dt, allSolids) {
    const solids = allSolids.filter(s => Math.hypot(s.x - b.p.x, s.y - b.p.y, s.z - b.p.z) < s.reach + 22);
    const world = v => v.clone().applyQuaternion(b.q), inv = b.q.clone().conjugate(), local = v => v.clone().applyQuaternion(inv);
    const up = world(UP), down = up.clone().multiplyScalar(-RAY), fwd = world(V(0, 0, -1)), right = world(V(1, 0, 0));
    const share = MASS / 4, speed = b.v.dot(fwd), angle = steerAngle(input.steer, speed) * (stats.turn || 1);
    const force = V(), torque = V(), normals = V();
    const top = stats.speed * (input.turbo ? 1.35 : 1), power = stats.accel * (input.turbo ? 1.8 : 1);
    const k = share * gravity / SAG, c = 1.25 * Math.sqrt(k * share);
    let grounded = 0;

    HUBS.forEach((hub, i) => {
      let length = TRAVEL, hit = null;
      for (const z of OFFSETS) {
        const o = world(V(hub.x, hub.y + LIFT, hub.z + z)).add(b.p), h = raycast(o, down, solids);
        if (h) { const l = h.p.distanceTo(o) - Math.sqrt(R * R - z * z) - LIFT; if (l < length) { length = l; hit = h; } }
      }
      b.lengths[i] = length = Math.max(length, -1);
      if (!hit || hit.n.y < 0.2) return;
      grounded++; normals.add(hit.n);
      const arm = hit.p.clone().sub(b.p), pv = b.w.clone().cross(arm).add(b.v);
      const load = clamp(k * (TRAVEL - length) - c * pv.dot(hit.n), 0, share * gravity * 5);
      const spring = hit.n.clone().multiplyScalar(load);
      force.add(spring); torque.add(arm.clone().cross(spring));

      const a = i < 2 ? -angle : angle * 0.6;
      const head = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, -Math.sin(a));
      head.addScaledVector(hit.n, -head.dot(hit.n)).normalize();
      const side = head.clone().cross(hit.n), along = pv.dot(head), across = pv.dot(side);
      let accel;
      if (input.locked) accel = clamp(-along / dt * 0.25, -120, 120);
      else if (Math.abs(input.throttle) < 0.05) accel = -along * 0.7;
      else if (input.throttle * along < -4) accel = input.throttle * 95;
      else accel = input.throttle * power * clamp((1 - Math.abs(along) / (input.throttle > 0 ? top : 45)) * 2.5, -0.5, 1);
      const limit = share * gravity * stats.grip;
      const tire = head.multiplyScalar(accel * share).addScaledVector(side, clamp(-across * share * 0.22 / dt, -limit, limit));
      const tireArm = arm.addScaledVector(up, arm.dot(up) * -0.8);
      force.add(tire); torque.add(tireArm.cross(tire));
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
    // Integra o movimento
    const falling = b.v.y;
    b.v.addScaledVector(force, dt / MASS); b.v.y -= gravity * dt;
    const t = local(torque).divide(INERTIA).add(assist);
    b.w.addScaledVector(world(t), dt);

    // Lataria: os oito cantos batem no cenário
    b.scrape = 0;
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const corner = world(V(x * SIZE.x / 2, y * SIZE.y / 2, z * SIZE.z / 2)), h = raycast(b.p, corner, solids);
      if (!h) continue;
      const cv = b.w.clone().cross(corner).add(b.v), vn = cv.dot(h.n);
      if (vn < 0) {
        const la = local(corner.clone().cross(h.n));
        const j = -vn / (1 / MASS + la.x ** 2 / INERTIA.x + la.y ** 2 / INERTIA.y + la.z ** 2 / INERTIA.z);
        b.v.addScaledVector(h.n, j / MASS);
        b.w.add(world(la.multiplyScalar(j).divide(INERTIA)));
        b.scrape = Math.max(b.scrape, -vn);
      }
      b.v.addScaledVector(cv.addScaledVector(h.n, -vn), -0.02);
      b.p.addScaledVector(h.n, Math.max(-(b.p.clone().add(corner).sub(h.p).dot(h.n)), 0) * 0.3);
    }
    b.p.addScaledVector(b.v, dt);
    const w = b.w.length();
    if (w > 1e-6) b.q.premultiply(new THREE.Quaternion().setFromAxisAngle(b.w.clone().divideScalar(w), w * dt)).normalize();
    b.impact = b.grounded === 0 && grounded > 0 ? Math.max(-falling, 0) : 0;
    b.grounded = grounded; b.speed = speed; b.angle = angle;
  }

  // Dois caminhões se empurram: cada um vale duas esferas, frente e traseira.
  function bump(a, b) {
    if (a.p.distanceTo(b.p) > 24) return 0;
    let hard = 0;
    for (const za of [-4, 4]) for (const zb of [-4, 4]) {
      const pa = V(0, 0, za).applyQuaternion(a.q).add(a.p), pb = V(0, 0, zb).applyQuaternion(b.q).add(b.p);
      const n = pb.sub(pa), gap = n.length();
      if (gap > 10 || gap < 0.01) continue;
      n.divideScalar(gap); n.y *= 0.3;
      const closing = a.v.clone().sub(b.v).dot(n);
      a.p.addScaledVector(n, (gap - 10) * 0.15); b.p.addScaledVector(n, (10 - gap) * 0.15);
      if (closing > 0) { a.v.addScaledVector(n, -closing * 0.6); b.v.addScaledVector(n, closing * 0.6); hard = Math.max(hard, closing); }
    }
    return hard;
  }

  // Pista: posição e direção a uma distância da largada, e o caminho inverso.
  function course(cfg) {
    const pts = cfg.samples, n = pts.length, dist = [0];
    for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cfg.length;
    const at = d => {
      d = ((d % L) + L) % L;
      let i = 0, hi = n - 1;
      while (i < hi) { const m = Math.ceil((i + hi) / 2); if (dist[m] <= d) i = m; else hi = m - 1; }
      const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = (d - dist[i]) / l;
      const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
      return { x: a[0] + dx * t * l, z: a[1] + dz * t * l, dx, dz };
    };
    const project = p => {
      let best = Infinity, out = 0;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n], sx = b[0] - a[0], sz = b[1] - a[1], ll = sx * sx + sz * sz;
        const t = clamp(((p.x - a[0]) * sx + (p.z - a[1]) * sz) / ll, 0, 1), g = Math.hypot(p.x - a[0] - sx * t, p.z - a[1] - sz * t);
        if (g < best) { best = g; out = dist[i] + Math.sqrt(ll) * t; }
      }
      return out;
    };
    // side > 0 é a direita de quem corre
    const pose = (d, side, y) => { const a = at(d); return { p: V(a.x - a.dz * side, y, a.z + a.dx * side), yaw: Math.atan2(-a.dx, -a.dz) }; };
    return { at, project, pose, length: L, gates: cfg.gates };
  }

  function bot(b, track, skill, side) {
    const here = track.project(b.p), aim = track.pose(here + 26 + Math.max(b.speed || 0, 0) * 0.3, side, 0).p;
    const o = aim.sub(b.p).applyQuaternion(b.q.clone().conjugate()), angle = Math.atan2(o.x, -o.z);
    let target = 150, bend = 0;
    for (let gap = 0; gap <= 150; gap += 25) {
      const n = track.at(here + gap), l = track.at(here + gap + 45), turn = Math.acos(clamp(n.dx * l.dx + n.dz * l.dz, -1, 1)) / 45;
      bend = Math.max(bend, turn); target = Math.min(target, Math.sqrt(95 / Math.max(turn, 0.001) + 90 * gap));
    }
    target *= skill;
    const speed = b.speed || 0;
    return { throttle: speed > target + 8 ? -0.6 : speed > target ? 0 : 1, steer: clamp(angle * 2.4, -1, 1), turbo: skill >= 0.95 && bend < 0.004 && speed > 50, locked: false };
  }

  return { HUBS, R, TRAVEL, body, step, bump, solid, raycast, course, bot };
})();
if (typeof module !== 'undefined') module.exports = Physics;
