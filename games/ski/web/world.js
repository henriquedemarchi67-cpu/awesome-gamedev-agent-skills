// A montanha em números: alturas, pistas, saltos, sombra do sol e obstáculos. Não desenha nada.
// O mapa vem de tools/build_mountain.py com um ponto a cada 3 m; aqui ele ganha o dobro de pontos e o relevo fino da neve.
const makeWorld = async map => {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const unpack = async t => { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)); return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); };
  const pause = () => new Promise(r => setTimeout(r)); // deixa a tela de abertura respirar entre as contas
  const n = map.n, size = n * map.cell, N = n * 2, CELL = map.cell / 2;

  // ---------------------------------------------------------------- alturas
  const raw = await unpack(map.heights), h1 = new Float32Array(n * n), k = (map.high - map.low) / 65535;
  { const up = new Int32Array(n); for (let j = 0, q = 0; j < n; j++) { let left = 0; for (let i = 0; i < n; i++, q++) { up[i] = up[i] + (raw[q] | raw[q + n * n] << 8) & 65535; left = left + up[i] & 65535; h1[q] = map.low + left * k; } } }

  // pistas: distância ao eixo, com sinal (as listras da neve saem daqui), e o quanto o chão é de pista
  const lat = new Float32Array(n * n).fill(99), groom = new Float32Array(n * n), owner = new Int8Array(n * n).fill(-1);
  const runs = map.runs.map((r, id) => {
    const m = r.line.length / 2, x = [], z = [], s = [0]; for (let i = 0; i < m; i++) { x.push(r.line[i * 2]); z.push(r.line[i * 2 + 1]); if (i) s.push(s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1])); }
    const o = { ...r, index: id, x, z, s, length: s[m - 1], count: m };
    const nx = [], nz = []; for (let i = 0; i < m; i++) { const a = Math.max(i - 1, 0), b = Math.min(i + 1, m - 1), l = Math.hypot(x[b] - x[a], z[b] - z[a]); nx.push((x[b] - x[a]) / l); nz.push((z[b] - z[a]) / l); }
    o.at = (t, off = 0) => { t = clamp(t, 0, o.length - 0.01); let i = Math.min(Math.floor(t / o.length * (m - 1)), m - 2); while (i > 0 && s[i] > t) i--; while (i < m - 2 && s[i + 1] < t) i++; const f = (t - s[i]) / (s[i + 1] - s[i]), dx = lerp(nx[i], nx[i + 1], f), dz = lerp(nz[i], nz[i + 1], f); return { x: lerp(x[i], x[i + 1], f) - dz * off, z: lerp(z[i], z[i + 1], f) + dx * off, dx, dz }; };
    return o;
  });
  for (const r of runs) for (let i = 0; i < r.count - 1; i++) {
    const ax = r.x[i], az = r.z[i], dx = r.x[i + 1] - ax, dz = r.z[i + 1] - az, L = Math.hypot(dx, dz), R = r.half + 9;
    const i0 = clamp(Math.floor((Math.min(ax, ax + dx) - R) / map.cell), 0, n - 1), i1 = clamp(Math.ceil((Math.max(ax, ax + dx) + R) / map.cell), 0, n - 1), j0 = clamp(Math.floor((Math.min(az, az + dz) - R) / map.cell), 0, n - 1), j1 = clamp(Math.ceil((Math.max(az, az + dz) + R) / map.cell), 0, n - 1);
    for (let b = j0; b <= j1; b++) for (let a = i0; a <= i1; a++) {
      const px = a * map.cell - ax, pz = b * map.cell - az, t = clamp((px * dx + pz * dz) / (L * L), 0, 1), d = Math.hypot(px - dx * t, pz - dz * t); if (d > R) continue;
      const q = b * n + a, edge = 1 - smooth(r.half - 1.5, r.half + 2.5, d); if (edge > groom[q] || owner[q] === r.index || owner[q] < 0) { if (owner[q] === r.index && d >= Math.abs(lat[q])) continue; lat[q] = (px * dz - pz * dx < 0 ? 1 : -1) * d; groom[q] = Math.max(groom[q], edge); owner[q] = r.index; }
    }
  }
  await pause();

  // o dobro de pontos (curva suave pelos pontos do mapa) e, fora da pista, ondas de vento e montinhos
  const H = new Float32Array(N * N), tmp = new Float32Array(N * n), cub = (a, b, c, d) => (-a + 9 * b + 9 * c - d) / 16;
  for (let j = 0; j < n; j++) for (let i = 0, q = j * n; i < n; i++) { const a = h1[q + Math.max(i - 1, 0)], b = h1[q + i], c = h1[q + Math.min(i + 1, n - 1)], d = h1[q + Math.min(i + 2, n - 1)]; tmp[j * N + i * 2] = b; tmp[j * N + i * 2 + 1] = cub(a, b, c, d); }
  for (let j = 0; j < n; j++) { const a = Math.max(j - 1, 0) * N, b = j * N, c = Math.min(j + 1, n - 1) * N, d = Math.min(j + 2, n - 1) * N; for (let i = 0; i < N; i++) { H[j * 2 * N + i] = tmp[b + i]; H[(j * 2 + 1) * N + i] = cub(tmp[a + i], tmp[b + i], tmp[c + i], tmp[d + i]); } }
  await pause();
  const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1; };
  // salto natural: uma crista de neve que sobe devagar e acaba de repente; l = { x, z, yaw, h, w }
  const lip = (l, x, z) => { const X = x - l.x, Z = z - l.z, sn = Math.sin(l.yaw), cs = Math.cos(l.yaw), t = X * sn + Z * cs, u = Math.abs(X * cs - Z * sn), run = 7 + l.h * 4; if (t < -run || t > 5 || u > l.w + 5) return 0; return l.h * (t < 0 ? Math.pow(1 + t / run, 1.9) : 1 - smooth(0, 5, t)) * (1 - smooth(l.w - 2, l.w + 5, u)); }, lips = (map.lips || []).map(([x, z, yaw, h, w]) => ({ x, z, yaw, h, w }));
  // ondulações da pista: grupos de três lombadas compridas, só em trecho reto, com queda e longe dos saltos; rápido, tiram o peso do corpo
  const rollers = []; for (const r of runs) { const tall = { verde: 0.45, azul: 0.68, vermelha: 0.85, preta: 0.85 }[r.colour]; if (!tall || r.id === 'garganta') continue; const at = (x, z) => h1[clamp(Math.round(z / map.cell), 0, n - 1) * n + clamp(Math.round(x / map.cell), 0, n - 1)];
    for (let s = 170; s < r.length - 220;) { const a = r.at(s), b = r.at(s + 48), c = r.at(s + 96), drop = (at(a.x, a.z) - at(c.x, c.z)) / 96, half1 = (at(a.x, a.z) - at(b.x, b.z)) / 48, fine = drop > 0.13 && drop < 0.42 && Math.abs(half1 - drop) < 0.07 && a.dx * c.dx + a.dz * c.dz > 0.9 && !map.feats.some(f => Math.hypot(f.x - b.x, f.z - b.z) < 110) && !runs.some(o => o !== r && o.x.some((x, i) => Math.hypot(x - b.x, o.z[i] - b.z) < 62 + o.half)); if (fine) { rollers.push({ r, s, h: tall }); s += 290; } else s += 24; } }
  const bumpy = runs.findIndex(r => r.id === 'garganta');
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const q = (Math.min(j + 1 >> 1, n - 1)) * n + Math.min(i + 1 >> 1, n - 1), g = groom[q], x = i * CELL, z = j * CELL;
    if (g < 0.98) H[j * N + i] += (1 - g) * (0.34 * noise(x / 13 + z / 40, z / 22) + 0.16 * noise(x / 5.5, z / 7.5));
    const wide = owner[q] < 0 ? 1 : smooth(runs[owner[q]].half - 1, runs[owner[q]].half + 9, Math.abs(lat[q])); if (wide > 0) H[j * N + i] += wide * (0.95 * noise(x / 33 + z / 90, z / 38 + 7) + 0.30 * noise(x / 17, z / 19 + 3)); // ondulação larga da neve funda: dá ritmo à descida
    if (owner[q] === bumpy) { const u = lat[q], m = smooth(560, 640, z) * (1 - smooth(1040, 1120, z)) * (1 - smooth(6, 9, Math.abs(u))); if (m) H[j * N + i] += m * 0.34 * (Math.cos(z * 0.9) * Math.cos(x * 0.9 + 0.6 * noise(x / 20, z / 20))); } // montinhos da preta
  }
  await pause();

  for (const o of rollers) { const P = []; for (let s = -4; s <= 82; s += 4) P.push(o.r.at(o.s + s)); const R = o.r.half + 8, lo = k => Math.min(...P.map(p => p[k])) - R, hi = k => Math.max(...P.map(p => p[k])) + R;
    for (let j = Math.floor(lo('z') / CELL); j <= hi('z') / CELL; j++) for (let i = Math.floor(lo('x') / CELL); i <= hi('x') / CELL; i++) { const x = i * CELL, z = j * CELL; let best = 1e9, s = 0, u = 0; P.forEach((p, k) => { const X = x - p.x, Z = z - p.z, t = X * p.dx + Z * p.dz, d = X * X + Z * Z; if (d < best) { best = d; s = k * 4 - 4 + t; u = Math.abs(X * p.dz - Z * p.dx); } }); if (s > 0 && s < 78 && u < R) H[j * N + i] += o.h * 0.5 * (1 - Math.cos(s / 26 * 6.28319)) * (1 - smooth(o.r.half, R, u)); } }
  for (const l of lips) for (let j = Math.floor((l.z - 24) / CELL); j <= (l.z + 24) / CELL; j++) for (let i = Math.floor((l.x - 24) / CELL); i <= (l.x + 24) / CELL; i++) H[j * N + i] += lip(l, i * CELL, j * CELL);

  // ---------------------------------------------------------------- saltos, caixas e corrimãos: formas somadas ao chão
  const feats = map.feats.map((f, id) => {
    const dx = Math.sin(f.yaw), dz = Math.cos(f.yaw), o = { ...f, id, dx, dz }; // +t desce a pista; +u é a esquerda de quem desce
    if (f.kind === 'jump') { o.from = -0.5; o.to = f.run + f.table + f.land; o.wide = f.half + 2; }
    else { o.from = -5; o.to = f.len + 1; o.wide = 2; }
    return o;
  });
  const shape = (f, t, u) => {
    const a = Math.abs(u); if (f.kind !== 'jump') { if (t < -5 || t > -0.35) return 0; return (f.h + 0.12) * Math.pow((t + 5) / 4.65, 1.4) * (1 - smooth(0.9, 1.9, a)); }
    if (t <= 0 || t >= f.to || a >= f.wide) return 0; let y;
    if (t <= f.run) y = f.h * Math.pow(t / f.run, 1.75); else { const d = t - f.run; y = d < 0.3 ? lerp(f.h, f.h * 0.55, d / 0.3) : d < f.table ? f.h * lerp(0.55, 0.74, smooth(0, f.table, d)) : f.h * 0.74 * (1 - smooth(0, f.land, d - f.table)); }
    return y * (1 - smooth(f.half, f.wide, a));
  };
  const GRID = 32, cells = new Map(), put = (m, x, z, v) => { const c = (Math.floor(x / GRID) << 10) + Math.floor(z / GRID); (m.get(c) || m.set(c, []).get(c)).push(v); };
  for (const f of feats) { const seen = new Set(); for (let t = f.from; t <= f.to + 2; t += 4) for (const u of [-f.wide, f.wide]) { const x = f.x + f.dx * t + f.dz * u, z = f.z + f.dz * t - f.dx * u, c = (Math.floor(x / GRID) << 10) + Math.floor(z / GRID); if (!seen.has(c)) { seen.add(c); put(cells, x, z, f); } } }
  const none = [], featsAt = (x, z) => cells.get((Math.floor(x / GRID) << 10) + Math.floor(z / GRID)) || none;

  // altura do chão puro (curva suave entre os pontos) e do chão com os saltos
  const ground = (x, z) => {
    const a = clamp(x / CELL, 1, N - 2), b = clamp(z / CELL, 1, N - 2), i = Math.round(a), j = Math.round(b), u = a - i, v = b - j;
    const u0 = 0.5 * (0.5 - u) * (0.5 - u), u1 = 0.75 - u * u, u2 = 0.5 * (0.5 + u) * (0.5 + u), q = (Math.min(j, N - 2) * N) + Math.min(i, N - 2);
    return (H[q - N - 1] * u0 + H[q - N] * u1 + H[q - N + 1] * u2) * 0.5 * (0.5 - v) * (0.5 - v) + (H[q - 1] * u0 + H[q] * u1 + H[q + 1] * u2) * (0.75 - v * v) + (H[q + N - 1] * u0 + H[q + N] * u1 + H[q + N + 1] * u2) * 0.5 * (0.5 + v) * (0.5 + v);
  };
  const height = (x, z) => { let y = ground(x, z), best = 0; for (const f of featsAt(x, z)) { const X = x - f.x, Z = z - f.z, e = shape(f, X * f.dx + Z * f.dz, X * f.dz - Z * f.dx); if (e > best) best = e; } return y + best; };
  const normal = (x, z, o, e = 0.45) => { const a = height(x - e, z) - height(x + e, z), b = height(x, z - e) - height(x, z + e), l = 1 / Math.hypot(a, 2 * e, b); o.x = a * l; o.y = 2 * e * l; o.z = b * l; return o; };
  for (const f of feats) if (f.kind !== 'jump') { f.y0 = ground(f.x, f.z) + f.h; f.y1 = ground(f.x + f.dx * f.len, f.z + f.dz * f.len) + f.h; }
  const onRun = (x, z) => { const i = clamp(Math.round(x / map.cell), 0, n - 1), j = clamp(Math.round(z / map.cell), 0, n - 1), q = j * n + i; return { groom: groom[q], run: groom[q] > 0.05 ? owner[q] : -1, lat: lat[q] }; };

  // ---------------------------------------------------------------- mata, pedras, torres e casas: desenho e batida
  const list = async (t, k) => { const b = await unpack(t), d = new DataView(b.buffer), m = b.length / 6; return Array.from({ length: m }, (_, i) => ({ x: d.getUint16(i * 6, true) / 20, z: d.getUint16(i * 6 + 2, true) / 20, size: d.getUint16(i * 6 + 4, true) / k })); };
  const trees = await list(map.trees, 1000), rocks = await list(map.rocks, 1000), solid = new Map();
  for (const t of trees) { t.y = ground(t.x, t.z) - 0.15; put(solid, t.x, t.z, { x: t.x, z: t.z, y: t.y, r: 0.38 * t.size + 0.12, h: 9.6 * t.size, kind: 'tree' }); }
  for (const r of rocks) { r.y = ground(r.x, r.z); put(solid, r.x, r.z, { x: r.x, z: r.z, y: r.y, r: r.size * 0.78, h: r.size * 0.72, kind: 'rock' }); }
  // torres e estações escorregam pela linha do cabo até saírem das pistas; depois o cabo é esticado de novo, sempre alto
  const clearOf = (x, z, rx, rz, far, wide) => { for (const u of [-far, -far / 2, 0, far / 2, far]) for (const v of [-wide, 0, wide]) if (onRun(x + rx * u + rz * v, z + rz * u - rx * v).groom > 0.05) return false; return true; };
  const slide = list => {
    const n = list.length - 1, [ax, az] = list[0], [bx, bz] = list[n], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, gap = L / n, at = (x, z, k) => [x + dx * k, z + dz * k], floor = (x, z) => Math.max(ground(x, z), ground(x + dz * 2.9, z - dx * 2.9), ground(x - dz * 2.9, z + dx * 2.9), ground(x + dz * 4.2, z - dx * 4.2), ground(x - dz * 4.2, z + dx * 4.2)); // as cadeiras andam dos dois lados do cabo
    const t = list.map(([x, z, y], i) => { const end = i === n, reach = end ? 46 : gap * 0.44, y0 = ground(x, z); let best = i && onRun(x, z).groom > 0.05 ? null : 0; if (i) for (let k = 0; k <= reach; k += 1) { const go = [k, -k].find(k => { const [X, Z] = at(x, z, k); return (!end || Math.abs(ground(X, Z) - y0) < 3.5) && (end ? clearOf(X, Z, dx, dz, 9, 5) : clearOf(X, Z, dx, dz, 3, 3)); }); if (go !== undefined) { best = go; break; } } if (best === null) { if (!end) return null; best = 0; } const [X, Z] = at(x, z, best), g = ground(X, Z); return { x: X, z: Z, y: g, top: g + (best ? (end ? 5 : 11) : y - y0), d: Math.hypot(X - ax, Z - az) }; }).filter(Boolean); // sem lugar livre, a torre sai e o vão fica maior
    { const a = t[t.length - 2], b = t[t.length - 1]; let low = 99; for (let f = 0.3; f < 0.9; f += 0.05) low = Math.min(low, a.top + (b.top - a.top) * f - floor(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f)); if (low < 3) for (let k = 14; k < 46; k++) { const x = b.x - dx * k, z = b.z - dz * k, y = ground(x, z); if (y < b.y - 3 || !clearOf(x, z, dx, dz, 1.5, 1.5)) continue; t.splice(-1, 0, { x, z, y, top: floor(x, z) + 7.5, d: b.d - k }); break; } } // estação depois de uma quina: uma torre na beirada passa o cabo por cima
    const m = t.length - 1;
    for (let r = 0; r < 120; r++) { let ok = true; const up = new Set(); for (let i = 0; i < m; i++) for (let k = 2; k < 19; k++) { const f = k / 20, a = t[i], b = t[i + 1], low = a.top + (b.top - a.top) * f - Math.sin(f * Math.PI) * 1.6 - floor(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f); if (low < (i === m - 1 && f > 0.6 ? 3.6 : 5.2) && !(i === 0 && f < 0.4)) { if (i) up.add(i); if (i + 1 < m) up.add(i + 1); ok = false; } } if (ok) break; for (const i of up) t[i].top += 0.5; }
    return t; };
  const lifts = map.lifts.map((l, id) => { const t = slide(l.towers), last = l.towers[l.towers.length - 1], a = t[0], b = t[t.length - 1], L = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L; t.forEach((p, i) => i && i < t.length - 1 && put(solid, p.x, p.z, { x: p.x, z: p.z, y: p.y, r: 0.55, h: p.top - p.y, kind: 'tower' })); for (const p of [a, b]) for (const e of [-4, 4]) put(solid, p.x + dx * e, p.z + dz * e, { x: p.x + dx * e, z: p.z + dz * e, y: p.y, r: 0.6, h: 6, kind: 'tower' }); return { name: l.name, id, towers: t, length: L, dx, dz, a, b, exit: { x: last[0] + dx * 15, z: last[1] + dz * 15 } }; });
  const houses = map.houses.map(([x, z, yaw, k]) => { const y = ground(x, z); for (const a of [-3.2, 0, 3.2]) put(solid, x + Math.cos(yaw) * a * k, z - Math.sin(yaw) * a * k, { x: x + Math.cos(yaw) * a * k, z: z - Math.sin(yaw) * a * k, y, r: 3.6 * k, h: 6 * k, kind: 'house' }); return { x, z, y, yaw, k }; });
  const cats = [['parque', 0.18, 27], ['vista', 0.45, 22], ['primeira', 0.55, 25]].map(([id, t, off]) => { const r = runs.find(r => r.id === id), p = r.at(r.length * t, off), y = ground(p.x, p.z); put(solid, p.x, p.z, { x: p.x, z: p.z, y, r: 2.6, h: 2.6, kind: 'cat' }); return { ...p, y, yaw: Math.atan2(p.dx, p.dz) + 0.5 }; });
  const near = (x, z, fn) => { const a = Math.floor((x - 5) / GRID), b = Math.floor((x + 5) / GRID), c = Math.floor((z - 5) / GRID), d = Math.floor((z + 5) / GRID); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const o of solid.get((i << 10) + j) || none) if (fn(o)) return o; return null; };
  await pause();

  // ---------------------------------------------------------------- sol baixo: sombra que um morro faz no outro e a sombra comprida das árvores
  const e = 23 * Math.PI / 180, az = -2.35, sun = { x: Math.sin(az) * Math.cos(e), y: Math.sin(e), z: -Math.cos(az) * Math.cos(e) * 0.55 }; { const l = Math.hypot(sun.x, sun.y, sun.z); sun.x /= l; sun.y /= l; sun.z /= l; }
  const look = new Uint8Array(N * N * 4), shadow = new Float32Array(N), fall = sun.y / Math.abs(sun.x) * CELL, slant = sun.z / Math.abs(sun.x), sx = Math.sign(sun.x);
  { let prev = new Float32Array(N).fill(-1e9), cur = new Float32Array(N); // varre o mapa a partir do sol levando a altura da sombra
    for (let c = 0; c < N; c++) { const i = sx < 0 ? c : N - 1 - c; for (let j = 0; j < N; j++) { const b = clamp(j + slant, 0, N - 1), f = Math.floor(b), g = Math.min(f + 1, N - 1), s = c ? lerp(prev[f], prev[g], b - f) - fall : -1e9, y = H[j * N + i]; look[(j * N + i) * 4 + 2] = clamp(255 - (s - y + 1.5) / 7 * 255, 0, 255); cur[j] = Math.max(s, y); } [prev, cur] = [cur, prev]; } }
  await pause();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, x = H[j * N + Math.max(i - 1, 0)] - H[j * N + Math.min(i + 1, N - 1)], z = H[Math.max(j - 1, 0) * N + i] - H[Math.min(j + 1, N - 1) * N + i], l = 127 / Math.hypot(x, 2 * CELL, z); look[q * 4] = 128 + x * l; look[q * 4 + 1] = 128 + z * l; look[q * 4 + 3] = 255; }
  const len = 1 / Math.hypot(sun.x, sun.z), ux = -sun.x * len, uz = -sun.z * len, reach = Math.hypot(sun.x, sun.z) / sun.y;
  for (const t of trees) { const tall = 9 * t.size, steps = Math.ceil(tall * 2.2 / 1.2); for (let s = 0; s <= steps; s++) { const d = s * 1.2, x = t.x + ux * d, z = t.z + uz * d, top = t.y + tall - d / reach, y = H[clamp(Math.round(z / CELL), 0, N - 1) * N + clamp(Math.round(x / CELL), 0, N - 1)]; if (top < y) break; const r = (1.35 * t.size) * clamp((top - y) / tall, 0.1, 1) + 0.5, R = Math.ceil(r / CELL); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const i = Math.round(x / CELL) + a, j = Math.round(z / CELL) + b; if (i < 0 || j < 0 || i >= N || j >= N) continue; const g = Math.hypot(i * CELL - x, j * CELL - z), v = 255 - 205 * (1 - smooth(r * 0.55, r + 0.9, g)), q = (j * N + i) * 4 + 3; if (v < look[q]) look[q] = v; } } }

  // quantas vezes por segundo quem anda em v atravessa as listras da máquina (m/s de lado dentro da pista)
  const across = (x, z, v) => { const c = map.cell * 1.5, l = (a, b) => onRun(x + a, z + b).lat; return onRun(x, z).groom < 0.6 ? 0 : Math.min(Math.abs(v.x * (l(c, 0) - l(-c, 0)) + v.z * (l(0, c) - l(0, -c))) / (2 * c), Math.hypot(v.x, v.z)); };
  return { name: map.name, across, size, N, CELL, H, n, cell: map.cell, lat, groom, owner, look, lip, lips, rollers, sun, runs, feats, shape, lifts, houses, cats, trees, rocks, ground, height, normal, onRun, near, featsAt, noise, start: map.start, low: map.low, high: map.high, clamp, lerp, smooth };
};
if (typeof module !== 'undefined') module.exports = makeWorld;
