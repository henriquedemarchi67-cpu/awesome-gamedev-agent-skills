// Os quatro lugares do jogo, só em números: relevo, paredes, pista e pontos de partida.
// Nada aqui desenha; scenery.js transforma isto em cena e physics.js usa para o contato.
const Terrain = (() => {
  const clamp = (x, a, b) => Math.min(Math.max(x, a), b), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const CELL = 2.5;

  // Arena de cantos redondos: distância até a parede e a direção que ela empurra.
  const bowl = (hx, hz, r) => (x, z) => {
    const qx = Math.abs(x) - (hx - r), qz = Math.abs(z) - (hz - r), sx = x < 0 ? 1 : -1, sz = z < 0 ? 1 : -1;
    if (qx > 0 && qz > 0) { const l = Math.hypot(qx, qz); return { d: r - l, x: sx * qx / l, z: sz * qz / l }; }
    return qx > qz ? { d: r - qx, x: sx, z: 0 } : { d: r - qz, x: 0, z: sz };
  };

  // Morro de terra: sobe "up", anda "flat" no topo e desce "down", virado para "yaw" (0 = +x).
  function mound({ x, z, yaw = 0, up, flat, down, w, h, curve = 1, skirt = 1.5 }) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return (px, pz) => {
      const dx = px - x, dz = pz - z, a = dx * c + dz * s, b = Math.abs(-dx * s + dz * c);
      const top = a < -flat / 2 ? 1 - (-flat / 2 - a) / up : a > flat / 2 ? 1 - (a - flat / 2) / down : 1;
      if (top <= 0) return 0;
      const y = h * (a < 0 ? Math.pow(top, curve) : top), side = (b - w / 2) / (skirt * h);
      return side <= 0 ? y : Math.max(0, Math.min(y, h * (1 - side)));
    };
  }

  // ---------------------------------------------------------------- pista de corrida
  function makeTrack(points, width) {
    const raw = [], n = points.length;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [-1, 0, 1, 2].map(k => points[(i + k + n) % n]);
      for (let s = 0; s < 24; s++) { const t = s / 24, f = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); raw.push([f(0), f(1)]); }
    }
    let length = 0; const along = [0];
    raw.forEach((p, i) => { const q = raw[(i + 1) % raw.length]; length += Math.hypot(q[0] - p[0], q[1] - p[1]); along.push(length); });
    const count = Math.round(length / 6), step = length / count, P = [];
    for (let i = 0, j = 0; i < count; i++) { const d = i * step; while (along[j + 1] < d) j++; const p = raw[j], q = raw[(j + 1) % raw.length], t = (d - along[j]) / (along[j + 1] - along[j]); P.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); }
    const at = d => {
      d = ((d % length) + length) % length; const i = Math.min(Math.floor(d / step), count - 1), p = P[i], q = P[(i + 1) % count], t = d / step - i, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return { x: mix(p[0], q[0], t), z: mix(p[1], q[1], t), dx: (q[0] - p[0]) / l, dz: (q[1] - p[1]) / l };
    };
    // t = distância na volta; s = desvio lateral, positivo à direita de quem corre
    const project = (x, z) => {
      let best = Infinity, t = 0, s = 0;
      for (let i = 0; i < count; i++) {
        const p = P[i], q = P[(i + 1) % count], sx = q[0] - p[0], sz = q[1] - p[1], ll = sx * sx + sz * sz, u = clamp(((x - p[0]) * sx + (z - p[1]) * sz) / ll, 0, 1);
        const ex = x - p[0] - sx * u, ez = z - p[1] - sz * u, g = ex * ex + ez * ez;
        if (g < best) { best = g; t = (i + u) * step; s = sx * ez - sz * ex; }
      }
      return { t, s: Math.sign(s) * Math.sqrt(best) };
    };
    // Curva para a direita > 0, suavizada para a inclinação entrar aos poucos
    const turn = P.map((_, i) => { let sum = 0; for (let k = -5; k <= 5; k++) { const a = at((i + k) * step - 8), b = at((i + k) * step + 8); sum += Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz) / 16; } return sum / 11; });
    const bend = t => { const f = ((t / step) % count + count) % count, i = Math.floor(f); return mix(turn[i % count], turn[(i + 1) % count], f - i); };
    const pose = (d, side, y) => { const a = at(d); return { p: new THREE.Vector3(a.x - a.dz * side, y, a.z + a.dx * side), yaw: Math.atan2(-a.dx, -a.dz) }; };
    return { points: P, length, width, at, project, bend, pose };
  }

  // ---------------------------------------------------------------- lugares
  const VENUES = {
    // Estádio do show: morros com carros no meio, como nas fotos
    show: () => ({
      hx: 230, hz: 155, r: 95, start: { x: 0, z: 105, yaw: 0 }, doors: [[-220, -30], [220, -30], [-80, -145], [80, -145], [-120, 145], [120, 145]],
      mounds: [
        { x: 0, z: -20, up: 44, flat: 12, down: 44, w: 34, h: 12 },
        { x: -112, z: 20, yaw: Math.PI / 2, up: 34, flat: 8, down: 34, w: 30, h: 8.5 },
        { x: 112, z: 20, yaw: Math.PI / 2, up: 34, flat: 8, down: 34, w: 30, h: 8.5 },
      ],
    }),
    // Corrida: quatro retas ligadas por curvas inclinadas, com um atalho pelo morro
    race: () => {
      const track = makeTrack([[-150, 170], [0, 170], [150, 170], [262, 158], [300, 110], [258, 64], [150, 57], [30, 57], [-60, 50], [-92, 0], [-60, -50], [30, -57], [150, -57], [258, -64], [300, -112], [262, -158], [150, -170], [0, -170], [-150, -170], [-262, -160], [-304, -100], [-300, 0], [-304, 100], [-262, 160]], 60);
      const on = (x, z) => track.project(x, z).t;
      const jumps = [
        { t: on(70, 170), up: 40, flat: 34, down: 48, h: 12 },
        ...[150, 112, 74].map(x => ({ t: on(x, 57), up: 14, flat: 0, down: 18, h: 3.6 })),
        { t: on(100, -57), up: 38, flat: 12, down: 44, h: 10 },
        { t: on(70, -170), up: 40, flat: 40, down: 50, h: 13 },
        { t: on(-120, -170), up: 34, flat: 8, down: 44, h: 9 },
        ...[-40, 0, 40].map(z => ({ t: on(-300, z), up: 16, flat: 0, down: 20, h: 4 })),
      ];
      const H = track.width / 2;
      const profile = t => { let y = 0; for (const j of jumps) { let a = t - j.t; if (a > track.length / 2) a -= track.length; if (a < -track.length / 2) a += track.length; const top = a < -j.flat / 2 ? 1 - (-j.flat / 2 - a) / j.up : a > j.flat / 2 ? 1 - (a - j.flat / 2) / j.down : 1; if (top > 0) y = Math.max(y, j.h * (a < 0 ? top : top * top * (3 - 2 * top))); } return y; };
      const cut = { x: 0, z: 0, w: 34 }; // atalho: rasga o morro entre a segunda e a terceira reta
      return {
        hx: 350, hz: 215, r: 120, track, jumps, cut, start: { x: -60, z: 170, yaw: -Math.PI / 2 },
        shape: (x, z) => {
          const { t, s } = track.project(x, z), bend = track.bend(t), lean = clamp(Math.abs(bend) * 19, 0, 0.3), out = -Math.sign(bend) * s; // out > 0 é o lado de fora
          const edge = clamp(out, -H, H), base = profile(t) + (edge + H) * lean, over = Math.abs(s) - H;
          let y = over <= 0 ? base : mix(base, 9, smooth(0, 24, over));
          const inCut = smooth(cut.w / 2 + 12, cut.w / 2, Math.abs(x - cut.x)) * smooth(56, 44, Math.abs(z));
          if (inCut) y = mix(y, 7 * smooth(40, 6, Math.abs(z)), inCut);
          return y;
        },
      };
    },
    // Salto longo: um corredor só para isso
    jump: () => ({
      hx: 520, hz: 72, r: 60, start: { x: -480, z: 0, yaw: -Math.PI / 2 }, lip: -110,
      mounds: [{ x: -110, z: 0, up: 120, flat: 0, down: 12, w: 44, h: 38, curve: 1.5, skirt: 0.9 }],
    }),
    // Treino: rampas de todo tamanho e uma parede curva em volta
    stunt: () => ({
      hx: 240, hz: 165, r: 100, start: { x: -165, z: 0, yaw: -Math.PI / 2 }, bank: true,
      mounds: [
        { x: 0, z: 0, up: 62, flat: 26, down: 62, w: 44, h: 22, curve: 1.15 },
        { x: -60, z: 88, up: 36, flat: 8, down: 36, w: 32, h: 11 }, { x: 60, z: 88, up: 36, flat: 8, down: 36, w: 32, h: 11 },
        { x: 0, z: -92, up: 52, flat: 6, down: 14, w: 36, h: 19, curve: 1.3 },
      ],
    }),
  };

  function build(name) {
    const v = VENUES[name](), wall = bowl(v.hx, v.hz, v.r), hills = (v.mounds || []).map(mound);
    const shape = v.shape || ((x, z) => { let y = 0; for (const m of hills) y = Math.max(y, m(x, z)); if (v.bank) { const d = wall(x, z).d; if (d < 30) y = Math.max(y, ((30 - Math.max(d, 0)) / 30) ** 2 * 15); } return y; });
    // A física usa a mesma grade de triângulos que aparece na tela
    const x0 = -v.hx - 7.5, z0 = -v.hz - 7.5, nx = Math.ceil(-2 * x0 / CELL) + 1, nz = Math.ceil(-2 * z0 / CELL) + 1, grid = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) grid[j * nx + i] = shape(x0 + i * CELL, z0 + j * CELL);
    const height = (x, z) => {
      const fx = clamp((x - x0) / CELL, 0, nx - 1.001), fz = clamp((z - z0) / CELL, 0, nz - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j, k = j * nx + i;
      const a = grid[k], b = grid[k + 1], c = grid[k + nx], d = grid[k + nx + 1];
      return u + w < 1 ? a + (b - a) * u + (c - a) * w : d + (c - d) * (1 - u) + (b - d) * (1 - w);
    };
    const normal = (x, z) => { const e = 1.6; return new THREE.Vector3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); };
    const drag = v.track && ((x, z) => { if (Math.abs(x - v.cut.x) < v.cut.w / 2 && Math.abs(z) < 50) return 0; return smooth(v.track.width / 2 + 2, v.track.width / 2 + 14, Math.abs(v.track.project(x, z).s)); });
    if (v.track) { const n = 16; v.gates = Array.from({ length: n }, (_, i) => i * v.track.length / n).filter(t => { const p = v.track.at(t); return !(p.x < 10 && p.x > -200 && Math.abs(p.z) < 62); }); }
    const s = v.start;
    return { ...v, name, wall, height, normal, drag, grid: { x0, z0, nx, nz, cell: CELL, y: grid }, home: { p: new THREE.Vector3(s.x, height(s.x, s.z) + 6.2, s.z), yaw: s.yaw } };
  }
  const cache = {};
  return { get: name => (cache[name] ||= build(name)), smooth, clamp, mix };
})();
if (typeof module !== 'undefined') module.exports = Terrain;
