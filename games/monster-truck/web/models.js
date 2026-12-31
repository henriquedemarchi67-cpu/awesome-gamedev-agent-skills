// Modelos facetados: tudo é gerado aqui, com cor por vértice, sem arquivos de fora.
// A frente é -Z. Cada função devolve geometria pronta para um material só.
const Models = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const INK = '#34303f', TIRE = '#3b3747', STEEL = '#a9aebb', BONE = '#f3ead6', WHITE = '#ffffff';
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // Junta peças em uma geometria só, com faces planas e leve variação de tom.
  class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, at = [0, 0, 0], rot = [0, 0, 0], scale = 1, vary = 0.05) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(), s = Array.isArray(scale) ? scale : [scale, scale, scale], base = new THREE.Color(color), low = new THREE.Color('#5b4a8f');
      g.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...s)));
      const a = g.attributes.position.array, A = V(), B = V(), C = V(), flip = s[0] * s[1] * s[2] < 0;
      for (let i = 0; i < a.length; i += 9) {
        A.fromArray(a, i); B.fromArray(a, i + (flip ? 6 : 3)); C.fromArray(a, i + (flip ? 3 : 6));
        const n = B.clone().sub(A).cross(C.clone().sub(A)); if (n.lengthSq() < 1e-10) continue; n.normalize();
        const k = 1 - vary / 2 + rnd() * vary, c = base.clone().multiplyScalar(k).lerp(low, n.y < 0 ? -n.y * 0.22 : 0);
        for (const v of [A, B, C]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); }
      }
      return this;
    }
    done() {
      const g = new THREE.BufferGeometry(), f = (k, a) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
      f('position', this.p); f('normal', this.n); f('color', this.c); return g;
    }
  }

  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d), tube = (r, h, n = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
  // Casco: seções de canto arredondado ligadas entre si. axis z: [z, meia largura, y0, y1]; axis y: [y, meia largura, z0, z1]
  function loft(sections, axis = 'z', round = 5, n = 20) {
    const pos = [], rings = sections.map(([at, w, a, b]) => Array.from({ length: n }, (_, i) => {
      const t = (i + 0.5) / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), f = v => Math.sign(v) * Math.abs(v) ** (2 / round), u = f(c) * w, v = (a + b) / 2 + f(s) * (b - a) / 2;
      return axis === 'z' ? V(u, v, at) : V(u, at, v);
    }));
    const tri = (a, b, c) => { for (const v of axis === 'z' ? [a, b, c] : [a, c, b]) pos.push(v.x, v.y, v.z); };
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rings[k][i], b = rings[k][j], c = rings[k + 1][i], d = rings[k + 1][j]; tri(a, b, d); tri(a, d, c); }
    for (const [r, front] of [[rings[0], true], [rings.at(-1), false]]) { const m = r.reduce((s, v) => s.add(v), V()).divideScalar(n); for (let i = 0; i < n; i++) front ? tri(m, r[(i + 1) % n], r[i]) : tri(m, r[i], r[(i + 1) % n]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
  }
  // Barra entre dois pontos
  function bar(kit, a, b, r, color, n = 8) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), g = tube(r, d.length(), n);
    g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)));
    kit.add(g, color);
  }
  const plate = pts => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: 0.12, bevelEnabled: false });
  // Desenho colado nos dois lados da lataria; x do desenho vai para a traseira
  function decal(kit, pts, color, x, y, z) { kit.add(plate(pts), color, [x + 0.12, y, z], [0, -Math.PI / 2, 0]); kit.add(plate(pts.map(([a, b]) => [a, b])), color, [-x, y, z], [0, -Math.PI / 2, 0]); }

  function wheel(rim) {
    const k = new Kit(), R = 3.2;
    const tire = new THREE.LatheGeometry([[1.75, -1.35], [2.5, -1.6], [2.85, -1.35], [2.95, -0.6], [2.95, 0.6], [2.85, 1.35], [2.5, 1.6], [1.75, 1.35]].map(p => new THREE.Vector2(...p)), 28);
    k.add(tire, TIRE, [0, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 20; i++) for (const s of [-1, 1]) { // garras em V
      const a = (i + (s > 0 ? 0.5 : 0)) / 20 * Math.PI * 2, g = box(1.45, 0.42, 0.55); g.rotateY(s * 0.4); g.translate(s * 0.78, R - 0.2, 0); g.rotateX(a); k.add(g, '#4a4558');
    }
    for (const s of [-1, 1]) {
      const cup = new THREE.LatheGeometry([[0.01, 0.75], [0.9, 0.75], [1.15, 0.95], [1.5, 1.25], [1.85, 1.4], [1.85, 1.2]].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 20);
      k.add(cup, rim, [0, 0, 0], [0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
      k.add(ball(0.55), STEEL, [s * 0.95, 0, 0]);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.add(tube(0.17, 0.35, 6), WHITE, [s * 1.2, Math.cos(a) * 1.35, Math.sin(a) * 1.35], [0, 0, Math.PI / 2]); }
    }
    return k.done();
  }

  const BOLT = [[-1.6, 0.5], [0.7, 1.1], [0.3, 0.25], [2.4, 0.5], [-0.9, -1.2], [-0.1, -0.2]];
  const FLAME = [[-3, -0.9], [-3, 0.7], [-1.6, 1], [0.6, 0.85], [-0.7, 0.45], [2.4, 0.4], [0, -0.05], [3.4, -0.35], [0.4, -0.6], [1.4, -0.9]];
  const TOOTH = [[-2.4, 0.5], [2.4, 0.5], [2, -0.4], [1.6, 0.3], [1.2, -0.5], [0.7, 0.3], [0.2, -0.6], [-0.3, 0.3], [-0.8, -0.6], [-1.2, 0.3], [-1.6, -0.5], [-2, 0.3]];

  const LOOK = {
    Trovao: { main: '#e0463c', trim: '#ffc83d', rim: '#ffc83d' }, Tubarao: { main: '#2f86cf', trim: '#e9f3f7', rim: '#e9f3f7' },
    Touro: { main: '#7f46b8', trim: '#ff9d3c', rim: '#ff9d3c' }, Dino: { main: '#83bb35', trim: '#f6e27a', rim: '#e0463c' },
  };
  function driver(k, suit) {
    k.add(loft([[2.3, 0.75, 0.5, 1.6], [3.3, 1.05, 0.3, 1.7], [3.75, 0.6, 0.6, 1.5]], 'y', 3, 12), suit);
    k.add(ball(0.92, 1), '#f0b58a', [0, 4.25, 0.9]);
    k.add(new THREE.IcosahedronGeometry(1.03, 2), WHITE, [0, 4.42, 1.05]);
    k.add(box(0.5, 0.28, 2), suit, [0, 5.3, 1.1]);
    for (const s of [-1, 1]) { k.add(ball(0.36, 1), WHITE, [s * 0.38, 4.35, 0.08]); k.add(ball(0.17, 1), INK, [s * 0.36, 4.33, -0.24]); bar(k, [s * 0.9, 3.4, 0.9], [s * 0.6, 3.1, -0.9], 0.24, suit); }
    k.add(new THREE.TorusGeometry(0.75, 0.12, 6, 14), INK, [0, 3.1, -1], [-0.5, 0, 0]);
  }
  function truck(id) {
    const { main, trim, rim } = LOOK[id], k = new Kit(), glass = new Kit(), pupils = new Kit();
    // Lataria: capô baixo, cintura cheia e caçamba
    k.add(loft([[-7.9, 2.35, 0.35, 1.9], [-7.4, 2.9, 0.05, 2.35], [-5, 3.1, 0, 2.75], [-2.2, 3.2, 0, 2.95], [3, 3.2, 0, 2.95], [5.6, 3.15, 0.05, 2.9], [7.4, 3.05, 0.15, 2.8], [7.8, 2.7, 0.4, 2.5]], 'z', 6, 24), main);
    k.add(loft([[-7.2, 1.5, 2.1, 2.7], [-4.8, 1.75, 2.4, 3.35], [-2.4, 1.9, 2.6, 3.5]], 'z', 4, 16), trim); // tomada de ar
    k.add(box(1.7, 0.9, 1.6), STEEL, [0, 3.7, -4.4]); for (const s of [-0.42, 0.42]) k.add(tube(0.42, 0.7, 10, 0.55), INK, [s, 4.4, -4.4]);
    // Cabine: colunas, vidro e teto
    k.add(loft([[4.75, 2.35, -0.95, 2.95], [5.05, 2.3, -0.8, 2.85], [5.35, 1.85, -0.3, 2.4]], 'y', 6, 20), main);
    glass.add(loft([[2.9, 2.75, -2.3, 3.2], [3.7, 2.62, -1.7, 3.1], [4.8, 2.3, -0.85, 2.85]], 'y', 7, 24), '#9fdcec', undefined, undefined, undefined, 0.12);
    for (const s of [-1, 1]) { bar(k, [s * 2.6, 2.8, -2.1], [s * 2.15, 4.95, -0.75], 0.24, main, 6); bar(k, [s * 2.62, 2.8, 3.05], [s * 2.2, 4.95, 2.7], 0.32, main, 6); bar(k, [s * 2.72, 2.8, 0.9], [s * 2.28, 4.95, 1], 0.2, main, 6); }
    driver(k, trim);
    // Caçamba e santantônio
    k.add(box(5, 0.25, 3.6), INK, [0, 2.88, 5.5]);
    for (const s of [-1, 1]) { k.add(box(0.45, 0.6, 4), main, [s * 2.65, 3.1, 5.5]); bar(k, [s * 2.4, 3, 4], [s * 2, 5.7, 3.6], 0.22, trim); bar(k, [s * 2, 5.7, 3.6], [s * 2.3, 3.2, 7], 0.18, trim); bar(k, [s * 2.9, 2.6, 3.6], [s * 3, 6.3, 3.9], 0.3, STEEL, 10); k.add(tube(0.42, 0.5, 10), INK, [s * 3, 6.4, 3.9]); }
    bar(k, [-2, 5.7, 3.6], [2, 5.7, 3.6], 0.22, trim); for (const x of [-1.4, -0.47, 0.47, 1.4]) { k.add(tube(0.4, 0.4, 10), INK, [x, 6.1, 3.5], [Math.PI / 2, 0, 0]); k.add(tube(0.34, 0.1, 10), '#fff3b8', [x, 6.1, 3.25], [Math.PI / 2, 0, 0]); }
    // Caixas de roda, chassi, amortecedores e barras
    for (const s of [-1, 1]) for (const z of [-5.2, 5.2]) { k.add(new THREE.CylinderGeometry(2.6, 2.6, 0.16, 18, 1, false, 0, Math.PI), INK, [s * 3.13, 0.02, z], [0, 0, Math.PI / 2]); bar(k, [s * 1.6, 1.4, z - 0.9], [s * 2.5, -2.3, z - 0.7], 0.34, trim); bar(k, [s * 1.6, 1.4, z + 0.9], [s * 2.5, -2.3, z + 0.7], 0.34, trim); bar(k, [s * 1.7, -0.7, z * 0.1], [s * 2.6, -2.2, z * 0.86], 0.2, STEEL); }
    for (const s of [-1, 1]) k.add(box(0.7, 0.8, 13.6), INK, [s * 1.5, -0.35, 0]); for (const z of [-6.4, -2.4, 2.4, 6.4]) k.add(box(3.4, 0.6, 0.6), INK, [0, -0.35, z]);
    k.add(box(2.4, 1.1, 3), '#5a5568', [0, -0.8, -0.4]);
    // Para-choques, boca e olhões
    bar(k, [-2.9, 0.1, -8.1], [2.9, 0.1, -8.1], 0.38, STEEL, 10); bar(k, [-2.8, 0.3, 8], [2.8, 0.3, 8], 0.34, STEEL, 10);
    k.add(box(3.9, 1.05, 0.3), INK, [0, 1.2, -7.85]);
    for (let i = 0; i < 6; i++) { k.add(new THREE.ConeGeometry(0.3, 0.55, 4), BONE, [-1.6 + i * 0.64, 1.45, -8.02], [Math.PI, 0, 0]); if (i < 5) k.add(new THREE.ConeGeometry(0.28, 0.5, 4), BONE, [-1.28 + i * 0.64, 0.95, -8.02]); }
    for (const s of [-1, 1]) { k.add(new THREE.IcosahedronGeometry(1.12, 2), WHITE, [s * 1.65, 2.95, -7], undefined, undefined, 0.02); k.add(box(2.1, 0.42, 0.9), main, [s * 1.7, 4, -7.2], [0.15, 0, s * 0.32]); pupils.add(new THREE.IcosahedronGeometry(0.52, 1), INK, [s * 1.55, 2.95, -7.85]); k.add(box(0.9, 0.5, 0.2), '#ff6a5a', [s * 2.1, 1.9, 7.75]); }
    // O que deixa cada um diferente
    if (id === 'Trovao') { decal(k, BOLT, trim, 3.2, 1.6, 0.6); k.add(loft([[3, 0.16, 5.9, 6.05], [4.2, 0.16, 5.4, 6.05], [7, 3, 6, 6.35]].slice(0, 2), 'z', 4, 8), trim); }
    if (id === 'Tubarao') { decal(k, TOOTH, trim, 3.2, 1.5, 0); k.add(plate([[-1.6, 0], [1.7, 0], [2.3, 2.7], [1.2, 2.3]]), main, [0.06, 5.25, 1], [0, -Math.PI / 2, 0], [1, 1, 4]); k.add(plate([[-1, 0], [1, 0], [2, 2.4]]), main, [0.06, 2.8, 6], [0, -Math.PI / 2, 0], [1, 1, 3]); }
    if (id === 'Touro') { decal(k, FLAME, trim, 3.2, 1.5, -0.2); for (const s of [-1, 1]) { const horn = [[1.9, 4.9, 0], [3.4, 5.3, -0.3], [4.2, 6.3, -0.9], [4.3, 7.4, -1.7]]; horn.slice(1).forEach((p, i) => { const q = horn[i], A = V(s * q[0], q[1], q[2]), B = V(s * p[0], p[1], p[2]), d = B.clone().sub(A), r = [0.62, 0.45, 0.28, 0.05]; const g = tube(r[i], d.length() + 0.05, 9, r[i + 1]); g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); k.add(g, BONE); }); } k.add(new THREE.TorusGeometry(0.55, 0.13, 6, 14), '#ffc83d', [0, 0.35, -8.25]); }
    if (id === 'Dino') { decal(k, FLAME, trim, 3.2, 1.5, -0.2); for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.62 - Math.abs(i - 1.5) * 0.08, 1.5 - Math.abs(i - 1.5) * 0.2, 5), '#e0463c', [0, 5.85 - i * 0.02, -0.2 + i * 0.75]); for (let i = 0; i < 4; i++) k.add(new THREE.ConeGeometry(0.5 - i * 0.05, 1.2, 5), '#e0463c', [0, 3.5, 4.4 + i * 0.95]); bar(k, [0, 2, 7.6], [0, 2.7, 9.4], 0.6, main); k.add(new THREE.ConeGeometry(0.6, 1.8, 8), main, [0, 3.3, 10], [0.9, 0, 0]); }
    const axle = new Kit(); axle.add(tube(0.42, 7.4, 10), '#5a5568', [0, 0, 0], [0, 0, Math.PI / 2]); axle.add(ball(1, 1), '#5a5568'); axle.add(tube(0.7, 1.1, 10), trim, [0, 0, 0.7], [Math.PI / 2, 0, 0]);
    return { body: k.done(), glass: glass.done(), pupils: pupils.done(), wheel: wheel(rim), axle: axle.done() };
  }

  // Carros do esmaga-carros: cada tipo tem uma cara
  function car(type, color, wreck = false) {
    const k = new Kit(), dark = new THREE.Color(color).multiplyScalar(0.6).getStyle(), eye = wreck ? 0 : 1, sq = wreck ? 0.5 : 1;
    k.add(loft([[-7, 2.5, 0.9, 2.2], [-6.5, 3.1, 0.7, 2.7], [-3, 3.3, 0.6, 3.05], [3, 3.3, 0.6, 3.1], [6.4, 3.1, 0.7, 2.9], [7, 2.5, 1, 2.4]], 'z', 5, 20), color);
    k.add(loft([[2.9, 2.95, -2.9, 4], [3.6, 2.75, -2, 3.5], [2.9 + 2 * sq, 2.3, -1, 2.8]], 'y', 6, 20), '#4a7fa0');
    k.add(loft([[2.85 + 2 * sq, 2.4, -1.15, 2.95], [3.3 + 2 * sq, 1.95, -0.6, 2.4]], 'y', 6, 16), color);
    for (const s of [-1, 1]) { for (const z of [-4.2, 4.2]) { k.add(tube(1.35, 1, 14), TIRE, [s * 2.9, 1.35, z], [0, 0, Math.PI / 2]); k.add(tube(0.7, 1.08, 8), STEEL, [s * 2.9, 1.35, z], [0, 0, Math.PI / 2]); } bar(k, [s * 2.75, 3, -2.4], [s * 2.3, 2.9 + 2 * sq, -1], 0.16, color, 6); bar(k, [s * 2.75, 3, 3.6], [s * 2.3, 2.9 + 2 * sq, 2.7], 0.2, color, 6); k.add(box(1, 0.45, 0.2), '#ff6a5a', [s * 2, 2.1, 6.95]); }
    bar(k, [-2.7, 1, -7.1], [2.7, 1, -7.1], 0.28, STEEL); bar(k, [-2.7, 1, 7.1], [2.7, 1, 7.1], 0.28, STEEL);
    if (eye) {
      const big = type === 'medroso' ? 1.2 : 0.95, look = { comum: 0, medroso: 0.25, valentao: -0.12, dourado: 0.05 }[type];
      for (const s of [-1, 1]) { k.add(new THREE.IcosahedronGeometry(big, 2), WHITE, [s * 1.55, 3, -6.2], undefined, undefined, 0.02); k.add(ball(type === 'medroso' ? 0.32 : 0.45, 1), INK, [s * 1.5, 3 + look, -6.2 - big * 0.82]); }
      const brow = { valentao: 0.45, medroso: -0.4 }[type]; if (brow) for (const s of [-1, 1]) k.add(box(1.9, 0.4, 0.8), dark, [s * 1.55, type === 'medroso' ? 4.25 : 3.75, -6.4], [0, 0, s * brow]);
      if (type === 'comum') k.add(tube(0.42, 0.25, 10), INK, [0, 1.8, -7], [Math.PI / 2, 0, 0]); else if (type === 'medroso') for (let i = 0; i < 5; i++) k.add(box(0.36, 0.5, 0.2), i % 2 ? WHITE : INK, [-0.8 + i * 0.4, 1.75 + (i % 2) * 0.12, -6.98]);
      else k.add(box(2.4, 0.3, 0.2), INK, [0, 1.7, -7]);
    }
    if (type === 'valentao' && eye) { for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) k.add(new THREE.ConeGeometry(0.4, 1.5, 6), STEEL, [x, 1, -7.9], [-Math.PI / 2, 0, 0]); k.add(box(0.9, 0.12, 9), INK, [0, 3.12, 0], undefined, [1, 1, 1.5]); }
    if (type === 'dourado' && eye) { k.add(tube(1.3, 0.6, 10, 1.45), '#ffe98a', [0, 5.6, 0.9]); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.add(new THREE.ConeGeometry(0.36, 1, 4), '#ffe98a', [Math.cos(a) * 1.25, 6.3, 0.9 + Math.sin(a) * 1.25]); } }
    return k.done();
  }

  // Placas e bandeirinhas da pista: soltas, para voar numa batida. A base fica em y = 0.
  function prop(kind) {
    if (kind === 'wreck') return car('comum', '#b5735a', true);
    const k = new Kit();
    if (kind === 'flagA' || kind === 'flagB') { bar(k, [0, -2, 0], [0, 11, 0], 0.5, '#f3ead6', 8); k.add(ball(0.9, 1), '#f3ead6', [0, 11.3, 0]); const c = kind === 'flagA' ? '#ffc83d' : '#d8344a'; k.add(plate([[0, 10.5], [0, 5.5], [6.5, 8]]), c, [0, 0, -0.06]); return k.done(); }
    k.add(box(12, 6.4, 0.5), INK, [0, 5.4, 0]); k.add(box(11.2, 5.6, 0.6), '#ffc83d', [0, 5.4, 0]); const s = kind === 'right' ? 1 : -1;
    for (const x of [-3, 1]) for (const y of [-1, 1]) k.add(box(3, 0.95, 0.9), INK, [x + s * 0.6, 5.4 + y * 0.95, 0], [0, 0, -s * y * 0.75]);
    for (const x of [-4, 4]) bar(k, [x, -2, 0], [x, 3, 0], 0.4, '#4a4a63', 6); return k.done();
  }
  function fan(detail) {
    const k = new Kit(); // branco vira a cor da instância; o rosto fica por cima
    k.add(loft([[0, 0.8, -0.6, 0.6], [1.6, 1, -0.7, 0.7], [2.7, 0.75, -0.5, 0.5]], 'y', 3, detail ? 8 : 5), WHITE);
    k.add(ball(0.95, detail ? 1 : 0), detail ? '#ffd3b0' : '#ffd9bd', [0, 3.5, 0]);
    for (const s of [-1, 1]) { if (detail) { k.add(ball(0.34, 0), WHITE, [s * 0.4, 3.65, -0.8]); k.add(ball(0.16, 0), INK, [s * 0.4, 3.65, -1.08]); } bar(k, [s * 0.9, 2.4, 0], [s * 1.5, 4.3, -0.2], 0.24, WHITE, detail ? 5 : 3); }
    return k.done();
  }
  function tree(kind) {
    const k = new Kit(), leaf = kind === 0 ? '#8bb24a' : kind === 1 ? '#6f9f45' : '#f0a23c';
    const path = [[0, -2, 0], [0.8, 5, 0], [3, 11, 0.6], [4.5, 17, 0]]; path.slice(1).forEach((p, i) => bar(k, path[i], p, 2 - i * 0.45, '#8d5a4a', 7));
    bar(k, [2.2, 9.5, 0.4], [-4, 16, 1], 0.8, '#8d5a4a', 6);
    for (const [x, y, z, r] of [[5, 20, 0, 8], [-4.5, 18.5, 1.5, 6], [1, 25, -2, 6.5], [10.5, 17.5, 2.5, 5]]) k.add(new THREE.IcosahedronGeometry(1, r > 6 ? 2 : 1), leaf, [x, y, z], [x, y, z], [r, r * 0.72, r], 0.12);
    return k.done();
  }
  const rock = () => { const g = new THREE.IcosahedronGeometry(1, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const v = V().fromBufferAttribute(a, i), f = 0.85 + 0.25 * Math.abs(Math.sin(v.x * 5 + v.y * 3 + v.z * 7)); a.setXYZ(i, v.x * f, v.y * f * 0.75, v.z * f); } return new Kit().add(g, WHITE, undefined, undefined, undefined, 0.1).done(); };
  const tuft = () => { const k = new Kit(); for (const [x, z, h, r] of [[0, 0, 3, 0.2], [0.9, 0.4, 2.2, -0.35], [-0.8, 0.5, 2.4, 0.45], [0.2, -0.8, 2, -0.1]]) k.add(new THREE.ConeGeometry(0.45, h, 4), '#b4cc6b', [x, h / 2 - 0.2, z], [0, 0, r]); return k.done(); };

  return { prop, Kit, V, box, ball, tube, loft, bar, truck, car, fan, tree, rock, tuft, wheel, rnd, INK, STEEL, LOOK };
})();
