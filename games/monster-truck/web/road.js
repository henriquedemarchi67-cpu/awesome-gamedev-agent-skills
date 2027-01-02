// A estrada: traçado e relevo reais (maps/<pista>.js e .png) em unidades do jogo, mais os perigos inventados.
// Tudo é medido em duas coordenadas: s, a distância desde o começo, e u, o lado (negativo = esquerda, positivo = direita).
// Em cada ponto um lado costuma ser a montanha e o outro o precipício; quem diz é side(s): +1 montanha à direita, -1 à esquerda.
let Road = null;
const makeRoad = (id, diff = 0) => {
  const M = Settings.meter, { clamp, lerp } = THREE.MathUtils, D = TrackData[id], T = Settings.tracks[id], L = Settings.levels[diff], OPEN = !!T.open; // OPEN: planície de gelo e dunas, sem paredão nem abismo
  const bytes = (b, Type) => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Type(a.buffer); };
  const raw = bytes(D.route, Uint16Array), rawSide = bytes(D.side, Uint8Array), n0 = raw.length / 3; let low = 1e9; for (let i = 2; i < raw.length; i += 3) low = Math.min(low, raw[i] / 10); const BASE = T.base || Math.floor(low); // altitude que vira y = 0
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const hash = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const wave = (x, k = 0) => { const i = Math.floor(x), f = ease(x - i); return lerp(hash(i, k), hash(i + 1, k), f); }; // ruído suave em uma dimensão

  // Amostras a cada 2,5 m, com curva suave entre os pontos do mapa
  const DS = 2.5 * M, K = D.step / 2.5, N = (n0 - 1) * K + 1, F64 = () => new Float64Array(N), X = F64(), Z = F64(), Y = F64(), TXs = F64(), TZs = F64(), BEND = F64(), SIDE = F64();
  const spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < N; i++) {
    const k = Math.min(Math.floor(i / K), n0 - 2), t = i / K - k, at = (j, c) => raw[clamp(j, 0, n0 - 1) * 3 + c];
    const v = c => spline(at(k - 1, c), at(k, c), at(k + 1, c), at(k + 2, c), t);
    X[i] = (v(0) - 32768) / 4 * M; Z[i] = (v(1) - 32768) / 4 * M; Y[i] = (v(2) / 10 - BASE) * M; SIDE[i] = clamp((lerp(rawSide[k], rawSide[k + 1], t) - 128) / 100, -1, 1);
  }
  // Dunas gigantes que cruzam a pista: a mesma conta de tools/build_tracks.py, para a crista ficar viva
  const ridges = (D.ridges || []).map(([s, h, l, l2, k, c]) => ({ s: s * M, h: h * M, l: l * M, l2: l2 * M, k, c: c / M }));
  const RB = 40 * M, rows = []; for (const o of ridges) for (let i = Math.max(Math.floor((o.s - o.l) / RB) - 1, 0); i <= (o.s + o.l2) / RB + 1; i++) (rows[i] ||= []).push(o);
  function ridge(s, u) { const l = rows[Math.floor(s / RB)]; let y = 0; if (l) for (const o of l) { const x = s - o.s - (o.k + o.c * u) * u, d = (Math.sqrt(x * x + 4 * M * M) - 2 * M) / (x < 0 ? o.l : o.l2); if (d < 1) y = Math.max(y, o.h * (1 - d) ** 1.35); } return y; }
  const skew = (s, u) => ridges.length ? ridge(s, u) - ridge(s, 0) : 0; // a crista cruza a pista torta: quanto a duna sobe ou desce para o lado
  if (ridges.length) for (let i = 0; i < N; i++) Y[i] += ridge(i * DS, 0);
  for (let i = 0; i < N; i++) { const a = Math.max(i - 1, 0), b = Math.min(i + 1, N - 1), x = X[b] - X[a], z = Z[b] - Z[a], l = Math.hypot(x, z); TXs[i] = x / l; TZs[i] = z / l; }
  for (let i = 0; i < N; i++) { const a = Math.max(i - 3, 0), b = Math.min(i + 3, N - 1); BEND[i] = (TXs[a] * TZs[b] - TZs[a] * TXs[b]) / ((b - a) * DS); } // positivo = curva para a direita
  const LENGTH = (N - 1) * DS;
  const mix = (arr, s) => { const f = clamp(s / DS, 0, N - 1.001), i = Math.floor(f); return arr[i] + (arr[i + 1] - arr[i]) * (f - i); };
  const bend = s => mix(BEND, s), side = s => mix(SIDE, s), sd = s => mix(SIDE, s) < 0 ? -1 : 1;

  // ---------------------------------------------------------------- relevo real em volta: mapa fino perto, mapa largo ao longe
  const near = D.near, far = D.far, cell = near.cell * M, west = -(near.nx - 1) / 2 * cell, north = -(near.ny - 1) / 2 * cell, fcell = far.cell * M, fwest = -(far.nx - 1) / 2 * fcell;
  const grab = (o, i, j) => (o.low + o.data[clamp(j, 0, o.ny - 1) * o.nx + clamp(i, 0, o.nx - 1)] * o.unit - BASE) * M;
  const sample = (o, a, b) => { const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return lerp(lerp(grab(o, i, j), grab(o, i + 1, j), u), lerp(grab(o, i, j + 1), grab(o, i + 1, j + 1), u), v); };
  const natural = (x, z) => { const a = (x - west) / cell, b = (z - north) / cell; return a < 0 || b < 0 || a > near.nx - 1 || b > near.ny - 1 ? sample(far, (x - fwest) / fcell, (z - fwest) / fcell) : sample(near, a, b); };

  // ---------------------------------------------------------------- do mundo para a estrada
  const CELL = 14 * M, grid = new Map(), key = (i, j) => i * 100003 + j;
  for (let i = 0; i < N; i++) { const a = Math.floor(X[i] / CELL), b = Math.floor(Z[i] / CELL); for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) { const k = key(a + p, b + q); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); } }
  const hit = { s: 0, u: 0, i: 0 };
  const closest = (x, z) => { const l = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); let best = 1e18, at = 0; if (l) { for (const i of l) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < best) { best = d; at = i; } } } else for (let i = 0; i < N; i += 4) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < best) { best = d; at = i; } } return at; };
  function locate(x, z) { // ponto mais perto na estrada; devolve sempre o mesmo objeto
    const at = closest(x, z), dx = x - X[at], dz = z - Z[at], along = dx * TXs[at] + dz * TZs[at]; let s = at * DS + along / Math.max(1 - bend(at * DS) * (-dx * TZs[at] + dz * TXs[at]), 0.3);
    s = clamp(s, (at - 1) * DS, (at + 1) * DS); const c = clamp(s, 0, LENGTH), tx = mix(TXs, c), tz = mix(TZs, c), px = x - mix(X, c), pz = z - mix(Z, c);
    hit.i = at; hit.s = c; hit.u = -px * tz + pz * tx; return hit;
  }
  const point = (s, u, out = new THREE.Vector3()) => { const c = clamp(s, 0, LENGTH), e = s - c, tx = mix(TXs, c), tz = mix(TZs, c); return out.set(mix(X, c) - tz * u + tx * e, 0, mix(Z, c) + tx * u + tz * e); };
  const heading = s => { const c = clamp(s, 0, LENGTH); return Math.atan2(-mix(TXs, c), -mix(TZs, c)); };

  // ---------------------------------------------------------------- até onde a encosta detalhada vai de cada lado, e quanto ela sobe ou desce até lá
  const FLANK = 28 * M, ext = [F64(), F64()], rise = [F64(), F64()]; // 0 = esquerda, 1 = direita
  for (const k of [0, 1]) {
    const sg = k ? 1 : -1, a = F64(), p = new THREE.Vector3(), r = F64();
    for (let i = 0; i < N; i++) { let e = FLANK; for (let t = 7 * M; t <= FLANK; t += 1.5 * M) { point(i * DS, sg * t, p); const j = closest(p.x, p.z), far = Math.abs(j - i); if (far * DS > 14 * M + t * 0.5 && (X[j] - p.x) ** 2 + (Z[j] - p.z) ** 2 < (t - 0.4 * M) ** 2) { e = t - 0.75 * M; break; } } a[i] = e; }
    const b = F64(); for (let i = 0; i < N; i++) { let m = FLANK; for (let j = -3; j <= 3; j++) m = Math.min(m, a[clamp(i + j, 0, N - 1)]); b[i] = m; }
    for (let i = 0; i < N; i++) { let t = 0; for (let j = -3; j <= 3; j++) t += b[clamp(i + j, 0, N - 1)]; ext[k][i] = t / 7; }
    for (let i = 0; i < N; i++) { point(i * DS, sg * ext[k][i], p); r[i] = natural(p.x, p.z) - Y[i] - skew(i * DS, sg * ext[k][i]); }
    for (let i = 0; i < N; i++) { let t = 0; for (let j = -4; j <= 4; j++) t += r[clamp(i + j, 0, N - 1)]; rise[k][i] = t / 9; }
  }
  // Quanto cada ponto é campo aberto: nem paredão nem precipício dos dois lados
  const PLAIN = F64(); { const soft = (r, i) => 1 - ease((r[i] / M - 2.5) / 4) - ease((-r[i] / M - 1.5) / 4); for (let i = 0; i < N; i++) PLAIN[i] = OPEN ? 1 : ease((Math.min(soft(rise[0], i), soft(rise[1], i)) - 0.35) / 0.5); }
  const plain = s => mix(PLAIN, s);
  const extent = (s, sg) => mix(ext[sg > 0 ? 1 : 0], s), climb = (s, sg) => mix(rise[sg > 0 ? 1 : 0], s);
  const wallness = (s, sg) => OPEN ? 0 : ease((climb(s, sg) / M - 2.5) / 4), dropness = (s, sg) => OPEN ? 0 : ease((-climb(s, sg) / M - 1.5) / 4);

  // ---------------------------------------------------------------- trechos e perigos
  const stages = T.stages.map((t, i, all) => ({ ...t, i, from: LENGTH * i / all.length, to: LENGTH * (i + 1) / all.length, gold: t.gold * L.time }));
  const gaps = [], slides = [], falls = [], buses = [], rocks = [], bridges = [], humps = [], covers = [], patches = [], lakes = (D.lakes || []).map(l => l.map(v => v * M)), sharp = (a, b) => { let m = 0; for (let s = a; s <= b; s += DS) m = Math.max(m, Math.abs(bend(s))); return m; };
  // Gelo: lagos inteiros, da margem a margem, e manchas soltas na neve. 0 = nada, 1 = liso
  const lakeAt = s => { let k = 0; for (const [a, b] of lakes) k = Math.max(k, (a <= 0 ? 1 : ease((s - a) / (22 * M) + 0.5)) * (b >= LENGTH - 5 * M ? 1 : ease((b - s) / (22 * M) + 0.5))); return k; };
  const ice = (s, u) => { let k = lakeAt(s); if (k < 1) for (const o of patches) { const d = (s - o.s) / o.a; if (d > -1.3 && d < 1.3) { const e = (u - o.u) / o.b, a = Math.atan2(e, d), r = Math.hypot(d, e) * (1 + 0.16 * Math.sin(a * 3 + o.k) + 0.1 * Math.sin(a * 5 + o.k * 2)); k = Math.max(k, ease((1 - r) / 0.22)); } } return k; };
  const steady = (a, b) => { const g = sd((a + b) / 2); for (let s = a; s <= b; s += DS * 2) if (side(s) * g < 0.85 || climb(s, g) < 6 * M || climb(s, -g) > -7 * M) return 0; return g; }; // mesmo lado do começo ao fim, com parede e precipício
  {
    const busy = [], free = (s, r) => s > 70 * M && s < LENGTH - 90 * M && busy.every(([a, b]) => s + r < a || s - r > b) && stages.every(t => Math.abs(s - t.from) > r * 0.5 + 45 * M);
    for (const t of stages) { // primeiro os buracos, nos lugares mais retos do trecho
      for (const width of t.gaps) {
        const wide = Math.min(Math.round(width * L.gap), 27), w = wide * M; let best = null;
        for (let s = t.from + 100 * M; s < t.to - 110 * M; s += 10 * M) if (free(s, 170 * M)) { const k = sharp(s - 70 * M, s + w + 70 * M) + 0.5 * sharp(s - 12 * M, s + w + 30 * M) + (steady(s - 15 * M, s + w + 30 * M) ? 0 : 0.02); if (!best || k < best.k) best = { s, k }; }
        if (best) { gaps.push({ a: best.s, b: best.s + w, w, turbo: wide >= 21 }); busy.push([best.s - 80 * M, best.s + w + 70 * M]); }
      }
      for (let c = 0; c < (t.bridges || 0); c++) { const w = (13 + 9 * hash(c + t.i * 7, 21)) * M; let best = null; for (let s = t.from + 80 * M; s < t.to - 90 * M; s += 10 * M) if (free(s + w / 2, 60 * M)) { const k = sharp(s - 15 * M, s + w + 15 * M) + 0.006 * hash(s, 22) + (climb(s, -sd(s)) < -9 * M ? 0 : 0.03); if (!best || k < best.k) best = { s, k }; } if (best) { bridges.push({ a: best.s, b: best.s + w, w }); busy.push([best.s - 18 * M, best.s + w + 18 * M]); } }
    }
    if (T.cover) { // estrada sob a pedra: cabe entre os buracos, sempre com a montanha do mesmo lado
      const C = T.cover; let sum = 0; for (let tries = 0; tries < 1500 && sum < C.part * LENGTH; tries++) { const len = lerp(C.len[0], C.len[1], hash(tries, 23)) * M * (tries < 700 ? 1 : 0.55), a = lerp(60 * M, LENGTH - 80 * M - len, hash(tries, 24)), b = a + len; if (covers.some(c => a < c.b + 45 * M && b > c.a - 45 * M) || gaps.some(g => a < g.b + 48 * M && b > g.a - 30 * M) || stages.some(t => t.i && a < t.from + 14 * M && b > t.from - 14 * M)) continue; const g = steady(a - 12 * M, b + 12 * M); if (!g || sharp(a, b) > 0.016) continue; covers.push({ a, b, side: g, kind: C.kind, roof: C.roof * M }); sum += len; } covers.sort((p, q) => p.a - q.a);
    }
    const tallAt = s => [-9, 0, 9].every(d => Math.abs(side(s + d * M)) > 0.95 && climb(s + d * M, sd(s)) > 14 * M); const under = (s, r) => covers.some(c => s + r > c.a && s - r < c.b), many = n => Math.round(n * L.more);
    for (const t of stages) {
      const pick = (list, count, r, make, seed, calm, open, rule) => { for (let c = 0, tries = 0; c < count && tries < 300; tries++) { const s = lerp(t.from, t.to, 0.08 + 0.86 * hash(tries + t.i * 97, seed)); if (!free(s, r) || (rule && !rule(s)) || (calm && sharp(s - 20 * M, s + 20 * M) > calm * (1 + Math.floor(tries / 100) * 0.4)) || (open && under(s, open))) continue; busy.push([s - r, s + r]); list.push(make(s, c)); c++; } };
      pick(falls, t.falls, 40 * M, s => ({ s }), 1, 0, 10 * M, tallAt); // só onde há paredão alto
      pick(buses, t.buses, 60 * M, (s, c) => ({ s, parked: (c + t.i) % 2 === 0 }), 4, 0.0045); // nunca em curva fechada
      pick(slides, many(t.slides), 45 * M, (s, c) => ({ a: s - (12 + 5 * (c % 4)) * M, b: s + (12 + 5 * (c % 4)) * M, keep: 15.5 + 2 * hash(s) }), 2, 0.02, T.cover?.kind === 'tunnel' ? 30 * M : 0);
      const had = rocks.length, want = many(t.rocks); pick(rocks, want, 40 * M, s => ({ s }), 3, 0.006, 12 * M); pick(rocks, want - (rocks.length - had), 32 * M, s => ({ s }), 33, 0.006, 12 * M); // se faltou lugar, aceita pedras mais juntas
      pick(humps, many(t.humps || 0), 26 * M, s => ({ s, h: lerp(0.55, 1.05, hash(s, 25)) * M, l: lerp(4, 7, hash(s, 26)) * M, l2: lerp(4, 7, hash(s, 26)) * M }), 5, 0.02);
      if (t.ice) { const n = Math.round(t.ice * (0.75 + 0.25 * L.more)), step = (t.to - t.from - 130 * M) / n; for (let c = 0; c < n; c++) { const s = t.from + 70 * M + step * (c + 0.2 + 0.6 * hash(c + t.i * 31, 101)); if (lakeAt(s) > 0) continue; patches.push({ s, u: (hash(s, 102) - 0.5) * 9 * M, a: lerp(11, 24, hash(s, 103)) * M, b: lerp(3.4, 8, hash(s, 104)) * M, k: hash(s, 105) * 40 }); } }
    }
    for (const l of [gaps, slides, bridges]) l.sort((p, q) => p.a - q.a); for (const l of [falls, rocks, buses, humps]) l.sort((p, q) => p.s - q.s);
  }
  // Pilares e janelas dos túneis, do lado do vazio
  const pillars = []; for (const c of covers) if (c.kind === 'tunnel') { let s = c.a; while (s < c.b) { const len = (3.5 + 3 * hash(s, 27)) * M, e = Math.min(s + len, c.b); pillars.push({ a: s, b: e, side: -c.side, roof: c.roof }); s = e + (6 + 6 * hash(s, 28)) * M; if (c.b - s < 4 * M) { pillars.push({ a: c.b - 4 * M, b: c.b, side: -c.side, roof: c.roof }); break; } } }

  const W = Settings.halfWidth * T.width * L.width, VERGE = 0.8 * M;
  const gapAt = s => { for (const g of gaps) if (s > g.a && s < g.b) return g; return null; }, bridgeAt = s => { for (const g of bridges) if (s > g.a && s < g.b) return g; return null; };
  // Quanto a pedra cobre a estrada em s: 0 nada, 1 tudo. O túnel começa de uma vez; o balcão entra aos poucos
  const cover = { k: 0, c: null }; function covered(s) { cover.k = 0; cover.c = null; for (const c of covers) if (s >= c.a && s <= c.b) { cover.c = c; cover.k = c.kind === 'tunnel' ? 1 : ease((s - c.a) / (16 * M)) * ease((c.b - s) / (16 * M)); break; } return cover; }
  const WIDE = (() => { // respiro nas curvas de cotovelo, que só some uns 20 m depois
    const a = F64(), o = F64(); for (let i = 0; i < N; i++) { const k = 1.5 * M * ease((Math.abs(BEND[i]) * M - 0.03) / 0.05); if (k) for (let j = -4; j <= 10; j++) { const t = clamp(i + j, 0, N - 1); a[t] = Math.max(a[t], k * (j < 0 ? 1 + j / 5 : 1 - j / 11)); } }
    for (let i = 0; i < N; i++) o[i] = (a[Math.max(i - 1, 0)] + a[i] + a[Math.min(i + 1, N - 1)]) / 3; return o;
  })(), widen = s => mix(WIDE, s);
  const cliffSide = s => { // meia largura do lado do precipício: some quase toda nos desabamentos
    let w = W + 1.5 - 3 * s / LENGTH + (wave(s / (28 * M), 5) - 0.4) * 1.3 * M + (wave(s / (4 * M), 6) - 0.5) * 0.35 * M; // aperta mais perto do fim
    for (const g of gaps) if (s > g.a && s < g.b + 75 * M) w += 1.3 * M * (1 - ease((s - g.b - 35 * M) / (40 * M))); // respiro no pouso
    for (const o of buses) { const d = Math.abs(s - o.s) - (o.parked ? 14 : 56) * M; if (d < 14 * M) w = Math.max(w, lerp(w, T.bay - rockSide(s), 1 - ease(Math.max(d, 0) / (14 * M)))); } // recuo para cruzar
    for (const d of slides) if (s > d.a - 9 * M && s < d.b + 9 * M) w = lerp(w, d.keep * Math.max(L.width, 0.93) - rockSide(s), ease((s - d.a + 9 * M) / (9 * M)) * ease((d.b + 9 * M - s) / (9 * M)));
    for (const c of covers) if (c.kind === 'tunnel' && s > c.a - 16 * M && s < c.b + 8 * M) w = lerp(w, Math.max(w, W + 0.45 * M), ease((s - c.a + 16 * M) / (8 * M)) * ease((c.b + 8 * M - s) / (8 * M))); // dentro do túnel a largura é certa
    return w + widen(s) + (lakes.length ? lakeAt(s) * (T.lakeWide || 0) * M : 0);
  }, rockSide = s => W + (wave(s / (34 * M), 7) - 0.4) * 0.9 * M, rocky = s => rockSide(s) + widen(s) + (lakes.length ? lakeAt(s) * (T.lakeWide || 0) * M : 0);
  const left = s => { const k = (1 + side(s)) / 2; return k > 0.999 ? cliffSide(s) : k < 0.001 ? rocky(s) : lerp(rocky(s), cliffSide(s), k); }, right = s => { const k = (1 + side(s)) / 2; return k > 0.999 ? rocky(s) : k < 0.001 ? cliffSide(s) : lerp(cliffSide(s), rocky(s), k); }, half = (s, sg) => sg > 0 ? right(s) : left(s);
  // Entulho que caiu na pista, ou crista de duna
  // Entulho em curva fechada com a pista da largura do caminhão vira rampa para o abismo: ali não fica
  for (let i = humps.length - 1; i >= 0; i--) { const o = humps[i]; if (Math.abs(bend(o.s)) * M > 1 / 45 && half(o.s, 1) + half(o.s, -1) < 5.2 * M) humps.splice(i, 1); }
  function lump(s) { let y = 0; for (const o of humps) { const d = (s - o.s) / (s < o.s ? o.l : o.l2); if (d > -2.5 && d < 2.5) y += o.h * Math.exp(-d * d); } return y; }
  // Altura do leito: mapa real + rampa antes do buraco + chegada um pouco mais baixa
  function level(s) {
    const b = bridgeAt(s); if (b) return lerp(level(b.a), level(b.b), (s - b.a) / b.w);
    let y = mix(Y, s) + (wave(s / (11 * M), 8) - 0.5) * 0.55 + (wave(s / (5 * M), 9) - 0.5) * 0.28;
    for (const g of gaps) {
      if (s > g.a - 13 * M && s <= g.a) { const t = (s - g.a + 13 * M) / (13 * M); y += t * t * 1.7 * M; }
      else if (s > g.a && s < g.b) { const t = (s - g.a) / g.w; y += lerp(1.7 * M, -1.1 * M, t); }
      else if (s >= g.b && s < g.b + 34 * M) y -= (1 - ease((s - g.b) / (34 * M))) * 1.1 * M;
    }
    y += lump(s); return y;
  }
  const sway = { t: 0 }, rock = s => { const g = bridgeAt(s); return g ? 0.03 * Math.sin(sway.t * 1.5 + g.a) * Math.sin((s - g.a) / g.w * Math.PI) : 0; }; // ponte balançando
  // Inclinação para dentro da curva; do lado do precipício quase nada, para não escorregar
  const tilt = s => clamp(bend(s) * 14, lerp(-0.03, -0.1, wallness(s, -1)), lerp(0.03, 0.1, wallness(s, 1))) + rock(s);
  const reach = b => b.w === undefined ? 0 : W * 0.97; // meia largura da ponte
  // Parede da montanha: topo e afastamento em cada altura
  const crest = (s, sg = sd(s)) => { const r = climb(s, sg); return clamp(r, 0, 34 * M) * (0.72 + 0.4 * wave(s / (23 * M), 11)) * wallness(s, sg) + (covered(s).c && cover.c.side === sg ? 9 * M * cover.k : 0); };
  const bulge = (s, h) => ((wave(s / (9 * M) + 0.35 * wave(h / (7 * M), 12), 13) - 0.5) * 3.2 + (wave(s / (3.4 * M), 14) - 0.5) * 1.1 + (wave(h / (4.5 * M) + s / (60 * M), 15) - 0.5) * 2) * M;
  const talus = s => (0.7 + 1.9 * wave(s / (8 * M), 17)) * (covered(s).c ? 1 - 0.85 * cover.k : 1) * M; // altura do monte de terra e pedra que escorreu do paredão
  const wallU = (s, h, sg = sd(s)) => Math.min(half(s, sg) + 0.5 + talus(s) * (1 - (1 - Math.min(h / talus(s), 1)) ** 1.6) + h * 0.15 + Math.max(0, bulge(s, h) * ease(h / (5 * M)) + 0.5 * M * ease(h / (2 * M))), extent(s, sg) - 1.5 * M);
  const swell = (s, sg, o) => ((wave(s / (19 * M) + o / (31 * M), 111 + sg) - 0.5) * 1.5 + (wave(o / (9 * M) - s / (40 * M), 113 + sg) - 0.5) * 0.7) * (1 - lakeAt(s)) * (T.swell || 0) * M; // ondas de neve e de areia fora da pista
  // Altura da encosta fora da estrada, o = distância depois da beira; serve à física e às plantas
  function flank(s, sg, o) {
    const y = level(s), w = half(s, sg), e = Math.max(extent(s, sg) - w, M), r = climb(s, sg), t = clamp(o / e, 0, 1), base = y - sg * w * tilt(s), kw = wallness(s, sg), kd = dropness(s, sg);
    const soft = base + skew(s, sg * (w + Math.min(o, e))) + (OPEN ? r * t * lerp(t, 1, t) + (mix(Y, s) - base) * ease(t * 1.15) + swell(s, sg, o) * ease(t * 4) * ease((1 - t) * 4) : r * t), up = (() => { const c = crest(s, sg), q = Math.min(c * 0.15 + 1.5 * M, e * 0.7); return o < q ? base + c * ease(o / q) : lerp(base + c, base + r, clamp((o - q) / (e - q), 0, 1)); })(), down = base + Math.max(r, -45 * M) * (1 - (1 - t) ** 2.6) + Math.min(r + 45 * M, 0) * t * t;
    return lerp(lerp(soft, up, kw), down, kd);
  }
  // O corte da montanha, do pé ao alto: 15 pontos (afastamento do meio da estrada e altura sobre o leito). A malha desenha estes
  // pontos e a física usa os mesmos, guardados por estação: o caminhão encosta na pedra que aparece, e não numa parede invisível
  const ROWS = 15, rockFace = (s, sg) => {
    const w = half(s, sg), e = extent(s, sg), r = climb(s, sg), kw = wallness(s, sg), ks = 1 - kw, top = crest(s, sg), edge = skew(s, sg * w) - sg * w * tilt(s), T = Math.min(talus(s), top * 0.25), T2 = Math.min(T + 1.3 * M, top * 0.45), a1 = wallU(s, top, sg), A = new Float64Array(ROWS), H = new Float64Array(ROWS), y = level(s);
    for (let j = 0; j < ROWS; j++) {
      let a, h; if (j < 10) { h = j < 3 ? T * j / 2 : j === 3 ? T2 : lerp(T2, top, [0.1, 0.24, 0.42, 0.62, 0.82, 1][j - 4]); a = wallU(s, h, sg); h += lerp(edge, 0, Math.min(j / 2, 1)); } else { const t = [0.12, 0.3, 0.5, 0.75, 1][j - 10]; a = lerp(a1, e, t); h = lerp(top, r + 0.4 * M, t); }
      if (ks > 0) { const t = ((j + 1) / ROWS) ** 1.2, x = lerp(w, e, t); a = a * kw + x * ks; h = h * kw + (lerp(y + edge, flank(s, sg, x - w), ease((x - w) / (2 * M))) - y) * ks; }
      A[j] = Math.min(j ? Math.max(a, A[j - 1] + 0.01) : a, e + 0.01 * j); H[j] = h;
    } return { A, H };
  };
  const faces = [new Array(N), new Array(N)], faceAt = (i, sg) => faces[sg > 0 ? 1 : 0][i] ||= rockFace(Math.min(i * DS, LENGTH), sg), cut = { A: new Float64Array(ROWS), H: new Float64Array(ROWS), s: -1, sg: 0 };
  function faceCut(s, sg) { if (cut.s === s && cut.sg === sg) return cut; cut.s = s; cut.sg = sg; const f = clamp(s / DS, 0, N - 1), i = Math.min(Math.floor(f), N - 2), t = f - i, a = faceAt(i, sg), b = faceAt(i + 1, sg); for (let j = 0; j < ROWS; j++) { cut.A[j] = lerp(a.A[j], b.A[j], t); cut.H[j] = lerp(a.H[j], b.H[j], t); } return cut; }
  const rocky0 = (s, sg) => !OPEN && wallness(s, sg) > 0.02 && !covered(s).c;
  function rockH(s, sg, a, edge) { const c = faceCut(s, sg), w = half(s, sg); if (a <= c.A[0]) return lerp(edge, c.H[0], clamp((a - w) / Math.max(c.A[0] - w, 0.01), 0, 1)); for (let j = 1; j < ROWS; j++) if (a < c.A[j]) return lerp(c.H[j - 1], c.H[j], (a - c.A[j - 1]) / (c.A[j] - c.A[j - 1])); return c.H[ROWS - 1]; }
  // Afastamento da pedra na altura h, só onde ela é íngreme demais para a roda subir; 1e9 se ali não há paredão
  function rockU(s, sg, h) { const c = faceCut(s, sg); for (let j = 1; j < 10; j++) { const d = c.A[j] - c.A[j - 1], r = c.H[j] - c.H[j - 1]; if (r < d * 1.7 || r < 0.3 * M) continue; if (h <= c.H[j]) return lerp(c.A[j - 1], c.A[j], clamp((h - c.H[j - 1]) / r, 0, 1)); } return 1e9; }
  // Perfil de lado a lado usado pela física e pela malha
  function profile(s, u) {
    const y = level(s), sg = u < 0 ? -1 : 1, w = half(s, sg), a = Math.abs(u), g = gapAt(s), b = bridgeAt(s); let h = y - u * tilt(s) + (a <= w ? skew(s, u) : 0);
    if (a > w) {
      const o = a - w, kw = wallness(s, sg), kd = dropness(s, sg), edge = y - sg * w * tilt(s) + skew(s, sg * w);
      const verge = edge + (o < VERGE ? 0.5 * Math.sin(o / VERGE * Math.PI) - o * 0.12 : -0.13 * VERGE - (o - VERGE) * 2.6), berm = edge + Math.min(o * 0.2, 2); // dentro do paredão não há chão em cima: quem entra ali saiu da estrada
      h = ridges.length ? flank(s, sg, o) : rocky0(s, sg) ? y + rockH(s, sg, a, edge - y) : kd > 0.5 ? (climb(s, sg) > -45 * M ? Math.max(verge, flank(s, sg, o)) : verge) : kw > 0.5 ? berm : lerp(edge, flank(s, sg, o), ease(o / (2 * M)));
    }
    if (g) h = Math.min(h, y - Math.min(Math.min(s - g.a, g.b - s) * 11, 95) - (W - u * sd(s)) * 0.9);
    if (b && a > reach(b)) h = Math.min(h, y - Math.min(Math.min(s - b.a, b.b - s) * 6, 60));
    return h;
  }
  const pose = (s, u = 0, lift = 6.2) => { const p = point(s, u); p.y = profile(clamp(s, 0, LENGTH), u) + lift; return { p, yaw: heading(s) }; };
  // Teto de pedra em cima de (s, u); Infinity onde é céu aberto
  function roofAt(s, u) { const { k, c } = covered(s); if (!c || k < 0.35) return Infinity; const edge = lerp(half(s, c.side), -half(s, -c.side) - 1.5 * M, k); if (u * c.side < edge - 1) return Infinity; return level(s) + c.roof + (1 - k) * 5 * M; }

  // Interface que a física usa
  const nrm = new THREE.Vector3(), height = (x, z) => { // perto da estrada, o perfil dela; mais longe, a mesma serra que aparece na tela
    const p = locate(x, z), s = p.s, u = p.u, g = u < 0 ? -1 : 1, h = profile(s, u), o = Math.abs(u) - extent(s, g); if (o <= 0) return h;
    return lerp(h, natural(x, z), ease(Math.min(o / (2 * M), 1)) * (1 - wallness(s, g)));
  };
  const wallHit = { d: 99, x: 0, z: 0 };
  const physics = {
    solids: [],
    // Nos saltos a estrada pode curvar enquanto o caminhão voa: o voo acompanha a curva, sem corrigir quem entrou torto
    glide(b, dt) {
      const { s } = locate(b.p.x, b.p.z); if (!gaps.some(g => s > g.a - 4 * M && s < g.b + 45 * M) || b.p.y < level(s)) return;
      const go = b.v.x * -Math.sin(heading(s)) + b.v.z * -Math.cos(heading(s)); let turn = heading(s) - heading(s - go * dt); turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (Math.abs(turn) > 0.03) return;
      const c = Math.cos(turn), k = Math.sin(turn), x = b.v.x; b.v.x = x * c + b.v.z * k; b.v.z = b.v.z * c - x * k; b.q.premultiply(new THREE.Quaternion(0, Math.sin(turn / 2), 0, Math.cos(turn / 2)));
    }, height,
    normal(x, z) { const e = 0.5; return nrm.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize().clone(); },
    // Paredão dos dois lados, onde houver, e a beirada de lá do buraco, para quem pula curto
    wall(x, z, y) {
      const p = locate(x, z), s = p.s, u = p.u, tx = mix(TXs, s), tz = mix(TZs, s), g0 = u < 0 ? -1 : 1; wallHit.d = 99;
      for (const sg of [g0, -g0]) { if (rocky0(s, sg)) { if (u * sg < 0) continue; const d = rockU(s, sg, y === undefined ? 0 : y - level(s)) - u * sg; if (d < wallHit.d && d > -3 * M) { wallHit.d = d; wallHit.x = tz * sg; wallHit.z = -tx * sg; } continue; } const d = half(s, sg) - u * sg; if (d > wallHit.d || d < -2 * M || wallness(s, sg) < 0.1 || (wallness(s, sg) < 0.5 && crest(s, sg) < 1.5 * M)) continue; if (y !== undefined && y > level(s) + Math.max(crest(s, sg), 2 * M)) continue; wallHit.d = d; wallHit.x = tz * sg; wallHit.z = -tx * sg; } // barranco baixo não é parede: o caminhão sobe
      if (y !== undefined) for (const g of gaps) if (s > g.a + g.w * 0.5 && s < g.b + 6 * M && y < level(g.b) - u * tilt(g.b) - 2.6) { const d = g.b - s; if (d < wallHit.d) { wallHit.d = d; wallHit.x = -tx; wallHit.z = -tz; } }
      return wallHit;
    },
    // Só nas pistas abertas: quanto o chão escorrega e quanto segura quem sai da estrada
    slip: T.slip === undefined ? null : (x, z) => { const p = locate(x, z); return lerp(T.slip, 1, ice(p.s, p.u)); },
    drag: OPEN ? (x, z) => { const p = locate(x, z); return 0.7 * ease((Math.abs(p.u) - half(p.s, p.u < 0 ? -1 : 1)) / (4 * M)) * (1 - lakeAt(p.s)); } : null,
    roof: covers.length ? (x, z) => { const p = locate(x, z); return roofAt(p.s, p.u); } : null,
  };
  // Checkpoints: um em cada largada e outros pelo caminho, sempre onde dá para recomeçar: antes da corrida de um buraco ou logo depois dele,
  // longe de pedra e desabamento. Nas pistas abertas ficam no meio das curvas, e assim cortar caminho deixa um para trás.
  const clear = s => gaps.every(g => s < g.a - 85 * M || s > g.b + 11 * M) && slides.every(d => s < d.a - 16 * M || s > d.b + 9 * M) && rocks.every(r => s < r.s - 60 * M || s > r.s + 20 * M) && humps.every(o => Math.abs(s - o.s) > 24 * M) && ridges.every(o => s < o.s - o.l * 0.8 || s > o.s + o.l2 * 0.9) && bridges.every(b => s < b.a - 12 * M || s > b.b + 6 * M) && covers.every(c => Math.abs(s - c.a) > 12 * M && Math.abs(s - c.b) > 12 * M) && buses.every(o => Math.abs(s - o.s) > 16 * M) && (!rail || Math.abs(s - rail) > 75 * M);
  // Trem: cruza num ponto reto e plano, com chão parecido dos dois lados
  let rail = 0; if (T.train !== undefined) { const t = stages[T.train]; let best = 1e9; for (let s = t.from + 260 * M; s < t.to - 180 * M; s += 10 * M) { if (lakeAt(s) > 0 || patches.some(o => Math.abs(o.s - s) < 45 * M) || humps.some(o => Math.abs(o.s - s) < 60 * M)) continue; let k = sharp(s - 60 * M, s + 60 * M) * 9000; const p = new THREE.Vector3(); let a = level(s); for (const g of [-1, 1]) { a = level(s); for (let u = 20 * M; u <= 300 * M; u += 20 * M) { point(s, g * u, p); const h = natural(p.x, p.z), j = closest(p.x, p.z); k += Math.abs(h - a) * 0.5 + (Math.abs(j * DS - s) > 60 * M && Math.hypot(X[j] - p.x, Z[j] - p.z) < 30 * M ? 60 : 0); a = h; } } if (k < best) { best = k; rail = s; } } }
  const checks = stages.map(t => ({ s: t.i ? t.from - 30 * M : 14 * M, start: t.i }));
  for (let i = 0; i < stages.length; i++) { const end = i + 1 < stages.length ? checks[i + 1].s : LENGTH - 60 * M; let s = checks[i].s; for (;;) { const a = s + (OPEN ? 150 : 130) * M, b = s + (OPEN ? 290 : 240) * M; let at = 0, k = -1; for (let q = a; q < Math.min(b + 260 * M, end - 60 * M); q += 4 * M) { if (q > b && at) break; if (!clear(q)) continue; const v = OPEN ? Math.abs(bend(q)) + 1e-6 : 1 - (q - a) / LENGTH; if (v > k) { k = v; at = q; } } if (!at) break; checks.push({ s: at }); s = at; } }
  for (const g of gaps) { const s = g.b + 14 * M; if (clear(s) && checks.every(c => Math.abs(c.s - s) > 55 * M)) checks.push({ s }); } checks.sort((a, b) => a.s - b.s);
  return { checks, clear, ridges, rail, id, diff, track: T, hard: L, M, DS, N, LENGTH, W, VERGE, FLANK, BASE, stages, gaps, slides, falls, buses, rocks, bridges, humps, covers, pillars, covered, roofAt, sway, gapAt, bridgeAt, left, right, half, side, sd, extent, climb, plain, ice, lakeAt, lakes, patches, open: OPEN, wallness, dropness, crest, bulge, talus, rocky: rocky0, faceCut, rockFace, wallU, flank, level, tilt, bend, profile, locate, point, heading, pose, natural, physics, wave, hash, ease, X, Z, TXs, TZs, near, far, cell, west, north, fcell, fwest, altitude: y => y / M + BASE };
};
// Só o traçado, em metros, para desenhar o mapa de uma pista que ainda não foi montada
const routeOf = id => { const s = atob(TrackData[id].route), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); const q = new Uint16Array(a.buffer), o = []; for (let i = 0; i < q.length; i += 3) o.push([(q[i] - 32768) / 4, (q[i + 1] - 32768) / 4, q[i + 2] / 10]); return o; };
if (typeof module !== 'undefined') module.exports = makeRoad;
