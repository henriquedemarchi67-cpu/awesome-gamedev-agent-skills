// O caminhão, o ônibus e as placas: formas feitas aqui mesmo, com cor e brilho por vértice. A frente é -Z.
const Truck = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  // Acabamentos: [cor, aspereza, metal]
  const F = {
    paint: ['#c5231b', 0.22, 0.25], black: ['#232528', 0.5, 0.1], matte: ['#2a2b2e', 0.85, 0], rubber: ['#29292c', 0.9, 0], tread: ['#2f2f32', 0.94, 0], rim: ['#24272b', 0.34, 0.7], chrome: ['#d5d9dd', 0.14, 1], steel: ['#7f858c', 0.4, 0.8],
    frame: ['#2b2e31', 0.4, 0.5], spring: ['#f2b705', 0.4, 0.2], glass: ['#0b1216', 0.04, 0.6], lamp: ['#fff7e0', 0.15, 0], red: ['#8d0f0c', 0.2, 0], amber: ['#e07a10', 0.25, 0], white: ['#eceae2', 0.35, 0.05], green: ['#1f6a4a', 0.35, 0.05], rust: ['#7a5236', 0.9, 0.1], wood: ['#6b5137', 0.9, 0], plank: ['#a5835a', 0.9, 0], plank2: ['#83664a', 0.92, 0], sign: ['#f6c21c', 0.45, 0], line: ['#f4efe2', 0.4, 0.1], tile: ['#a2431f', 0.8, 0], stone: ['#8b8676', 0.95, 0], board: ['#5e3d22', 0.85, 0], cream: ['#d9c9a3', 0.85, 0], glow: ['#ffc65c', 0.3, 0], alert: ['#d2231a', 0.42, 0],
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

  function wheel(tread = 'lama', rim = 0) { // tread: lama, blocos, pas ou neve; rim: 0 seis raios, 1 estrela, 2 fechada, 3 turbina
    const snow = tread === 'neve';
    const k = new Kit(), pro = [[1.78, -1.28], [1.98, -1.52], [2.3, -1.7], [2.62, -1.68], [2.84, -1.46], [2.94, -1.1], [2.98, 0], [2.94, 1.1], [2.84, 1.46], [2.62, 1.68], [2.3, 1.7], [1.98, 1.52], [1.78, 1.28]].map(p => new THREE.Vector2(...p)), turn = [0, 0, Math.PI / 2];
    k.add(new THREE.LatheGeometry(pro, 44), 'rubber', [0, 0, 0], turn);
    const N = 20, lug = (w, h, l, f, place) => { const g = new THREE.BoxGeometry(w, h, l), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.9); p.setZ(i, p.getZ(i) * 0.72); } const q = g.toNonIndexed(); place(q); k.add(q, f); }; // garra mais estreita em cima
    if (snow) { // pneu de gelo: blocos largos com ranhuras, pás no ombro e pregos de aço
      const n = 18, stud = (x, r, a, big) => { const g = new THREE.CylinderGeometry(0.015, big ? 0.11 : 0.085, big ? 0.34 : 0.26, 6); g.translate(x, r, 0); g.rotateX(a); k.add(g, 'chrome'); };
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        const a = (i + (s > 0 ? 0.5 : 0)) / n * Math.PI * 2, d = Math.PI / n;
        for (const t of [-0.17, 0.17]) lug(0.84, 0.42, 0.27, 'tread', g => { g.rotateY(s * 0.3); g.translate(s * 0.48, R - 0.2, t); g.rotateX(a); }); lug(0.8, 0.5, 0.62, 'tread', g => { g.translate(s * 1.36, R - 0.26, 0); g.rotateX(a + d * 0.9); });
        lug(0.34, 0.8, 0.5, 'tread', g => { g.rotateZ(-s * 0.16); g.translate(s * 1.72, R - 0.66, 0); g.rotateX(a + d * 0.9); });
        stud(s * 0.26, R + 0.08, a); stud(s * 0.72, R + 0.08, a + 0.02); stud(s * 1.24, R + 0.08, a + d * 0.9, true); stud(s * 1.58, R + 0.02, a + d * 0.9 + 0.04, true);
      }
    } else if (tread === 'blocos') { // blocos quadrados, como pneu de pedra
      for (let i = 0; i < 18; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? 0.5 : 0)) / 18 * Math.PI * 2, d = Math.PI / 18;
        lug(0.82, 0.5, 0.78, 'tread', g => { g.translate(s * 0.45, R - 0.24, 0); g.rotateX(a); }); lug(0.84, 0.54, 0.74, 'tread', g => { g.translate(s * 1.34, R - 0.28, 0); g.rotateX(a + d); }); lug(0.3, 0.74, 0.66, 'tread', g => { g.rotateZ(-s * 0.2); g.translate(s * 1.66, R - 0.74, 0); g.rotateX(a + d); }); }
    } else if (tread === 'pas') { // pás de areia: poucas, altas e de ponta a ponta
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const s of [-1, 1]) { lug(1.5, 0.74, 0.24, 'tread', g => { g.rotateY(s * 0.3); g.translate(s * 0.72, R - 0.36, 0); g.rotateX(a); }); lug(0.26, 0.8, 0.24, 'tread', g => { g.rotateZ(-s * 0.2); g.translate(s * 1.52, R - 0.66, -0.26); g.rotateX(a); }); } lug(0.34, 0.6, 0.5, 'tread', g => { g.translate(0, R - 0.42, 0); g.rotateX(a); }); }
    } else for (let i = 0; i < N; i++) for (const s of [-1, 1]) { // garra em V: meio, ombro e o dente que desce pela lateral
      const a = (i + (s > 0 ? 0.5 : 0)) / N * Math.PI * 2;
      lug(1.12, 0.5, 0.46, 'tread', g => { g.rotateY(s * 0.62); g.translate(s * 0.44, R - 0.24, -0.16); g.rotateX(a); }); lug(0.72, 0.5, 0.5, 'tread', g => { g.rotateY(s * 0.16); g.translate(s * 1.18, R - 0.27, 0.27); g.rotateX(a); });
      lug(0.3, 0.86, 0.44, 'tread', g => { g.rotateZ(-s * 0.2); g.translate(s * 1.6, R - 0.72, 0.3); g.rotateX(a); });
      if (i % 2) lug(0.06, 0.3, 0.34, 'tread', g => { g.translate(s * 1.72, 2.14, 0); g.rotateX(a); });
    }
    for (const s of [-1, 1]) {
      const side = [0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2], ring = (pts, f) => k.add(new THREE.LatheGeometry(pts.slice().reverse().map(([r, y]) => new THREE.Vector2(r, y)), 40), f, [0, 0, 0], side);
      ring([[1.56, 1.06], [1.6, 1.44], [1.72, 1.54], [1.94, 1.52], [1.98, 1.36]], snow ? 'paint' : 'chrome'); ring([[0.01, 0.52], [0.56, 0.52], [0.9, 0.4], [1.36, 0.5], [1.56, 1.06]], 'rim'); // anel que prende o pneu, e o disco escuro lá dentro
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; k.add(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 6), 'steel', [s * 1.56, Math.cos(a) * 1.83, Math.sin(a) * 1.83], turn); }
      const spokes = (n, w, h, d, root, tip, twist = 0) => { for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const in_ = p.getY(j) < 0; p.setZ(j, p.getZ(j) * (in_ ? root : tip)); if (in_) p.setX(j, p.getX(j) + s * 0.02); } if (twist) g.rotateY(twist * s); g.rotateZ(-s * 0.3); g.translate(s * 0.82, 1.06, 0); g.rotateX(i / n * Math.PI * 2); k.add(g, 'chrome'); } };
      if (rim === 1) { spokes(5, 0.24, 1.08, 0.62, 0.7, 1.35); for (let i = 0; i < 5; i++) { const g = new THREE.BoxGeometry(0.06, 0.66, 0.16); g.rotateZ(-s * 0.3); g.translate(s * 0.97, 1.14, 0); g.rotateX(i / 5 * Math.PI * 2); k.add(g, 'rim'); } }
      else if (rim === 2) { ring([[0.4, 1.02], [0.62, 0.98], [1.3, 0.8], [1.56, 1.06]], 'chrome'); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14), 'rim', [s * 0.89, Math.cos(a) * 1.08, Math.sin(a) * 1.08], [0, 0, -s * (Math.PI / 2 - 0.0)]); } }
      else if (rim === 3) spokes(15, 0.07, 1.06, 0.42, 0.55, 1.1, 0.75);
      else spokes(6, 0.2, 1.02, 0.42, 1.35, 1);
      k.add(new THREE.CylinderGeometry(0.44, 0.6, 0.5, 20), 'rim', [s * 0.78, 0, 0], [0, 0, -s * Math.PI / 2]); k.add(new THREE.CylinderGeometry(0.3, 0.36, 0.22, 16), 'paint', [s * 1.1, 0, 0], [0, 0, -s * Math.PI / 2]);
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; k.add(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 6), 'steel', [s * 1.04, Math.cos(a) * 0.45, Math.sin(a) * 0.45], turn); }
    }
    return k.done();
  }
  const WELL = 3.5, HUBZ = [-5.2, 5.2], archAt = z => HUBZ.reduce((h, c) => { const d = WELL * WELL - (z - c) ** 2; return d > 0 ? Math.max(h, -1.55 + Math.sqrt(d)) : h; }, -9);
  function body() {
    const k = new Kit(), lerp = (a, b, t) => a + (b - a) * t;
    const topAt = z => { const P = [[-7.95, 2.3], [-7.6, 2.72], [-7, 2.84], [-5, 3.04], [-2.6, 3.16], [7.5, 3.18], [7.85, 2.9]]; for (let i = 1; i < P.length; i++) if (z <= P[i][0]) return lerp(P[i - 1][1], P[i][1], (z - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); return 2.9; };
    // Lataria em três faixas, com um vinco entre elas; cada faixa é recortada pelos arcos das rodas
    const strip = (y0, y1, half, f, bevel = 0.12, z0 = -7.85, z1 = 7.8, taper = null) => {
      const zs = []; for (let i = 0; i <= 156; i++) zs.push(lerp(z0, z1, i / 156)); let run = []; const close = () => { if (run.length > 2) k.add(slab(poly([...run.map(z => [z, Math.max(y0, archAt(z))]), ...run.slice().reverse().map(z => [z, Math.min(y1, topAt(z))])]), half, bevel, taper, 2), f); run = []; };
      for (const z of zs) { if (Math.min(y1, topAt(z)) - Math.max(y0, archAt(z)) > 0.12) run.push(z); else close(); } close();
    };
    const nose = (y, z) => 1 - Math.max(0, -z - 6.3) ** 2 * 0.032;
    strip(0.2, 1.24, 3.08, 'paint', 0.1, -7.7, 7.7, nose); strip(1.1, 2.5, 3.26, 'paint', 0.16, -7.9, 7.82, nose); strip(2.36, 3.3, 3.16, 'paint', 0.26, -7.85, 7.8, (y, z) => nose(y, z) * (1 - Math.max(0, y - 2.6) * 0.05)); strip(0.02, 0.34, 3.02, 'matte', 0.08, -7.6, 7.6, nose);
    // Caixa de roda por dentro, escura, e o para-lama de borracha acompanhando o arco
    const a0 = Math.asin(1.62 / WELL), liner = new THREE.CylinderGeometry(WELL + 0.02, WELL + 0.02, 2.5, 26, 1, true, 0, Math.PI); { const ix = liner.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } liner.rotateZ(Math.PI / 2); }
    const lip = new THREE.Shape(); lip.absarc(0, 0, WELL + 0.34, a0 - 0.12, Math.PI - a0 + 0.12, false); lip.absarc(0, 0, WELL - 0.06, Math.PI - a0 + 0.12, a0 - 0.12, true); const flare = new THREE.ExtrudeGeometry(lip, { depth: 0.62, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 2, curveSegments: 26 }); flare.rotateY(-Math.PI / 2);
    for (const z of HUBZ) for (const s of [-1, 1]) { k.add(liner, 'matte', [s * 1.9, -1.55, z]); k.add(flare, 'black', [s > 0 ? 3.72 : -3.1, -1.55, z]); for (let i = 0; i < 9; i++) { const a = a0 + 0.1 + (Math.PI - 2 * a0 - 0.2) * i / 8; k.add(new THREE.SphereGeometry(0.06, 6, 4), 'steel', [s * 3.83, -1.55 + Math.sin(a) * 3.66, z + Math.cos(a) * 3.66]); } }
    k.box(1.5, 2.1, 14.2, 'matte', [0, 0.95, 0]); // miolo: motor, câmbio e cofre
    // Cabine
    const cab = y => 1 - Math.max(0, y - 3.1) * 0.088; k.add(slab(poly([[-2.85, 2.9], [-1.05, 5.02], [-0.5, 5.34], [2.3, 5.4], [2.85, 5.16], [3.4, 2.9]]), 2.95, 0.3, cab), 'paint'); k.add(slab(poly([[-0.75, 5.2], [-0.45, 5.42], [2.3, 5.49], [2.75, 5.25]]), 2.5, 0.1), 'black');
    const pane = (pts, x, s) => { const g = new THREE.ShapeGeometry(poly(pts)); g.rotateY(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, x * cab(p.getY(i))); return [g, [0, 0, 0], [0, 0, 0], [s > 0 ? -1 : 1, 1, 1]]; }, grow = (pts, d) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map(([x, y]) => [x + Math.sign(x - cx) * d, y + Math.sign(y - cy) * d]); };
    for (const s of [-1, 1]) for (const f of [[[-1.98, 3.36], [-0.8, 4.84], [0.68, 4.92], [0.68, 3.36]], [[1, 3.36], [1, 4.93], [2.16, 4.95], [2.66, 3.36]]]) { const [a, ...r] = pane(grow(f, 0.1), -2.975, s), [b] = pane(f, -3.0, s); k.add(a, 'black', ...r); k.add(b, 'glass', ...r); }
    const quad = (pts, f) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap(i => pts[i]), 3)); k.add(g, f); };
    quad([[-2.66, 3.16, -2.69], [-2.3, 5.02, -1.14], [2.3, 5.02, -1.14], [2.66, 3.16, -2.69]], 'black'); quad([[-2.5, 3.28, -2.64], [-2.14, 4.94, -1.25], [2.14, 4.94, -1.25], [2.5, 3.28, -2.64]], 'glass'); quad([[2.45, 3.4, 3.33], [2.1, 4.9, 2.95], [-2.1, 4.9, 2.95], [-2.45, 3.4, 3.33]], 'glass');
    for (const x of [-1, 1]) k.bar([x * 0.3, 3.3, -2.7], [x * 0.3 + 1.1, 4.05, -2.06], 0.045, 'matte', 6);
    // Capô: ressalto no meio, entrada de ar e duas grelhas de calor
    k.add(slab(poly([[-7.2, 2.6], [-6.9, 3.08], [-5.4, 3.34], [-3.2, 3.5], [-2.8, 3.1]]), 1.5, 0.2, (y, z) => 1 - Math.max(0, y - 2.9) * 0.3), 'paint'); k.add(slab(poly([[-5.9, 3.2], [-5.5, 3.72], [-4, 3.78], [-3.3, 3.4]]), 0.8, 0.12), 'black'); k.box(1.24, 0.3, 0.08, 'matte', [0, 3.5, -5.82], [-0.5, 0, 0]);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box(0.85, 0.05, 0.16, 'matte', [s * 2.1, 3.13 + i * 0.022, -5.3 + i * 0.34], [0.35, 0, 0]);
    // Frente: grade funda com barras, faróis redondos com aro e barra de luz
    k.box(5.5, 1.5, 0.3, 'matte', [0, 1.72, -7.82]); for (let i = 0; i < 9; i++) k.box(0.12, 1.02, 0.14, 'black', [-1.36 + i * 0.34, 1.72, -8]); k.box(3.3, 0.1, 0.18, 'chrome', [0, 2.28, -8]); k.box(3.3, 0.1, 0.18, 'chrome', [0, 1.16, -8]); k.box(5.62, 0.24, 0.34, 'paint', [0, 2.52, -7.86]); k.box(2.3, 0.14, 0.12, 'lamp', [0, 0.84, -8.6]);
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.54, 0.09, 8, 24), 'chrome', [s * 2.2, 1.74, -8]); k.add(new THREE.CylinderGeometry(0.5, 0.42, 0.14, 22), 'lamp', [s * 2.2, 1.74, -8], [Math.PI / 2, 0, 0]); k.add(new THREE.TorusGeometry(0.3, 0.035, 6, 20), 'steel', [s * 2.2, 1.74, -8.08]); k.box(0.2, 0.42, 0.5, 'amber', [s * 2.98, 1.74, -7.5]);
      // Traseira: lanternas em três blocos
      for (let i = 0; i < 3; i++) k.box(0.52, 0.36, 0.12, i === 1 ? 'white' : 'red', [s * 2.74, 1.5 + i * 0.42, 7.86]); k.box(0.66, 1.42, 0.08, 'black', [s * 2.74, 1.92, 7.83]);
      // Porta, maçaneta, retrovisor e degrau
      for (const z of [-1.78, 0.84]) k.box(0.05, 1.3, 0.05, 'matte', [s * 3.25, 1.82, z]); k.box(0.05, 0.05, 2.62, 'matte', [s * 3.25, 1.2, -0.47]); k.box(0.1, 0.16, 0.66, 'black', [s * 3.27, 2.24, 0.34]); k.box(0.07, 0.07, 0.5, 'chrome', [s * 3.33, 2.24, 0.34]);
      k.box(0.44, 0.78, 0.34, 'black', [s * 3.52, 3.78, -1.78]); k.box(0.36, 0.64, 0.04, 'chrome', [s * 3.52, 3.78, -1.59]); k.bar([s * 2.75, 3.4, -1.72], [s * 3.42, 3.6, -1.75], 0.07, 'black', 6);
      k.bar([s * 3.3, -0.14, -1.6], [s * 3.3, -0.14, 1.6], 0.13, 'black', 10); for (const z of [-1.3, 1.3]) k.bar([s * 2.5, 0.12, z], [s * 3.3, -0.14, z], 0.09, 'black', 6);
      // Pintura: três cortes brancos e um preto, da porta para trás
      for (const [z, w, f] of [[-2.1, 0.34, 'line'], [-1.45, 0.2, 'line'], [1.05, 0.62, 'line'], [1.95, 0.3, 'black'], [2.5, 0.16, 'line']]) { const g = new THREE.ShapeGeometry(poly([[z - 0.5, 1.28], [z + 0.34, 2.34], [z + 0.34 + w, 2.34], [z - 0.5 + w, 1.28]])); g.rotateY(-Math.PI / 2); k.add(g, f, [s * 3.268, 0, 0], [0, 0, 0], [s > 0 ? -0.001 : 0.001, 1, 1]); }
      k.bar([s * 2.3, -0.1, -8.55], [s * 2.3, 0.2, -9.0], 0.12, 'spring', 8); // gancho de reboque
      k.box(0.07, 1.2, 1.5, 'matte', [s * 2.75, -0.35, 8.15], [0, Math.PI / 2, 0]); // para-barro
    }
    // Tampa da caçamba estampada, caçamba funda, estepe e santantônio com faróis
    k.box(4.3, 1.5, 0.1, 'paint', [0, 1.92, 7.86]); k.box(3.7, 0.9, 0.06, 'black', [0, 1.9, 7.92]); k.box(1, 0.2, 0.12, 'chrome', [0, 2.52, 7.92]); k.box(1.3, 0.5, 0.06, 'white', [0, 1.84, 7.97]);
    k.box(5.3, 0.05, 4.1, 'matte', [0, 3.2, 5.45]); for (const s of [-1, 1]) { k.box(0.36, 0.2, 4.3, 'black', [s * 2.84, 3.26, 5.5]); k.bar([s * 2.84, 3.6, 3.9], [s * 2.84, 3.6, 7.4], 0.08, 'chrome', 8); for (const z of [3.9, 5.6, 7.4]) k.bar([s * 2.84, 3.3, z], [s * 2.84, 3.6, z], 0.07, 'chrome', 6); } k.box(5.3, 0.2, 0.3, 'black', [0, 3.26, 7.6]);
    k.add(new THREE.TorusGeometry(1.2, 0.46, 12, 26), 'rubber', [0, 3.8, 6], [Math.PI / 2 - 0.25, 0, 0]); k.add(new THREE.CylinderGeometry(0.8, 0.8, 0.3, 20), 'rim', [0, 3.8, 6], [-0.25, 0, 0]);
    for (const s of [-1, 1]) { k.bar([s * 2.45, 3.1, 4.1], [s * 2.05, 5.95, 3.7], 0.17, 'black'); k.bar([s * 2.05, 5.95, 3.7], [s * 2.4, 3.2, 7.2], 0.14, 'black'); k.bar([s * 2.22, 4.6, 3.9], [s * -2.05, 5.95, 3.7], 0.09, 'black', 8); } k.bar([-2.05, 5.95, 3.7], [2.05, 5.95, 3.7], 0.17, 'black');
    for (let i = 0; i < 4; i++) { const x = -1.5 + i; k.add(new THREE.CylinderGeometry(0.4, 0.3, 0.34, 18), 'matte', [x, 6.4, 3.62], [Math.PI / 2, 0, 0]); k.add(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 18), 'lamp', [x, 6.4, 3.43], [Math.PI / 2, 0, 0]); k.add(new THREE.TorusGeometry(0.37, 0.045, 6, 18), 'chrome', [x, 6.4, 3.42]); }
    k.box(4, 0.3, 0.34, 'matte', [0, 5.62, -0.62]); for (let i = 0; i < 10; i++) k.box(0.32, 0.18, 0.06, 'lamp', [-1.71 + i * 0.38, 5.62, -0.81]); k.bar([2.5, 3.2, 3.6], [2.62, 7.9, 4.3], 0.035, 'matte', 5); // antena
    // Para-choques de tubo, guincho e chapa de proteção
    k.bar([-3.1, 0.25, -8.45], [3.1, 0.25, -8.45], 0.28, 'black', 14); for (const s of [-1, 1]) { k.add(new THREE.SphereGeometry(0.28, 12, 8), 'black', [s * 3.1, 0.25, -8.45]); k.bar([s * 1.75, 0.3, -8.5], [s * 1.35, 1.1, -8.62], 0.14, 'black'); k.bar([s * 2.2, 0.25, -8.4], [s * 1.7, -0.2, -6.6], 0.18, 'black'); k.bar([s * 2.2, 0.35, 8.2], [s * 1.7, -0.1, 6.6], 0.18, 'black'); } k.bar([-1.35, 1.1, -8.62], [1.35, 1.1, -8.62], 0.14, 'black');
    k.box(4.2, 0.1, 1.7, 'steel', [0, -0.3, -7.75], [0.5, 0, 0]); k.add(new THREE.CylinderGeometry(0.28, 0.28, 1.2, 14), 'steel', [0, 0.45, -8.05], [0, 0, Math.PI / 2]); k.bar([-3, 0.35, 8.25], [3, 0.35, 8.25], 0.25, 'black', 14);
    // Chassi tubular aparente e escapamentos
    for (const s of [-1, 1]) {
      k.bar([s * 1.6, -0.25, -7], [s * 1.6, -0.25, 7], 0.24, 'frame'); k.bar([s * 1.6, -0.25, -3.6], [s * 1.35, -1.35, -1.6], 0.16, 'frame'); k.bar([s * 1.35, -1.35, -1.6], [s * 1.35, -1.35, 1.6], 0.18, 'frame'); k.bar([s * 1.35, -1.35, 1.6], [s * 1.6, -0.25, 3.6], 0.16, 'frame'); k.bar([s * 1.35, -1.35, 0], [s * 1.6, -0.25, 0], 0.13, 'frame');
      k.bar([s * 2.3, -0.12, -1.6], [s * 2.3, -0.12, 1.9], 0.2, 'chrome'); k.bar([s * 2.3, -0.12, 1.9], [s * 2.62, 0.3, 2.5], 0.17, 'chrome'); for (let i = 0; i < 2; i++) k.add(new THREE.CylinderGeometry(0.24, 0.18, 0.5, 14, 1, true), 'chrome', [s * (1.2 + i * 0.6), 0.02, 8.4], [Math.PI / 2, 0, 0]);
    }
    for (const z of [-6.6, -3.2, 3.2, 6.6]) k.bar([-1.6, -0.25, z], [1.6, -0.25, z], 0.18, 'frame'); k.box(2, 1.2, 3.4, 'steel', [0, -0.7, -0.3]);
    return k.done();
  }
  // Amortecedor de um metro de comprimento, ao longo de Y: esticado entre o chassi e o eixo, a mola abre e fecha de verdade
  function shock() {
    const k = new Kit(), pts = [], n = 6; for (let i = 0; i <= n * 12; i++) { const a = i / 12 * Math.PI * 2; pts.push(V(Math.cos(a) * 0.37, 0.1 + 0.72 * i / (n * 12), Math.sin(a) * 0.37)); }
    k.add(new THREE.CylinderGeometry(0.22, 0.22, 0.56, 12), 'chrome', [0, 0.7, 0]); k.add(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 10), 'steel', [0, 0.3, 0]); for (const y of [0.08, 0.84]) k.add(new THREE.CylinderGeometry(0.44, 0.44, 0.03, 16), 'black', [0, y, 0]);
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 12, 0.055, 6), 'spring'); return k.done();
  }
  const link = () => { const k = new Kit(); k.add(new THREE.CylinderGeometry(0.17, 0.17, 1, 10), 'steel', [0, 0.5, 0]); return k.done(); }; // tirante do chassi ao eixo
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
  // Seta de curva fechada, para a direita (1) ou para a esquerda (-1)
  function chevron(way) { const k = new Kit(); for (const x of [-1.3, 1.3]) k.bar([x, -3, -0.15], [x, 5.4, -0.15], 0.15, 'steel', 7); k.box(4.6, 3.9, 0.14, 'alert', [0, 4.2, 0]); k.box(4.9, 4.2, 0.08, 'white', [0, 4.2, -0.07]); for (const x of [-0.95, 0.75]) for (const s of [-1, 1]) k.box(1.95, 0.72, 0.1, 'white', [way * (x + 0.1), 4.2 + s * 0.62, 0.06], [0, 0, -way * s * 0.72]); return k.done(); }
  // Casa de madeira da serra: base de pedra, varanda, telhado de duas águas e chaminé
  function cabin() {
    const k = new Kit(), W = 15, D = 12; k.box(W * 2 + 1, 14, D * 2 + 1, 'stone', [0, -3.5, 0]); k.box(W * 2, 10, D * 2, 'cream', [0, 8.5, 0]); k.box(W * 2 + 0.6, 8.6, D * 2 + 0.6, 'board', [0, 17.5, 0]);
    const gable = new THREE.Shape([new THREE.Vector2(-D - 0.3, 21.5), new THREE.Vector2(D + 0.3, 21.5), new THREE.Vector2(0, 31)]), g = new THREE.ExtrudeGeometry(gable, { depth: W * 2 + 0.4, bevelEnabled: false }); g.translate(0, 0, -W - 0.2); g.rotateY(Math.PI / 2); k.add(g, 'board');
    const a = Math.atan2(10.4, 15.4), L = Math.hypot(10.4, 15.4) + 1.2; for (const s of [-1, 1]) { k.box(W * 2 + 6, 0.8, L, 'tile', [0, 25.7, s * 7.9], [s * a, 0, 0]); for (let i = 0; i < 6; i++) k.box(W * 2 + 6.1, 0.3, 0.3, 'tile', [0, 31.1 - (i + 0.6) * 1.66, s * (i + 0.6) * 2.5], [s * a, 0, 0]); } k.box(W * 2 + 6.2, 0.9, 1.4, 'tile', [0, 31.4, 0]);
    k.box(3.4, 9, 3.4, 'stone', [7, 30.5, 4.5]); k.box(4.2, 0.9, 4.2, 'stone', [7, 35.3, 4.5]);
    for (const s of [-1, 1]) { for (const x of [-9, 0, 9]) for (const y of [9, 17.6]) { if (!x && y < 10 && s > 0) { k.box(4.4, 8.2, 0.5, 'board', [0, 7.6, D + 0.2]); continue; } k.box(4.6, 4.8, 0.4, 'white', [x, y, s * (D + 0.35)]); k.box(3.6, 3.8, 0.5, 'glow', [x, y, s * (D + 0.4)]); k.box(0.3, 3.8, 0.6, 'white', [x, y, s * (D + 0.42)]); } k.box(0.4, 4.8, 4.6, 'white', [s * (W + 0.35), 17.6, 0]); k.box(0.5, 3.8, 3.6, 'glow', [s * (W + 0.4), 17.6, 0]); }
    k.box(W * 2 + 2, 0.6, 4.6, 'plank2', [0, 13, D + 2.3]); k.box(W * 2 + 2, 0.4, 0.4, 'plank', [0, 16.4, D + 4.4]); for (let i = 0; i <= 10; i++) k.box(0.35, 3.4, 0.35, 'plank', [-W - 0.8 + i * (W * 2 + 1.6) / 10, 14.8, D + 4.4]); for (const x of [-W, W]) k.box(0.8, 10, 0.8, 'plank2', [x, 8, D + 4.2]);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4 - (i > 2 ? 1 : 0); j++) k.add(new THREE.CylinderGeometry(0.75, 0.75, 5, 8), 'wood', [-W - 3.4, 3.9 + i * 1.35, -6 + j * 1.55 + (i % 2) * 0.7], [0, 0, Math.PI / 2]); return k.done();
  }
  // Baliza listrada na beirada do buraco
  function post() { const k = new Kit(); for (let i = 0; i < 6; i++) k.add(new THREE.CylinderGeometry(0.42, 0.42, 1.25, 12), i % 2 ? 'line' : 'paint', [0, -0.4 + i * 1.25, 0]); return k.done(); }
  // Baliza alta: vermelha e amarela na neve, de madeira com bandeirola na areia
  // Poste de checkpoint, com placa; a cor vem do jogo: amarelo antes de passar, verde depois
  function flag() { const k = new Kit(); k.bar([0, -4, 0], [0, 15, 0], 0.34, 'white', 10); k.add(new THREE.BoxGeometry(2, 6.4, 0.4), 'white', [0, 11.4, 0]); for (const y of [8, 14.8]) k.add(new THREE.BoxGeometry(2.2, 0.5, 0.52), 'black', [0, y, 0]); return k.done(); }
  // Pinheiro nevado em 3D: saias de galhos que caem, verdes por baixo e com a neve deitada em cima. Altura 1, raio 0.5
  function pine(seed, tiers, n, full) {
    const pos = [], nor = [], col = [], fin = [], h = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7 + seed * 74.7) * 43758.5; return x - Math.floor(x); }, C = c => new THREE.Color(c), dark = C('#16261d'), leaf = C('#3d5a45'), snow = C('#f3f7fd'), shade = C('#b4c4d8'), bark = C('#4a382b');
    const tri = (a, b, c, ca, cb, cc, up) => { for (const [v, k] of [[a, ca], [b, cb], [c, cc]]) { const o = V(v.x, 0, v.z).normalize().multiplyScalar(0.75); o.y = up; o.normalize(); pos.push(v.x, v.y, v.z); nor.push(o.x, o.y, o.z); col.push(k.r, k.g, k.b); fin.push(0.95, 0); } };
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, b = (i + 1) / 6 * 6.2832, r = 0.026, p = (t, y, q) => V(Math.cos(t) * q, y, Math.sin(t) * q); tri(p(a, -0.06, r), p(a, 0.5, r * 0.6), p(b, -0.06, r), bark, bark, bark, 0); tri(p(b, -0.06, r), p(a, 0.5, r * 0.6), p(b, 0.5, r * 0.6), bark, bark, bark, 0); }
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers, y = 0.13 + 0.8 * f ** 0.92, R = (0.47 * (1 - f) ** 0.86 + 0.035) * (0.9 + 0.2 * h(t, 1)), top = y + (1.35 / tiers) * (1 - 0.25 * f), turn = h(t, 2) * 6.28, lean = (h(t, 3) - 0.5) * 0.03, apex = V(lean * 0.3, Math.min(top, 1), 0), tip = [], dip = [];
      for (let i = 0; i < n; i++) { const a = turn + (i + 0.35 * (h(t * 31 + i, 4) - 0.5)) / n * 6.2832, r = R * (0.84 + 0.3 * h(t * 31 + i, 5)), b = a + 3.1416 / n, r2 = r * (0.5 + 0.14 * h(t * 31 + i, 6)); tip.push(V(Math.cos(a) * r + lean, y - R * (0.2 + 0.16 * h(t * 31 + i, 7)), Math.sin(a) * r)); dip.push(V(Math.cos(b) * r2 + lean, y + (top - y) * 0.34, Math.sin(b) * r2)); }
      for (let i = 0; i < n; i++) {
        const p = tip[i], q = dip[i], o = dip[(i + n - 1) % n], ridge = apex.clone().lerp(p, 0.55); ridge.y += R * 0.1; // cada galho tem uma crista no meio, e por isso tem volume
        const white = snow.clone().lerp(shade, h(t * 31 + i, 8) * 0.5); tri(apex, q, ridge, shade, leaf, white, 0.9); tri(ridge, q, p, white, leaf, white, 0.7); tri(apex, ridge, o, shade, white, leaf, 0.9); tri(ridge, p, o, white, white, leaf, 0.7);
        if (full) { const under = V(lean * 0.5, y + (top - y) * 0.12, 0); tri(under, p, q, dark, leaf, dark, -0.5); tri(under, o, p, dark, dark, leaf, -0.5); const s = p.clone().lerp(ridge, 0.5), w = V(-p.z, 0, p.x).normalize().multiplyScalar(R * 0.13), d = p.clone(); d.y -= R * 0.17; tri(s.clone().add(w), d, p, leaf, dark, leaf, 0.1); tri(p, d, s.clone().sub(w), leaf, dark, leaf, 0.1); } // por baixo, e a franja que pende da ponta
      }
    }
    const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['finish', fin, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.userData.keep = true; return g;
  }
  function pole(kind) { const k = new Kit(); if (kind === 'snow') for (let i = 0; i < 7; i++) k.add(new THREE.CylinderGeometry(0.2, 0.2, 2, 7), i % 2 ? 'sign' : 'paint', [0, i * 2, 0]); else { k.bar([0, -1.5, 0], [0, 9, 0], 0.2, 'wood', 6); k.box(0.12, 1.9, 3, 'paint', [0, 7.8, 1.6]); } return k.done(); }
  // Pórtico de madeira que marca o começo de cada trecho
  function gate(span) { const k = new Kit(); for (const s of [-1, 1]) { k.bar([s * span, -6, 0], [s * span, 33, 0], 0.75, 'wood', 9); k.bar([s * span, 26, 0], [s * (span - 5), 32, 0], 0.4, 'wood', 7); } k.bar([-span - 2.5, 32, 0], [span + 2.5, 32, 0], 0.7, 'wood', 9); k.bar([-span - 1, 27, 0], [span + 1, 27, 0], 0.5, 'wood', 9); return k.done(); }

  // Os outros que passam na estrada. half e long: meia largura e meio comprimento; lane: folga até a pedra
  function ride(kind) {
    const k = new Kit(), wheelsAt = (w, r, list) => { for (const s of [-1, 1]) for (const z of list) { k.add(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.3, 24), 'matte', [s * (w - 0.1), r, z], [0, 0, Math.PI / 2]); k.add(new THREE.CylinderGeometry(r, r, 1.15, 24), 'rubber', [s * (w - 0.45), r, z], [0, 0, Math.PI / 2]); k.add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 1.2, 14), 'steel', [s * (w - 0.45), r, z], [0, 0, Math.PI / 2]); } };
    const lights = (w, y, f, b) => { for (const s of [-1, 1]) { k.add(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 16), 'lamp', [s * w, y, f], [Math.PI / 2, 0, 0]); k.box(0.45, 0.8, 0.12, 'red', [s * w, y, b]); } };
    if (kind === 'jeep') { // jipe de montanha: capô reto, estepe atrás e carga no teto
      k.add(slab(poly([[-7, 1.7], [-7.1, 4], [-6.8, 4.5], [-2.4, 4.9], [6.3, 4.9], [6.4, 1.7]]), 2.9, 0.25), 'green'); k.add(slab(poly([[-2.5, 4.7], [-1.4, 7.4], [6.1, 7.4], [6.3, 4.7]]), 2.75, 0.25, y => 1 - Math.max(y - 4.8, 0) * 0.03), 'white');
      for (const s of [-1, 1]) { k.box(0.06, 1.6, 2.5, 'glass', [s * 2.72, 6.1, 0.4]); k.box(0.06, 1.6, 2.7, 'glass', [s * 2.72, 6.1, 3.6]); k.bar([s * 2.3, 7.9, -1], [s * 2.3, 7.9, 6], 0.08, 'steel', 6); for (const z of [-1, 2.5, 6]) k.bar([s * 2.3, 7.3, z], [s * 2.3, 7.9, z], 0.07, 'steel', 6); }
      k.box(4.6, 1.9, 0.1, 'glass', [0, 6.1, -2.1], [-0.38, 0, 0]); k.box(4.2, 1.3, 0.14, 'matte', [0, 3.5, -7.1]); k.box(5.9, 0.6, 0.6, 'steel', [0, 2.1, -7.3]); k.box(5.7, 0.6, 0.5, 'steel', [0, 2.1, 6.5]); k.add(new THREE.CylinderGeometry(1.35, 1.35, 0.8, 22), 'rubber', [0, 4.6, 6.8], [Math.PI / 2, 0, 0]);
      [[-0.8, 8.5, 1, 2.4, 1.3, 2.4, 'wood'], [1, 8.4, 3.2, 1.8, 1, 2.6, 'amber'], [-0.7, 8.4, 4.4, 2, 1, 1.8, 'green']].forEach(([x, y, z, a, b, c, f]) => k.box(a, b, c, f, [x, y, z], [0, x * 0.1, 0])); lights(2.2, 3.6, -7.2, 6.5); wheelsAt(2.95, 1.5, [-4.6, 4.2]);
    } else if (kind === 'van') { // furgão branco
      k.add(slab(poly([[-8.3, 1.3], [-8.4, 3.6], [-7.8, 4.3], [-5.6, 5], [-3.8, 7.9], [-3, 8.2], [7.9, 8.2], [8.3, 7.7], [8.3, 1.3]]), 3, 0.4), 'white');
      for (const s of [-1, 1]) { const X = s * 3.02; k.box(0.05, 0.5, 15, 'green', [X, 3.4, 0.4]); k.box(0.06, 1.9, 2.1, 'glass', [X, 6.1, -2.4]); for (let i = 0; i < 3; i++) k.box(0.06, 1.9, 2.7, 'glass', [X, 6.2, 0.6 + i * 3]); k.bar([s * 3, 5.6, -4.2], [s * 3.7, 5.4, -4.5], 0.06, 'black', 6); k.box(0.3, 0.8, 0.2, 'black', [s * 3.75, 5.4, -4.5]); }
      k.box(5.2, 3, 0.1, 'glass', [0, 6.35, -4.85], [-0.56, 0, 0]); k.box(4, 0.8, 0.12, 'matte', [0, 2.8, -8.42]); k.box(6, 0.8, 0.5, 'matte', [0, 1.5, -8.4]); k.box(5, 2, 0.1, 'glass', [0, 6.4, 8.3]); lights(2.3, 3, -8.5, 8.35); wheelsAt(3, 1.35, [-5.4, 5]);
    } else if (kind === 'truck') { // caminhãozinho com caçamba de madeira
      k.add(slab(poly([[-10, 1.8], [-10.1, 4.8], [-9.5, 5.3], [-8.6, 8.4], [-8, 8.8], [-4.4, 8.8], [-4.2, 1.8]]), 3.5, 0.35), 'paint'); k.box(6.2, 0.7, 20, 'frame', [0, 2.3, 0.3]);
      for (const s of [-1, 1]) { k.box(0.06, 2.1, 2.4, 'glass', [s * 3.52, 6.9, -6.6]); for (let i = 0; i < 4; i++) k.box(0.22, 0.85, 13.6, 'wood', [s * 3.7, 4.2 + i * 1.05, 3.6]); for (let i = 0; i < 5; i++) k.box(0.3, 4.4, 0.35, 'rust', [s * 3.8, 5.6, -2.8 + i * 3.2]); k.bar([s * 3.5, 6.8, -9], [s * 4.3, 6.4, -9.4], 0.07, 'black', 6); k.box(0.4, 1.1, 0.2, 'black', [s * 4.35, 6.3, -9.4]); }
      k.box(7.6, 0.4, 13.8, 'wood', [0, 3.5, 3.6]); for (const z of [-3.1, 10.3]) for (let i = 0; i < 4; i++) k.box(7.5, 0.85, 0.22, 'wood', [0, 4.2 + i * 1.05, z]); k.box(6, 2.6, 0.1, 'glass', [0, 7, -9.1], [-0.28, 0, 0]); k.box(4.6, 1.6, 0.14, 'matte', [0, 3.7, -10.12]); k.box(7.2, 0.9, 0.6, 'steel', [0, 2, -10.3]);
      for (let i = 0; i < 9; i++) k.add(new THREE.SphereGeometry(1.5, 10, 7), i % 3 ? 'wood' : 'green', [-2 + (i % 3) * 2, 5.6 + (i % 2) * 0.5, -1.4 + Math.floor(i / 3) * 3.6], [0, i, 0], [1.1, 0.8, 1.4]); lights(2.8, 4.2, -10.2, 10.45); wheelsAt(3.6, 1.8, [-7.2, 5.4, 9]);
    } else return bus();
    return k.done();
  }
  const RIDES = { bus: { w: 4.5, l: 15.4, h: 11, off: 6.6, name: 'Ônibus', v: 24, lamp: [3.1, 3.2, -15.3] }, jeep: { w: 3.1, l: 7.4, h: 8, off: 4.8, name: 'Jipe', v: 27, lamp: [2.2, 3.6, -7.3] }, van: { w: 3.2, l: 8.5, h: 8.2, off: 5, name: 'Furgão', v: 26, lamp: [2.3, 3, -8.6] }, truck: { w: 3.9, l: 10.5, h: 8.5, off: 5.8, name: 'Caminhão', v: 23, lamp: [2.8, 4.2, -10.3] } };
  // Ponte de madeira: tábuas soltas, vigas embaixo e guarda-corpo torto. Vai de z = 0 a z = -len
  function bridge(len, half, seed = 1) {
    const k = new Kit(), r = i => { const v = Math.sin(i * 91.7 + seed * 37.3) * 43758.5; return v - Math.floor(v); }; for (let z = 0.4, i = 0; z < len; i++) { const w = 1.05 + r(i) * 0.5; k.box((half + 0.4 + r(i + 50) * 0.9) * 2, 0.36, w - 0.26, r(i + 9) < 0.4 ? 'plank2' : 'plank', [(r(i + 90) - 0.5) * 0.7, -0.2 - r(i + 20) * 0.07, -z - w / 2], [0, (r(i + 70) - 0.5) * 0.05, 0]); z += w; }
    for (const s of [-1, -0.33, 0.33, 1]) k.bar([s * half * 0.9, -1, 2], [s * half * 0.9, -1, -len - 2], 0.55, 'wood', 8);
    for (const s of [-1, 1]) { const n = Math.max(Math.round(len / 9), 2); for (let i = 0; i <= n; i++) { const z = -len * i / n, a = (r(i + s * 7) - 0.5) * 0.5; k.bar([s * (half + 0.9), -1.6, z], [s * (half + 0.9) + a, 3.6, z + a], 0.24, 'wood', 7); k.bar([s * (half - 1), -7 - 5 * Math.sin(i / n * 3.14), z], [s * (half + 0.4), -1, z], 0.34, 'wood', 7); } k.bar([s * (half + 0.9), 3.1, 0.4], [s * (half + 0.9), 2.9, -len - 0.4], 0.17, 'rust', 6); k.bar([s * (half + 0.9), 1.7, 0.4], [s * (half + 0.9), 1.8, -len - 0.4], 0.14, 'wood', 6); k.bar([s * half * 0.9, -2, 1], [s * half * 0.6, -11, -len / 2], 0.4, 'wood', 7); k.bar([s * half * 0.9, -2, -len - 1], [s * half * 0.6, -11, -len / 2], 0.4, 'wood', 7); }
    k.bar([-half * 0.7, -11, -len / 2], [half * 0.7, -11, -len / 2], 0.4, 'wood', 7); return k.done();
  }

  return { Kit, F, V, slab, poly, wheel, body, axle, shock, link, bus, ride, RIDES, bridge, sign, chevron, cabin, post, pole, flag, pine, gate };
})();
