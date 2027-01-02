// O lugar: faixa da estrada com paredão e precipício, serra real em volta, mata, cascatas, névoa, placas e pórticos.
let World = null;
const makeWorld = img => {
  const { M, W, VERGE, LENGTH, DS, level, left, right, half, side, sd, extent, climb, wallness, dropness, crest, bulge, profile, flank, bend, natural, wave, hash, ease, track } = Road, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils, LOOK = track.look || {}, LUSH = LOOK.lush ?? 1;
  const CH = 100 * M, COUNT = Math.ceil(LENGTH / CH), group = new THREE.Group(), tmp = V(), at = (s, u) => Road.point(s, u, tmp);

  const wallU = (s, h) => { const g = sd(s); return g * Road.wallU(s, h, g); }; // com sinal: o lado da montanha
  const fall = s => Math.min(-climb(s, -sd(s)), 45 * M); // quanto desce a encosta detalhada do lado do vazio
  const dropA = (s, d, sg) => Math.min(half(s, sg) + VERGE + d * 0.385 + bulge(s + 40 * M, d) * 0.55 * ease(d / (6 * M)), extent(s, sg) - 2 * M);
  const DROP = [1.2, 3, 6, 10, 16, 24, 34, 45], LANE = [-1, -0.97, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 0.97, 1], K = 15, COLS = 2 * (K + 2) + LANE.length;
  const lamps = []; for (const c of Road.covers) if (c.kind === 'tunnel') for (let s = c.a + 9 * M; s < c.b - 5 * M; s += 26 * M) lamps.push({ s, u: c.side * (half(s, c.side) * 0.55), y: level(s) + c.roof - 0.9 });
  const glow = s => { let g = 0; for (const l of lamps) { const d = (s - l.s) / (6.5 * M); if (d * d < 9) g = Math.max(g, Math.exp(-d * d)); } return g; };
  // Molhado debaixo das cascatas e, nas pistas com barro, nos trechos rebaixados
  const wetAt = s => Road.falls.reduce((w, f) => Math.max(w, Math.exp(-(((s - f.s) / (9 * M)) ** 2))), (LOOK.mud || 0) * Road.plain(s) * ease((wave(s / (30 * M), 61) - 0.3) / 0.35));
  // Um lado da estrada, da beira para fora: afastamento, altura, pesos (terra, pedra, mato) e sombra
  function flankCols(s, sg, y) {
    const w = half(s, sg), e = extent(s, sg), r = climb(s, sg), kw = wallness(s, sg), kd = dropness(s, sg), ks = Math.max(1 - kw - kd, 0), top = crest(s, sg), g = Road.gapAt(s), dep = Math.min(-r, 45 * M), deep = ease((-r / M - 30) / 15), out = [], a1 = kw ? Road.wallU(s, top, sg) : 0, edgeH = profile(s, sg * w), T = Math.min(kw ? Road.talus(s) : 0, top * 0.25), face = j => j < 3 ? T * j / 2 : j === 3 ? Math.min(T + 1.3 * M, top * 0.45) : lerp(Math.min(T + 1.3 * M, top * 0.45), top, [0.1, 0.24, 0.42, 0.62, 0.82, 1][j - 4]), low = kd ? profile(s, sg * (w + VERGE)) : 0, roofed = Road.covered(s).c && Road.covered(s).k, cut = Road.rocky(s, sg) && !g ? Road.rockFace(s, sg) : null; // o mesmo corte que a física usa
    for (let j = 0; j < K; j++) {
      let a = 0, h = 0, R = 0, G = 0, D = 0, ao = 0, B = 0; const add = (k, pa, ph, d, q, c, o) => { a += k * pa; h += k * ph; D += k * d; R += k * q; G += k * c; ao += k * o; };
      if (kw) { if (j < 10) { const hh = face(j), f = top ? hh / top : 0, n = wave(s / (11 * M) + f * 2, 30) * 0.6 + wave(s / (4 * M), 31 + Math.round(f * 9)) * 0.4; add(kw, Road.wallU(s, hh, sg), lerp(edgeH, y, Math.min(j / 2, 1)) + hh, [1, 0.75, 0.38, 0.1][j] || 0, [0.12, 0.5, 0.9][j] ?? 1, clamp(n * 1.5 - 0.42 + f * 0.35, 0, 1) * (j < 3 ? 0.6 : 1), 0.72 + 0.28 * ease(hh / (5 * M))); } else { const t = [0.12, 0.3, 0.5, 0.75, 1][j - 10]; add(kw, lerp(a1, e, t), lerp(y + top, y + r + 0.4 * M, t), 0, 0.35 + 0.3 * wave(s / (9 * M), 60 + j), 0.9, 1); B += kw * t; } }
      if (kd) { if (j < 2) add(kd, w + VERGE * (j + 1) / 2, profile(s, sg * (w + VERGE * (j + 1) / 2)), j ? 0 : 0.15, g ? 1 : 0.15 * j, g ? 0 : 1, g ? 0.5 : 1); else if (j < 10) { const i = j - 2, d = DROP[i] / 45 * dep, n = wave(s / (13 * M), 16 + i), a0 = lerp(w + VERGE, e, ((i + 1) / 13) ** 1.1), a2 = dropA(s, d, sg); add(kd, lerp(a0, a2, deep), lerp(profile(s, sg * a0), Math.min(y - d, low - i * 0.6 * M), deep), 0, 0.75 + 0.5 * n, 0.95 - n * 0.9 + (i < 2 ? 0.5 : 0), 0.78 + 0.22 * ease(1 - i / 8)); B += kd * lerp((i + 1) / 13, 0, deep); } else { const t = (j - 9) / 5, a0 = lerp(w + VERGE, e, ((j - 1) / 13) ** 1.1), a2 = lerp(dropA(s, 45 * M, sg), e, t); add(kd, lerp(a0, a2, deep), lerp(profile(s, sg * a0), lerp(y - 45 * M, Math.min(y + r, y - 45 * M), t), deep), 0, 0.3, 0.9, 0.9); B += kd * lerp((j - 1) / 13, t, deep); } }
      // campo aberto
      if (ks) { const t = ((j + 1) / K) ** 1.2, x = lerp(w, e, t); add(ks, x, profile(s, sg * x) + (Road.open ? 0.1 * M * ease((t - 0.6) / 0.4) : 0), 0.35 * (1 - t), 0.15 + 0.25 * wave(s / (9 * M), 70 + j), 0.5 + 0.5 * ease(t * 4), 1); B += ks * ease((t - 0.1) / 0.75); }
      if (cut) { a = cut.A[j]; h = y + cut.H[j]; }
      out.push({ u: sg * Math.min(a, e), h, a: D + G * (1 - LUSH) * 0.8, b: R, c: G * LUSH, ao: roofed ? ao * (1 - 0.35 * roofed) : ao, land: B });
    }
    // Depois da encosta: um pedaço deitado no morro de verdade e uma saia para baixo, que escondem a emenda
    const l = out[K - 1], more = (e > 26.5 * M ? 9 : 0.9) * M, p = at(s, sg * (e + more)), n = natural(p.x, p.z) + (Road.open ? -0.3 : 0.35) * M; l.land = 1; out.push({ ...l, u: sg * (e + more), h: more > 2 * M ? n : l.h }, { ...l, u: sg * (e + more), h: (more > 2 * M ? n : l.h) - 12 * M }); return out;
  }
  // Uma fatia inteira, da esquerda para a direita
  function row(s) {
    const y = level(s), g = Road.gapAt(s), br = Road.bridgeAt(s), out = flankCols(s, -1, y).reverse(), wet = wetAt(s), gl = glow(s), dark = Road.covered(s), shade = dark.c ? 1 - 0.3 * dark.k : 1, sink = br ? Math.min(Math.min(s - br.a, br.b - s) * 5, 13 * M) : 0;
    for (const k of LANE) { const u = k * half(s, k < 0 ? -1 : 1), e = Math.abs(k), kw = wallness(s, k < 0 ? -1 : 1), bare = g || sink > 1; out.push({ u, h: profile(s, u) - (e < 0.99 ? sink : sink * 0.8), a: bare ? 0 : 1.1 - ease((e - 0.78) / 0.22) * 0.85 * LUSH * (1 - 0.85 * kw), b: bare ? 1 : 0, c: bare ? 0 : ease((e - 0.8) / 0.2) * 0.75 * LUSH * (1 - 0.85 * kw), ao: (g ? 0.45 : e > 0.9 ? lerp(1, 0.72, kw) : 1) * shade }); }
    out.push(...flankCols(s, 1, y)); let arc = 0; const res = []; out.forEach((o, i) => { const p = at(s, o.u); if (i) { const q = out[i - 1]; arc += Math.hypot(o.u - q.u, o.h - q.h); } const a = Math.abs(o.u); if (LOOK.ice) { const k = Road.ice(s, o.u); o.a = k; o.b = 0; o.c = 1 - k; o.pack = 1 - ease((a - half(s, o.u < 0 ? -1 : 1) + 0.5 * M) / M); } else if (LOOK.open) { o.b = 0; o.a = 1.1 * (1 - ease((a - half(s, o.u < 0 ? -1 : 1) + M) / (2 * M))); o.c = 1.1 - o.a; } res.push([p.x, o.h, p.z, arc / M, o.u / M, o.a, o.b, o.c, LOOK.ice ? o.pack : wet * (a < W + 8 * M ? 1 : 0), o.ao, gl * clamp(1.3 - a / (7 * M), 0, 1), o.land || 0]); });
    const mid = res[K + 2 + 6][3]; for (const r of res) r[3] -= mid; return res;
  }
  // O começo de s em cada malha é múltiplo de 800 m, que cabe nos 160 m das marcas de pneu e no tamanho de cada textura
  // Costura fatias numa malha; a primeira e a última só servem para a luz emendar, quando open = false
  function weave(rows, ss, s0, open = false) {
    const n = rows.length, C = rows[0].length, pos = [], nor = [], way = [], mat = [], dim = [], idx = [], a = V(), b = V(), base = Math.floor(s0 / (800 * M) + 1e-6) * 800 * M, lo = open ? 0 : 1, hi = open ? n : n - 1;
    const P = (r, c, o) => o.fromArray(rows[clamp(r, 0, n - 1)][c]), x = V(), y = V();
    for (let r = lo; r < hi; r++) for (let c = 0; c < C; c++) {
      const q = rows[r][c]; x.copy(P(r + 1, c, a).sub(P(r - 1, c, b))); y.copy(P(r, Math.min(c + 1, C - 1), a).sub(P(r, Math.max(c - 1, 0), b))); y.cross(x).normalize(); if (!open && y.y < -0.25) y.y = -0.25;
      pos.push(q[0], q[1], q[2]); nor.push(y.x, y.y, y.z); way.push((ss[r] - base) / M, q[3], q[4]); mat.push(q[5], q[6], q[7], q[8]); dim.push(q[9], q[10], ss[r] / M, q[11] || 0);
      if (r < hi - 1 && c < C - 1) { const i = (r - lo) * C + c; idx.push(i, i + 1, i + C, i + 1, i + C + 1, i + C); }
    }
    const g = new THREE.BufferGeometry(), f = (k, v, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); f('position', pos, 3); f('normal', nor, 3); f('way', way, 3); f('mat', mat, 4); f('dim', dim, 4); g.setIndex(idx); g.computeBoundingSphere(); return g;
  }
  const ribbon = (stations, s0) => weave(stations.map(row), stations, s0);
  const EDGES = [...Road.gaps, ...Road.bridges].flatMap(g => [g.a - 0.05, g.a + 1, g.a + 9, g.b - 9, g.b - 1, g.b + 0.05]);
  const stationsFor = (i, step) => { const a = i * CH, b = Math.min(a + CH, LENGTH), l = [a - step, b + step]; for (let s = a; s < b - 0.01; s += step) { l.push(s); if (Math.abs(bend(s)) * M > (step > DS ? 0.02 : 0.035)) { if (step > DS) for (let q = s + DS; q < s + step - 1; q += DS) l.push(q); else l.push(s + step / 2); } } l.push(b); for (const e of EDGES) if (e > a + 0.02 && e < b - 0.02) l.push(e); return l.sort((x, y) => x - y).filter((v, j, q) => !j || v - q[j - 1] > 0.02); };

  // ---------------------------------------------------------------- pedra por cima da estrada: balcões e túneis, com boca, janelas, pilares e lampiões
  const rough = (s, k, n = 1) => (wave(s / (5 * M) + k * 1.7, 80 + k) - 0.5) * 0.9 * M * n + (wave(s / (1.9 * M), 90 + k) - 0.5) * 0.4 * M * n;
  function shell(c) {
    const ss = [], g = new THREE.Group(), sg = c.side, tunnel = c.kind === 'tunnel', gl = s => glow(s); for (let s = c.a; s < c.b - 0.5; s += DS * 0.8) ss.push(s); ss.push(c.b);
    const point = (s, v, h, b, green, ao, lamp, arc) => { const p = at(s, v * sg); return [p.x, h, p.z, arc / M, v * sg / M, 0, b, green * LUSH, 0, ao, lamp]; };
    const cross = s => { // v: positivo para a montanha. Devolve o forro e a face de fora
      const cv = Road.covered(clamp(s, c.a + 0.01, c.b - 0.01)), k = tunnel ? 1 : 0.12 + 0.88 * cv.k, w = half(s, sg), o = half(s, -sg), y = level(s), roof = y + c.roof + (1 - k) * 5 * M, edge = lerp(w - 1, -o - 1.5 * M, k), L = gl(s), top = y + crest(s, sg), inn = [], out = [];
      inn.push([w + 1.6 * M, y + c.roof * 0.35, 0.5, 0], [w + 0.5 * M, lerp(y, roof, 0.72) + rough(s, 1, 0.5), 0.5, L * 0.8], [w - 1.2 * M, roof - 0.5 * M + rough(s, 2, 0.35), 0.45, L]);
      for (let i = 1; i <= 6; i++) { const t = i / 7; inn.push([lerp(w - 1.2 * M, edge, t), roof + 0.35 * M + Math.abs(rough(s, 2 + i, 0.8)) + Math.sin(t * 3.14) * 0.9 * M, 0.42 + 0.3 * t * t, L * (1 - t * 0.6)]); } inn.push([edge, roof + 0.15 * M + Math.max(rough(s, 9, 0.5), 0), 0.85, 0]);
      const H = Math.max(top - roof, 5 * M) * k; out.push([edge - 0.9 * M + rough(s, 10), roof + H * 0.12 + 0.5 * M, 1, 0.1], [edge - 1.3 * M + rough(s, 11, 1.6), roof + H * 0.34, 1, 0.15], [edge - 0.4 * M + rough(s, 12, 1.8), roof + H * 0.6, 1, 0.3], [lerp(edge, w, 0.12) + rough(s, 13, 1.5), roof + H * 0.84, 1, 0.5], [lerp(edge, w, 0.34), roof + H * 1.02, 1, 0.8], [lerp(edge, w, 0.7), roof + H * 1.1, 1, 0.9], [w + 2.5 * M, roof + H * 1.12 + 0.5 * M, 1, 1], [w + 7 * M, roof + H * 0.9, 1, 1]); return { inn, out };
    };
    const rows = ss.map(s => { const { inn, out } = cross(s); let arc = 0, last = null; return [...inn.map(q => [q[0], q[1], 0, q[2], q[3]]), ...out.map(q => [q[0], q[1], q[3], q[2], 0])].map(([v, h, green, ao, L]) => { if (last) arc += Math.hypot(v - last[0], h - last[1]); last = [v, h]; return point(s, v, h, 1, green, ao, L, arc); }); });
    const put = (rs, st) => { if (sg < 0) for (const r of rs) r.reverse(); const m = new THREE.Mesh(weave(rs, st, c.a, true), Fx.rockAll); m.castShadow = m.receiveShadow = true; g.add(m); };
    put(rows, ss);
    for (const [s, back] of [[c.a, 1], [c.b, 0]]) { // a boca: fecha a pedra entre o forro e o topo
      const { inn, out } = cross(s), N = 11, line = l => { const r = []; for (let i = 0; i < N; i++) { const f = i / (N - 1) * (l.length - 1), a = Math.min(Math.floor(f), l.length - 2), t = f - a; r.push([lerp(l[a][0], l[a + 1][0], t), lerp(l[a][1], l[a + 1][1], t)]); } return r; }, A = line(inn), B = line([...out].reverse()), rs = []; for (let j = 0; j < 5; j++) { const t = j / 4; rs.push(A.map((p, i) => { const v = lerp(p[0], B[i][0], t), h = lerp(p[1], B[i][1], t), push = Math.sin(t * 3.14) * (0.5 + wave(i * 0.9 + j, 95)) * 1.3 * M * (back ? -1 : 1); return point(s + push, v, h, 1, t * 0.5, 0.75, 0, v + h); })); }
      const st = rs.map((_, j) => s + j * 2.5 * M); if (back) { rs.reverse(); } put(rs, st);
    }
    return g;
  }
  function column(o) { // pilar entre duas janelas
    const sg = o.side, n = Math.max(Math.ceil((o.b - o.a) / (1.1 * M)), 3), rows = [], ss = [], t1 = 1.7 * M; for (let i = 0; i <= n + 2; i++) { const e = i === 0 || i === n + 2, s = e ? (i ? o.b : o.a) : lerp(o.a, o.b, (i - 1) / n), w = half(s, sg), y = level(s), hs = [-2.5 * M, 0.3 * M, 1.6 * M, 3.4 * M, 5 * M, o.roof + 1.4 * M], r = []; let arc = 0;
      const at2 = (d, h, j) => { const fat = h / M > 4 || h < 0.5 * M ? 0.35 * M : 0, x = e ? t1 / 2 : d, p = at(s, sg * (w + x + (d > t1 / 2 ? 1 : -1) * fat * (e ? 0 : 1) + rough(s, 20 + j, 0.35))); r.push([p.x, y + h, p.z, arc / M, (w + x) * sg / M, 0, 1, 0, 0, d > t1 / 2 ? 1 : 0.7, d > t1 / 2 ? 0 : glow(s) * 0.7]); arc += 1.5 * M; };
      hs.forEach((h, j) => at2(0.25 * M, h, j)); [...hs].reverse().forEach((h, j) => at2(t1, h, 6 + j)); rows.push(r); ss.push(e ? s + (i ? t1 : -t1) / 2 : s); }
    if (sg < 0) for (const r of rows) r.reverse(); const m = new THREE.Mesh(weave(rows, ss, o.a, true), Fx.rockAll); m.castShadow = m.receiveShadow = true; return m;
  }

  // ---------------------------------------------------------------- pedras soltas no pé do paredão e na beira, dentro da malha da estrada: não custam desenho a mais
  const rise = (s, u) => { const g = Math.sign(u), a = Math.abs(u); let h = 0; while (h < 4 * M && Road.wallU(s, h + 0.15 * M, g) < a) h += 0.15 * M; return h; }; // altura do monte neste ponto
  const SHARDS = Array.from({ length: 6 }, (_, k) => { const g = new THREE.IcosahedronGeometry(1, k < 3 ? 1 : 0), p = g.attributes.position, v = V(), fx = 0.75 + 0.5 * hash(k, 71), fz = 0.75 + 0.5 * hash(k, 72); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 0.78 + 0.4 * hash(Math.round(v.x * 50) + Math.round(v.y * 50) * 7 + Math.round(v.z * 50) * 13, 73 + k); p.setXYZ(i, v.x * n * fx, v.y * n * 0.72, v.z * n * fz); } g.computeVertexNormals(); return g; });
  function rubble(i) {
    const a = i * CH, len = Math.min(CH, LENGTH - a), base = Math.floor(a / (800 * M) + 1e-6) * 800 * M, pos = [], nor = [], way = [], mat = [], dim = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = V(), w = V(); let k = i * 777; const r = () => hash(k++, 74);
    const put = (s, u, h, size) => { const g = SHARDS[size > 0.3 * M ? Math.floor(r() * 3) : 3 + Math.floor(r() * 3)], P = g.attributes.position, Q = g.attributes.normal, c = at(s, u), moss = r() * 0.5 * LUSH; q.setFromEuler(e.set(r() * 0.7, r() * 6.28, r() * 0.7)); m.compose(tmp.set(c.x, h + size * 0.22, c.z), q, w.set(size, size, size)); const x0 = tmp.x, z0 = tmp.z, y0 = tmp.y;
      for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j).applyMatrix4(m); pos.push(v.x, v.y, v.z); const up = (v.y - y0) / size; way.push((s - base + v.x - x0) / M, (u + v.z - z0 + v.y - y0) / M, u / M); v.fromBufferAttribute(Q, j).applyQuaternion(q); nor.push(v.x, v.y, v.z); mat.push(0.12, 1, Math.max(up, 0) * moss, 0); dim.push(0.62 + 0.38 * clamp(up + 0.6, 0, 1), 0, s / M, 0); } };
    for (let n = 0; n < (LOOK.stones ?? 64) * len / CH; n++) { const s = a + r() * len, g = r() < 0.5 ? -1 : 1, x = r(), y = r(); if (Road.gapAt(s) || Road.bridgeAt(s) || Road.covered(s).c) continue; const h = half(s, g), size = (0.1 + 0.42 * y ** 4) * M;
      if (wallness(s, g) > 0.8) { const u = h + Road.talus(s) * x ** 1.4 + size * 0.6; put(s, g * u, level(s) + rise(s, g * u), size); } else if (n % 2) { const u = h + VERGE * (0.15 + 1.1 * x); put(s, g * u, profile(s, g * u), size * 0.8); } else if (wallness(s, g) + dropness(s, g) < 0.1) { const u = lerp(h + 2 * M, extent(s, g) - 2 * M, x); put(s, g * u, profile(s, g * u), size * 2.1); } }
    const o = new THREE.BufferGeometry(), f = (k, v, s) => o.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); f('position', pos, 3); f('normal', nor, 3); f('way', way, 3); f('mat', mat, 4); f('dim', dim, 4); o.setIndex(Array.from({ length: pos.length / 3 }, (_, j) => j)); return o;
  }

  // ---------------------------------------------------------------- mata
  const card = (() => { const p = [], n = [], uv = [], idx = []; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI + 0.3, c = Math.cos(a), s = Math.sin(a), lean = 0.12 * (k - 1); for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { p.push(x * c - s * lean * y, y, x * s + c * lean * y); const m = V(x * c * 1.3, 0.35 + y * 0.9, x * s * 1.3).normalize(); n.push(m.x, m.y, m.z); uv.push(x + 0.5, y); } const o = k * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
  // Lugar de cada planta na folha de recortes
  const KIND = Object.fromEntries(['grass', 'fern', 'bush', 'tree', 'vine', 'broad', 'dry', 'thorn', 'fall', 'fir', 'pine', 'flower', 'snowfir', 'snowpine', 'palm', 'bare'].map((k, i) => [k, [i % 4, 3 - Math.floor(i / 4)]]));
  // O que nasce em cada lugar: [espécies, quantidade por 100 m]; cada pista troca o que quiser em track.look.flora
  const FLORA = { verge: [['grass'], 210], edge: [['fern', 'fern', 'broad'], 46], foot: [['grass', 'grass', 'grass', 'fern'], 110], vine: [['vine'], 64], wall: [['bush', 'fern', 'broad', 'bush'], 120], top: [['tree', 'tree', 'tree', 'bush'], 70], drop: [['bush', 'bush', 'vine'], 90], deep: [['tree'], 120], wood: [['tree'], 90], field: [['grass', 'grass', 'fern', 'bush'], 130], ...LOOK.flora };
  const TALL = { tree: [1, 1.12], fir: [0.85, 1.35], pine: [0.85, 1.45], snowfir: [0.85, 1.35], snowpine: [0.85, 1.45], fall: [0.72, 1.25], thorn: [1.3, 0.75], bush: [1.3, 0.72], palm: [0.9, 1.1], bare: [0.9, 0.95] };
  const FIRS = LOOK.ice ? [[0, 1, 2].map(k => Truck.pine(k + 1, [7, 10, 12][Fx.level], [8, 11, 14][Fx.level], true)), [0, 1, 2].map(k => Truck.pine(k + 1, 6, 7, false))] : null; // de perto e de longe, com a mesma forma
  // Vila na encosta: casas onde o morro é plano, longe da estrada e umas das outras; as plantas dão espaço
  const homes = (() => { const out = []; if (!LOOK.village) return out; for (let s = 120 * M, n = 0; s < LENGTH - 90 * M; s += 9 * M, n++) { const g = hash(n, 61) < 0.5 ? -1 : 1, u = g * (half(s, g) + lerp(24, 95, hash(n, 62)) * M), p = at(s, u), x = p.x, z = p.z, y = natural(x, z), q = Road.locate(x, z); if (Math.abs(q.u) < half(q.s, Math.sign(q.u) || 1) + 15 * M || Math.abs(y - level(q.s)) > 60 * M) continue; let lo = y, hi = y; for (const [a, b] of [[6, 0], [-6, 0], [0, 6], [0, -6], [5, 5], [-5, -5]]) { const h = natural(x + a * M, z + b * M); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > 2.9 * M || out.some(o => Math.hypot(o.x - x, o.z - z) < 21 * M)) continue; const r = Road.point(q.s, 0), face = Math.atan2(r.x - x, r.z - z) + (hash(n, 63) - 0.5) * 0.9; out.push({ s: q.s, x, z, y: lerp(lo, hi, 0.72), yaw: face, size: lerp(0.84, 1.1, hash(n, 64)) }); } return out; })();
  // As curvas fechadas, numeradas na ordem em que aparecem
  const bends = (() => { const out = []; if (!LOOK.bends) return out; let on = null; for (let s = 20 * M; s < LENGTH - 20 * M; s += M) { const k = Math.abs(Road.bend(s)) * M; if (k > 1 / 22) { on ||= { a: s, k: 0 }; if (k > on.k) Object.assign(on, { k, s }); } else if (on) { let t = 0; for (let q = on.a; q < s; q += M) t += Math.abs(Road.bend(q)) * M; if (t > 1.45) out.push({ s: (on.a + s) / 2, a: on.a, b: s, turn: Math.sign(Road.bend(on.s)) }); on = null; } } return out; })();
  function plants(i, thin) {
    const a = i * CH, len = Math.min(CH, LENGTH - a), list = []; let k = i * 1000; const r = () => hash(k++, 40), rr = (x, y) => x + (y - x) * r(), any = l => l[Math.floor(r() * l.length)];
    const put = (kind, s, u, h, w, t, tint = r()) => { const p = at(s, u); list.push([kind, p.x, h, p.z, w * M, t * M, tint]); }, many = (role, f) => { const [kinds, n] = FLORA[role]; for (let j = 0; j < n * thin * len / CH; j++) f(a + r() * len, any(kinds)); }, bare = s => Road.gapAt(s) || Road.bridgeAt(s), big = (kind, s, u, h, t) => { const [fw, ft] = TALL[kind] || [1, 1]; put(kind, s, u, h, t * fw * rr(0.9, 1.15), t * ft); };
    const roofed = s => Road.covered(s).c;
    many('verge', (s, q) => { if (bare(s)) return; const g = -sd(s), u = half(s, g) + VERGE * rr(-0.35, 1.25); put(q, s, g * u, profile(s, g * Math.min(u, half(s, g) + VERGE)) - 0.3, rr(0.9, 1.7), rr(0.45, 1.05)); });
    many('edge', (s, q) => { if (bare(s)) return; const g = -sd(s), u = half(s, g) + VERGE * rr(0.3, 1.4); put(q, s, g * u, profile(s, g * Math.min(u, half(s, g) + VERGE)) - 0.6, rr(1.2, 2.2), rr(0.7, 1.3)); });
    many('foot', (s, q) => { if (bare(s) || roofed(s)) return; const g = sd(s); const u = half(s, g) + rr(-0.5, 4); put(q, s, g * u, level(s) + rise(s, g * u) - 0.3, rr(0.9, 1.8), rr(0.4, 1)); });
    many('field', (s, q) => { const g = r() < 0.5 ? -1 : 1, w = half(s, g); if (bare(s) || wallness(s, g) + dropness(s, g) > 0.25 || Road.lakeAt(s) > 0) return; const u = lerp(w + (LOOK.open || LOOK.ice ? 7 : 1.6) * M, extent(s, g), r() ** 1.3), h = profile(s, g * u) - 0.5; TALL[q] ? big(q, s, g * u, h - M * 0.5, q === 'bush' || q === 'thorn' ? rr(1.4, 3) : rr(5, 10)) : put(q, s, g * u, h, rr(0.9, 1.9), rr(0.45, 1.1)); });
    many('vine', (s, q) => { const c = roofed(s) ? Road.covered(s) : null, t = rr(2, 7.5); if (c && c.c) { const g = -c.c.side; if (c.k > 0.9) put(q, s, g * (half(s, g) + 1.6 * M), level(s) + c.c.roof + 1.4 * M - t * M * 0.35, rr(0.9, 2), t * 0.45); return; } const h = crest(s) * rr(0.2, 1); if (crest(s) > 8 * M) put(q, s, wallU(s, h) - sd(s) * 0.5, level(s) + h - t * M * 0.85, Math.max(rr(1.1, 2.6), t * 0.72), t); /* largo como a foto: esticado, vira uma placa lisa */ });
    many('wall', (s, q) => { if (roofed(s) || crest(s) < 3 * M) return; const h = crest(s) * rr(0.06, 1) ** 0.8; put(q, s, wallU(s, h) - sd(s) * 0.2, level(s) + h - 2, rr(1.6, 4), rr(1.2, 3)); });
    many('top', (s, q) => { const g = sd(s), top = crest(s), u0 = Math.abs(wallU(s, top)), e = extent(s, g), f = rr(0.05, 0.95); if (roofed(s) || wallness(s, g) < 0.9) return; big(q, s, g * lerp(u0, e, f), lerp(level(s) + top, level(s) + climb(s, g), f) - 1.2 * M, q === 'thorn' ? rr(2, 4) : rr(5, 11)); });
    many('drop', (s, q) => { const g = -sd(s), F = fall(s); if (F < 6 * M) return; const d = rr(0.03, 1) * F, u = dropA(s, d, g); put(q, s, g * (u - 0.5), F > 40 * M ? level(s) - d - M : profile(s, g * u) - M * 0.4, rr(2, 5) * (q === 'thorn' ? 0.6 : 1), rr(1.8, 4.5) * (q === 'thorn' ? 0.5 : 1)); });
    many('deep', (s, q) => { const g = -sd(s); if (fall(s) < 44 * M) return; const f = r(), y = level(s); big(q, s, g * lerp(dropA(s, 42 * M, g), extent(s, g), f), Math.min(lerp(y - 42 * M, y + climb(s, g), f), y - 38 * M) - 2 * M, rr(6, 13)); });
    // Bosque na encosta de verdade, onde a foto de satélite mostra mata
    many('wood', (s, q) => { const g = r() < 0.5 ? -1 : 1, u = g * (extent(s, g) + rr(1, 150) * M), p = at(s, u), x = p.x, z = p.z, near = Road.near, a = Math.round((x - Road.west) / Road.cell), b = Math.round((z - Road.north) / Road.cell); if (a < 0 || b < 0 || a >= near.nx || b >= near.ny) return; const m = (Math.min(b >> 1, img.mask.h - 1) * img.mask.w + Math.min(a >> 1, img.mask.w - 1)) * 3; if (img.mask.o[m] / 255 < 0.35 + 0.4 * r() || (img.river && Math.abs(img.river.o[(b * near.nx + a) * 3] - 128) / 2 < img.river.o[(b * near.nx + a) * 3 + 1] / 16 + 8) || img.dist[b * near.nx + a] < 30 * 4) return; const t = rr(7, 13), [fw, ft] = TALL[q] || [1, 1]; list.push([q, x, natural(x, z) - 1.4 * M, z, t * fw * M, t * ft * M, r()]); });
    if (homes.length) for (let j = list.length - 1; j >= 0; j--) if (homes.some(h => Math.hypot(h.x - list[j][1], h.z - list[j][3]) < (TALL[list[j][0]] ? 10 : 7) * M)) list.splice(j, 1);
    const firs = [[], [], []]; if (FIRS) for (let j = list.length - 1; j >= 0; j--) { const o = list[j], far = Wild.spots().every(c => Math.hypot(c.x - o[1], c.z - o[3]) > 11 * M), fir = o[0].startsWith('snow'); if (fir || !far) list.splice(j, 1); if (fir && far) firs[j % 3].push(o); } // o Yeti precisa de espaço
    const g = card.clone(), leaf = new Float32Array(list.length * 3), mesh = new THREE.InstancedMesh(g, Fx.leaves, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach(([kind, x, y, z, w, h, tint], j) => { m.compose(tmp.set(x, y, z), q.setFromEuler(e.set(0, hash(j, i) * 6.28, 0)), V(tint * 10 % 1 < 0.5 ? w : -w, h, kind === 'vine' ? w * 0.5 : w)); mesh.setMatrixAt(j, m); leaf.set([...KIND[kind], tint], j * 3); });
    g.setAttribute('leaf', new THREE.InstancedBufferAttribute(leaf, 3)); if (!list.length) mesh.count = 0; mesh.customDepthMaterial = Fx.leafShade; mesh.receiveShadow = true; mesh.castShadow = true; mesh.computeBoundingSphere();
    firs.forEach((l, k) => { if (!l.length) return; const o = new THREE.InstancedMesh(FIRS[1][k], Fx.firs, l.length); l.forEach(([kind, x, y, z, w, h, tint], j) => { const fat = kind === 'snowfir' ? 0.86 : 0.7; o.setMatrixAt(j, m.compose(tmp.set(x, y, z), q.setFromEuler(e.set((tint - 0.5) * 0.08, hash(j, i + 7) * 6.28, (hash(j, i + 8) - 0.5) * 0.08)), V(w * fat, h, w * fat))); }); o.castShadow = o.receiveShadow = true; o.customDepthMaterial = Fx.firShade; o.userData.fir = k; o.computeBoundingSphere(); mesh.add(o); });
    return mesh;
  }

  // ---------------------------------------------------------------- cascata: do alto do paredão até a estrada, e escorre para o abismo
  function cascade(f) {
    const s = f.s, sg = sd(s), g = new THREE.Group(), w = (7.5 + 5 * hash(s)) * M, y = level(s), sheet = (pts, wide, d) => { const pos = [], uv = [], idx = []; let len = 0; pts.forEach(([u, h, k = 1], i) => { if (i) len += Math.hypot(u - pts[i - 1][0], h - pts[i - 1][1]); for (const e of [0, 0.5, 1]) { const p = at(s + (e - 0.5) * wide * k, u + (e === 0.5 ? d * wide * 0.28 : 0)); pos.push(p.x, h, p.z); uv.push(e, len / (12 * M)); } if (i) for (const o of [i * 3, i * 3 + 1]) idx.push(o - 3, o - 2, o, o - 2, o + 1, o); }); // abaulada, para aparecer também de lado
      const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); const o = new THREE.Mesh(m, Fx.water); o.renderOrder = 2; g.add(o); };
    // Cada fio segue a pedra que está atrás dele, do alto até o pé, e por isso a água não descola do paredão
    for (const [off, wide, seed] of [[0.35, w, 0], [0.85, w * 0.6, 0.43]]) {
      const C = 9, N = 22, pos = [], uv = [], idx = []; for (let i = 0; i < N; i++) { const t = i / (N - 1); for (let j = 0; j < C; j++) { const e = j / (C - 1) - 0.5, q = s + e * wide * (0.6 + 0.55 * t), c = crest(q), h = (c + 0.4 * M) * (1 - t), a = Math.abs(wallU(q, Math.min(h, c))) - (off + 0.45 * Math.cos(e * 3.14)) * M * ease(t * 5), p = at(q, sg * a); pos.push(p.x, level(q) + h + (i === N - 1 ? -0.6 : 0), p.z); uv.push(j / (C - 1), t * c / (12 * M) + seed); if (i && j) { const k = i * C + j; idx.push(k - C - 1, k - C, k - 1, k - C, k, k - 1); } } }
      const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); const o = new THREE.Mesh(m, Fx.water); o.renderOrder = 2; g.add(o);
    }
    const o = -sg, F = fall(s), w2 = half(s, o); if (F > 8 * M) sheet([[o * (w2 + VERGE * 0.6), profile(s, o * (w2 + VERGE * 0.6)) + 0.25], ...[3, 14, 30, 45].map((d, i) => { const q = d / 45 * F, a = dropA(s, q, o); return [o * (a + 1 + i * 2), (F > 40 * M ? y - q : profile(s, o * a)) - i * 0.5, 1 + i * 0.25]; })], w * 0.7, -sg); return g;
  }

  // ---------------------------------------------------------------- clima de cada trecho, misturado aos poucos
  const MOOD = (LOOK.moods).map(m => ({ mist: 1, ...m, top: new THREE.Color(m.top), low: new THREE.Color(m.low), fog: new THREE.Color(m.fog), sun: new THREE.Color(m.sun) }));
  const now = { top: new THREE.Color(), low: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), warm: [1, 1, 1], cool: [1, 1, 1] };
  function weather(s) { const f = clamp(s / LENGTH * MOOD.length - 0.5, 0, MOOD.length - 1), i = Math.max(Math.min(Math.floor(f), MOOD.length - 2), 0), t = ease((f - i - 0.25) / 0.5), a = MOOD[i], b = MOOD[Math.min(i + 1, MOOD.length - 1)]; for (const k of ['top', 'low', 'fog', 'sun']) now[k].lerpColors(a[k], b[k], t); for (const k of ['dens', 'pow', 'hemi', 'cover', 'rain', 'wet', 'lamp', 'expo', 'mist']) now[k] = lerp(a[k], b[k], t); for (const k of ['warm', 'cool']) now[k] = a[k].map((v, j) => lerp(v, b[k][j], t)); now.key = t > 0.5 ? i + 1 : i; return now; }

  // Bancos de névoa que passam no vale, e a garoa
  const flakes = () => { const n = 1100, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: Fx.u.uTime, k: { value: 0 }, eye: { value: V() } }, vertexShader: 'uniform float uTime; uniform vec3 eye; varying float a; void main(){ vec3 b = vec3(110., 60., 110.), w = vec3(sin(uTime * .9 + position.z * 40.) * 2.2 + uTime * 9., -uTime * (9. + 6. * position.x), cos(uTime * .7 + position.x * 40.) * 2.2), p = mod(position * b - eye + w, b) - b * .5 + eye; vec4 q = viewMatrix * vec4(p, 1.); a = smoothstep(2., 9., -q.z) * smoothstep(58., 34., -q.z); gl_Position = projectionMatrix * q; gl_PointSize = clamp(projectionMatrix[1][1] * 190. * (.5 + position.y) / max(-q.z, 1.), 1.5, 14.); }', fragmentShader: 'uniform float k; varying float a; void main(){ gl_FragColor = vec4(vec3(1.5), smoothstep(.5, .1, length(gl_PointCoord - .5)) * a * k * .8); }' })); m.frustumCulled = false; m.renderOrder = 4; return m; };
  const clouds = [], rain = LOOK.ice ? flakes() : (() => { const n = 500, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1)); const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: Fx.u.uTime, k: { value: 0 }, eye: { value: V() } }, vertexShader: 'attribute float end; uniform float uTime; uniform vec3 eye; varying float a; void main(){ vec3 b = vec3(90., 60., 90.), p = mod(position * b - eye - vec3(0., uTime * 95., 0.), b) - b * .5 + eye; p.y += end * 2.2; a = end; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform float k; varying float a; void main(){ gl_FragColor = vec4(vec3(.85, .9, .93), k * .3 * (.3 + a)); }' })); m.frustumCulled = false; m.renderOrder = 4; return m; })();
  function mistBanks() { const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: Fx.tex.puff }, c: { value: now.fog }, k: { value: 1 } }, vertexShader: 'attribute vec4 seed; varying vec2 vUv; varying float a; void main(){ vUv = uv; vec4 o = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); vec4 q = viewMatrix * o; float l = -q.z; a = seed.w * smoothstep(250., 1100., l); q.xy += position.xy * seed.xy; gl_Position = projectionMatrix * q; }', fragmentShader: 'uniform sampler2D t; uniform vec3 c; uniform float k; varying vec2 vUv; varying float a; void main(){ gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(.34))), .4) * 1.15, texture2D(t, vUv).a * a * k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); const n = 36, g = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(n * 4), m = new THREE.InstancedMesh(g, mat, n); for (let i = 0; i < n; i++) { const w = lerp(260, 800, hash(i, 50)) * M; seed.set([w, w * lerp(0.22, 0.4, hash(i, 51)), 0, lerp(0.22, 0.6, hash(i, 52))], i * 4); } g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); m.frustumCulled = false; m.renderOrder = 1; group.add(m); clouds.push(m); }

  // ---------------------------------------------------------------- o que fica perto do caminhão é montado aos poucos
  const near = new Map(), far = [], crowds = []; let dome = null, span = 5;
  // Objetos repetidos e parados: um desenho só para todos do mesmo modelo
  function crowd(geo, mat, list, receive = false) { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); m.castShadow = m.userData.casts = true; m.receiveShadow = receive; list.forEach((o, i) => m.setMatrixAt(i, o.matrix)); m.computeBoundingSphere(); group.add(m); crowds.push({ m, list }); return m; }
  const placed = (s, p, rot, scale = 1) => ({ s, matrix: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(scale, scale, scale)) });
  // As placas dos pórticos dividem uma textura só; a última faixa é a madeira das laterais
  const ROW = 176, gates = [];
  function words(list) {
    const c = document.createElement('canvas'), n = list.length; c.width = 1024; c.height = ROW * n + 16; const x = c.getContext('2d'); x.fillStyle = '#2b2014'; x.fillRect(0, ROW * n, 1024, 16);
    list.forEach(([text, sub], i) => { const y = i * ROW; x.fillStyle = '#f6c21c'; x.fillRect(0, y, 1024, ROW); x.strokeStyle = '#17170f'; x.lineWidth = 10; x.strokeRect(12, y + 12, 1000, 152); x.fillStyle = '#17170f'; x.textAlign = 'center'; x.font = '800 84px Overpass, "Arial Narrow", sans-serif'; x.fillText(text, 512, y + 92); x.font = '700 42px Overpass, sans-serif'; x.fillText(sub, 512, y + 144); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function furniture() {
    const kinds = { gap: [], slide: [], rock: [] }, posts = [], add = (kind, s) => { s = Math.max(s, 20 * M); const g = sd(s), u = g * (half(s, g) - 1.2), p = at(s, u); kinds[kind].push(placed(s, V(p.x, profile(s, u), p.z), new THREE.Euler(0, Road.heading(s) + 0.12 * g, 0), 1.15)); };
    for (const g of Road.gaps) add('gap', g.a - 75 * M); for (const d of Road.slides) add('slide', d.a - 45 * M); for (const o of Road.rocks) add('rock', o.s - 55 * M);
    for (const k in kinds) crowd(Truck.sign(k), Fx.solid, kinds[k]);
    for (const g of Road.gaps) for (const s of [g.a - 1.5, g.b + 1.5]) for (const u of [-left(s) + 1, right(s) - 1]) { const p = at(s, u); posts.push(placed(s, V(p.x, profile(s, u), p.z), new THREE.Euler())); } crowd(Truck.post(), Fx.solid, posts);
    if (LOOK.poles) { const list = []; for (let s = 6 * M; s < LENGTH; s += LOOK.poles[1] * M) for (const g of [-1, 1]) { const u = g * (half(s, g) + 1.1 * M), p = at(s, u), k = hash(s, 121 + g); list.push(placed(s, V(p.x, profile(s, u), p.z), new THREE.Euler((k - 0.5) * 0.14, Road.heading(s) + k * 0.5, (hash(s, 123 + g) - 0.5) * 0.14))); } crowd(Truck.pole(LOOK.poles[0]), Fx.solid, list); } // balizas que marcam a pista em campo aberto
    if (homes.length) crowd(Truck.cabin(), Fx.clean, homes.map(h => placed(h.s, V(h.x, h.y, h.z), new THREE.Euler(0, h.yaw, 0), h.size)), true);
    if (bends.length) { // setas por fora da curva, de frente para quem chega, e a placa com o número
      const arrows = { 1: [], '-1': [] }, pos = [], uv = [], nor = [], n = bends.length, c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'), q = new THREE.Quaternion(), v = V(); x.textAlign = 'center';
      bends.forEach((b, i) => { const g = -b.turn, len = b.b - b.a; for (const f of [0.16, 0.39, 0.62, 0.85]) { const s = b.a + len * f, u = g * (half(s, g) - 0.6), p = at(s, u); arrows[b.turn].push(placed(s, V(p.x, profile(s, u), p.z), new THREE.Euler(0, Road.heading(s - 15 * M), 0))); }
        const s = b.a - 16 * M, u = g * (half(s, g) - 1), p = at(s, u), y = profile(s, u), o = V(p.x, y, p.z), X = (i % 4) * 256, Y = Math.floor(i / 4) * 256; x.fillStyle = '#eceae2'; x.fillRect(X, Y, 256, 256); x.strokeStyle = '#17170f'; x.lineWidth = 12; x.strokeRect(X + 14, Y + 14, 228, 228); x.fillStyle = '#17170f'; x.font = '800 46px Overpass, "Arial Narrow", sans-serif'; x.fillText('CURVA', X + 128, Y + 76); x.font = '900 142px Overpass, "Arial Narrow", sans-serif'; x.fillText(i + 1, X + 128, Y + 206);
        q.setFromAxisAngle(V(0, 1, 0), Road.heading(s) + 0.1 * g); for (const [a, h] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { v.set(a * 2.5, 4.4 + h * 5, 0.25).applyQuaternion(q).add(o); pos.push(v.x, v.y, v.z); v.set(0, 0, 1).applyQuaternion(q); nor.push(v.x, v.y, v.z); uv.push((X + 128 + a * 124) / 1024, 1 - (Y + 252 - h * 248) / 1024); } b.post = placed(s, o, new THREE.Euler(0, Road.heading(s) + 0.1 * g, 0)); });
      for (const w of [1, -1]) crowd(Truck.chevron(w), Fx.clean, arrows[w]); crowd(new Truck.Kit().box(5.2, 5.2, 0.2, 'steel', [0, 6.9, 0]).bar([-1.6, -3, -0.2], [-1.6, 9, -0.2], 0.16, 'steel', 7).bar([1.6, -3, -0.2], [1.6, 9, -0.2], 0.16, 'steel', 7).done(), Fx.clean, bends.map(b => b.post));
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const m = new THREE.MeshLambertMaterial({ map: t }); trash.push(m, t); const o = new THREE.Mesh(geo, m); o.receiveShadow = true; group.add(o);
    }
    const spots = [...Road.stages.map(t => [t.i ? t.from : 30 * M, `${t.i + 1}. ${t.name.toUpperCase()}`, `${Math.round(Road.altitude(level(t.from))).toLocaleString('pt-BR')} m de altitude`]), [LENGTH - 45 * M, 'CHEGADA', track.goal]], n = spots.length, tall = ROW * n + 16, mat = new THREE.MeshLambertMaterial({ map: words(spots.map(o => [o[1], o[2]])) }); trash.push(mat, mat.map);
    spots.forEach(([s], i) => {
      const span = (left(s) + right(s)) / 2 + 0.6, mid = (right(s) - left(s)) / 2, g = new THREE.Group(), p = at(s, mid), board = new THREE.BoxGeometry(30, 5.2, 0.5), uv = board.attributes.uv; g.position.set(p.x, profile(s, mid), p.z); g.rotation.y = Road.heading(s);
      board.clearGroups(); for (let j = 0; j < uv.count; j++) if (j >= 16 && j < 20) uv.setY(j, 1 - (i + 1 - uv.getY(j)) * ROW / tall); else uv.setXY(j, 0.5, 8 / tall); // só a frente tem letreiro
      const k = new THREE.Mesh(Truck.gate(span), Fx.solid), t = new THREE.Mesh(board, mat); k.castShadow = t.castShadow = true; t.position.set(0, 29.5, 0.6); t.scale.setScalar(Math.min((span * 2 - 1.5) / 30, 1)); g.add(k, t); group.add(g); gates.push({ s, g });
    });
  }
  // Pontes, balcões e túneis: uma malha só para cada um
  function join(geos) { const g = new THREE.BufferGeometry(), idx = []; let n = 0; for (const o of geos) { for (const i of o.index.array) idx.push(i + n); n += o.attributes.position.count; } for (const k of ['position', 'normal', 'way', 'mat', 'dim']) { const size = geos[0].attributes[k].itemSize, a = new Float32Array(n * size); let q = 0; for (const o of geos) { a.set(o.attributes[k].array, q); q += o.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, size)); } g.setIndex(idx); g.computeBoundingSphere(); for (const o of geos) o.dispose(); return g; }
  const works = [], decks = [];
  function structures() {
    for (const c of Road.covers) { const list = []; shell(c).traverse(o => o.geometry && list.push(o.geometry)); for (const o of Road.pillars) if (o.a >= c.a && o.b <= c.b) list.push(column(o).geometry); const m = new THREE.Mesh(join(list), Fx.rockAll); m.castShadow = m.receiveShadow = true; group.add(m); works.push({ a: c.a, b: c.b, g: m }); }
    if (lamps.length) { const bulbs = lamps.map(l => { const p = at(l.s, l.u); return placed(l.s, V(p.x, l.y, p.z), new THREE.Euler()); }); crowd(new THREE.SphereGeometry(0.55, 12, 8), Fx.bulb, bulbs); }
    Road.bridges.forEach((o, i) => { const a = Road.point(o.a, 0), b = Road.point(o.b, 0), len = a.distanceTo(b), g = new THREE.Mesh(Truck.bridge(len, W, i + 1), Fx.solid); a.y = level(o.a); b.y = level(o.b); g.rotation.order = 'YXZ'; g.rotation.set(Math.atan2(b.y - a.y, len), Math.atan2(a.x - b.x, a.z - b.z), 0); g.position.copy(a); g.position.y += 0.12; g.castShadow = g.receiveShadow = true; group.add(g); works.push({ a: o.a, b: o.b, g }); decks.push({ o, g }); });
  }
  // O que os morros escondem de cada trecho: descobre uma vez, quando a câmera chega ali, e guarda. Na dúvida, mostra
  const seen = new Map(), part = s => clamp(Math.floor(s / CH), 0, COUNT - 1);
  // Junto da estrada o morro foi cortado, então ali o relevo natural não conta como barreira
  const open = (x, z) => { const n = Road.near, i = Math.round((x - Road.west) / Road.cell), j = Math.round((z - Road.north) / Road.cell); return i >= 0 && j >= 0 && i < n.nx && j < n.ny && img.dist[j * n.nx + i] < 50 * 4; };
  const aims = Array.from({ length: COUNT }, (_, b) => { const l = []; for (const f of [0, 0.25, 0.5, 0.75, 1]) { const s = Math.min((b + f) * CH, LENGTH); for (const u of [0, -extent(s, -1), extent(s, 1)]) { const t = Road.point(s, u, V()); t.y = Math.max(level(s), u ? Math.max(natural(t.x, t.z), level(s) + (wallness(s, Math.sign(u)) > 0.3 ? Road.crest(s, Math.sign(u)) : 0)) : 0) + 14 * M; l.push(t); } } return l; });
  function sees(a) {
    let v = seen.get(a); if (v) return v; v = new Uint8Array(COUNT); const e = []; for (const f of [0, 0.5, 1]) for (const up of [9, 26]) { const s = Math.min((a + f) * CH, LENGTH), p = Road.point(s, 0, V()); p.y = level(s) + up * M; e.push(p); }
    for (let b = 0; b < COUNT; b++) { if (Math.abs(a - b) <= 6) { v[b] = 1; continue; } search: for (const t of aims[b]) for (const p of e) { const n = Math.min(Math.max(Math.ceil(p.distanceTo(t) / (40 * M)), 8), 60); let ok = 1; for (let i = 1; i < n; i++) { const k = i / n, x = lerp(p.x, t.x, k), z = lerp(p.z, t.z, k); if (natural(x, z) > lerp(p.y, t.y, k) + 12 * M && !open(x, z)) { ok = 0; break; } } if (ok) { v[b] = 1; break search; } } }
    seen.set(a, v); return v;
  }
  let seenKey = '';
  function reveal(a, b) { // a e b: trechos da câmera e do caminhão; sem eles, mostra tudo
    const key = a === null ? 'tudo' : a + ',' + b; if (key === seenKey) return; seenKey = key; const A = a === null ? null : sees(a), B = a === null ? null : sees(b), on = i => !A || A[i] || B[i];
    far.forEach((m, i) => { const g = near.get(i), v = !!on(i); m.visible = v && !g; if (g) g.visible = v; });
    for (const o of gates) o.g.visible = !!on(part(o.s)); for (const o of works) { o.g.visible = false; for (let i = part(o.a); i <= part(o.b); i++) if (on(i)) o.g.visible = true; }
    // Primeiro os de perto: só eles alcançam a área das sombras, que tem uns 85 m de lado em volta do caminhão
    for (const { m, list } of crowds) { const close = o => a !== null && Math.abs(part(o.s) - b) <= 3; let n = 0; for (const o of list) if (close(o) && on(part(o.s))) m.setMatrixAt(n++, o.matrix); const k = n; for (const o of list) if (!close(o) && on(part(o.s))) m.setMatrixAt(n++, o.matrix);
      m.castShadow = a === null || k > 0; m.onBeforeShadow = () => { m.count = a === null ? n : k; }; m.onAfterShadow = () => { m.count = n; }; m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }
  }
  const visibleAt = s => seenKey === 'tudo' || !seenKey || seenKey.split(',').some(c => sees(+c)[part(s)]);
  function chunk(i) { const g = new THREE.Group(), m = new THREE.Mesh(join([ribbon(stationsFor(i, DS), i * CH), rubble(i)]), Fx.strip); m.receiveShadow = m.castShadow = true; g.add(m); g.userData.green = () => { g.add(plants(i, Fx.level === 0 ? 0.55 : Fx.level === 1 ? 0.8 : 1)); g.userData.green = null; }; for (const f of Road.falls) if (part(f.s) === i) g.add(cascade(f)); return g; }
  function drop(i) { const g = near.get(i); group.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (!o.geometry?.userData.keep) o.geometry?.dispose(); }); near.delete(i); seenKey = ''; }
  const land = makeTerrain(img), trash = []; group.add(land.mesh);
  return { img,
    group, now, weather, near, crest, wallU, chunks: COUNT, CH, crowd, placed, homes, bends, far, land, lamps, image: img.image,
    build() {
      for (let i = 0; i < COUNT; i++) { const m = new THREE.Mesh(ribbon(stationsFor(i, DS * 5), i * CH), Fx.strip); far.push(m); group.add(m); }
      structures();
      dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), Fx.skyMat); dome.frustumCulled = false; dome.renderOrder = -1; group.add(dome, rain); mistBanks(); furniture();
    },
    // Um pedaço com mata e cascata, só para a tela de carregamento preparar os materiais; quem pede, descarta
    sample() { const g = chunk(Road.falls.length ? part(Road.falls[0].s) : 0); g.userData.green(); if (FIRS) { const o = new THREE.InstancedMesh(FIRS[0][0], Fx.firs, 1); o.customDepthMaterial = Fx.firShade; o.castShadow = o.receiveShadow = true; g.add(o); } return { g, free() { g.removeFromParent(); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (!o.geometry?.userData.keep) o.geometry?.dispose(); }); } }; },
    // Troca de pista: devolve a memória
    free() { for (const i of [...near.keys()]) drop(i); land.free(); group.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); }); for (const t of trash) t.dispose(); rain.material.dispose(); clouds[0]?.material.dispose(); group.removeFromParent(); },
    moods: () => MOOD.map((m, i) => LENGTH * (i + 0.5) / MOOD.length), // um ponto da estrada em cada clima
    setSpan(l) { span = [3, 5, 8][l]; Fx.u.uReach.value = span * CH; for (const i of [...near.keys()]) drop(i); },
    // Monta no máximo um pedaço por quadro; all = true monta tudo de uma vez (na largada)
    visibleAt,
    update(s, camera, all, open, time = 0) {
      const cam = camera.position;
      let grown = false; if (!all) for (const g of near.values()) if (g.userData.green) { g.userData.green(); seenKey = ''; grown = true; break; }
      const c = part(s), a = Math.max(c - 1, 0), b = Math.min(c + span, COUNT - 1); for (const i of [...near.keys()]) if (i < a - 1 || i > b + 1) drop(i);
      if (!grown) for (let n = c, k = 0; k < span * 2 + 4; k++, n = c + (k % 2 ? 1 : -1) * Math.ceil(k / 2)) { if (n < a || n > b || near.has(n)) continue; const g = chunk(n); near.set(n, g); group.add(g); seenKey = ''; if (!all) break; g.userData.green(); }
      if (FIRS) for (const [n, g] of near) { const o = g.children.find(m => m.isInstancedMesh && m.material === Fx.leaves), d = Math.abs((n + 0.5) * CH - Road.locate(cam.x, cam.z).s) < CH * [0.9, 1.3, 2.1][Fx.level] ? 0 : 1; if (o) for (const f of o.children) if (f.geometry !== FIRS[d][f.userData.fir]) f.geometry = FIRS[d][f.userData.fir]; }
      if (open) reveal(null); else { const q = Road.locate(cam.x, cam.z); reveal(part(q.s), c); }
      land.update(camera); Road.sway.t = time; for (const { o, g } of decks) g.rotation.z = 0.02 * Math.sin(time * 1.5 + o.a);
      dome.position.copy(cam); rain.material.uniforms.eye.value.copy(cam); rain.material.uniforms.k.value = now.rain; rain.visible = now.rain > 0.02;
      clouds[0].material.uniforms.k.value = clamp(0.35 + now.dens * 1400, 0.4, 1) * (now.mist ?? 1); const m = clouds[0], mt = new THREE.Matrix4(); for (let i = 0; i < m.count; i++) { const k = s + (hash(i, 53) - 0.3) * 2600 * M, q = clamp(Math.floor(k / (900 * M)) * 900 * M + hash(i, 55) * 900 * M, 0, LENGTH), d = -sd(q) * (160 + 1500 * hash(i, 54)) * M, p = at(q, 0), t = Road.heading(q); mt.setPosition(p.x + Math.cos(t) * d, level(clamp(s, 0, LENGTH)) + lerp(-420, 120, hash(i, 56)) * M, p.z - Math.sin(t) * d); m.setMatrixAt(i, mt); } m.instanceMatrix.needsUpdate = true;
    },
  };
};
