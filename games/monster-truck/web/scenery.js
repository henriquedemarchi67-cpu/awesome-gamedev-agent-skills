// Transforma um lugar de terrain.js em cena: terra, muro, arquibancada, torcida, céu e luz.
const Scenery = (() => {
  const { V, Kit, box, tube, bar, rnd } = Models, { smooth, clamp } = Terrain, C = c => new THREE.Color(c);
  const MOOD = {
    show: { sky: ['#4b3f8f', '#c65a86', '#ffb36b'], cloud: '#ff9f8a', sun: '#ffc08a', power: 3.1, hemi: ['#ffd6c4', '#6b4f9e', 1.55], fog: '#e08a7c', dirt: ['#94502f', '#d08a55'], from: [90, 95, 60] },
    race: { sky: ['#4fb4d8', '#a9dde6', '#e6f4ea'], cloud: '#ffffff', sun: '#fff0cf', power: 3.5, hemi: ['#e6f8ff', '#7a68b0', 1.55], fog: '#cfe9ea', dirt: ['#a9532f', '#e08c4e'], from: [80, 130, 70] },
    jump: { sky: ['#58bfc9', '#b6e6dc', '#f3f3d8'], cloud: '#ffffff', sun: '#fff0c8', power: 3.5, hemi: ['#eafbf6', '#7a68b0', 1.55], fog: '#d6eedd', dirt: ['#b8643a', '#dd9457'], from: [-70, 120, 80] },
    stunt: { sky: ['#3f7fc9', '#9cc9ec', '#fbe6cf'], cloud: '#fff4ea', sun: '#ffe6c0', power: 3.4, hemi: ['#eaf2ff', '#7565b5', 1.55], fog: '#dfe4ea', dirt: ['#b07a4c', '#e6bd85'], from: [80, 120, -60] },
  };
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true }), ground = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), clock = { value: 0 }, party = { value: 1 };
  const crowd = new THREE.MeshLambertMaterial({ vertexColors: true });
  crowd.onBeforeCompile = s => {
    s.uniforms.uTime = clock; s.uniforms.uParty = party;
    s.vertexShader = 'uniform float uTime;uniform float uParty;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3; transformed.y += abs(sin(uTime * (4. + fract(ph) * 3.) + ph)) * uParty;');
  };

  function sky(m) {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 560);
    m.sky.forEach((s, i) => g.addColorStop(i / 2, s)); x.fillStyle = g; x.fillRect(0, 0, 2048, 1024);
    // Nuvens chapadas: montes de círculos translúcidos, um atrás do outro
    x.fillStyle = m.cloud;
    for (let layer = 0; layer < 3; layer++) { x.globalAlpha = 0.16 + layer * 0.12; x.beginPath(); for (let i = 0; i < 26; i++) { const r = 60 + rnd() * (150 - layer * 35), X = i / 26 * 2048 + rnd() * 60, Y = 440 + layer * 45 + rnd() * 60; for (const o of [-2048, 0, 2048]) { x.moveTo(X + o + r, Y); x.arc(X + o, Y, r, 0, 7); } } x.fill('nonzero'); }
    x.globalAlpha = 0.75; for (let i = 0; i < 9; i++) { const X = rnd() * 1800 + 100, Y = 130 + rnd() * 190; x.beginPath(); for (let k = 0; k < 5; k++) x.ellipse(X + k * 34 - 68, Y - (k % 2) * 9, 42, 15 + (k % 2) * 9, 0, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })); s.renderOrder = -1; s.frustumCulled = false; return s;
  }

  // Pontos em volta da arena, afastados "off" para fora, com a direção para fora
  function around(v, off, gap) {
    const hx = v.hx, hz = v.hz, r = v.r, R = r + off, arc = Math.PI / 2 * R, a = hx - r, b = hz - r, out = [], L = 4 * a + 4 * b + 4 * arc, n = Math.max(8, Math.round(L / gap));
    for (let i = 0; i < n; i++) {
      let d = i / n * L;
      const parts = [[2 * a, u => [-a + u, -b - R, 0, -1]], [arc, u => { const t = u / R; return [a + Math.sin(t) * R, -b - Math.cos(t) * R, Math.sin(t), -Math.cos(t)]; }], [2 * b, u => [a + R, -b + u, 1, 0]], [arc, u => { const t = u / R; return [a + Math.cos(t) * R, b + Math.sin(t) * R, Math.cos(t), Math.sin(t)]; }], [2 * a, u => [a - u, b + R, 0, 1]], [arc, u => { const t = u / R; return [-a - Math.sin(t) * R, b + Math.cos(t) * R, -Math.sin(t), Math.cos(t)]; }], [2 * b, u => [-a - R, b - u, -1, 0]], [arc, u => { const t = u / R; return [-a - Math.cos(t) * R, -b - Math.sin(t) * R, -Math.cos(t), -Math.sin(t)]; }]];
      for (const [len, f] of parts) { if (d <= len) { out.push(f(d)); break; } d -= len; }
    }
    return out;
  }
  // Anel varrido: perfil [afastamento, altura, cor da faixa seguinte]
  function ring(v, profile, seg = 14) {
    const rings = profile.map(([o, y]) => { const n = Math.round((v.hx + v.hz) * 4 / seg), base = around(v, 0, 1), m = base.length; return Array.from({ length: n }, (_, i) => { const [x, z, nx, nz] = base[Math.floor(i / n * m)]; return V(x + nx * o, y, z + nz * o); }); });
    const k = new Kit();
    for (let j = 0; j < rings.length - 1; j++) { const A = rings[j], B = rings[j + 1], pos = []; for (let i = 0; i < A.length; i++) { const q = (i + 1) % A.length; for (const p of [A[i], A[q], B[q], A[i], B[q], B[i]]) pos.push(p.x, p.y, p.z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); k.add(g, profile[j][2]); }
    return k.done();
  }
  // Muitas cópias de um modelo, separadas em setores para a câmera pular o que está fora da vista
  function many(group, geo, mat, list, shadow, reach = 0) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), sectors = {};
    for (const o of list) { const a = Math.floor((Math.atan2(o.p[2], o.p[0]) / Math.PI + 1) * 6) % 12; (sectors[a] ||= []).push(o); }
    for (const part of Object.values(sectors)) {
      const m = new THREE.InstancedMesh(geo, mat, part.length);
      part.forEach((o, i) => { m.setMatrixAt(i, M.compose(V(...o.p), q.setFromAxisAngle(up, o.yaw || 0), Array.isArray(o.s) ? V(...o.s) : V(1, 1, 1).multiplyScalar(o.s || 1))); m.setColorAt(i, C(o.c || '#ffffff')); });
      m.castShadow = m.receiveShadow = !!shadow; m.computeBoundingSphere(); m.boundingSphere.radius += reach; group.add(m);
    }
  }
  function sign(text, w, h, bg, fg) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 512, c.height); let s = c.height * 0.72; x.font = `400 ${s}px "Lilita One",Impact,sans-serif`; s *= Math.min(1, 470 / x.measureText(text).width); x.font = `400 ${s}px "Lilita One",Impact,sans-serif`;
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, c.height * 0.54); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  }

  function build(name) {
    const v = Terrain.get(name), mood = MOOD[name], group = new THREE.Group(), big = name === 'show' || name === 'race', add = (g, m = paint, cast = false) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };
    group.add(sky(mood));

    // Terra, em blocos para a câmera desenhar só o que vê
    const { x0, z0, nx, nz, cell, y } = v.grid, lo = C(mood.dirt[0]), hi = C(mood.dirt[1]), grass = C('#a9bd5c'), grassHi = C('#c5cf72'), cut = C('#c9a06a'), mud = C('#6f4334'), STEP = 44;
    const tint = (x, z, h, i, j) => {
      const w = 0.5 + 0.28 * Math.sin(x * 0.045 + Math.sin(z * 0.06) * 2) + 0.22 * Math.sin(z * 0.11 - x * 0.03) + (((Math.sin(i * 127.1 + j * 311.7) * 43758.5) % 1) * 0.07);
      const c = lo.clone().lerp(hi, clamp(w * 0.7 + 0.12, 0, 1));
      const hill = v.mounds ? smooth(0.2, 2.5, h) * (v.bank && v.wall(x, z).d < 30 ? 0.4 : 1) : 0; if (hill) c.lerp(mud, hill * 0.62);
      if (v.track) { const t = v.track.project(x, z).t; for (const J of v.jumps) { let a = Math.abs(t - J.t); a = Math.min(a, v.track.length - a); const top = smooth(J.flat / 2 + J.up * 0.9, J.flat / 2, a); if (top) c.lerp(mud, top * 0.5); } }
      if (v.track) { const s = Math.abs(v.track.project(x, z).s) - v.track.width / 2, inCut = Math.abs(x) < v.cut.w / 2 && Math.abs(z) < 50; if (s > 1) c.lerp(inCut ? cut : grass.clone().lerp(grassHi, clamp(w, 0, 1)), inCut ? 0.7 : smooth(3, 9, s)); }
      return c;
    };
    for (let J = 0; J < nz - 1; J += STEP) for (let I = 0; I < nx - 1; I += STEP) {
      const w = Math.min(STEP, nx - 1 - I) + 1, d = Math.min(STEP, nz - 1 - J) + 1, pos = [], col = [], idx = [];
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const gi = I + i, gj = J + j, h = y[gj * nx + gi], x = x0 + gi * cell, z = z0 + gj * cell, c = tint(x, z, h, gi, gj); pos.push(x, h, z); col.push(c.r, c.g, c.b); if (i < w - 1 && j < d - 1) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); add(g, ground, v.name !== 'jump');
    }
    const kit = new Kit(), bill = (text, w, ht, p, yaw, bg = '#34303f', fg = '#ffc83d') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), sign(text, w, ht, bg, fg)); m.position.set(...p); m.rotation.y = yaw; group.add(m); };
    // Faixas de cal que acompanham o relevo
    const chalk = [];
    const line = (path, w) => { for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, ox = -(bz - az) / l * w / 2, oz = (bx - ax) / l * w / 2, P = (x, z) => [x, v.height(x, z) + 0.22, z], a = P(ax + ox, az + oz), b = P(ax - ox, az - oz), c = P(bx + ox, bz + oz), d = P(bx - ox, bz - oz); chalk.push(...a, ...c, ...b, ...b, ...c, ...d); } };
    const straight = (ax, az, bx, bz, w = 1.6) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5); line(Array.from({ length: n + 1 }, (_, i) => [ax + (bx - ax) * i / n, az + (bz - az) * i / n]), w); };
    for (const m of v.mounds || []) { const c = Math.cos(m.yaw || 0), s = Math.sin(m.yaw || 0), P = (a, b) => [m.x + a * c - b * s, m.z + a * s + b * c]; for (const b of [-m.w / 2 + 2, m.w / 2 - 2]) { straight(...P(-m.flat / 2 - m.up, b), ...P(-m.flat / 2 - 1, b)); if (m.down > 20) straight(...P(m.flat / 2 + 1, b), ...P(m.flat / 2 + m.down, b)); } }
    if (v.track) {
      const T = v.track; for (const side of [-1, 1]) line(Array.from({ length: Math.round(T.length / 3) + 1 }, (_, i) => { const p = T.at(i * T.length / Math.round(T.length / 3)), s = side * (T.width / 2 - 1.5); return [p.x - p.dz * s, p.z + p.dx * s]; }), 1.7);
      for (let i = 0; i < 15; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { const p = T.at(j * 4), s = -28 + i * 4; line([[p.x - p.dz * s, p.z + p.dx * s], [p.x + p.dx * 4 - p.dz * s, p.z + p.dz * 4 + p.dx * s]], 4); }
    }
    if (name === 'jump') for (let m = 10; m <= 130; m += 10) { const x = v.lip + m * 3; straight(x, -v.hz + 6, x, v.hz - 6, m % 50 ? 1 : 2.4); for (const s of [-1, 1]) { bill(m + ' m', 13, 6, [x, 11, s * (v.hz - 5)], s < 0 ? 0 : Math.PI, m % 50 ? '#2f6fc4' : '#d8344a', '#ffffff'); bar(kit, [x, 0, s * (v.hz - 4.6)], [x, 9, s * (v.hz - 4.6)], 0.5, '#4a4a63', 6); } }
    if (chalk.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(chalk, 3)); g.computeVertexNormals(); add(g, new THREE.MeshLambertMaterial({ color: '#f7efe0', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }

    // Muro, corredor e arquibancadas
    const floor = v.bank ? 15 : v.track ? 9 : 0, wallTop = floor + 8, rows = big ? 9 : name === 'jump' ? 4 : 5, seats = ['#c9423c', '#b23636'], prof = [[0, floor - 6, '#e9dfc8'], [0, wallTop - 1.2, '#ff8a3c'], [0.2, wallTop, '#ff8a3c'], [2, wallTop, '#5a5568']];
    let o = 8, h = wallTop + 3; prof.push([o, wallTop, '#6f86b8'], [o, h, '#8a92b0']); const tiers = [];
    for (let r = 0; r < rows; r++) { tiers.push([o + 3.4, h]); prof.push([o + 5, h, seats[r % 2]]); o += 5; h += 3; prof.push([o, h, '#b8b4c4']); }
    if (big) { prof.push([o + 4, h, '#efe6d2'], [o + 4, h + 9, '#4b6fae'], [o + 4, h + 12, '#8a92b0']); o += 4; h += 12; for (let r = 0; r < 6; r++) { tiers.push([o + 3.4, h]); prof.push([o + 5, h, seats[r % 2]]); o += 5; h += 3.6; prof.push([o, h, '#b8b4c4']); } }
    prof.push([o + 5, h, '#efe6d2'], [o + 5, h + 5, '#efe6d2'], [o + 7, h + 5, '#d8ccb6'], [o + 7, -4, '#d8ccb6']);
    const stands = add(ring(v, prof), paint.clone()); stands.material.side = THREE.DoubleSide;
    const near = [], far = [], shirts = ['#d8344a', '#d8344a', '#a8283f', '#2f5fae', '#2f5fae', '#274a8a', '#f2c14a', '#f3ead6'];
    tiers.forEach(([off, ty], r) => around(v, off, r < 2 ? 5.4 : 6).forEach(([x, z, nx, nz], i) => { if (rnd() < 0.16 || i % 22 === 0) return; (r < 2 ? near : far).push({ p: [x + (rnd() - 0.5), ty, z + (rnd() - 0.5)], yaw: Math.atan2(nx, nz) , s: 1.05 + rnd() * 0.25, c: shirts[Math.floor(rnd() * shirts.length)] }); }));
    many(group, Models.fan(true), crowd, near, false, 4); many(group, Models.fan(false), crowd, far, false, 4);

    // Placas no muro, viradas para a arena
    const ads = [['MONSTER MALUCO', '#2f6fc4', '#ffffff'], ['LAMA & CIA', '#ffc83d', '#34303f'], ['TURBO JÁ!', '#d8344a', '#ffffff'], ['PNEU GIGANTE', '#2f6fc4', '#ffc83d']], spots = around(v, -0.15, 34);
    ads.forEach(([t, bg, fg], a) => many(group, new THREE.PlaneGeometry(27, 4.6), sign(t, 27, 4.6, bg, fg), spots.filter((_, i) => i % ads.length === a).map(([x, z, nx, nz]) => ({ p: [x, floor + 4, z], yaw: Math.atan2(-nx, -nz) }))));

    // Holofotes, bandeiras e jatos de fogo
    const tower = new Kit(), lamp = new Kit(), flags = new Kit(), jets = [];
    const posts = around(v, o + 12, (v.hx + v.hz) / (big ? 1.6 : 1.2)), H = h + 46;
    for (const [x, z, nx, nz] of posts) { const yaw = Math.atan2(nx, nz); bar(tower, [x, 0, z], [x, H, z], 2, '#6f7590', 8); for (const s of [-1, 1]) bar(tower, [x + nz * 6 * s, 0, z - nx * 6 * s], [x, H * 0.6, z], 1, '#6f7590', 6); tower.add(box(30, 15, 2), '#4a4a63', [x, H, z], [0.0, yaw, 0]); for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) { const u = -11 + a * 5.5; lamp.add(tube(2.2, 1, 10), '#fffbe0', [x + Math.cos(yaw) * u - nx * 1.6, H - 3.5 + b * 7, z - Math.sin(yaw) * u - nz * 1.6], [Math.PI / 2, yaw, 0, 'YXZ']); } }
    add(tower.done()); add(lamp.done(), glow);
    around(v, 5, 44).forEach(([x, z, nx, nz], i) => { bar(flags, [x, wallTop, z], [x, wallTop + 13, z], 0.3, '#efe6d2', 6); const yaw = Math.atan2(nx, nz), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 7, -2.2, 0.8, 0, -4.4, 0, 0, 0, 0, 0, -4.4, 0, 7, -2.2, 0.8], 3)); flags.add(g, ['#ffc83d', '#d8344a', '#2f6fc4'][i % 3], [x, wallTop + 13, z], [0, yaw, 0]); });
    around(v, -5, v.hx * 0.62).forEach(([x, z]) => { const g = v.height(x, z); flags.add(tube(1.3, 2.4, 10, 1), '#4a4a63', [x, g + 1, z]); jets.push(V(x, g + 2.4, z)); });

    // Lado de fora: campo, morros, árvores e pedras no estilo das fotos
    const field = new THREE.CircleGeometry(1400, 48); field.rotateX(-Math.PI / 2); const out = new THREE.Mesh(field, new THREE.MeshLambertMaterial({ color: name === 'stunt' ? '#c9b96a' : '#b3c765' })); out.position.y = -4.5; group.add(out);
    const trees = [[], [], []], rocks = [], tufts = [], hills = [];
    around(v, o + 60, 30).forEach(([x, z, nx, nz]) => { const d = rnd() * 150, s = 1.6 + rnd() * 1.6; trees[Math.floor(rnd() * 3)].push({ p: [x + nx * d, -5, z + nz * d], yaw: rnd() * 6.3, s }); if (rnd() < 0.35) rocks.push({ p: [x + nx * d * 0.5 + 14, -3, z + nz * d * 0.5], yaw: rnd() * 6.3, s: 8 + rnd() * 16, c: '#8f93b8' }); });
    around(v, 420, 190).forEach(([x, z]) => hills.push({ p: [x, -30, z], yaw: rnd() * 6, s: [120 + rnd() * 90, 80 + rnd() * 90, 120 + rnd() * 90], c: ['#8fae66', '#a5bd76', '#c09a78'][Math.floor(rnd() * 3)] }));
    trees.forEach((l, i) => many(group, Models.tree(i), paint, l)); many(group, Models.rock(), paint, rocks); many(group, Models.rock(), paint, hills);

    // Coisas de cada lugar
    for (const [x, z] of v.doors || []) { const w = v.wall(x, z), yaw = Math.atan2(w.x, w.z), px = x - w.x * (w.d - 0.5), pz = z - w.z * (w.d - 0.5); kit.add(box(20, 11, 1.5), '#2a2438', [px, 5, pz], [0, yaw, 0]); kit.add(box(23, 2, 2.4), '#ffc83d', [px, 11, pz], [0, yaw, 0]); }
    if (name === 'show') { // carros velhos dormindo entre as rampas, só de enfeite no pé do morro
      const wreckAt = [[-9, -47, 0.5], [6, -50, 1.8], [-20, 7, 2.4], [18, 9, 0.9]], colors = ['#c9705a', '#8fae66', '#e0a13a', '#7a8fb8'];
      wreckAt.forEach(([x, z, yaw], i) => { const m = new THREE.Mesh(Models.car('comum', colors[i], true), paint); m.position.set(x, v.height(x, z) - 0.4, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; group.add(m); });
      bill('MONSTER TRUCK MALUCO', 120, 15, [0, h - 40 + 22, -v.hz - 8 - 45 - 3], 0);
    }
    if (v.track) {
      const T = v.track, arch = (t, text) => { const p = T.at(t), yaw = Math.atan2(-p.dx, -p.dz), L = s => [p.x - p.dz * s, p.z + p.dx * s]; for (const s of [-36, 36]) { const [x, z] = L(s); bar(kit, [x, 0, z], [x, 34, z], 2.2, '#d8344a', 10); kit.add(Models.ball(3), '#ffc83d', [x, 35, z]); } const [a, b] = [L(-36), L(36)]; bar(kit, [a[0], 32, a[1]], [b[0], 32, b[1]], 1.2, '#4a4a63'); bar(kit, [a[0], 24, a[1]], [b[0], 24, b[1]], 1.2, '#4a4a63'); bill(text, 60, 8.4, [p.x - p.dx * 1.4, 28, p.z - p.dz * 1.4], yaw); bill(text, 60, 8.4, [p.x + p.dx * 1.4, 28, p.z + p.dz * 1.4], yaw + Math.PI); };
      arch(6, 'LARGADA');
      v.gates.forEach((t, i) => { if (!i) return; const p = T.at(t); for (const s of [-33, 33]) { const x = p.x - p.dz * s, z = p.z + p.dx * s, g = v.height(x, z); bar(kit, [x, g - 2, z], [x, g + 11, z], 0.5, '#f3ead6', 6); const f = new THREE.ConeGeometry(2.4, 6, 4); kit.add(f, i % 2 ? '#ffc83d' : '#d8344a', [x, g + 9, z], [0, 0, s < 0 ? -Math.PI / 2 : Math.PI / 2]); } });
      // Setas nas curvas fechadas
      for (let t = 0; t < T.length; t += 26) { const b = T.bend(t); if (Math.abs(b) < 0.009) continue; const p = T.at(t), s = -Math.sign(b) * (T.width / 2 + 5), x = p.x - p.dz * s, z = p.z + p.dx * s, g = v.height(x, z); if (v.wall(x, z).d < 1) continue; bill(b > 0 ? '› ›' : '‹ ‹', 11, 6, [x, g + 5, z], Math.atan2(-p.dx, -p.dz), '#ffc83d', '#34303f'); bar(kit, [x, g - 2, z], [x, g + 2.4, z], 0.5, '#4a4a63', 6); }
      bill('ATALHO', 26, 7, [0, 26, 97], 0, '#d8344a', '#ffffff'); for (const s of [-16, 16]) bar(kit, [s, 0, 97], [s, 30, 97], 0.8, '#4a4a63', 8);
      for (let i = 0; i < 900; i++) { const x = (rnd() - 0.5) * 2 * (v.hx - 12), z = (rnd() - 0.5) * 2 * (v.hz - 12); if (v.wall(x, z).d < 4 || Math.abs(T.project(x, z).s) < T.width / 2 + 10 || (Math.abs(x) < 26 && Math.abs(z) < 60)) continue; tufts.push({ p: [x, v.height(x, z), z], yaw: rnd() * 6, s: 0.9 + rnd() * 0.8 }); }
    }
    if (kit.p.length) add(kit.done(), paint, true); add(flags.done());
    if (tufts.length) many(group, Models.tuft(), paint, tufts);
    return { name, v, group, mood, jets, sky: group.children[0] };
  }
  const cache = {};
  return { get: n => (cache[n] ||= build(n)), clock, party, paint, MOOD };
})();
