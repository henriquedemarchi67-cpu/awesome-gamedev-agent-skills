// A vida da pista da neve: o trem que cruza a estrada e o Yeti, que primeiro espia, depois joga neve e no fim corre atrás.
// G traz do jogo: scene, mesh, puff, chips, shove, bang, note, sons, me, rand e level (0 a 3).
const Wild = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils, { Kit } = Truck;

  // ---------------------------------------------------------------- trem
  function coach(engine) { // comprimento 52, frente em -Z, rodas em y = 0
    const k = new Kit(), L = 25.5, W = 4.9, skin = engine ? 'paint' : 'white';
    k.box(W * 2 - 0.6, 1.1, L * 2 - 1, 'frame', [0, 2.9, 0]);
    if (engine) {
      const sh = new THREE.Shape([[-L, 3.2], [-L - 0.5, 6], [-L + 2.6, 13], [-L + 4, 14.2], [L, 14.2], [L, 3.2]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(sh, { depth: W * 2 - 1, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 3 }); g.translate(0, 0, -W + 0.5); g.rotateY(-Math.PI / 2); k.add(g, 'paint');
      k.box(7.6, 3.6, 0.2, 'glass', [0, 10.4, -L + 1.05], [-0.42, 0, 0]); k.box(W * 2 + 0.16, 1.5, L * 2 - 4, 'white', [0, 6.6, 1.6]); k.box(7, 0.8, 9, 'matte', [0, 14.9, 6]);
      for (const s of [-1, 1]) { k.add(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 16), 'lamp', [s * 3, 5.6, -L - 0.9], [Math.PI / 2, 0, 0]); k.box(0.16, 2.6, 3.4, 'glass', [s * (W + 0.06), 10.8, -L + 7]); for (let i = 0; i < 6; i++) k.box(0.2, 2.2, 3, 'matte', [s * (W + 0.04), 10.4, -6 + i * 4.6]); }
      k.add(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 16), 'lamp', [0, 13.2, -L + 1.7], [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) k.add(new THREE.BoxGeometry(6.2, 3.8, 0.5), 'black', [s * 2.5, 2, -L - 2.3], [0.25, s * -0.62, 0]); // limpa-neve
    } else {
      k.add(new THREE.BoxGeometry(W * 2, 10, L * 2 - 1.6), skin, [0, 8.4, 0]); k.box(W * 2 + 0.14, 3, L * 2 - 1.5, 'paint', [0, 5, 0]); { const top = new THREE.ExtrudeGeometry(new THREE.Shape(Array.from({ length: 15 }, (_, i) => new THREE.Vector2(-Math.cos(i / 14 * Math.PI) * W, Math.sin(i / 14 * Math.PI) * 1.8))), { depth: L * 2 - 1.6, bevelEnabled: false }); k.add(top, 'snow', [0, 13.3, -L + 0.8]); }
      for (const s of [-1, 1]) for (let i = 0; i < 8; i++) k.box(0.16, 3, 4, 'glass', [s * (W + 0.05), 9.6, -19.2 + i * 5.5]); k.box(3, 7, 1.2, 'black', [0, 7.5, -L + 0.4]);
    }
    for (const z of [-17, 17]) { k.box(6.8, 1.6, 9, 'matte', [0, 2, z]); for (const d of [-2.8, 2.8]) { k.add(new THREE.CylinderGeometry(1.5, 1.5, 0.6, 18), 'steel', [-2.6, 1.5, z + d], [0, 0, Math.PI / 2]); k.add(new THREE.CylinderGeometry(1.5, 1.5, 0.6, 18), 'steel', [2.6, 1.5, z + d], [0, 0, Math.PI / 2]); } }
    return k.done();
  }
  // Sinal do cruzamento: cruz e duas lâmpadas; as lâmpadas acesas são outra malha
  function signal() { const k = new Kit(); k.bar([0, -4, 0], [0, 15, 0], 0.32, 'steel', 10); for (const a of [0.75, -0.75]) { k.box(8.4, 1.1, 0.24, 'line', [0, 14.4, 0.2], [0, 0, a]); k.box(1.6, 1.12, 0.26, 'paint', [Math.cos(a) * 3, 14.4 + Math.sin(a) * 3, 0.21], [0, 0, a]); k.box(1.6, 1.12, 0.26, 'paint', [-Math.cos(a) * 3, 14.4 - Math.sin(a) * 3, 0.21], [0, 0, a]); } k.box(6, 0.4, 0.4, 'black', [0, 9.6, 0]); for (const x of [-2, 2]) k.add(new THREE.CylinderGeometry(1.35, 1.35, 0.3, 20), 'black', [x, 9.6, 0.2], [Math.PI / 2, 0, 0]); return k.done(); }
  // Boca de túnel num monte de neve: esconde de onde o trem vem
  function portal() {
    const k = new Kit(), g = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), f = 1 + 0.1 * Math.sin(x * 5 + z * 3) + 0.07 * Math.sin(z * 9 - x * 4); a.setXYZ(i, x * f, y * (1 + 0.1 * Math.sin(x * 7)), z * f); }
    k.add(g, 'snow', [0, -6, 40], [0, 0, 0], [62, 46, 44], 0.3); k.box(21, 27, 7, 'stone', [0, 10, -3.6]); k.box(23, 2.6, 8.4, 'snow', [0, 24.4, -3.6]); k.box(14, 21, 0.4, 'void', [0, 9, -7.3]); return k.done();
  }
  function train(G) {
    const s0 = Road.rail; if (!s0) return null; const M = Road.M, END = 300 * M, CAR = 53, N = 5, SPEED = 27 * M, yaw = Road.heading(s0), o = Road.point(s0, 0).clone(), ax = Math.cos(yaw), az = -Math.sin(yaw), at = u => V(o.x + ax * u, 0, o.z + az * u); // u: ao longo do trilho, positivo para a direita de quem dirige
    // Altura do trilho: o chão alisado, e rente à estrada no cruzamento
    const n = 121, step = END * 2 / (n - 1), ys = Array.from({ length: n }, (_, i) => { const p = at(-END + i * step); return Road.physics.height(p.x, p.z); }); for (let k = 0; k < 14; k++) for (let i = 1; i < n - 1; i++) if (Math.abs(-END + i * step) > 12 * M) ys[i] = (ys[i - 1] + ys[i] * 2 + ys[i + 1]) / 4;
    const y = u => { const f = clamp((u + END) / step, 0, n - 1.001), i = Math.floor(f); return lerp(ys[i], ys[i + 1], f - i) + 0.35 * clamp(Math.abs(u) / (16 * M) - 0.9, 0, 1) * M; };
    const bed = new Kit(), strip = (w0, w1, lift, drop, f) => { const pos = []; for (let i = 0; i < n - 1; i++) { const a = -END + i * step, b = a + step, ya = y(a) + lift, yb = y(b) + lift, c = (u, yy, w, d) => [u, yy - d, w]; const q = (p1, p2, p3, p4) => pos.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4); q(c(a, ya, w1, 0), c(b, yb, w1, 0), c(b, yb, w0, 0), c(a, ya, w0, 0)); if (drop) { q(c(a, ya, w1 + drop * 1.4, drop), c(b, yb, w1 + drop * 1.4, drop), c(b, yb, w1, 0), c(a, ya, w1, 0)); q(c(a, ya, w0, 0), c(b, yb, w0, 0), c(b, yb, w0 - drop * 1.4, drop), c(a, ya, w0 - drop * 1.4, drop)); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bed.add(g, f, [0, 0, 0], [0, 0, 0], [1, 1, 1], 0.5); };
    strip(-6, 6, 0.08, 5, 'ballast'); for (const w of [-2.7, 2.7]) { strip(w - 0.22, w + 0.22, 0.5, 0, 'steel'); strip(w - 0.24, w + 0.24, 0.46, 0.4, 'rust'); }
    const rails = G.mesh(bed.done(), Fx.clean); rails.castShadow = false; rails.position.set(o.x, 0, o.z); rails.rotation.y = yaw;
    const ties = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 9.4), new THREE.MeshStandardMaterial({ color: '#4c3c2e', roughness: 0.95 }), 300), m4 = new THREE.Matrix4(); for (let i = 0; i < 300; i++) { const u = -END + (i + 0.5) * END / 150; m4.makeTranslation(u, y(u) + 0.06, 0); ties.setMatrixAt(i, m4); } ties.receiveShadow = true; ties.frustumCulled = false; rails.add(ties);
    const engine = G.mesh(coach(true), Fx.clean), cars = new THREE.InstancedMesh(coach(false), Fx.clean, N - 1); cars.castShadow = cars.receiveShadow = true; cars.frustumCulled = engine.frustumCulled = false;
    const gates = [-1, 1].map(g => { const p = at(g * END), m = G.mesh(portal(), Fx.clean); m.position.set(p.x, y(g * END), p.z); m.rotation.y = yaw + g * Math.PI / 2; return m; }); // abre para o lado da estrada
    const posts = [], bulbs = []; for (const d of [-1, 1]) for (const g of [-1, 1]) { const s = s0 + d * 15, u = g * (Road.half(s, g) + 3.5), p = Road.point(s, u), h = Road.profile(s, u), m = G.mesh(signal(), Fx.clean); m.position.set(p.x, h, p.z); m.rotation.y = yaw + (d < 0 ? 0 : Math.PI); posts.push(m); for (const x of [-2, 2]) { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff2a1a', fog: false })); b.scale.z = 0.4; b.position.set(x, 9.6, 0.5); b.userData.k = x; m.add(b); bulbs.push(b); } }
    const all = [rails, engine, cars, ...gates, ...posts]; G.scene.add(...all); const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw + Math.PI / 2), one = V(1, 1, 1), sh = Array.from({ length: N }, () => ({ x: 0, z: 0, fx: 0, fz: 0, w: 5.2, l: 26.4, on: false }));
    // vem da esquerda (u negativo) ou da direita, trocando a cada passagem
    let state = 'wait', u = 0, dir = 1, bell = 0, shaken = 0;
    const place = () => { for (let i = 0; i < N; i++) { const c = u - dir * i * CAR, on = state === 'go' && Math.abs(c) < END + 40, p = at(c), a = y(c - 20), b = y(c + 20), Q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw - dir * Math.PI / 2), tip = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.atan2((b - a) * dir, 40)); p.y = y(c) + 0.5; Q.multiply(tip); Object.assign(sh[i], { x: p.x, z: p.z, fx: ax * dir, fz: az * dir, on, y: p.y }); if (!i) { engine.visible = on; engine.position.copy(p); engine.quaternion.copy(Q); } else cars.setMatrixAt(i - 1, m4.compose(p, Q, on ? one : V(0, 0, 0))); } cars.instanceMatrix.needsUpdate = true; cars.visible = state === 'go'; };
    place();
    return {
      site: s0, get on() { return state === 'go'; }, get due() { return state === 'go' ? -u * dir / SPEED : 99; }, get busy() { return state === 'go' && u * dir < CAR * (N - 1) + 50 && u * dir > -SPEED * 3.4; }, // busy: não dá mais para passar
      reset(s) { if (s < s0) { state = 'wait'; place(); } },
      step(dt, s, playing) {
        const b = G.me.b, gap = s0 - s, near = Math.abs(gap) < 900 * M; for (const o of all) if (o !== engine && o !== cars) o.visible = near;
        if (state === 'wait') { if (playing && gap > 0 && gap < 300 * M) { state = 'go'; dir = -dir; u = -dir * (END + 26); G.trainHorn(0.5); } return; }
        if (state === 'done') return; u += dir * SPEED * dt; place(); if (u * dir > END + CAR * N) { state = 'done'; place(); return; }
        const far = Math.abs(gap); if ((bell -= dt) < 0 && far < 140 * M && u * dir < CAR * N) { bell = 0.5; G.tone(1320, 0.3, 0, 'sine', 0.1 * clamp(1 - far / (140 * M), 0.15, 1)); } if (!shaken && -u * dir < SPEED * 3) { shaken = 1; G.trainHorn(1); } if (u * dir > 0) shaken = 0;
        const flat = Physics.flat(b, Physics.BOX); for (const c of sh) { if (!c.on || Math.abs(c.x - b.p.x) > 90 || Math.abs(c.z - b.p.z) > 90 || b.p.y - 4 > c.y + 14) continue; const t = Physics.boxes(flat, c); if (!t) continue; const hard = G.shove({ x: -t.x, z: -t.z }, t.depth, t.px, t.pz, c.fx * SPEED, c.fz * SPEED, 1.1); if (hard > 5) { b.v.y += Math.min(hard * 0.16, 15); G.bang(hard + 25); G.note('O trem não freia!', 2); G.chips(b.p, 12, b.v); } }
      },
      draw(time, s) { const lit = state === 'go' && u * dir < CAR * N; for (const b of bulbs) b.visible = lit && Math.sin(time * 9) * b.userData.k > 0; if (state !== 'go' || Math.abs(s0 - s) > 420 * M) return; for (let i = 0; i < 2; i++) { const c = sh[Math.floor(Math.random() * N)]; if (c.on) G.puff(V(c.x + G.rand(-20, 20), c.y + 1, c.z + G.rand(-20, 20)), V(c.fx * 30 + G.rand(-9, 9), G.rand(3, 12), c.fz * 30 + G.rand(-9, 9)), G.rand(8, 16), G.rand(0.8, 1.6), '#f2f6fc', 0.45); } },
      free() { for (const o of all) { G.scene.remove(o); o.traverse(c => { c.geometry?.dispose(); if (c.material && c.material !== Fx.clean) c.material.dispose(); if (c.isInstancedMesh) c.dispose(); }); } },
    };
  }

  // ---------------------------------------------------------------- Yeti: corpo de gorila branco, pelo em tufos com a ponta clara e a raiz escura
  const SKIN = '#5b6069', col = c => new THREE.Color(c);
  function yetiParts(density) {
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // Parte do corpo: elipsoides de pele escura cobertos de tufos. bare(p) diz onde a pele aparece
    const part = (balls, count, long, bare = () => false, extra) => {
      const k = new Kit(), root = col('#a8998c'), mid = col('#f3e3d2'), tip = col('#fff0e0'), area = balls.map(([, r]) => r[0] * r[1] + r[1] * r[2] + r[0] * r[2]), sum = area.reduce((a, b) => a + b);
      balls.forEach(([c, r, tone], b) => {
        k.add(new THREE.SphereGeometry(1, 18, 12), tone || 'pelt', c, [0, 0, 0], r, 0.2); const n = Math.round(count * density * area[b] / sum);
        for (let i = 0; i < n; i++) {
          const z = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + rnd() * 0.5, h = Math.sqrt(1 - z * z), d = V(Math.cos(a) * h, z, Math.sin(a) * h), p = V(c[0] + d.x * r[0], c[1] + d.y * r[1], c[2] + d.z * r[2]), N = V(d.x / r[0], d.y / r[1], d.z / r[2]).normalize();
          if (bare(p) || balls.some(([q, e], j) => j !== b && ((p.x - q[0]) / e[0]) ** 2 + ((p.y - q[1]) / e[1]) ** 2 + ((p.z - q[2]) / e[2]) ** 2 < 0.8)) continue;
          const L = long * (0.65 + rnd() * 0.7), w = L * (0.2 + rnd() * 0.12), dir = N.clone().multiplyScalar(0.5).add(V((rnd() - 0.5) * 0.5, -0.95, (rnd() - 0.5) * 0.5)).normalize(), side = dir.clone().cross(N).normalize(), q = p.clone().addScaledVector(N, -0.05), end = q.clone().addScaledVector(dir, L).addScaledVector(N, L * 0.16), shade = 0.84 + rnd() * 0.16;
          const ring = [side.clone().multiplyScalar(w), N.clone().multiplyScalar(w * 0.9), side.clone().multiplyScalar(-w)].map(o => q.clone().add(o)), cr = root.clone().multiplyScalar(shade), cm = mid.clone().lerp(tip, rnd()).multiplyScalar(shade), soft = N.clone().addScaledVector(side, 0);
          for (const [A, B] of [[ring[0], ring[1]], [ring[1], ring[2]]]) { k.p.push(A.x, A.y, A.z, B.x, B.y, B.z, end.x, end.y, end.z); const nA = soft.clone().addScaledVector(side, A === ring[0] ? 0.5 : 0).normalize(), nB = soft.clone().addScaledVector(side, B === ring[2] ? -0.5 : 0).normalize(); k.n.push(nA.x, nA.y, nA.z, nB.x, nB.y, nB.z, N.x, N.y, N.z); k.c.push(cr.r, cr.g, cr.b, cr.r, cr.g, cr.b, cm.r, cm.g, cm.b); k.r.push(0.95, 0, 0.95, 0, 0.9, 0); }
        }
      });
      extra?.(k); return k.done();
    };
    const fingers = (k, s) => { for (let i = 0; i < 4; i++) { const x = -0.75 + i * 0.5; k.bar([x, -1, -0.2], [x * 1.15, -2.1, -0.5], 0.27, 'skin', 8); k.bar([x * 1.15, -2.1, -0.5], [x * 1.1, -2.8, -0.15], 0.23, 'skin', 8); k.add(new THREE.ConeGeometry(0.16, 0.5, 6), 'black', [x * 1.1, -3.05, -0.05], [Math.PI, 0, 0]); } k.bar([s * 0.9, -0.4, -0.3], [s * 1.35, -1.5, -0.7], 0.29, 'skin', 8); };
    const toes = k => { for (let i = 0; i < 5; i++) k.add(new THREE.SphereGeometry(0.42, 10, 8), 'skin', [-1.05 + i * 0.52, -0.62, -3.2 + Math.abs(i - 1.5) * 0.14], [0, 0, 0], [0.8, 0.75, 1.15]); k.add(new THREE.SphereGeometry(1, 14, 10), 'skin', [0, -0.5, -1.4], [0, 0, 0], [1.35, 0.55, 2.1]); };
    return {
      torso: part([[[0, 3.1, 0], [3.3, 3.2, 2.5]], [[0, 7, 0.2], [4.5, 3.5, 3]], [[0, 9, 0.9], [3.6, 2, 2.4]]], 1500, 1.9, p => p.z < -2 && Math.hypot(p.x / 1.9, (p.y - 7.1) / 1.1) < 1, k => { k.add(new THREE.SphereGeometry(1, 20, 14), 'skin', [0, 6.8, -1.75], [0, 0, 0], [2.7, 1.5, 1.02], 0.2); }),
      head: part([[[0, 1.6, 0.3], [1.9, 2.2, 2]], [[0, 0.3, 0.2], [2, 1.5, 1.8]]], 620, 1.5, p => p.z < -0.75 && Math.abs(p.x) < 1.35 && p.y < 2.9, k => {
        k.add(new THREE.SphereGeometry(1, 20, 14), 'skin', [0, 1.35, -0.95], [0, 0, 0], [1.5, 1.6, 1.05], 0.2); k.add(new THREE.SphereGeometry(1, 20, 14), 'skin', [0, 0.35, -1.6], [0, 0, 0], [1.2, 0.85, 0.95], 0.2); k.add(new THREE.SphereGeometry(1, 16, 10), 'skin', [0, 2.02, -1.62], [0, 0, 0], [1.5, 0.36, 0.62], 0.2); for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(1, 12, 8), 'skin', [s * 0.62, 1.92, -1.95], [0, 0, s * 0.42], [0.62, 0.2, 0.3], 0.2); // rosto, focinho e testa
        for (const s of [-1, 1]) { k.add(new THREE.SphereGeometry(0.2, 14, 10), 'amber', [s * 0.58, 1.6, -1.84]); k.add(new THREE.SphereGeometry(0.1, 10, 8), 'black', [s * 0.58, 1.6, -2.01]); k.add(new THREE.SphereGeometry(0.15, 8, 6), 'black', [s * 0.25, 0.86, -2.42]); k.add(new THREE.SphereGeometry(0.5, 12, 8), 'skin', [s * 1.9, 1.5, 0], [0, 0, 0], [0.45, 1, 0.8]); k.add(new THREE.ConeGeometry(0.15, 0.55, 7), 'bone', [s * 0.55, 0.1, -2.4], [Math.PI, 0, 0]); k.add(new THREE.ConeGeometry(0.13, 0.45, 7), 'bone', [s * 0.62, -0.42, -2.2]); }
        k.add(new THREE.SphereGeometry(1, 16, 10), 'void', [0, -0.16, -1.95], [0, 0, 0], [0.82, 0.36, 0.52]); for (let i = 0; i < 4; i++) k.box(0.2, 0.2, 0.1, 'bone', [-0.33 + i * 0.22, 0.1, -2.44]); k.add(new THREE.SphereGeometry(1, 14, 10), 'skin', [0, -0.68, -1.5], [0, 0, 0], [0.95, 0.38, 0.8], 0.2); }),
      upper: part([[[0, -0.3, 0], [1.75, 1.7, 1.7]], [[0, -2.5, 0], [1.35, 2.6, 1.35]]], 420, 1.7),
      fore: part([[[0, -1.9, 0], [1.3, 2.6, 1.3]], [[0, -3.9, 0], [1.05, 1, 1.05], 'skin']], 360, 1.7, p => p.y < -4.1),
      hand: part([[[0, -0.5, -0.1], [1.15, 0.95, 0.75], 'skin']], 0, 1, undefined, k => fingers(k, 1)),
      thigh: part([[[0, -0.4, 0], [1.9, 1.7, 1.9]], [[0, -2.1, 0], [1.6, 2.5, 1.7]]], 420, 1.6),
      shin: part([[[0, -1.5, 0.1], [1.35, 2.3, 1.4]], [[0, -3, 0], [1.25, 0.9, 1.3]]], 320, 1.5),
      foot: part([[[0, -0.2, -0.4], [1.2, 0.7, 1.6]]], 60, 1, p => p.z < -0.6, toes),
    };
  }
  function yetiBody(G) {
    const geo = yetiParts(Fx.level ? 1 : 0.6), root = new THREE.Group(), J = {}, joint = (name, kind, up, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); (up ? J[up] : root).add(o); if (kind) { const m = G.mesh(geo[kind], Fx.fur); o.add(m); } J[name] = o; return o; };
    joint('hips', null, null, 0, 8.35, 0); joint('torso', 'torso', 'hips', 0, -1, 0); joint('head', 'head', 'torso', 0, 10.3, -1.5);
    for (const [n, s] of [['L', -1], ['R', 1]]) { joint('arm' + n, 'upper', 'torso', s * 4.7, 8, 0.2); joint('fore' + n, 'fore', 'arm' + n, 0, -4.4, 0); joint('hand' + n, 'hand', 'fore' + n, 0, -4.4, 0); joint('leg' + n, 'thigh', 'hips', s * 1.9, 0, 0); joint('shin' + n, 'shin', 'leg' + n, 0, -4, 0); joint('foot' + n, 'foot', 'shin' + n, 0, -3.6, 0); }
    J.handL.scale.x = -1; root.scale.setScalar(1.35); return { root, J, free() { for (const k in geo) geo[k].dispose(); } };
  }
  // Ossos de cada gesto: [x, y, z] em radianos
  const REST = { torso: [0.12, 0, 0], head: [-0.1, 0, 0], armL: [0.05, 0, -0.14], armR: [0.05, 0, 0.14], foreL: [0.28, 0, 0], foreR: [0.28, 0, 0], handL: [0.1, 0, 0], handR: [0.1, 0, 0], legL: [0.14, 0, -0.06], legR: [0.14, 0, 0.06], shinL: [-0.24, 0, 0], shinR: [-0.24, 0, 0], footL: [0.1, 0, 0], footR: [0.1, 0, 0] };
  const tip = V(), SOLES = [...['footL', 'footR'].map(n => [n, [V(0, -1, -3), V(0, -0.9, 0.8)]]), ...['handL', 'handR'].map(n => [n, [V(0, -2.9, -0.2), V(0, -1, -0.8), V(0, -1, 0.5)]])];
  const pose = {
    idle: t => { const b = Math.sin(t * 1.9) * 0.03; return { torso: [0.12 + b, 0, 0], armL: [0.05 - b, 0, -0.16 - b], armR: [0.05 - b, 0, 0.16 + b] }; },
    roar: t => { const q = Math.sin(t * 31) * 0.03; return { torso: [-0.2 + q, 0, 0], head: [-0.5 + q, 0, 0], armL: [0.5, 0, -1.05 + q], armR: [0.5, 0, 1.05 - q], foreL: [1.3, 0, 0], foreR: [1.3, 0, 0] }; },
run: t => { // galope de gorila: as mãos puxam, as pernas empurram, e o tronco dobra e estica
      const S = Math.sin, lift = x => Math.max(0, Math.cos(x)), b = t + 2.7, lean = 1.1 + 0.15 * S(t + 1.3), arm = (x, k) => [lean + 0.1 + 0.72 * S(x), 0, k], fore = x => [0.2 + 0.95 * lift(x), 0, 0], hand = x => [0.95 - 0.5 * lift(x), 0, 0], leg = (x, k) => [0.42 + 0.8 * S(x), 0, k], shin = x => [-0.5 - 0.9 * lift(x), 0, 0], foot = x => [0.2 - 0.3 * lift(x), 0, 0];
      return { torso: [lean, 0.07 * S(t), 0], head: [-0.95 - 0.12 * S(t + 1.3), 0, 0], armL: arm(t, -0.12), armR: arm(t - 0.55, 0.12), foreL: fore(t), foreR: fore(t - 0.55), handL: hand(t), handR: hand(t - 0.55), legL: leg(b, -0.1), legR: leg(b - 0.45, 0.1), shinL: shin(b), shinR: shin(b - 0.45), footL: foot(b), footR: foot(b - 0.45) }; },
    walk: t => { const s = Math.sin(t), c = Math.cos(t); return { torso: [0.22, s * 0.08, 0], head: [-0.15, 0, 0], armL: [s * 0.5, 0, -0.14], armR: [-s * 0.5, 0, 0.14], legL: [0.14 - s * 0.5, 0, 0], legR: [0.14 + s * 0.5, 0, 0], shinL: [-0.35 - 0.3 * c, 0, 0], shinR: [-0.35 + 0.3 * c, 0, 0] }; },
    lift: () => ({ torso: [-0.3, 0, 0], head: [0, 0, 0], armL: [2.9, 0, -0.1], armR: [2.9, 0, 0.1], foreL: [0.35, 0, 0], foreR: [0.35, 0, 0] }), // neve acima da cabeça
    toss: () => ({ torso: [0.75, 0, 0], head: [-0.4, 0, 0], armL: [1, 0, -0.1], armR: [1, 0, 0.1], foreL: [0.1, 0, 0], foreR: [0.1, 0, 0] }),
    scoop: () => ({ torso: [1.1, 0, 0], head: [-0.4, 0, 0], armL: [0.9, 0, 0.1], armR: [0.9, 0, -0.1], foreL: [0.3, 0, 0], foreR: [0.3, 0, 0], legL: [0.6, 0, -0.1], legR: [0.6, 0, 0.1], shinL: [-0.9, 0, 0], shinR: [-0.9, 0, 0], footL: [0.3, 0, 0], footR: [0.3, 0, 0] }),
    shove: () => ({ torso: [0.5, 0, 0], head: [-0.3, 0, 0], armL: [1.5, 0, -0.1], armR: [1.5, 0, 0.1], foreL: [0.1, 0, 0], foreR: [0.1, 0, 0], legL: [-0.4, 0, 0], legR: [0.7, 0, 0], shinL: [-0.2, 0, 0], shinR: [-0.9, 0, 0] }),
  };
  let known = {};
  function spots() {
    if (known.road === Road) return known.list; const { M } = Road;
    // Cenas, na ordem da pista: duas espiadas, um arremesso e uma perseguição
    const st = Road.stages, hill = (s0, s1, d) => { let best = -1e9, r = null; for (let s = s0; s < s1; s += 12 * M) for (const g of [-1, 1]) { const q = Road.point(s, g * d); if (Road.near && Math.abs(Road.locate(q.x, q.z).s - s) > 50 * M) continue; const k = Road.physics.height(q.x, q.z) - Road.level(s) - Math.abs(Road.bend(s)) * 300; if (k > best) { best = k; r = { s, g, x: q.x, z: q.z }; } } return r; };
    const list = [
      { kind: 'peek', ...hill(st[0].from + 900 * M, st[0].to - 250 * M, 62 * M) }, { kind: 'peek', ...hill(st[1].from + 900 * M, st[1].from + 1700 * M, 48 * M) },
      { kind: 'throw', ...hill(st[2].from + 500 * M, st[2].to - 700 * M, 34 * M) },
      { kind: 'chase', s: st[3].from + 380 * M, end: st[3].from + 1150 * M, g: 1 },
    ].filter(c => c.s);
    for (const c of list) if (c.kind === 'chase') { c.g = Road.bend(c.s) > 0 ? -1 : 1; Object.assign(c, (({ x, z }) => ({ x, z }))(Road.point(c.s + 75 * M, c.g * (Road.half(c.s + 75 * M, c.g) + 7 * M)))); } known = { road: Road, list }; return list;
  }
  function yeti(G) {
    const M = Road.M, D = G.level, body = yetiBody(G), { root, J } = body, p = root.position; G.scene.add(root);
    const scenes = spots().map(c => ({ ...c, balls: c.kind === 'throw' ? [3, 5, 7, 9][D] : 0 }));
    const R = 1.5 * M, balls = Array.from({ length: 4 }, () => { const m = G.mesh(G.ballGeo, G.ballMat); m.scale.setScalar(R); m.visible = false; G.scene.add(m); return { m, on: false, p: m.position, v: V(), rest: 0 }; });
    let cur = null, mode = 'gone', t = 0, yaw = 0, gait = 0, hold = null, left = 0, hits = 0, stun = 0, feet = 0, ease = 8; const goal = {};
    const face = (x, z, k) => { const a = Math.atan2(-(x - p.x), -(z - p.z)); let d = a - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(k, 1); };
    const bones = (name, arg, dt, k) => { const w = pose[name](arg); for (const j in REST) { const q = w[j] || REST[j], o = J[j].rotation, f = Math.min(dt * k, 1); o.x += ((j === 'torso' || j === 'head' ? -q[0] : q[0]) - o.x) * f; o.y += (q[1] - o.y) * f; o.z += (q[2] - o.z) * f; } };
    const mv = V(); let flank = 1, spin = 0; const ground = (k = 0.25) => { const h = Road.physics.height(p.x, p.z); p.y = Math.max(p.y + (h - p.y) * Math.min(k, 1), h - 1.2); }, set = m => { mode = m; t = 0; }, snow = (q, n, r) => { for (let i = 0; i < n; i++) G.puff(V(q.x + G.rand(-r, r), q.y + G.rand(0, 3), q.z + G.rand(-r, r)), V(G.rand(-11, 11), G.rand(3, 14), G.rand(-11, 11)), G.rand(5, 11), G.rand(0.7, 1.5), '#f4f8ff', 0.6); };
    const away = () => { for (const b of balls) { b.on = false; b.m.visible = false; } hold = null; };
    function begin(c) { cur = c; hits = stun = 0; left = c.balls || 0; p.set(c.x, 0, c.z); ground(1e9); mv.set(0, 0, 0); flank = c.g; face(G.me.b.p.x, G.me.b.p.z, 1); set(c.kind === 'chase' ? 'roar' : 'watch'); root.visible = true; if (c.kind === 'chase') { G.roar(1); snow(p, 14, 8); } }
    function fling(target) { const b = balls.find(b => !b.on) || balls[0], from = V(0, 21, -4).applyAxisAngle(V(0, 1, 0), yaw).add(p), T = 1.15 + from.distanceTo(target) / 260; b.p.copy(from); b.v.set((target.x - from.x) / T, (target.y - from.y) / T + 45 * T, (target.z - from.z) / T); b.on = true; b.rest = 0; b.hit = false; b.m.visible = true; G.whoosh(); }
    root.visible = false;
    return {
      get mode() { return mode; }, scenes, balls, root, get dist() { return Math.hypot(p.x - G.me.b.p.x, p.z - G.me.b.p.z) / M; }, get chasing() { return mode === 'run'; }, get throwing() { return cur?.kind === 'throw' && mode !== 'gone' && mode !== 'leave'; }, get hits() { return hits; }, skip() { set('gone'); root.visible = false; },
      reset(s) { away(); if (!cur || s < cur.s + 60 * M || cur.kind === 'chase') { cur = null; root.visible = false; mode = 'gone'; } },
      step(dt, s, playing) {
        const me = G.me.b, M0 = Math.hypot(me.p.x - p.x, me.p.z - p.z); t += dt;
        if (playing && (mode === 'gone' || !cur)) { const c = scenes.find(c => c !== cur && (c.kind === 'chase' ? s > c.s && s < c.s + 60 * M : s > c.s - 250 * M && s < c.s - 60 * M)); if (c) begin(c); }
        if (mode === 'gone') return; face(me.p.x, me.p.z, dt * (mode === 'run' ? 7 : 3));
        if (cur.kind === 'peek') {
          if (mode === 'watch') { bones('idle', t, dt, 6); if (M0 < 125 * M && t > 0.6) { set('roar'); G.roar(0.6); } }
          else if (mode === 'roar') { bones('roar', t, dt, 9); if (t > 2.1) set('leave'); }
          else if (mode === 'leave') { const a = Math.atan2(-(p.x - me.p.x), -(p.z - me.p.z)), q = Road.locate(p.x, p.z), h = Road.heading(q.s), dx = Math.cos(h) * cur.g, dz = -Math.sin(h) * cur.g; yaw += Math.atan2(Math.sin(Math.atan2(-dx, -dz) - yaw), Math.cos(Math.atan2(-dx, -dz) - yaw)) * Math.min(dt * 6, 1); p.x += dx * 17 * dt; p.z += dz * 17 * dt; gait += dt * 5; bones('walk', gait, dt, 12); ground(); if (t > 9 || s > cur.s + 90 * M) { set('gone'); root.visible = false; } }
        } else if (cur.kind === 'throw') {
          const gap = cur.s - s; if (gap < -70 * M) { set('gone'); root.visible = false; return; }
          if (mode === 'watch') { bones('roar', t, dt, 8); if (t > 1.3 && !cur.said) { cur.said = 1; G.roar(0.8); } if (gap < 190 * M && t > 1.4) set('scoop'); }
          else if (mode === 'scoop') { bones('scoop', 0, dt, 10); if (t > 0.45) { hold = true; set('lift'); } }
          else if (mode === 'lift') { bones('lift', 0, dt, 9); if (t > 0.5) { const v = me.v.length(), ahead = clamp(v * 1.5, 0, 52 * M), q = Math.min(s + ahead, cur.s + 45 * M), lane = clamp(Road.locate(me.p.x, me.p.z).u, -Road.half(q, -1), Road.half(q, 1)), aim = Road.point(q, lane + (Math.random() - 0.5) * [16, 12, 9, 7][D] * M * 0.7); aim.y = Road.physics.height(aim.x, aim.z); fling(aim); hold = null; left--; set('toss'); } }
          else if (mode === 'toss') { bones('toss', 0, dt, 16); if (t > [1, 0.75, 0.55, 0.4][D]) set(left > 0 && gap > -25 * M ? 'scoop' : 'idle'); }
          else bones('idle', t, dt, 6);
        } else {
          const gone = s > cur.end || M0 > 130 * M; if (mode === 'roar') { bones('roar', t, dt, 9); if (t > 0.9 && (s > Road.locate(p.x, p.z).s - 34 * M || t > 3)) set('run'); }
          else if (mode === 'run' || mode === 'shove') {
            // Corre ao lado: mira um ponto junto do caminhão e empurra quando alcança. Tem peso: faz a curva aos poucos, não troca de lado à toa e fica fora das árvores
            const f = V(0, 0, -1).applyQuaternion(me.q), rx = -f.z, rz = f.x, lat = (p.x - me.p.x) * rx + (p.z - me.p.z) * rz, v = me.v.length(), back = (p.x - me.p.x) * f.x + (p.z - me.p.z) * f.z; if (lat * flank < -9) flank = -flank; const side = flank, wide = 17 + clamp(-back, 0, 40) * 0.35, aim = Road.locate(me.p.x + rx * side * wide + f.x * 4, me.p.z + rz * side * wide + f.z * 4), q = Road.point(aim.s, clamp(aim.u, -Road.half(aim.s, -1) - 4 * M, Road.half(aim.s, 1) + 4 * M)), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
            const top = clamp(Math.max(v, 50) * [1, 1.05, 1.1, 1.14][D] + (d > 25 * M ? 22 : 5), 45, [106, 117, 124, 130][D]) * (stun > 0 ? 0.45 : G.boost() ? 0.8 : 1), go = tip.set(me.v.x + dx * 2.6, 0, me.v.z + dz * 2.6).clampLength(0, top); stun -= dt; const turn = Math.min(dt * 6, 1); mv.x += (go.x - mv.x) * turn; mv.z += (go.z - mv.z) * turn; p.x += mv.x * dt; p.z += mv.z * dt;
            { const ax = p.x - me.p.x, az = p.z - me.p.z, l = Math.hypot(ax, az) || 1; if (l < 15.5) { const k = (15.5 - l) * 0.35; p.x += ax / l * k; p.z += az / l * k; } } ground(); const sp = Math.hypot(mv.x, mv.z); if (sp > 8) face(p.x + mv.x, p.z + mv.z, dt * 9); gait += dt * clamp(sp * 0.135, 4, 17); if (mode === 'run') bones('run', gait, dt, 20); else { bones('shove', 0, dt, 20); if (t > 0.4) set('run'); }
            if ((feet -= dt) < 0 && sp > 20) { feet = 0.24; G.thud(clamp(1 - M0 / (40 * M), 0, 1)); snow(p, 3, 3); }
            if (mode === 'run' && M0 < 19.5 && stun <= 0 && back > -11 && me.grounded) { set('shove'); hits++; stun = [3.4, 2.7, 2.2, 1.8][D]; me.v.x -= rx * side * 26 - f.x * 4; me.v.z -= rz * side * 26 - f.z * 4; me.v.y += 5; me.w.y += side * 1.1; G.bang(34); G.roar(0.9); G.note('O Yeti te empurrou! Use o turbo', 2); snow(p, 10, 6); }
            if (gone || hits >= 3) { set('end'); G.roar(0.5); if (!hits && s > cur.end) { G.note('Você fugiu do Yeti!', 2.6); G.escaped(); } }
          }
          else { bones('roar', t, dt, 8); if (t > 2.5 && M0 > 90 * M || M0 > 160 * M) { set('gone'); root.visible = false; } }
        }
        // Bolas de neve
        for (const b of balls) {
          if (!b.on) continue; if (b.rest > 0) { b.rest -= dt; if (b.rest <= 0) { b.on = false; b.m.visible = false; } continue; } b.v.y -= 90 * dt; b.p.addScaledVector(b.v, dt); b.m.rotation.x += dt * 7; const h = Road.physics.height(b.p.x, b.p.z) + R * 0.7, c = Math.abs(me.p.y - b.p.y) < R + 5 ? Physics.circle(Physics.flat(me, Physics.BOX), b.p.x, b.p.z, R) : null;
          if (c) { const hard = G.shove({ x: c.x, z: c.z }, Math.min(c.depth, 3), c.px, c.pz, b.v.x * 0.35, b.v.z * 0.35, 0.8); G.bang(Math.max(hard, 18)); snow(b.p, 16, 5); b.on = false; b.m.visible = false; }
          else if (b.p.y < h) { b.p.y = h; snow(b.p, 12, 5); G.thud(clamp(1 - Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z) / (70 * M), 0, 1)); G.chips(b.p, 5); if (Math.abs(b.v.y) > 30) { b.v.y = Math.abs(b.v.y) * 0.25; b.v.x *= 0.45; b.v.z *= 0.45; } else b.rest = 0.01; }
        }
      },
      draw() {
        if (!root.visible) return; root.rotation.y = yaw; root.updateMatrixWorld(true); let low = 1e9; for (const [n, a] of SOLES) for (const q of a) low = Math.min(low, tip.copy(q).applyMatrix4(J[n].matrixWorld).y); // o pé ou a mão mais baixa encosta na neve
        J.hips.position.y += clamp((p.y - 0.25 - low) / 1.35, -2, 2) * 0.5;
        if (hold) { const b = balls.find(b => !b.on); if (b) { b.m.visible = true; b.p.copy(V(0, 31, -1).applyAxisAngle(V(0, 1, 0), yaw).add(p)); } }
      },
      free() { G.scene.remove(root); body.free(); for (const b of balls) G.scene.remove(b.m); },
    };
  }
  // Cores que só existem aqui
  Object.assign(Truck.F, { snow: ['#e9eff7', 0.95, 0], stone: ['#6d6f73', 0.95, 0], void: ['#08090b', 1, 0], ballast: ['#a9afb8', 0.97, 0], pelt: ['#c4b5a6', 0.95, 0], skin: [SKIN, 0.62, 0], bone: ['#efe9d6', 0.4, 0] });
  return { train, yeti, spots };
})();
