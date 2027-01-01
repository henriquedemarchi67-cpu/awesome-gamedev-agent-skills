// O caminhão, o ônibus e as placas: formas feitas aqui mesmo, com cor e brilho por vértice. A frente é -Z.
const Truck = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  // Acabamentos: [cor, aspereza, metal]
  const F = {
    paint: ['#c5231b', 0.22, 0.25], black: ['#131416', 0.5, 0.1], matte: ['#1b1c1e', 0.85, 0], rubber: ['#17171a', 0.93, 0], tread: ['#202024', 0.96, 0], chrome: ['#d5d9dd', 0.14, 1], steel: ['#7f858c', 0.4, 0.8],
    frame: ['#2b2e31', 0.4, 0.5], spring: ['#f2b705', 0.4, 0.2], glass: ['#0b1216', 0.04, 0.6], lamp: ['#fff7e0', 0.15, 0], red: ['#8d0f0c', 0.2, 0], amber: ['#e07a10', 0.25, 0], white: ['#eceae2', 0.35, 0.05], green: ['#1f6a4a', 0.35, 0.05], rust: ['#7a5236', 0.9, 0.1], wood: ['#6b5137', 0.9, 0], sign: ['#f6c21c', 0.45, 0], line: ['#f4efe2', 0.4, 0.1],
  };
  class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; this.r = []; }
    add(geo, f, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], crease = 0.75) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(), [col, rough, metal] = F[f], c = new THREE.Color(col);
      g.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scale)));
      const a = g.attributes.position.array, flip = scale[0] * scale[1] * scale[2] < 0, faces = [], at2 = new Map(), key = (x, y, z) => `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;
      for (let i = 0; i < a.length; i += 9) {
        const A = V().fromArray(a, i), B = V().fromArray(a, i + (flip ? 6 : 3)), C = V().fromArray(a, i + (flip ? 3 : 6)), n = B.clone().sub(A).cross(C.clone().sub(A)); if (n.lengthSq() < 1e-12) continue;
        const u = n.clone().normalize(), q = { v: [A, B, C], n, u }; faces.push(q); for (const v of q.v) { const k = key(v.x, v.y, v.z); (at2.get(k) || at2.set(k, []).get(k)).push(q); }
      }
      for (const q of faces) for (const v of q.v) { // arestas suaves ficam lisas, quinas continuam vivas
        const n = V(); for (const o of at2.get(key(v.x, v.y, v.z))) if (o.u.dot(q.u) > crease) n.add(o.n); n.normalize();
        this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.r.push(rough, metal);
      }
      return this;
    }
    bar(a, b, r, f, n = 10) { const A = V(...a), B = V(...b), d = B.clone().sub(A), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())), m = A.add(B).multiplyScalar(0.5); return this.add(new THREE.CylinderGeometry(r, r, d.length(), n), f, [m.x, m.y, m.z], [q.x, q.y, q.z]); }
    box(x, y, z, f, at, rot) { return this.add(new THREE.BoxGeometry(x, y, z), f, at, rot); }
    done() { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('finish', this.r, 2); return g; }
  }
  // Chapa de perfil: contorno visto de lado (z, y), com largura e cantos arredondados; taper afina o topo
  function slab(shape, half, bevel = 0.28, taper = null, seg = 3) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: 2 * (half - bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 18 });
    g.translate(0, 0, -(half - bevel)); g.rotateY(-Math.PI / 2); // x do desenho vira z, profundidade vira x
    if (taper) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); p.setX(i, p.getX(i) * taper(y, z)); } }
    return g;
  }
  const poly = pts => new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
  const R = 3.2;

  function wheel() {
    const k = new Kit(), pro = [[1.72, -1.3], [2.35, -1.62], [2.78, -1.5], [2.92, -1.15], [2.96, 0], [2.92, 1.15], [2.78, 1.5], [2.35, 1.62], [1.72, 1.3]].map(p => new THREE.Vector2(...p));
    k.add(new THREE.LatheGeometry(pro, 40), 'rubber', [0, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 24; i++) for (const s of [-1, 1]) { // garras em V, com ombro
      const a = (i + (s > 0 ? 0.5 : 0)) / 24 * Math.PI * 2, g = new THREE.BoxGeometry(1.5, 0.34, 0.4); g.rotateY(s * 0.5); g.translate(s * 0.72, R - 0.16, 0); g.rotateX(a); k.add(g, 'tread');
      const h = new THREE.BoxGeometry(0.24, 0.62, 0.42); h.translate(s * 1.5, R - 0.48, -s * 0.36 * s); h.rotateX(a); k.add(h, 'tread');
    }
    for (const s of [-1, 1]) {
      const rim = new THREE.LatheGeometry([[0.01, 0.78], [0.72, 0.78], [1.0, 0.62], [1.42, 0.7], [1.6, 1.02], [1.66, 1.36], [1.86, 1.44], [1.86, 1.2]].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 36);
      k.add(rim, 'chrome', [0, 0, 0], [0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), 'matte', [s * 0.7, Math.cos(a) * 1.18, Math.sin(a) * 1.18], [0, 0, Math.PI / 2]); k.add(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 6), 'steel', [s * 0.86, Math.cos(a + 0.39) * 0.56, Math.sin(a + 0.39) * 0.56], [0, 0, Math.PI / 2]); }
      k.add(new THREE.CylinderGeometry(0.34, 0.42, 0.5, 14), 'paint', [s * 0.98, 0, 0], [0, 0, -s * Math.PI / 2]);
    }
    return k.done();
  }
  const ARCH = (sh, z) => sh.absarc(z, -1.55, 3.5, Math.asin(1.7 / 3.5), Math.PI - Math.asin(1.7 / 3.5), false);
  function body() {
    const k = new Kit(), sh = new THREE.Shape();
    // Lateral da picape: para-choque, capô, linha de cintura e caçamba, com os arcos das rodas recortados
    sh.moveTo(-7.75, 0.5); sh.lineTo(-7.95, 1.1); sh.lineTo(-7.9, 2.3); sh.quadraticCurveTo(-7.8, 2.72, -7.3, 2.8); sh.quadraticCurveTo(-5, 3.1, -2.6, 3.18); sh.lineTo(7.5, 3.18); sh.quadraticCurveTo(7.85, 3.15, 7.85, 2.8); sh.lineTo(7.75, 0.5); sh.lineTo(7.7, 0.15);
    const e = Math.sqrt(3.5 ** 2 - 1.7 ** 2); const arc = z => { for (let i = 0; i <= 18; i++) { const a = Math.acos(e / 3.5) + (Math.PI - 2 * Math.acos(e / 3.5)) * i / 18; sh.lineTo(z + Math.cos(a) * 3.5, -1.55 + Math.sin(a) * 3.5); } };
    sh.lineTo(5.2 + e, 0.15); arc(5.2); sh.lineTo(-5.2 + e, 0.15); arc(-5.2); sh.lineTo(-7.7, 0.15);
    k.add(slab(sh, 3.25, 0.34, (y, z) => 1 - Math.max(0, y - 1.9) * 0.035 - Math.max(0, -z - 6.4) ** 2 * 0.03), 'paint');
    // Cabine
    k.add(slab(poly([[-2.75, 2.9], [-0.95, 5.1], [-0.55, 5.34], [2.35, 5.38], [2.75, 5.15], [3.35, 2.9]]), 2.95, 0.3, y => 1 - Math.max(0, y - 3.1) * 0.085), 'paint');
    const T = y => 1 - Math.max(0, y - 3.1) * 0.085, pane = (pts, x, off = 0.05) => { const g = new THREE.ShapeGeometry(poly(pts)); g.rotateY(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, (x + off) * T(p.getY(i))); return g; };
    const side = [[[-2.05, 3.3], [-0.82, 4.85], [0.72, 4.92], [0.72, 3.3]], [[0.95, 3.3], [0.95, 4.92], [2.2, 4.94], [2.72, 3.3]]];
    for (const s of side) { const g = pane(s, 2.95); k.add(g, 'glass', [0, 0, 0], [0, 0, 0], [-1, 1, 1]); k.add(g, 'glass'); }
    for (const s of [-1, 1]) for (const f of side) { const g = pane(f, 2.95); k.add(g, 'glass', [0, 0, 0], [0, 0, 0], [s, 1, 1]); const b = g.index ? g.toNonIndexed() : g.clone(), a = b.attributes.position; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < 3; c++) a.setX(i + c, a.getX(i + c)); }
    const quad = (pts, f) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap(i => pts[i]), 3)); k.add(g, f); };
    quad([[-2.5, 3.28, -2.52], [-2.12, 4.96, -1.14], [2.12, 4.96, -1.14], [2.5, 3.28, -2.52]], 'glass'); quad([[2.45, 3.4, 3.3], [2.1, 4.9, 2.92], [-2.1, 4.9, 2.92], [-2.45, 3.4, 3.3]], 'glass');
    for (const x of [-1, 1]) k.bar([x * 0.3, 3.3, -2.58], [x * 0.3 + 1.1, 4.05, -1.98], 0.045, 'matte', 6);
    // Capô com tomada de ar, grade, faróis
    k.add(slab(poly([[-6.7, 2.7], [-6.5, 3.15], [-3.3, 3.5], [-2.9, 3.1]]), 1.15, 0.16), 'paint'); k.box(1.7, 0.26, 0.1, 'matte', [0, 2.98, -6.72]);
    k.box(5.3, 1.25, 0.16, 'matte', [0, 1.72, -7.95]); for (let i = 0; i < 5; i++) k.box(3.5, 0.09, 0.1, 'chrome', [0, 1.28 + i * 0.22, -8.04]); k.box(5.5, 0.1, 0.22, 'chrome', [0, 2.38, -7.94]); k.box(5.5, 0.1, 0.22, 'chrome', [0, 1.06, -7.96]);
    for (const s of [-1, 1]) {
      k.box(0.98, 0.74, 0.14, 'chrome', [s * 2.22, 1.74, -8.02]); k.box(0.84, 0.6, 0.12, 'lamp', [s * 2.22, 1.74, -8.08]); k.box(0.24, 0.5, 0.6, 'amber', [s * 2.98, 1.74, -7.62]);
      k.box(0.16, 1.15, 0.7, 'red', [s * 2.95, 2.1, 7.72]); k.box(0.7, 1.1, 0.14, 'red', [s * 2.62, 2.1, 7.86]);
      // Arcos de roda salientes, frisos, portas e retrovisores
      for (const z of [-5.2, 5.2]) { const g = new THREE.TorusGeometry(3.55, 0.26, 8, 26, Math.PI - 1.02); g.rotateZ(0.51); g.rotateY(Math.PI / 2); k.add(g, 'matte', [s * 3.16, -1.55, z], [0, 0, 0], [1.25, 1, 1]); }
      k.box(0.06, 0.16, 3.6, 'black', [s * 3.25, 0.9, 0]); k.box(0.05, 2.3, 0.05, 'black', [s * 3.245, 2, -1.72]); k.box(0.05, 2.3, 0.05, 'black', [s * 3.245, 2, 0.86]); k.box(0.05, 2.3, 0.05, 'black', [s * 3.245, 2, 3.2]);
      for (const z of [0.35, 2.7]) k.box(0.12, 0.14, 0.6, 'chrome', [s * 3.27, 2.5, z]);
      k.box(0.5, 0.75, 0.3, 'black', [s * 3.5, 3.75, -1.75]); k.box(0.42, 0.6, 0.04, 'chrome', [s * 3.5, 3.75, -1.58]); k.bar([s * 2.75, 3.4, -1.7], [s * 3.4, 3.6, -1.72], 0.07, 'black', 6);
      // Faixa lateral
      const fa = poly([[-7.5, 2.35], [-1.9, 2.52], [7.6, 2.72], [7.6, 2.4], [-1.9, 2.2], [-7.5, 2.15]]), fg = new THREE.ShapeGeometry(fa); fg.rotateY(-Math.PI / 2); k.add(fg, 'line', [s * 3.262, 0, 0], [0, 0, 0], [s > 0 ? -0.001 : 0.001, 1, 1]);
    }
    // Caçamba: fundo, estepe e santantônio com faróis
    k.box(5.3, 0.05, 4.1, 'matte', [0, 3.19, 5.45]); for (const s of [-1, 1]) k.box(0.34, 0.16, 4.3, 'black', [s * 2.86, 3.24, 5.5]);
    k.add(new THREE.TorusGeometry(1.15, 0.5, 12, 24), 'rubber', [0, 3.75, 6], [Math.PI / 2 - 0.25, 0, 0]);
    for (const s of [-1, 1]) { k.bar([s * 2.45, 3.1, 4.1], [s * 2.05, 5.95, 3.7], 0.17, 'black'); k.bar([s * 2.05, 5.95, 3.7], [s * 2.4, 3.2, 7.2], 0.14, 'black'); } k.bar([-2.05, 5.95, 3.7], [2.05, 5.95, 3.7], 0.17, 'black');
    k.box(4.1, 0.42, 0.36, 'matte', [0, 6.3, 3.6]); for (let i = 0; i < 8; i++) k.box(0.4, 0.28, 0.06, 'lamp', [-1.75 + i * 0.5, 6.3, 3.4]);
    k.box(4.2, 0.34, 0.34, 'matte', [0, 5.55, -0.7]); for (let i = 0; i < 8; i++) k.box(0.42, 0.22, 0.06, 'lamp', [-1.82 + i * 0.52, 5.55, -0.89]);
    // Para-choques de tubo, guincho e placa de proteção
    k.bar([-3.1, 0.25, -8.35], [3.1, 0.25, -8.35], 0.27, 'black', 14); k.bar([-1.7, 0.3, -8.4], [-1.35, 1.75, -8.5], 0.15, 'black'); k.bar([1.7, 0.3, -8.4], [1.35, 1.75, -8.5], 0.15, 'black'); k.bar([-1.35, 1.75, -8.5], [1.35, 1.75, -8.5], 0.15, 'black'); for (const s of [-1, 1]) { k.bar([s * 2.2, 0.25, -8.3], [s * 1.7, -0.2, -6.6], 0.18, 'black'); k.bar([s * 2.2, 0.35, 8.2], [s * 1.7, -0.1, 6.6], 0.18, 'black'); }
    k.add(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 14), 'steel', [0, 0.45, -8], [0, 0, Math.PI / 2]); k.bar([-3, 0.35, 8.25], [3, 0.35, 8.25], 0.25, 'black', 14); k.box(1.3, 0.5, 0.06, 'white', [0, 1.15, 7.92]);
    // Chassi tubular aparente, molas, tirantes e escapamentos
    for (const s of [-1, 1]) {
      k.bar([s * 1.6, -0.25, -7], [s * 1.6, -0.25, 7], 0.24, 'frame'); k.bar([s * 1.6, -0.25, -3.6], [s * 1.35, -1.35, -1.6], 0.16, 'frame'); k.bar([s * 1.35, -1.35, -1.6], [s * 1.35, -1.35, 1.6], 0.18, 'frame'); k.bar([s * 1.35, -1.35, 1.6], [s * 1.6, -0.25, 3.6], 0.16, 'frame');
      for (const z of [-1, 1]) { k.bar([s * 1.75, 1.3, z * 4.5], [s * 2.3, -2.2, z * 4.9], 0.16, 'chrome'); for (let i = 0; i < 9; i++) k.add(new THREE.TorusGeometry(0.34, 0.075, 6, 14), 'spring', [s * (1.82 + i * 0.045), 0.95 - i * 0.29, z * (4.53 + i * 0.035)], [Math.PI / 2, 0, 0]); k.bar([s * 1.35, -1.3, z * 1], [s * 2.2, -2.35, z * 4.9], 0.14, 'steel'); k.bar([s * 1.75, 1.3, z * 5.9], [s * 2.35, -2.2, z * 5.5], 0.13, 'black'); }
      k.bar([s * 2.75, -0.1, 2.9], [s * 2.75, 0.1, 7.9], 0.2, 'chrome'); k.add(new THREE.CylinderGeometry(0.3, 0.24, 0.5, 14, 1, true), 'chrome', [s * 2.75, 0.11, 8.1], [Math.PI / 2, 0, 0]);
    }
    for (const z of [-6.6, -3.2, 3.2, 6.6]) k.bar([-1.6, -0.25, z], [1.6, -0.25, z], 0.18, 'frame'); k.box(2, 1.2, 3.4, 'steel', [0, -0.7, -0.3]); k.box(2.6, 0.9, 2.4, 'matte', [0, 0.1, -4.9]);
    return k.done();
  }
  function axle() { const k = new Kit(); k.bar([-4.2, 0, 0], [4.2, 0, 0], 0.3, 'frame', 14); k.add(new THREE.SphereGeometry(0.8, 18, 12), 'frame', [0, 0, 0], [0, 0, 0], [1.15, 1, 1]); k.bar([-3.6, 0.1, 0.55], [3.6, 0.1, 0.55], 0.12, 'spring', 8); k.add(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 16), 'steel', [0, 0, 0.9], [Math.PI / 2, 0, 0]); return k.done(); }

  // O ônibus da foto: branco e verde, frente reta, bagageiro no teto
  function bus() {
    const k = new Kit(), L = 15, H0 = 1.7, H1 = 10.4, W = 4.3;
    k.add(slab(poly([[-L, H0 + 0.6], [-L - 0.25, 4.6], [-L + 0.55, H1 - 0.5], [-L + 1.3, H1], [L - 0.7, H1], [L, H1 - 0.6], [L, H0]]), W, 0.4), 'white');
    for (const s of [-1, 1]) {
      const X = s * (W + 0.02); k.box(0.05, 1.5, 29.2, 'green', [X, 3, 0]); k.box(0.05, 0.22, 29.2, 'green', [X, 4.3, 0]); k.box(0.05, 0.4, 28.6, 'green', [X, 9.5, 0]);
      for (let i = 0; i < 9; i++) k.box(0.06, 2.6, 2.55, 'glass', [X, 7.2, -11.3 + i * 2.95]); k.box(0.08, 6, 2.2, 'glass', [s > 0 ? X : 0, 5.2, -12.6]);
      for (const z of [-9.5, 8]) { k.add(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 24), 'matte', [s * (W - 0.1), 1.9, z], [0, 0, Math.PI / 2]); k.add(new THREE.CylinderGeometry(1.75, 1.75, 1.3, 24), 'rubber', [s * (W - 0.5), 1.75, z], [0, 0, Math.PI / 2]); k.add(new THREE.CylinderGeometry(0.95, 0.95, 1.36, 16), 'steel', [s * (W - 0.5), 1.75, z], [0, 0, Math.PI / 2]); }
      k.box(0.9, 0.75, 0.12, 'lamp', [s * 3.1, 3.2, -L - 0.12]); k.box(0.5, 1.3, 0.12, 'red', [s * 3.6, 3.4, L + 0.02]); k.bar([s * W, 8.6, -L + 0.4], [s * 5.1, 7.6, -L - 0.7], 0.07, 'black', 6); k.box(0.45, 1.1, 0.2, 'black', [s * 5.1, 7.1, -L - 0.7]);
      k.bar([s * 3.3, 11.1, -10], [s * 3.3, 11.1, 12], 0.09, 'steel', 6); for (let i = 0; i < 7; i++) k.bar([s * 3.3, 10.3, -10 + i * 3.66], [s * 3.3, 11.1, -10 + i * 3.66], 0.07, 'steel', 6);
    }
    k.box(7.7, 2.9, 0.14, 'glass', [0, 7.3, -L + 0.1], [-0.13, 0, 0]); k.box(5, 1.1, 0.12, 'matte', [0, 3.2, -L - 0.12]); k.box(8.7, 0.9, 0.5, 'green', [0, 1.9, -L - 0.2]); k.box(6.5, 0.85, 0.16, 'matte', [0, 9.5, -L + 0.72], [-0.3, 0, 0]); k.box(7, 2.2, 0.1, 'glass', [0, 7.5, L]); k.box(8, 0.7, 29, 'matte', [0, 1.5, 0]);
    [[-1, 11.2, -6, 3, 1.6, 2.4, 'rust'], [1.2, 11.1, -2, 2.6, 1.3, 3, 'green'], [-0.6, 11.3, 2.4, 4, 1.7, 2.6, 'wood'], [0.9, 11, 6.5, 2.4, 1.1, 2.6, 'amber']].forEach(([x, y, z, a, b, c, f]) => k.box(a, b, c, f, [x, y, z], [0, x * 0.1, 0]));
    return k.done();
  }
  // Placa amarela de aviso em losango, com o desenho por cima
  function sign(kind) {
    const k = new Kit(), r = 0.14; k.bar([0, -3, 0], [0, 9.6, 0], 0.16, 'steel', 8);
    k.box(4.3, 4.3, r, 'black', [0, 8.6, -0.05], [0, 0, Math.PI / 4]); k.box(4, 4, r + 0.08, 'sign', [0, 8.6, -0.05], [0, 0, Math.PI / 4]);
    const z = 0.07, B = (x, y, w, h, a = 0) => k.box(w, h, 0.06, 'black', [x, 8.6 + y, z], [0, 0, a]);
    if (kind === 'gap') { B(-1.35, -0.5, 1.1, 0.5); B(1.35, -0.8, 1.1, 0.5); B(-0.35, 0.55, 1.1, 0.28, 0.5); B(0.5, 0.5, 0.9, 0.28, -0.6); B(0.95, 0.05, 0.7, 0.26, 0.9); }
    if (kind === 'slide') { B(-0.5, 0, 0.3, 2.4, 0); B(0.6, 0.55, 0.3, 1.3, -0.5); B(0.95, -0.6, 0.3, 1.1, 0); }
    if (kind === 'rock') { B(-0.9, 0, 0.35, 2.6, -0.5); for (const [x, y, s] of [[0.2, 0.7, 0.6], [0.8, -0.1, 0.5], [0.3, -0.8, 0.7]]) B(x, y, s, s, 0.6); }
    return k.done();
  }
  // Baliza listrada na beirada do buraco
  function post() { const k = new Kit(); for (let i = 0; i < 6; i++) k.add(new THREE.CylinderGeometry(0.42, 0.42, 1.25, 12), i % 2 ? 'line' : 'paint', [0, -0.4 + i * 1.25, 0]); return k.done(); }
  // Pórtico de madeira que marca o começo de cada trecho
  function gate(span) { const k = new Kit(); for (const s of [-1, 1]) { k.bar([s * span, -6, 0], [s * span, 21, 0], 0.75, 'wood', 9); k.bar([s * span, 14, 0], [s * (span - 5), 20, 0], 0.4, 'wood', 7); } k.bar([-span - 2.5, 20, 0], [span + 2.5, 20, 0], 0.7, 'wood', 9); k.bar([-span - 1, 15, 0], [span + 1, 15, 0], 0.5, 'wood', 9); return k.done(); }

  return { Kit, F, V, wheel, body, axle, bus, sign, post, gate };
})();
