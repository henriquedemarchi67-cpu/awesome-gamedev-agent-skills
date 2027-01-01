// A estrada: traçado e relevo reais (road-data.js) em unidades do jogo, mais os buracos e desabamentos inventados.
// Tudo é medido em duas coordenadas: s, a distância desde o começo, e u, o lado (negativo = precipício, positivo = montanha).
const Road = (() => {
  const M = Settings.meter, { clamp, lerp } = THREE.MathUtils, D = RoadData;
  const bytes = b => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Uint16Array(a.buffer); };
  const raw = bytes(D.route), relief = bytes(D.relief), n0 = raw.length / 3, BASE = 1700; // altitude que vira y = 0
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const hash = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const wave = (x, k = 0) => { const i = Math.floor(x), f = ease(x - i); return lerp(hash(i, k), hash(i + 1, k), f); }; // ruído suave em uma dimensão

  // Amostras a cada 2,5 m, com curva suave entre os pontos do mapa
  const DS = 2.5 * M, K = D.step / 2.5, N = (n0 - 1) * K + 1, X = new Float64Array(N), Z = new Float64Array(N), Y = new Float64Array(N), TXs = new Float64Array(N), TZs = new Float64Array(N), BEND = new Float64Array(N);
  const spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < N; i++) {
    const k = Math.min(Math.floor(i / K), n0 - 2), t = i / K - k, at = (j, c) => raw[clamp(j, 0, n0 - 1) * 3 + c];
    const v = c => spline(at(k - 1, c), at(k, c), at(k + 1, c), at(k + 2, c), t);
    X[i] = (v(0) - 32768) / 4 * M; Z[i] = (v(1) - 32768) / 4 * M; Y[i] = (v(2) / 10 - BASE) * M;
  }
  for (let i = 0; i < N; i++) { const a = Math.max(i - 1, 0), b = Math.min(i + 1, N - 1), x = X[b] - X[a], z = Z[b] - Z[a], l = Math.hypot(x, z); TXs[i] = x / l; TZs[i] = z / l; }
  for (let i = 0; i < N; i++) { const a = Math.max(i - 3, 0), b = Math.min(i + 3, N - 1); BEND[i] = (TXs[a] * TZs[b] - TZs[a] * TXs[b]) / ((b - a) * DS); } // positivo = curva para a montanha
  const LENGTH = (N - 1) * DS;
  const mix = (arr, s) => { const f = clamp(s / DS, 0, N - 1.001), i = Math.floor(f); return arr[i] + (arr[i + 1] - arr[i]) * (f - i); };
  const bend = s => mix(BEND, s);

  // ---------------------------------------------------------------- trechos, buracos e desabamentos
  const stages = Settings.stages.map((t, i, all) => ({ ...t, i, from: LENGTH * i / all.length, to: LENGTH * (i + 1) / all.length }));
  const gaps = [], slides = [], falls = [], buses = [], rocks = [], RUN = 24 * M, sharp = (a, b) => { let m = 0; for (let s = a; s <= b; s += DS) m = Math.max(m, Math.abs(bend(s))); return m; };
  {
    // Procura em cada trecho os lugares mais retos para os buracos; o resto vai nos vãos entre eles
    const busy = [], free = (s, r) => s > 70 * M && s < LENGTH - 90 * M && busy.every(([a, b]) => s + r < a || s - r > b) && stages.every(t => Math.abs(s - t.from) > r * 0.5 + 45 * M);
    for (const t of stages) {
      for (const width of t.gaps) {
        const w = width * M; let best = null;
        for (let s = t.from + 100 * M; s < t.to - 110 * M; s += 10 * M) if (free(s, 170 * M)) { const k = sharp(s - 70 * M, s + w + 70 * M) + 0.5 * sharp(s - 12 * M, s + w + 30 * M); if (!best || k < best.k) best = { s, k }; }
        if (best) { gaps.push({ a: best.s, b: best.s + w, w, turbo: width >= 21 }); busy.push([best.s - 80 * M, best.s + w + 70 * M]); }
      }
      const pick = (list, count, r, make, seed, calm) => { for (let c = 0, tries = 0; c < count && tries < 200; tries++) { const s = lerp(t.from, t.to, 0.08 + 0.86 * hash(tries + t.i * 97, seed)); if (!free(s, r) || (calm && sharp(s - 20 * M, s + 20 * M) > calm)) continue; busy.push([s - r, s + r]); list.push(make(s, c)); c++; } };
      pick(falls, t.falls, 40 * M, s => ({ s }), 1);
      pick(slides, t.slides, 45 * M, (s, c) => ({ a: s - (12 + 5 * c) * M, b: s + (12 + 5 * c) * M, keep: 15.5 + 2 * hash(s) }), 2);
      pick(rocks, t.rocks, 40 * M, s => ({ s }), 3);
      pick(buses, t.buses, 60 * M, (s, c) => ({ s, parked: (c + t.i) % 2 === 0 }), 4, 0.0045); // ônibus nunca em curva fechada
    }
    for (const l of [gaps, slides]) l.sort((p, q) => p.a - q.a); for (const l of [falls, rocks, buses]) l.sort((p, q) => p.s - q.s);
  }
  const W = Settings.halfWidth;
  const gapAt = s => { for (const g of gaps) if (s > g.a && s < g.b) return g; return null; };
  function left(s) { // meia largura do lado do precipício: some quase toda nos desabamentos
    let w = W + 1.5 - 3 * s / LENGTH + (wave(s / (28 * M), 5) - 0.4) * 1.3 * M + (wave(s / (4 * M), 6) - 0.5) * 0.35 * M; // aperta mais perto do fim
    for (const g of gaps) if (s > g.a && s < g.b + 75 * M) w += 1.3 * M * (1 - ease((s - g.b - 35 * M) / (40 * M))); // respiro no pouso
    for (const o of buses) { const d = Math.abs(s - o.s) - (o.parked ? 14 : 56) * M; if (d < 14 * M) w = Math.max(w, lerp(w, Settings.bay - right(s), 1 - ease(Math.max(d, 0) / (14 * M)))); } // recuo para cruzar com o ônibus
    for (const d of slides) if (s > d.a - 9 * M && s < d.b + 9 * M) w = lerp(w, d.keep - right(s), ease((s - d.a + 9 * M) / (9 * M)) * ease((d.b + 9 * M - s) / (9 * M)));
    return w;
  }
  const right = s => W + (wave(s / (34 * M), 7) - 0.4) * 0.9 * M;
  // Altura do leito: mapa real + rampa antes do buraco + chegada um pouco mais baixa
  function level(s) {
    let y = mix(Y, s) + (wave(s / (11 * M), 8) - 0.5) * 0.55 + (wave(s / (5 * M), 9) - 0.5) * 0.28;
    for (const g of gaps) {
      if (s > g.a - 13 * M && s <= g.a) { const t = (s - g.a + 13 * M) / (13 * M); y += t * t * 1.7 * M; }
      else if (s > g.a && s < g.b) { const t = (s - g.a) / g.w; y += lerp(1.7 * M, -1.1 * M, t); }
      else if (s >= g.b && s < g.b + 34 * M) y -= (1 - ease((s - g.b) / (34 * M))) * 1.1 * M;
    }
    return y;
  }
  const tilt = s => clamp(bend(s) * 14, -0.03, 0.1); // curva para a montanha é inclinada para dentro
  const VERGE = 0.8 * M;
  // Perfil de lado a lado usado pela física e pela malha
  function profile(s, u) {
    const y = level(s), wl = left(s), g = gapAt(s); let h = y - u * tilt(s);
    if (u > W) h += Math.min((u - W) * 0.2, 2);
    if (u < -wl) { const o = -wl - u; h = y + wl * tilt(s) + (o < VERGE ? 0.5 * Math.sin(o / VERGE * Math.PI) - o * 0.12 : -0.13 * VERGE - (o - VERGE) * 2.6); }
    if (g) h = Math.min(h, y - Math.min(Math.min(s - g.a, g.b - s) * 11, 95) - (W - u) * 0.9);
    return h;
  }

  // ---------------------------------------------------------------- do mundo para a estrada
  const CELL = 14 * M, grid = new Map(), key = (i, j) => i * 100003 + j;
  for (let i = 0; i < N; i++) { const a = Math.floor(X[i] / CELL), b = Math.floor(Z[i] / CELL); for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) { const k = key(a + p, b + q); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); } }
  const hit = { s: 0, u: 0, i: 0 };
  function locate(x, z) { // ponto mais perto na estrada; devolve sempre o mesmo objeto
    const l = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); let best = 1e18, at = hit.i;
    if (l) { for (const i of l) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < best) { best = d; at = i; } } }
    else for (let i = 0; i < N; i += 4) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < best) { best = d; at = i; } }
    const dx = x - X[at], dz = z - Z[at], along = dx * TXs[at] + dz * TZs[at]; let s = at * DS + along / Math.max(1 - bend(at * DS) * (-dx * TZs[at] + dz * TXs[at]), 0.3);
    s = clamp(s, (at - 1) * DS, (at + 1) * DS); const c = clamp(s, 0, LENGTH), tx = mix(TXs, c), tz = mix(TZs, c), px = x - mix(X, c), pz = z - mix(Z, c);
    hit.i = at; hit.s = c; hit.u = -px * tz + pz * tx; return hit;
  }
  const point = (s, u, out = new THREE.Vector3()) => { const c = clamp(s, 0, LENGTH), e = s - c, tx = mix(TXs, c), tz = mix(TZs, c); return out.set(mix(X, c) - tz * u + tx * e, 0, mix(Z, c) + tx * u + tz * e); };
  const heading = s => { const c = clamp(s, 0, LENGTH); return Math.atan2(-mix(TXs, c), -mix(TZs, c)); };
  const pose = (s, u = 0, lift = 6.2) => { const p = point(s, u); p.y = profile(clamp(s, 0, LENGTH), u) + lift; return { p, yaw: heading(s) }; };

  // ---------------------------------------------------------------- relevo real em volta
  const cellM = D.cell * M, west = D.west * M, north = D.north * M;
  const cellY = (i, j) => (relief[clamp(j, 0, D.ny - 1) * D.nx + clamp(i, 0, D.nx - 1)] / 10 - BASE) * M;
  function natural(x, z) { const a = (x - west) / cellM, b = (z - north) / cellM, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return lerp(lerp(cellY(i, j), cellY(i + 1, j), u), lerp(cellY(i, j + 1), cellY(i + 1, j + 1), u), v); }
  // A encosta é real; perto da estrada ela é aberta para o precipício ficar mais fundo
  const carve = (h, y, u) => u < 0 ? lerp(Math.min(h, y - 26 * M + u * 1.25), h, ease((-u - 190 * M) / (260 * M))) : h;

  // Interface que a física usa
  const nrm = new THREE.Vector3(), height = (x, z) => { const p = locate(x, z); return profile(p.s, p.u); };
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
    // Paredão da montanha e a beirada de lá do buraco, para quem pula curto
    wall(x, z, y) {
      const p = locate(x, z), s = p.s, u = p.u, tx = mix(TXs, s), tz = mix(TZs, s); wallHit.d = right(s) - u; wallHit.x = tz; wallHit.z = -tx;
      if (y !== undefined) for (const g of gaps) if (s > g.a + g.w * 0.5 && s < g.b + 6 * M && y < level(g.b) - u * tilt(g.b) - 2.6) { const d = g.b - s; if (d < wallHit.d) { wallHit.d = d; wallHit.x = -tx; wallHit.z = -tz; } }
      return wallHit;
    },
  };
  return { M, DS, N, LENGTH, W, VERGE, BASE, stages, gaps, slides, falls, buses, rocks, gapAt, left, right, level, tilt, bend, profile, locate, point, heading, pose, natural, carve, cellY, physics, wave, hash, ease, X, Z, TXs, TZs, nx: D.nx, ny: D.ny, cell: cellM, west, north, altitude: y => y / M + BASE };
})();
if (typeof module !== 'undefined') module.exports = Road;
