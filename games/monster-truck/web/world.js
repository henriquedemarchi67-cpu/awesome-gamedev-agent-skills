// O lugar: faixa da estrada com paredão e precipício, serra real em volta, mata, cascatas, névoa, placas e pórticos.
const World = (() => {
  const { M, W, VERGE, LENGTH, DS, level, left, right, profile, bend, natural, carve, wave, hash, ease } = Road, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils;
  const CH = 100 * M, COUNT = Math.ceil(LENGTH / CH), group = new THREE.Group(), tmp = V(), at = (s, u) => Road.point(s, u, tmp);

  // Quanto dá para abrir de cada lado sem a malha se dobrar na curva
  const openL = new Float32Array(Road.N), openR = new Float32Array(Road.N);
  for (const [arr, sg, full] of [[openL, -1, 95], [openR, 1, 62]]) { const a = new Float32Array(Road.N); for (let i = 0; i < Road.N; i++) { let k = 0; for (let j = -8; j <= 8; j++) k = Math.max(k, sg * bend((i + j) * DS)); a[i] = Math.min(full * M, 0.82 / Math.max(k, 1e-6)); } for (let i = 0; i < Road.N; i++) { let t = 0; for (let j = -6; j <= 6; j++) t += a[clamp(i + j, 0, Road.N - 1)]; arr[i] = t / 13; } }
  const pick = (arr, s) => { const f = clamp(s / DS, 0, Road.N - 1.001), i = Math.floor(f); return lerp(arr[i], arr[i + 1], f - i); };
  const land = (s, u) => { const p = at(s, u); return natural(p.x, p.z); }; // altitude real naquele ponto
  const crest = s => clamp(land(s, W + 25 * M) - level(s), 10 * M, 34 * M) * (0.75 + 0.5 * wave(s / (23 * M), 11)) + 2 * M;
  const bulge = (s, h) => ((wave(s / (9 * M) + 0.35 * wave(h / (7 * M), 12), 13) - 0.5) * 3.2 + (wave(s / (3.4 * M), 14) - 0.5) * 1.1 + (wave(h / (4.5 * M) + s / (60 * M), 15) - 0.5) * 2) * M;
  const wallU = (s, h) => right(s) + 1.2 + h * 0.15 + Math.max(0, bulge(s, h) * ease(h / (5 * M)) + 0.5 * M * ease(h / (2 * M)));
  const dropU = (s, d) => -left(s) - VERGE - d * 0.385 - bulge(s + 40 * M, d) * 0.55 * ease(d / (6 * M));
  const FACE = [0, 0.03, 0.08, 0.16, 0.27, 0.4, 0.55, 0.72, 0.88, 1], DROP = [1.2, 3, 6, 10, 16, 24, 34, 45], LANE = [-1, -0.97, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1];
  const COLS = 6 + DROP.length + 2 + LANE.length + FACE.length + 5;
  // Uma fatia da estrada, da esquerda para a direita: posição, arco, u, pesos e sombra
  function row(s) {
    const y = level(s), wl = left(s), wr = right(s), g = Road.gapAt(s), L = pick(openL, s), RR = pick(openR, s), out = [], top = crest(s), lowL = profile(s, -wl - VERGE), push = (u, h, a, b, c, ao = 1) => out.push({ u, h, a, b, c, ao }), wetAt = Road.falls.reduce((w, f) => Math.max(w, Math.exp(-(((s - f.s) / (9 * M)) ** 2))), 0);
    const dropEnd = Math.max(dropU(s, 45 * M), -L), base = Math.min(lowL, y) - y;
    for (const t of [1, 1, 0.75, 0.5, 0.28, 0.12]) { const u = lerp(dropEnd, -L, t), h = carve(land(s, u), y, u) + 2.5 * M * t; push(u, Math.min(h, y - 40 * M) - (out.length ? 0 : 30 * M), 0, 0.15, 1, 0.9); }
    for (let i = DROP.length - 1; i >= 0; i--) { const d = DROP[i] * M, n = wave(s / (13 * M), 16 + i); push(Math.max(dropU(s, d), -L), Math.min(y - d, y + base - i * 0.6 * M), 0, 0.75 + 0.5 * n, 0.95 - n * 0.9 + (i < 2 ? 0.5 : 0), 0.78 + 0.22 * ease(1 - i / 8)); }
    push(-wl - VERGE, lowL, 0, g ? 1 : 0.15, g ? 0 : 1, g ? 0.5 : 1); push(-wl - VERGE * 0.5, profile(s, -wl - VERGE * 0.5), 0.1, g ? 1 : 0, g ? 0 : 1, g ? 0.5 : 1);
    for (const k of LANE) { const u = k < 0 ? k * wl : k * wr, e = Math.abs(k); push(u, profile(s, u), g ? 0 : 1.1 - ease((e - 0.78) / 0.22) * 0.85, g ? 1 : 0, g ? 0 : ease((e - 0.8) / 0.2) * 0.75, g ? 0.45 : k > 0.9 ? 0.72 : 1); }
    for (const f of FACE) { const h = f * top, n = wave(s / (11 * M) + f * 2, 30) * 0.6 + wave(s / (4 * M), 31 + Math.round(f * 9)) * 0.4; push(Math.min(wallU(s, h), RR), (f ? y : profile(s, wr)) + h + (f ? 0 : 0.3), 0, 1, clamp(n * 1.5 - 0.42 + f * 0.35, 0, 1), 0.55 + 0.45 * ease(h / (6 * M))); }
    const u1 = Math.min(wallU(s, top), RR);
    for (const t of [0.12, 0.35, 0.65, 1, 1]) { const u = lerp(u1, Math.max(RR, u1 + 1), t), last = out.length === COLS - 1; push(u, lerp(y + top + 1.5 * M, land(s, u) + 3 * M, ease(t * 1.4)) - (last ? 25 * M : 0), 0, 0.1, 1); }
    let arc = 0; const res = []; out.forEach((o, i) => { const p = at(s, o.u); if (i) { const q = out[i - 1]; arc += Math.hypot(o.u - q.u, o.h - q.h); } res.push([p.x, o.h, p.z, arc / M, o.u / M, o.a, o.b, o.c, wetAt * (Math.abs(o.u) < W + 8 * M ? 1 : 0), o.ao]); });
    const mid = res[6 + DROP.length + 2 + 6][3]; for (const r of res) r[3] -= mid; return res;
  }
  function ribbon(stations, s0) { // malha a partir das fatias; a primeira e a última só servem para a luz emendar
    const rows = stations.map(row), n = rows.length, C = COLS, pos = [], nor = [], way = [], mat = [], col = [], idx = [], a = V(), b = V(), base = Math.floor(s0 / (400 * M) + 1e-6) * 400 * M;
    const P = (r, c, o) => o.fromArray(rows[r][c]);
    for (let r = 1; r < n - 1; r++) for (let c = 0; c < C; c++) {
      const q = rows[r][c], x = V(), y = V(); P(r + 1, c, a).sub(P(r - 1, c, b)); x.copy(a); P(r, Math.min(c + 1, C - 1), a).sub(P(r, Math.max(c - 1, 0), b)); y.copy(a); y.cross(x).normalize(); if (y.y < -0.25) y.y = -0.25;
      pos.push(q[0], q[1], q[2]); nor.push(y.x, y.y, y.z); way.push((stations[r] - base) / M, q[3], q[4]); mat.push(q[5], q[6], q[7], q[8]); col.push(q[9], q[9], q[9]);
      if (r < n - 2 && c < C - 1) { const i = (r - 1) * C + c; idx.push(i, i + 1, i + C, i + 1, i + C + 1, i + C); }
    }
    const g = new THREE.BufferGeometry(), f = (k, v, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); f('position', pos, 3); f('normal', nor, 3); f('way', way, 3); f('mat', mat, 4); f('color', col, 3); g.setIndex(idx); g.computeBoundingSphere(); return g;
  }
  const stationsFor = (i, step) => { const a = i * CH, b = Math.min(a + CH, LENGTH), l = [a - step, b + step]; for (let s = a; s < b - 0.01; s += step) l.push(s); l.push(b); for (const g of Road.gaps) for (const e of [g.a - 0.05, g.a + 1, g.a + 9, g.b - 9, g.b - 1, g.b + 0.05]) if (e > a + 0.02 && e < b - 0.02) l.push(e); return l.sort((x, y) => x - y); };

  // ---------------------------------------------------------------- mata
  const card = (() => { const p = [], n = [], uv = [], idx = []; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), lean = 0.12 * (k - 1); for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { p.push(x * c - s * lean * y, y, x * s + c * lean * y); const m = V(x * c * 1.3, 0.35 + y * 0.9, x * s * 1.3).normalize(); n.push(m.x, m.y, m.z); uv.push(x + 0.5, y); } const o = k * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
  const KIND = { grass: [0, 1], fern: [1, 1], bush: [2, 1], tree: [0, 0], vine: [1, 0], broad: [2, 0] }; // célula da folha de recortes
  function plants(i, thin) {
    const a = i * CH, len = Math.min(CH, LENGTH - a), list = []; let k = i * 1000; const r = () => hash(k++, 40), rr = (x, y) => x + (y - x) * r();
    const put = (kind, s, u, h, w, t, tint = r()) => { const p = at(s, u); list.push([kind, p.x, h, p.z, w * M, t * M, tint]); }, many = (n, f) => { for (let j = 0; j < n * thin * len / CH; j++) f(a + r() * len); };
    many(210, s => { if (Road.gapAt(s)) return; const u = -left(s) - VERGE * rr(-0.35, 1.25); put('grass', s, u, profile(s, Math.max(u, -left(s) - VERGE)) - 0.3, rr(0.9, 1.7), rr(0.45, 1.05)); });
    many(46, s => { if (Road.gapAt(s)) return; const u = -left(s) - VERGE * rr(0.3, 1.4); put(r() < 0.6 ? 'fern' : 'broad', s, u, profile(s, Math.max(u, -left(s) - VERGE)) - 0.6, rr(1.2, 2.2), rr(0.7, 1.3)); });
    many(110, s => { if (Road.gapAt(s)) return; const u = right(s) + rr(-0.5, 2.2); put(r() < 0.72 ? 'grass' : 'fern', s, u, level(s) - 0.3, rr(0.9, 1.8), rr(0.4, 1)); });
    many(64, s => { const h = crest(s) * rr(0.2, 1), t = rr(2, 7.5); put('vine', s, wallU(s, h) - 0.5, level(s) + h - t * M * 0.85, rr(1.1, 2.6), t); });
    many(120, s => { const h = crest(s) * rr(0.06, 1) ** 0.8; put(['bush', 'fern', 'broad', 'bush'][Math.floor(r() * 4)], s, wallU(s, h) - 0.2, level(s) + h - 2, rr(1.6, 4), rr(1.2, 3)); });
    many(70, s => { const top = crest(s), u = lerp(wallU(s, top), pick(openR, s), rr(0, 0.9)), t = rr(5, 11); if (u > pick(openR, s)) return; put(r() < 0.75 ? 'tree' : 'bush', s, u, lerp(level(s) + top, land(s, u), ease((u - W) / (35 * M))) - 1.5 * M, t * rr(0.9, 1.2), t); });
    many(90, s => { const d = rr(1, 45) * M, u = dropU(s, d); if (u < -pick(openL, s)) return; put(r() < 0.3 ? 'vine' : 'bush', s, u + 0.5, level(s) - d - (r() < 0.3 ? 3 : 1) * M, rr(2, 5), rr(1.8, 4.5)); });
    many(120, s => { const L = pick(openL, s), u = lerp(dropU(s, 42 * M), -L, r()); if (u < -L) return; const t = rr(6, 13), y = level(s); put('tree', s, u, Math.min(carve(land(s, u), y, u) + 2 * M, y - 38 * M) - 2 * M, t * rr(0.9, 1.25), t); });
    const g = card.clone(), leaf = new Float32Array(list.length * 3), mesh = new THREE.InstancedMesh(g, Fx.leaves, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach(([kind, x, y, z, w, h, tint], j) => { m.compose(tmp.set(x, y, z), q.setFromEuler(e.set(0, hash(j, i) * 6.28, 0)), V(w, h, kind === 'vine' ? w * 0.5 : w)); mesh.setMatrixAt(j, m); leaf.set([...KIND[kind], tint], j * 3); });
    g.setAttribute('leaf', new THREE.InstancedBufferAttribute(leaf, 3)); mesh.customDepthMaterial = Fx.leafShade; mesh.receiveShadow = true; mesh.castShadow = true; mesh.computeBoundingSphere(); return mesh;
  }

  // ---------------------------------------------------------------- cascata: do alto do paredão até a estrada, e escorre para o abismo
  function cascade(f) {
    const g = new THREE.Group(), w = (3.4 + 3 * hash(f.s)) * M, top = crest(f.s) + 6 * M, y = level(f.s), sheet = (pts, wide) => { const pos = [], uv = [], idx = []; let len = 0; pts.forEach(([u, h, k = 1], i) => { if (i) len += Math.hypot(u - pts[i - 1][0], h - pts[i - 1][1]); for (const sd of [0, 1]) { const p = at(f.s + (sd - 0.5) * wide * k, u); pos.push(p.x, h, p.z); uv.push(sd, len / (12 * M)); } if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); } }); const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); const o = new THREE.Mesh(m, Fx.water); o.renderOrder = 2; g.add(o); };
    const over = right(f.s) - 3, fall = z => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [lerp(wallU(f.s, crest(f.s)) + 2 * M, over - z, ease(Math.min(t * 3, 1))), lerp(y + top, y - 1, t ** 1.25), 0.7 + 0.4 * t]; });
    sheet(fall(0), w); sheet(fall(1.4), w * 0.6);
    const wl = left(f.s); sheet([[-wl - VERGE * 0.6, level(f.s) + 0.25], [dropU(f.s, 3 * M) - 1, y - 3 * M], [dropU(f.s, 14 * M) - 3, y - 14 * M, 1.2], [dropU(f.s, 30 * M) - 5, y - 32 * M, 1.5], [dropU(f.s, 45 * M) - 7, y - 50 * M, 1.8]], w * 0.7); return g;
  }

  // ---------------------------------------------------------------- serra real em volta
  const tiles = [];
  function hills() {
    const { nx, ny, cell, west, north } = Road, Y = new Float32Array(nx * ny), T = 32;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) Y[j * nx + i] = Road.cellY(i, j);
    const near = new Map(); for (let i = 0; i < Road.N; i += 2) { const a = Math.round((Road.X[i] - west) / cell), b = Math.round((Road.Z[i] - north) / cell); for (let p = -11; p <= 11; p++) for (let q = -11; q <= 11; q++) { const x = west + (a + p) * cell, z = north + (b + q) * cell, k = (b + q) * nx + a + p, d = (x - Road.X[i]) ** 2 + (z - Road.Z[i]) ** 2, o = near.get(k); if (!o || d < o[0]) near.set(k, [d, i, x, z]); } }
    for (const [k, [, i, x, z]] of near) { const s = i * DS, dx = x - Road.X[i], dz = z - Road.Z[i], u = -dx * Road.TZs[i] + dz * Road.TXs[i], y = level(s), al = Math.abs(dx * Road.TXs[i] + dz * Road.TZs[i]); if (al > 60 * M) continue; let h = carve(Y[k], y, u); if (u < 0 && -u < pick(openL, s) * 0.85) h = Math.min(h - 14 * M, y - 48 * M); if (u >= 0 && u < 24 * M) h = Math.min(h, y - 14 * M); else if (u >= 0 && u < pick(openR, s) * 0.8) h -= 6 * M; Y[k] = h; }
    const H = (i, j) => Y[clamp(j, 0, ny - 1) * nx + clamp(i, 0, nx - 1)];
    for (let tj = 0; tj < ny - 1; tj += T) for (let ti = 0; ti < nx - 1; ti += T) {
      const w = Math.min(T, nx - 1 - ti), h = Math.min(T, ny - 1 - tj), pos = [], nor = [], idx = [], n = V();
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const a = ti + i, b = tj + j; pos.push(west + a * cell, H(a, b), north + b * cell); n.set(H(a - 1, b) - H(a + 1, b), 2 * cell, H(a, b - 1) - H(a, b + 1)).normalize(); nor.push(n.x, n.y, n.z); if (i < w && j < h) { const o = j * (w + 1) + i; idx.push(o, o + w + 1, o + 1, o + 1, o + w + 1, o + w + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const t = new THREE.Mesh(g, Fx.hills); tiles.push(t); group.add(t);
    }
  }

  // ---------------------------------------------------------------- clima de cada trecho, misturado aos poucos
  const MOOD = [ // topo do céu, horizonte, névoa, densidade, sol, força, luz do céu, nuvens, chuva, molhado, farol, quente, frio, exposição
    { top: '#9fb0b8', low: '#dfe5e4', fog: '#cfd8d8', dens: 0.0007, sun: '#fff1dc', pow: 1.7, hemi: 1.5, cover: 1.2, rain: 1, wet: 0.5, lamp: 0.5, warm: [1.02, 1, 0.97], cool: [0.93, 1, 1.05], expo: 1.02 },
    { top: '#7f9db2', low: '#dbe3e1', fog: '#c3d0d2', dens: 0.00026, sun: '#fff0d6', pow: 3.3, hemi: 1.35, cover: 0.85, rain: 0.25, wet: 0.38, lamp: 0.25, warm: [1.03, 1, 0.96], cool: [0.93, 1, 1.05], expo: 1.02 },
    { top: '#2f6fb5', low: '#b9d3e2', fog: '#9dbdd0', dens: 0.000085, sun: '#fff0d2', pow: 5, hemi: 1.15, cover: 0.5, rain: 0, wet: 0.14, lamp: 0, warm: [1.04, 1, 0.95], cool: [0.92, 0.99, 1.07], expo: 1 },
    { top: '#4a86bb', low: '#d8e0de', fog: '#bccdd1', dens: 0.00012, sun: '#ffeaca', pow: 4.6, hemi: 1.2, cover: 0.62, rain: 0, wet: 0.2, lamp: 0, warm: [1.05, 1, 0.94], cool: [0.92, 0.99, 1.07], expo: 1 },
    { top: '#4b7fae', low: '#ecd9bd', fog: '#d6c9b2', dens: 0.00011, sun: '#ffdca6', pow: 5, hemi: 1.1, cover: 0.5, rain: 0, wet: 0.1, lamp: 0, warm: [1.08, 1, 0.9], cool: [0.9, 0.98, 1.1], expo: 1 },
    { top: '#56749f', low: '#f6cd9a', fog: '#dfb78d', dens: 0.00012, sun: '#ffc27a', pow: 4.9, hemi: 1.05, cover: 0.55, rain: 0, wet: 0.08, lamp: 0.3, warm: [1.1, 1, 0.86], cool: [0.88, 0.97, 1.13], expo: 1 },
  ].map(m => ({ ...m, top: new THREE.Color(m.top), low: new THREE.Color(m.low), fog: new THREE.Color(m.fog), sun: new THREE.Color(m.sun) }));
  const now = { top: new THREE.Color(), low: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), warm: [1, 1, 1], cool: [1, 1, 1] };
  function weather(s) { const f = clamp(s / LENGTH * MOOD.length - 0.5, 0, MOOD.length - 1), i = Math.min(Math.floor(f), MOOD.length - 2), t = ease((f - i - 0.25) / 0.5), a = MOOD[i], b = MOOD[i + 1]; for (const k of ['top', 'low', 'fog', 'sun']) now[k].lerpColors(a[k], b[k], t); for (const k of ['dens', 'pow', 'hemi', 'cover', 'rain', 'wet', 'lamp', 'expo']) now[k] = lerp(a[k], b[k], t); for (const k of ['warm', 'cool']) now[k] = a[k].map((v, j) => lerp(v, b[k][j], t)); now.key = t > 0.5 ? i + 1 : i; return now; }

  // Bancos de névoa que passam no vale, e a garoa
  const clouds = [], rain = (() => { const n = 500, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1)); const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: Fx.u.uTime, k: { value: 0 }, eye: { value: V() } }, vertexShader: 'attribute float end; uniform float uTime; uniform vec3 eye; varying float a; void main(){ vec3 b = vec3(90., 60., 90.), p = mod(position * b - eye - vec3(0., uTime * 95., 0.), b) - b * .5 + eye; p.y += end * 2.2; a = end; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform float k; varying float a; void main(){ gl_FragColor = vec4(vec3(.85, .9, .93), k * .3 * (.3 + a)); }' })); m.frustumCulled = false; m.renderOrder = 4; return m; })();
  function mistBanks() { const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: Fx.tex.puff }, c: { value: now.fog }, k: { value: 1 } }, vertexShader: 'attribute vec4 seed; varying vec2 vUv; varying float a; void main(){ vUv = uv; vec4 o = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); vec4 q = viewMatrix * o; float l = -q.z; a = seed.w * smoothstep(250., 1100., l); q.xy += position.xy * seed.xy; gl_Position = projectionMatrix * q; }', fragmentShader: 'uniform sampler2D t; uniform vec3 c; uniform float k; varying vec2 vUv; varying float a; void main(){ gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(.34))), .4) * 1.15, texture2D(t, vUv).a * a * k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); const n = 36, g = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(n * 4), m = new THREE.InstancedMesh(g, mat, n); for (let i = 0; i < n; i++) { const w = lerp(260, 800, hash(i, 50)) * M; seed.set([w, w * lerp(0.22, 0.4, hash(i, 51)), 0, lerp(0.22, 0.6, hash(i, 52))], i * 4); } g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); m.frustumCulled = false; m.renderOrder = 1; group.add(m); clouds.push(m); }

  // ---------------------------------------------------------------- o que fica perto do caminhão é montado aos poucos
  const near = new Map(), far = [], crowds = []; let dome = null, span = 5;
  // Objetos repetidos e parados: um desenho só para todos do mesmo modelo
  function crowd(geo, mat, list, receive = false) { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); m.castShadow = true; m.receiveShadow = receive; list.forEach((o, i) => m.setMatrixAt(i, o.matrix)); m.computeBoundingSphere(); group.add(m); crowds.push({ m, list }); return m; }
  const placed = (s, p, rot, scale = 1) => ({ s, matrix: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(scale, scale, scale)) });
  // As placas dos pórticos dividem uma textura só; a última faixa é a madeira das laterais
  const ROW = 176, gates = [];
  function words(list) {
    const c = document.createElement('canvas'), n = list.length; c.width = 1024; c.height = ROW * n + 16; const x = c.getContext('2d'); x.fillStyle = '#2b2014'; x.fillRect(0, ROW * n, 1024, 16);
    list.forEach(([text, sub], i) => { const y = i * ROW; x.fillStyle = '#f6c21c'; x.fillRect(0, y, 1024, ROW); x.strokeStyle = '#17170f'; x.lineWidth = 10; x.strokeRect(12, y + 12, 1000, 152); x.fillStyle = '#17170f'; x.textAlign = 'center'; x.font = '800 84px Overpass, "Arial Narrow", sans-serif'; x.fillText(text, 512, y + 92); x.font = '700 42px Overpass, sans-serif'; x.fillText(sub, 512, y + 144); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function furniture() {
    const kinds = { gap: [], slide: [], rock: [] }, posts = [], add = (kind, s, u) => { const p = at(s, u); kinds[kind].push(placed(s, V(p.x, profile(s, u), p.z), new THREE.Euler(0, Road.heading(s) + 0.12, 0), 1.15)); };
    for (const g of Road.gaps) add('gap', g.a - 75 * M, right(g.a - 75 * M) - 1.2); for (const d of Road.slides) add('slide', d.a - 45 * M, right(d.a - 45 * M) - 1.2); for (const r of Road.rocks) add('rock', r.s - 55 * M, right(r.s - 55 * M) - 1.2);
    for (const k in kinds) crowd(Truck.sign(k), Fx.solid, kinds[k]);
    for (const g of Road.gaps) for (const s of [g.a - 1.5, g.b + 1.5]) for (const u of [-left(s) + 1, right(s) - 1]) { const p = at(s, u); posts.push(placed(s, V(p.x, profile(s, u), p.z), new THREE.Euler())); } crowd(Truck.post(), Fx.solid, posts);
    const spots = [...Road.stages.map(t => [t.i ? t.from : 30 * M, `${t.i + 1}. ${t.name.toUpperCase()}`, `${Math.round(Road.altitude(level(t.from))).toLocaleString('pt-BR')} m de altitude`]), [LENGTH - 45 * M, 'CHEGADA', 'Você saiu da Estrada da Morte']], n = spots.length, tall = ROW * n + 16, mat = new THREE.MeshLambertMaterial({ map: words(spots.map(o => [o[1], o[2]])) });
    spots.forEach(([s], i) => {
      const half = (left(s) + right(s)) / 2 + 0.6, mid = (right(s) - left(s)) / 2, g = new THREE.Group(), p = at(s, mid), board = new THREE.BoxGeometry(30, 5.2, 0.5), uv = board.attributes.uv; g.position.set(p.x, profile(s, mid), p.z); g.rotation.y = Road.heading(s);
      board.clearGroups(); for (let j = 0; j < uv.count; j++) if (j >= 16 && j < 20) uv.setY(j, 1 - (i + 1 - uv.getY(j)) * ROW / tall); else uv.setXY(j, 0.5, 8 / tall); // só a frente tem letreiro
      const k = new THREE.Mesh(Truck.gate(half), Fx.solid), t = new THREE.Mesh(board, mat); k.castShadow = t.castShadow = true; t.position.set(0, 29.5, 0.6); t.scale.setScalar(Math.min((half * 2 - 1.5) / 30, 1)); g.add(k, t); group.add(g); gates.push({ s, g });
    });
  }
  // O que os morros escondem de cada trecho já vem calculado (visibility.js); aqui só liga e desliga
  const bits = k => Visible[k].split('|').map(b => Uint8Array.from(atob(b), c => c.charCodeAt(0))), SEEN = { strips: bits('strips'), things: bits('things'), lands: bits('lands') }; let seenKey = '';
  function reveal(a, b) { // a e b: trechos da câmera e do caminhão; sem eles, mostra tudo
    if (!Visible.strips) a = null; const key = a === null ? 'tudo' : a + ',' + b; if (key === seenKey) return; seenKey = key; const on = a === null ? () => true : (k, i) => (SEEN[k][a][i >> 3] | SEEN[k][b][i >> 3]) >> (i & 7) & 1, part = s => Math.min(Math.floor(s / CH), COUNT - 1);
    far.forEach((m, i) => { const g = near.get(i), v = !!on('strips', i); m.visible = v && !g; if (g) { g.children[0].visible = v; for (let j = 1; j < g.children.length; j++) g.children[j].visible = !!on('things', i); } });
    tiles.forEach((m, i) => { m.visible = !!on('lands', i); }); for (const o of gates) o.g.visible = !!on('things', part(o.s));
    // Primeiro os de perto: só eles alcançam a área das sombras, que tem uns 85 m de lado em volta do caminhão
    for (const { m, list } of crowds) { const close = o => a !== null && Math.abs(part(o.s) - b) <= 3; let n = 0; for (const o of list) if (close(o) && on('things', part(o.s))) m.setMatrixAt(n++, o.matrix); const k = n; for (const o of list) if (!close(o) && on('things', part(o.s))) m.setMatrixAt(n++, o.matrix);
      m.castShadow = a === null || k > 0; m.onBeforeShadow = () => { m.count = a === null ? n : k; }; m.onAfterShadow = () => { m.count = n; }; m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }
  }
  const visibleAt = s => seenKey === 'tudo' || !seenKey || seenKey.split(',').some(c => SEEN.things[+c][Math.floor(s / CH) >> 3] >> (Math.floor(s / CH) & 7) & 1);
  function chunk(i) { const g = new THREE.Group(), m = new THREE.Mesh(ribbon(stationsFor(i, DS), i * CH), Fx.strip); m.receiveShadow = m.castShadow = true; g.add(m); g.userData.green = () => { g.add(plants(i, Fx.level === 0 ? 0.55 : Fx.level === 1 ? 0.8 : 1)); g.userData.green = null; }; for (const f of Road.falls) if (f.s >= i * CH && f.s < (i + 1) * CH) g.add(cascade(f)); return g; }
  function drop(i) { const g = near.get(i); group.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); }); near.delete(i); seenKey = ''; }
  return {
    group, now, weather, near, crest, wallU, chunks: COUNT, CH, crowd, placed, far, tiles, ribbonOf: i => ribbon(stationsFor(i, DS), i * CH),
    build() {
      hills(); for (let i = 0; i < COUNT; i++) { const m = new THREE.Mesh(ribbon(stationsFor(i, DS * 5), i * CH), Fx.strip); far.push(m); group.add(m); }
      dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), Fx.skyMat); dome.frustumCulled = false; dome.renderOrder = -1; group.add(dome, rain); mistBanks(); furniture();
    },
    // Um pedaço com mata e cascata, só para a tela de carregamento preparar os materiais; quem pede, descarta
    sample() { const g = chunk(Math.floor(Road.falls[0].s / CH)); g.userData.green(); return { g, free() { g.removeFromParent(); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); }); } }; },
    setSpan(l) { span = [3, 5, 8][l]; for (const i of [...near.keys()]) drop(i); },
    // Monta no máximo um pedaço por quadro; all = true monta tudo de uma vez (na largada)
    visibleAt,
    update(s, cam, all, open) {
      let grown = false; if (!all) for (const g of near.values()) if (g.userData.green) { g.userData.green(); seenKey = ''; grown = true; break; }
      const c = Math.floor(s / CH), a = Math.max(c - 1, 0), b = Math.min(c + span, COUNT - 1); for (const i of [...near.keys()]) if (i < a - 1 || i > b + 1) drop(i);
      if (!grown) for (let n = c, k = 0; k < span * 2 + 4; k++, n = c + (k % 2 ? 1 : -1) * Math.ceil(k / 2)) { if (n < a || n > b || near.has(n)) continue; const g = chunk(n); near.set(n, g); group.add(g); seenKey = ''; if (!all) break; g.userData.green(); }
      if (open) reveal(null); else { const q = Road.locate(cam.x, cam.z); reveal(clamp(Math.floor(q.s / CH), 0, COUNT - 1), c); }
      dome.position.copy(cam); rain.material.uniforms.eye.value.copy(cam); rain.material.uniforms.k.value = now.rain; rain.visible = now.rain > 0.02;
      clouds[0].material.uniforms.k.value = clamp(0.35 + now.dens * 1400, 0.4, 1); const m = clouds[0], mt = new THREE.Matrix4(); for (let i = 0; i < m.count; i++) { const k = s + (hash(i, 53) - 0.3) * 2600 * M, d = -(160 + 1500 * hash(i, 54)) * M, p = at(clamp(Math.floor(k / (900 * M)) * 900 * M + hash(i, 55) * 900 * M, 0, LENGTH), 0), t = Road.heading(s); mt.setPosition(p.x + Math.cos(t) * d, level(clamp(s, 0, LENGTH)) + lerp(-420, 120, hash(i, 56)) * M, p.z - Math.sin(t) * d); m.setMatrixAt(i, mt); } m.instanceMatrix.needsUpdate = true;
    },
  };
})();
