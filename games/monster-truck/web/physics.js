// Física do caminhão: suspensão, pneus, controle no ar e contato com terreno e paredes.
// O "lugar" (venue) responde height(x, z), normal(x, z) e wall(x, z, y) -> { d, x, z } (distância até a parede e para onde ela empurra).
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
      if (Math.abs(oy - up.y * t - venue.height(ox - up.x * t, oz - up.z * t)) > 1.5) continue; // a conta não fechou (beira de degrau): não há chão aqui
      if (t - sag < -4) continue; // chão muito acima da roda é parede, não piso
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
    const k = share * gravity / SAG, ride = stats.ride || 1, c = 1.25 * ride * Math.sqrt(k * share); // ride: suspensão melhor amortece mais e balança menos
    let grounded = 0, slick = 0;
// Drift só com o freio de mão apertado. O peso balança com atraso para o lado de fora da curva (sway); quem joga para um
    // lado e vira para o outro pega o balanço voltando (flick), e a traseira solta mais rápido e com mais ângulo. Soltou, agarra.
    const held = input.hand && !input.locked; b.sway = (b.sway || 0) + (input.steer - (b.sway || 0)) * Math.min(dt * 3.2, 1); const flick = clamp(-b.sway * input.steer * 2.2, 0, 1); b.flick = held ? Math.max((b.flick || 0) - dt * 0.5, flick) : 0; b.held = held ? (b.held || 0) + dt : 0;
    b.loose = held ? Math.min((b.loose || 0) + dt * (4.5 + 7 * b.flick), 1) : Math.max((b.loose || 0) - dt * 4.5, 0); const loose = b.loose; b.skid = held ? Math.min((b.skid || 0) + dt * 7, 1) : Math.max((b.skid || 0) - dt * (Math.abs(b.slide || 0) > 0.3 && input.throttle > 0.3 ? 0.8 : 1.9), 0); // no gelo (skid) desliza sozinho, com ou sem freio de mão
    b.settle = held ? Math.min((b.settle || 0) + dt * 4, 1) : Math.max((b.settle || 0) - dt * 0.7, 0); // depois de soltar, o nariz ainda volta para onde o caminhão anda

    HUBS.forEach((hub, i) => {
      const { length: free, x: hx, z: hz, hit } = probe(b, hub, venue, up, fwd, right), length = Math.max(free, 0), n = hit ? venue.normal(hx, hz) : UP;
      if (!hit) return;
      const slip = venue.slip ? venue.slip(hx, hz) : 0; slick += slip; const icy = clamp((slip - 0.45) / 0.4, 0, 1), mix = (a, b) => a + (b - a) * icy; grounded++; normals.add(n);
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
      if (slip) accel *= 1 - mix(0.3, 0.4) * slip;
      if (held && i > 1) accel = icy > 0.5 || b.held < 0.28 || input.throttle <= 0.05 ? clamp(-along / dt * 0.25, -34, 34) : accel * 0.9; // trava a traseira por um instante; depois o acelerador segura o ângulo
      const limit = share * gravity * stats.grip * mix((1 - slip * (0.28 - 0.18 * loose)) * (1 - (i > 1 ? 0.7 : 0.45) * loose), (1 - slip * (i < 2 ? 0.66 : 0.75)) * (1 - (i > 1 ? 0.8 : 0.66) * b.skid)); // no gelo a traseira solta antes
      const tire = head.multiplyScalar(accel * share).addScaledVector(side, clamp(-across * share * 0.22 / dt, -limit, limit));
      arm.addScaledVector(up, arm.dot(up) * -0.8);
      force.add(tire); torque.add(arm.cross(tire));
    });

    const spin = local(b.w), assist = V();
    if (grounded >= 2) {
      const lean = local(up.clone().cross(normals.normalize()));
      // De lado, o volante para dentro abre o ângulo e o contra-esterço fecha; no meio ele se segura sozinho, e passando do ponto o nariz volta
      const k = Math.max(loose, b.settle) * 0.9, go = Math.hypot(b.v.x, b.v.z), side = go > 12 ? Math.atan2(b.v.dot(right), Math.max(speed, 1)) : 0;
      const way = Math.atan2(b.v.x, -b.v.z); let veer = way - (b.way ?? way); veer = Math.atan2(Math.sin(veer), Math.cos(veer)) / dt; b.way = way; b.veer = (b.veer || 0) + (clamp(-veer, -2, 2) - (b.veer || 0)) * 0.2; // quanto o caminho já está virando: o nariz acompanha, e o ângulo se segura
      const max = 0.5 + 0.3 * b.flick, wide = Math.max(Math.abs(side) - max, 0) * Math.sign(side), yaw = k && !input.locked ? (b.veer * 0.85 - input.steer * (held ? 1.3 + 1.5 * b.flick : 0.25) * clamp(speed / 40, -1, 1) - side * (held ? 0.45 : 3) - wide * 7 - spin.y) * 8 : 0;
      // No gelo o volante aponta o nariz e o caminhão vai de lado; passando do ponto, o nariz volta para onde ele anda
      const icy = b.icy = clamp((slick / grounded - 0.45) / 0.4, 0, 1), k2 = Math.max(icy, b.skid * 0.85), yaw2 = input.locked ? 0 : (-input.steer * (1.55 + 0.5 * b.skid) * clamp(speed / 40, -1, 1) - side * (1.5 + 0.9 * b.skid) - spin.y) * (4.5 + 4 * b.skid), mix = (a, b) => a + (b - a) * icy;
      b.slide = mix(k, k2) * side; assist.set(lean.x * 14 * ride - spin.x * 2 * ride, mix(-spin.y * 0.6 * (1 - k) + yaw * k, -spin.y * 0.6 * (1 - k2) + yaw2 * k2), lean.z * 22 * ride - spin.z * 3 * ride);
    } else {
      const lean = up.y > -0.2 ? local(up.clone().cross(UP)) : V();
      let pitch = -spin.x * 0.8, yaw = -spin.y * 1.2;
      if (input.throttle < -0.3 && !input.locked) pitch = (7.6 - spin.x) * 6; else pitch += lean.x * 7 - spin.x * 1.2;
      if (!input.locked) yaw -= input.steer * 7;
      assist.set(pitch, yaw, lean.z * 9 - spin.z * 2);
    }
    if (grounded < 2) b.slide = b.icy = 0;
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
    // Teto de pedra: a cabine raspa e desce
    if (venue.roof) for (const h of HULL.slice(8)) {
      const arm = world(h), over = b.p.y + arm.y - venue.roof(b.p.x + arm.x, b.p.z + arm.z); if (!(over > 0)) continue;
      b.hit = Math.max(b.hit, collide(b, arm, V(0, -1, 0), inv, 0.1, 0.06)); b.p.y -= Math.min(over, 1.5) * 0.6;
    }
    // Rodas e para-choques contra a parede: encostam e escorregam, nunca atravessam.
    const touch = (arm, reach) => {
      const w = venue.wall(b.p.x + arm.x, b.p.z + arm.z, b.p.y + arm.y);
      if (w.d > 6) return;
      const n = V(w.x, 0, w.z), deep = (typeof reach === 'function' ? reach(n) : reach) - w.d;
      if (deep <= 0) return;
      arm.y *= 0.15; // batida não derruba o caminhão
      b.hit = Math.max(b.hit, collide(b, arm, n, inv, 0.15, 0.02));
      b.p.addScaledVector(n, deep);
    };
    if (venue.wall(b.p.x, b.p.z, b.p.y).d < 18) {
      HUBS.forEach((hub, i) => touch(world(V(hub.x, hub.y - b.lengths[i], hub.z)), n => R * Math.abs(n.dot(fwd)) + HALF * Math.abs(n.dot(right)) + 0.1));
      for (const h of HULL) touch(world(h), 0.1);
    }

    // A roda não afunda: o que passar do batente levanta o caminhão.
    up.copy(world(UP)); fwd.copy(world(V(0, 0, -1))); right.copy(world(V(1, 0, 0)));
    HUBS.forEach((hub, i) => {
      const c = probe(b, hub, venue, up, fwd, right); b.lengths[i] = Math.max(c.length, 0);
      if (c.length < 0) b.p.addScaledVector(venue.normal(c.x, c.z), Math.min(-c.length, 2) * 0.45);
    });
    // Postes, árvores e carcaças: a caixa do caminhão contra cilindros
    for (const o of venue.solids || []) {
      const dx = o.x - b.p.x, dz = o.z - b.p.z;
      if (dx * dx + dz * dz > (12 + o.r) ** 2 || b.p.y - 5 > o.y + o.h || b.p.y + 5 < o.y) continue;
      const c = circle(flat(b, BOX), o.x, o.z, o.r); if (!c) continue;
      const n = V(c.x, 0, c.z), arm = V(c.px - b.p.x, -0.4, c.pz - b.p.z);
      b.hit = Math.max(b.hit, collide(b, arm, n, inv, 0.25, 0.03)); b.p.addScaledVector(n, c.depth);
    }
    b.impact = b.grounded === 0 && grounded > 0 ? Math.max(-falling, 0) : 0;
    if (!grounded && venue.glide) venue.glide(b, dt);
    b.grounded = grounded; b.speed = speed; b.angle = angle;
  }

  // ---- colisão entre caixas giradas, vistas de cima
  const BOX = { w: 6.6, l: 8.4 }; // meia largura e meio comprimento, com as rodas
  function flat(b, size) { const f = V(0, 0, -1).applyQuaternion(b.q), l = Math.hypot(f.x, f.z); return l < 0.05 ? { x: b.p.x, z: b.p.z, fx: 0, fz: -1, ...size } : { x: b.p.x, z: b.p.z, fx: f.x / l, fz: f.z / l, ...size }; }
  // Caixa contra círculo: normal que tira a caixa de lá, profundidade e ponto de contato
  function circle(a, x, z, r) {
    const dx = x - a.x, dz = z - a.z, u = dx * a.fx + dz * a.fz, v = -dx * a.fz + dz * a.fx, cu = clamp(u, -a.l, a.l), cv = clamp(v, -a.w, a.w);
    let nu = cu - u, nv = cv - v, d = Math.hypot(nu, nv), depth = r - d;
    if (d > r) return null;
    if (d < 1e-4) { const eu = a.l - Math.abs(u), ev = a.w - Math.abs(v); if (eu < ev) { nu = -Math.sign(u) || -1; nv = 0; depth = eu + r; } else { nu = 0; nv = -Math.sign(v) || -1; depth = ev + r; } d = 1; }
    nu /= d; nv /= d;
    return { x: nu * a.fx - nv * a.fz, z: nu * a.fz + nv * a.fx, depth, px: a.x + cu * a.fx - cv * a.fz, pz: a.z + cu * a.fz + cv * a.fx };
  }
  const corners = o => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([u, v]) => [o.x + o.fx * o.l * u - o.fz * o.w * v, o.z + o.fz * o.l * u + o.fx * o.w * v]);
  const inside = (o, [x, z]) => Math.abs((x - o.x) * o.fx + (z - o.z) * o.fz) <= o.l + 0.1 && Math.abs(-(x - o.x) * o.fz + (z - o.z) * o.fx) <= o.w + 0.1;
  // Caixa contra caixa: normal de a para b, pelo eixo em que menos se cruzam
  function boxes(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z; let depth = Infinity, x = 0, z = 0;
    for (const [ax, az] of [[a.fx, a.fz], [-a.fz, a.fx], [b.fx, b.fz], [-b.fz, b.fx]]) {
      const reach = o => o.l * Math.abs(o.fx * ax + o.fz * az) + o.w * Math.abs(-o.fz * ax + o.fx * az), d = dx * ax + dz * az, over = reach(a) + reach(b) - Math.abs(d);
      if (over <= 0) return null;
      if (over < depth) { depth = over; const s = d < 0 ? -1 : 1; x = ax * s; z = az * s; }
    }
    const pts = [...corners(a).filter(p => inside(b, p)), ...corners(b).filter(p => inside(a, p))], n = pts.length;
    return { x, z, depth, px: n ? pts.reduce((s, p) => s + p[0], 0) / n : a.x + dx / 2, pz: n ? pts.reduce((s, p) => s + p[1], 0) / n : a.z + dz / 2 };
  }
  // Dois caminhões: batida com giro, ou um por cima do outro. Devolve a força.
  function bump(a, b) {
    const dy = b.p.y - a.p.y; if (Math.abs(dy) > 7.6 || a.p.distanceToSquared(b.p) > 520) return 0;
    const c = boxes(flat(a, BOX), flat(b, BOX)); if (!c) return 0;
    if (Math.abs(dy) > 4.4) { // subiu no outro: apoia e escorrega
      const top = dy > 0 ? b : a, low = dy > 0 ? a : b, s = dy > 0 ? 1 : -1, closing = low.v.y - top.v.y;
      top.p.y += (7.6 - Math.abs(dy)) * 0.25; if (closing > 0) { top.v.y += closing * 0.75; low.v.y -= closing * 0.25; }
      top.v.x += c.x * s * 0.5; top.v.z += c.z * s * 0.5; return Math.max(closing, 0);
    }
    const n = V(c.x, 0, c.z), ra = V(c.px - a.p.x, 0, c.pz - a.p.z), rb = V(c.px - b.p.x, 0, c.pz - b.p.z), ta = ra.z * n.x - ra.x * n.z, tb = rb.z * n.x - rb.x * n.z;
    a.p.addScaledVector(n, -c.depth / 2); b.p.addScaledVector(n, c.depth / 2);
    const closing = a.v.clone().sub(b.v).dot(n) + a.w.y * ta - b.w.y * tb; if (closing <= 0) return 0;
    const j = closing * 1.25 / (2 / MASS + (ta * ta + tb * tb) / INERTIA.y);
    a.v.addScaledVector(n, -j / MASS); b.v.addScaledVector(n, j / MASS); a.w.y -= j * ta / INERTIA.y; b.w.y += j * tb / INERTIA.y;
    return closing;
  }

  return { HUBS, R, TRAVEL, BOX, body, step, bump, flat, circle, boxes };
})();
if (typeof module !== 'undefined') module.exports = Physics;
