// Moto, quadriciclo e kart: modelos feitos aqui mesmo, com quem pilota, e a pose de cada peça. A frente é -Z e a origem é o centro do chassi.
const Vehicles = (() => {
  const { Kit, slab, poly } = Truck, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils, M4 = THREE.Matrix4, Q4 = THREE.Quaternion, PI = Math.PI, UP = V(0, 1, 0), ONE = V(1, 1, 1);

  // ---- peças comuns
  // Membro: cilindro que afina, com juntas redondas
  function limb(k, a, b, r0, r1, f, n = 12) { const A = V(...a), B = V(...b), d = B.clone().sub(A), e = new THREE.Euler().setFromQuaternion(new Q4().setFromUnitVectors(UP, d.clone().normalize())), m = A.clone().add(B).multiplyScalar(0.5); k.add(new THREE.CylinderGeometry(r1, r0, d.length(), n), f, m.toArray(), [e.x, e.y, e.z]); k.add(new THREE.SphereGeometry(r0, n, 8), f, a); k.add(new THREE.SphereGeometry(r1, n, 8), f, b); }
  const tube = (k, pts, r, f, seg = 24, n = 8) => k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, n), f);
  const both = f => { for (const s of [-1, 1]) f(s); };
  // Carenagem: seções arredondadas ao longo de z, [z, meia largura, meia altura, centro y], coladas numa casca lisa; e: quanto a seção é quadrada
  function loft(secs, e = 3, n = 28) {
    const p = [], ix = [], m = secs.length, f = v => Math.sign(v) * Math.abs(v) ** (2 / e); for (const [z, w, h, y] of secs) for (let i = 0; i < n; i++) { const a = i / n * PI * 2; p.push(f(Math.cos(a)) * w, y + f(Math.sin(a)) * h, z); }
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(a, b, a + n, b, b + n, a + n); } for (const [j, d] of [[0, 1], [m - 1, 0]]) { const c = p.length / 3; p.push(0, secs[j][3], secs[j][0]); for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; ix.push(c, d ? b : a, d ? a : b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
  }
  function helmet(k, [x, y, z], peak) { // cross: queixeira comprida, pala e óculos; no kart, fechado com viseira
    k.add(new THREE.SphereGeometry(0.68, 24, 18), 'paint', [x, y, z], [0, 0, 0], [0.94, 1, 1.08]); k.add(new THREE.SphereGeometry(0.69, 24, 10, 0, PI * 2, 0, 0.5), 'white', [x, y + 0.01, z], [0.1, 0, 0], [0.5, 1, 1.09]);
    if (peak) { k.add(slab(poly([[-1.5, 0.52], [-1.42, 0.62], [-0.3, 0.72], [-0.3, 0.5]]), 0.5, 0.05), 'black', [x, y, z]); k.add(slab(poly([[-1.06, -0.62], [-1.12, -0.3], [-0.5, -0.1], [-0.1, -0.3], [-0.1, -0.66]]), 0.46, 0.14, (a, b) => 1 - Math.max(0, -b - 0.5) * 0.5), 'paint', [x, y, z]); k.box(0.34, 0.1, 0.06, 'black', [x, y - 0.4, z - 1.02]); k.add(slab(poly([[-0.84, -0.06], [-0.78, 0.4], [-0.5, 0.42], [-0.5, -0.08]]), 0.48, 0.07), 'black', [x, y, z]); k.add(slab(poly([[-0.9, 0.02], [-0.85, 0.33], [-0.6, 0.33], [-0.6, 0.02]]), 0.38, 0.05), 'glass', [x, y, z]); k.add(new THREE.TorusGeometry(0.67, 0.07, 6, 28), 'black', [x, y + 0.16, z + 0.02], [PI / 2, 0, 0], [0.97, 1.08, 1]); }
    else { k.add(new THREE.SphereGeometry(0.7, 24, 10, PI * 1.16, PI * 0.68, 1.12, 0.62), 'glass', [x, y, z], [0, 0, 0], [0.95, 1, 1.08]); k.add(slab(poly([[-0.84, -0.5], [-0.82, -0.2], [-0.3, -0.14], [-0.3, -0.62]]), 0.4, 0.16, (a, b) => 1 - Math.max(0, -b - 0.4) * 0.5), 'paint', [x, y, z]); k.box(0.4, 0.06, 0.05, 'black', [x, y - 0.34, z - 0.99]); }
    limb(k, [x, y - 0.85, z + 0.1], [x, y - 0.4, z], 0.3, 0.32, 'black', 10);
  }
  // Tronco e braços até o cotovelo; hip e chest no eixo do corpo, elbow do lado direito
  function torso(hip, chest, head, elbow, peak) {
    const k = new Kit(), m = hip.map((v, i) => (v + chest[i]) / 2), up = V(...chest).sub(V(...hip)), e = new THREE.Euler().setFromQuaternion(new Q4().setFromUnitVectors(UP, up.clone().normalize())), L = up.length();
    k.add(new THREE.CapsuleGeometry(0.62, L * 0.62, 6, 18), 'white', m, [e.x, 0, 0], [1.16, 1, 0.78]); k.add(new THREE.CapsuleGeometry(0.66, L * 0.22, 6, 18), 'paint', [0, lerp(m[1], chest[1], 0.5), lerp(m[2], chest[2], 0.5)], [e.x, 0, 0], [1.24, 1, 0.82]); k.add(new THREE.CylinderGeometry(0.58, 0.62, 0.22, 18), 'black', [0, hip[1] + 0.12, hip[2]], [e.x, 0, 0], [1.1, 1, 0.84]);
    both(s => { const sh = [s * 0.72, chest[1] + 0.02, chest[2]], el = [s * elbow[0], elbow[1], elbow[2]]; k.add(new THREE.SphereGeometry(0.37, 14, 10), 'paint', sh); limb(k, sh, el, 0.31, 0.24, 'paint'); k.add(new THREE.SphereGeometry(0.28, 12, 8), 'black', el); }); helmet(k, head, peak); return k.done();
  }
  function legs(k, hip, knee, foot) { both(s => { const h = [s * 0.36, hip[1], hip[2]], n = [s * knee[0], knee[1], knee[2]], f = [s * foot[0], foot[1], foot[2]], c = n.map((v, i) => lerp(v, f[i], 0.42)); limb(k, h, n, 0.44, 0.33, 'white'); k.add(new THREE.SphereGeometry(0.37, 12, 8), 'black', n); limb(k, n, c, 0.31, 0.29, 'white'); limb(k, c, f, 0.33, 0.25, 'black'); k.add(new THREE.CapsuleGeometry(0.22, 0.62, 4, 10), 'black', [f[0], f[1] - 0.14, f[2] - 0.34], [PI / 2, 0, 0], [0.95, 1, 0.9]); k.box(0.36, 0.1, 0.94, 'rubber', [f[0], f[1] - 0.36, f[2] - 0.32]); k.box(0.1, 0.1, 0.34, 'chrome', [f[0] + s * 0.3, c[1] - 0.12, c[2]]); }); }
  const forearm = () => { const k = new Kit(); k.add(new THREE.CylinderGeometry(0.2, 0.25, 1, 12), 'paint', [0, 0.5, 0]); return k.done(); };
  const glove = (k, at, s) => { k.add(new THREE.SphereGeometry(0.25, 12, 8), 'black', at, [0, 0, 0], [1.15, 0.9, 1]); k.add(new THREE.CylinderGeometry(0.24, 0.21, 0.24, 10), 'black', [at[0] + s * 0.02, at[1] + 0.1, at[2] + 0.18], [1, 0, 0]); };

  // ---- pneus. Todos com raio 3.2, como o do caminhão; na hora de desenhar, encolhem para o tamanho de cada um
  function wheel(kind, tread) {
    const k = new Kit(), moto = kind === 'moto', W = moto ? 0.84 : 2.1, R = 3.2, turn = [0, 0, PI / 2], rim = moto ? 2.34 : 1.74;
    const pro = (moto ? [[rim, -0.5], [2.5, -0.7], [2.78, -0.8], [2.92, -0.62], [2.99, -0.3], [3, 0], [2.99, 0.3], [2.92, 0.62], [2.78, 0.8], [2.5, 0.7], [rim, 0.5]] : [[rim, -1.72], [2.1, -2], [2.6, -2.12], [2.92, -2.02], [3.06, -1.7], [3.09, 0], [3.06, 1.7], [2.92, 2.02], [2.6, 2.12], [2.1, 2], [rim, 1.72]]).map(p => new THREE.Vector2(...p));
    k.add(new THREE.LatheGeometry(pro, 48), 'rubber', [0, 0, 0], turn);
    const lug = (x, w, h, l, a, r = R, lean = 0, skew = 0) => { const g = new THREE.BoxGeometry(w, h, l), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.86); p.setZ(i, p.getZ(i) * 0.76); } const q = g.toNonIndexed(); q.rotateY(skew); q.rotateZ(-lean); q.translate(x, r - h / 2, 0); q.rotateX(a); k.add(q, 'tread'); }, stud = (x, r, a) => { const g = new THREE.CylinderGeometry(0.02, 0.07, 0.22, 6); g.translate(x, r + 0.08, 0); g.rotateX(a); k.add(g, 'chrome'); };
    if (moto) { const n = tread === 'pas' ? 18 : 26; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, d = PI / n;
      if (tread === 'pas') { lug(0, 1.5, 0.66, 0.2, a, R + 0.06); continue; }
      if (i % 2) lug(0, tread === 'blocos' ? 0.72 : 0.56, 0.4, 0.36, a); else both(s => lug(s * 0.3, 0.32, 0.4, 0.34, a, R, s * 0.12)); both(s => lug(s * 0.72, 0.34, 0.46, tread === 'blocos' ? 0.5 : 0.36, a + d, R - 0.14, s * 0.5)); if (tread === 'neve') { stud(i % 2 ? 0 : 0.3, R, a); stud(i % 2 ? 0.72 : -0.3, R - 0.06, a + (i % 2 ? d : 0)); stud(-0.72, R - 0.06, a + d); } } }
    else { const n = tread === 'pas' ? 14 : 20; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, d = PI / n;
      if (tread === 'pas') { both(s => lug(s * 0.95, 1.9, 0.5, 0.24, a, R + 0.06, 0, s * 0.24)); continue; }
      if (tread === 'neve' || tread === 'blocos') for (const x of [-1.5, -0.5, 0.5, 1.5]) { const b = a + (Math.abs(x) > 1 ? d : 0); lug(x, 0.84, 0.3, 0.66, b, R, x > 1 ? 0.06 : x < -1 ? -0.06 : 0); if (tread === 'neve') stud(x + (i % 2 ? 0.16 : -0.16), R, b); }
      else both(s => { lug(s * 0.52, 0.96, 0.2, 0.62, a + (s > 0 ? d : 0), R, 0, s * 0.42); lug(s * 1.52, 0.8, 0.2, 0.66, a + d + (s > 0 ? d : 0), R, s * 0.06, s * 0.2); }); } }
    const ring = (pts, f, s, n = 40) => k.add(new THREE.LatheGeometry(pts.slice().reverse().map(([r, y]) => new THREE.Vector2(r, y)), n), f, [0, 0, 0], [0, 0, s > 0 ? -PI / 2 : PI / 2]);
    if (moto) { // aro de raios, cubo colorido e disco de freio
      both(s => { ring([[2.06, 0.02], [2.12, 0.34], [2.3, 0.5], [2.46, 0.52], [2.5, 0.36]], 'chrome', s); ring([[0.01, 0.62], [0.24, 0.62], [0.3, 0.5], [0.56, 0.46], [0.6, 0.3], [0.38, 0.2], [0.36, 0]], 'paint', s, 20); });
      for (let i = 0; i < 32; i++) { const a = i / 32 * PI * 2, b = a + (i % 4 < 2 ? 0.42 : -0.42), s = i % 2 ? 1 : -1; k.bar([s * 0.36, Math.cos(b) * 0.5, Math.sin(b) * 0.5], [s * 0.06, Math.cos(a) * 2.14, Math.sin(a) * 2.14], 0.036, 'steel', 5); }
      k.add(new THREE.RingGeometry(0.78, 1.26, 32), 'steel', [0.56, 0, 0], [0, PI / 2, 0]); k.add(new THREE.RingGeometry(0.78, 1.26, 32), 'steel', [0.54, 0, 0], [0, -PI / 2, 0]); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; k.bar([0.5, Math.cos(a) * 0.4, Math.sin(a) * 0.4], [0.55, Math.cos(a) * 0.82, Math.sin(a) * 0.82], 0.06, 'steel', 5); }
    } else both(s => { ring([[1.66, 1.3], [1.7, 1.7], [1.84, 1.8], [1.92, 1.66]], 'chrome', s); ring([[0.01, 0.84], [0.5, 0.84], [0.74, 0.62], [1.34, 0.72], [1.66, 1.3]], 'rim', s); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, g = new THREE.BoxGeometry(0.2, 1, 0.44); g.rotateZ(-s * 0.3); g.translate(s * 1, 1.14, 0); g.rotateX(a); k.add(g, 'chrome'); } k.add(new THREE.CylinderGeometry(0.34, 0.42, 0.3, 6), 'paint', [s * 1.02, 0, 0], [0, 0, -s * PI / 2]); });
    return k.done();
  }

  // ---- motocross
  const HEAD = [0, 1.62, -2.02];
  function motoBody() {
    const k = new Kit();
    // quadro: viga dupla, berço por baixo do motor e subquadro
    both(s => { tube(k, [[s * 0.2, 1.5, -1.9], [s * 0.56, 1.1, -1], [s * 0.6, 0.3, 0.5], [s * 0.5, -0.9, 1.05]], 0.15, 'steel'); tube(k, [[s * 0.14, 1.2, -1.95], [s * 0.34, -0.5, -1.35], [s * 0.4, -1.72, -0.7], [s * 0.42, -1.78, 0.6], [s * 0.46, -0.9, 1.1]], 0.1, 'steel'); k.bar([s * 0.46, 0.5, 0.7], [s * 0.4, 1.42, 3.3], 0.08, 'steel', 8); });
    // motor: cárter, tampas redondas, cilindro com aletas e cabeçote
    k.add(new THREE.CapsuleGeometry(0.66, 1, 6, 18), 'steel', [0, -1.02, 0.05], [PI / 2 - 0.1, 0, 0], [0.82, 1, 0.92]); both(s => { k.add(new THREE.CylinderGeometry(0.56, 0.6, 0.2, 24), 'rim', [s * 0.62, -1.05, -0.1], [0, 0, PI / 2]); k.add(new THREE.CylinderGeometry(0.34, 0.36, 0.2, 20), 'steel', [s * 0.64, -1.1, 0.72], [0, 0, PI / 2]); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; k.add(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6), 'chrome', [s * 0.73, -1.05 + Math.cos(a) * 0.48, -0.1 + Math.sin(a) * 0.48], [0, 0, PI / 2]); } });
    for (let i = 0; i < 7; i++) k.box(0.94, 0.06, 0.98, 'rim', [0, -0.5 + i * 0.13, -0.42 - i * 0.02], [-0.16, 0, 0]); k.box(0.74, 0.9, 0.76, 'steel', [0, -0.1, -0.48], [-0.16, 0, 0]); k.box(0.86, 0.34, 0.92, 'black', [0, 0.52, -0.56], [-0.16, 0, 0]);
    // escapamento: curva na frente, desce pelo lado direito e termina na ponteira
    tube(k, [[0.1, 0.3, -0.95], [0.36, 0, -1.5], [0.62, -0.5, -1.2], [0.7, -0.42, -0.2], [0.68, 0.05, 1], [0.66, 0.5, 1.9]], 0.15, 'rim', 40, 10); k.add(new THREE.CapsuleGeometry(0.3, 1.5, 5, 16), 'chrome', [0.72, 0.92, 2.95], [PI / 2 - 0.3, 0, 0], [0.9, 1, 1.15]); k.add(new THREE.CylinderGeometry(0.2, 0.3, 0.3, 14), 'black', [0.72, 1.24, 3.98], [PI / 2 - 0.3, 0, 0]);
    // radiadores e carenagens laterais
    both(s => { k.box(0.2, 1.1, 0.5, 'black', [s * 0.56, 0.5, -1.5], [-0.3, 0, 0]); });
    const shell = (pts, x, f, w = 0.05) => both(s => k.add(slab(poly(pts), w, 0.04), f, [s * x, 0, 0], [0, s * 0.1, 0]));
    shell([[-2.25, 1.62], [-2.5, 1.1], [-1.9, 0.1], [-1.2, -0.25], [-0.72, 0.5], [0.1, 1.02], [0.2, 1.42], [-1.1, 1.72]], 0.84, 'paint'); shell([[-1.7, 0.62], [-1.28, 0.12], [-0.92, 0.66], [-0.3, 1.08], [-1.1, 1.24]], 0.9, 'white', 0.04);
    shell([[0.55, 1.1], [0.7, 0.35], [1.5, -0.05], [3.1, 0.75], [3.5, 1.35], [2, 1.3]], 0.56, 'white'); shell([[1.3, 0.95], [1.5, 0.42], [2.6, 0.78], [2.9, 1.1]], 0.61, 'paint', 0.04);
    // tanque, banco comprido e para-lama traseiro
    k.add(slab(poly([[-1.75, 1.2], [-1.6, 1.72], [-1.1, 1.86], [-0.5, 1.72], [-0.4, 1]]), 0.5, 0.2), 'black'); k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14), 'steel', [0, 1.92, -1.15]); k.add(slab(poly([[-0.95, 1.5], [-0.8, 1.84], [0.2, 1.62], [1.6, 1.62], [3.2, 1.86], [3.3, 1.58], [1.6, 1.26], [0, 1.26]]), 0.42, 0.13), 'matte');
    k.add(slab(poly([[2.4, 1.3], [3, 1.6], [4.1, 1.92], [5.05, 2.22], [5.1, 2.12], [4.2, 1.74], [3.2, 1.3]]), 0.44, 0.06, (y, z) => 1 - Math.max(0, z - 3.6) * 0.16), 'paint'); k.box(0.34, 0.12, 0.1, 'red', [0, 2.06, 5]);
    // mola traseira, pedaleiras, pedal e protetor do cárter
    k.bar([0, 0.5, 0.9], [0, -0.9, 1.4], 0.2, 'spring', 12); for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(0.24, 0.055, 6, 14), 'spring', [0, 0.4 - i * 0.22, 0.94 + i * 0.08], [PI / 2 - 0.34, 0, 0]); both(s => k.box(0.56, 0.1, 0.3, 'steel', [s * 0.86, -1.42, 0.62])); k.box(0.7, 0.1, 1.5, 'black', [0, -1.86, -0.2]); k.bar([0.66, -1.2, 0.2], [0.72, -1.3, -0.5], 0.05, 'chrome', 6);
    legs(k, [0, 1.72, 1.15], [0.86, 0.86, -0.62], [0.86, -0.98, 0.5]); return k.done();
  }
  function motoFork() { // tudo relativo à mesa de direção
    const k = new Kit(), at = (x, y, z) => [x, y - HEAD[1], z - HEAD[2]], tilt = Math.atan2(1.48, 3.22);
    both(s => { k.bar(at(s * 0.5, 2, -1.86), at(s * 0.5, -0.2, -2.9), 0.17, 'rim', 14); }); for (const [y, z] of [[1.9, -1.9], [1.1, -2.28]]) k.box(1.34, 0.2, 0.5, 'black', at(0, y, z), [tilt, 0, 0]); k.bar(at(0, 1.95, -1.9), at(0, 1.05, -2.3), 0.16, 'steel', 12);
    tube(k, [at(-1.68, 2.66, -1.28), at(-1, 2.62, -1.5), at(-0.42, 2.2, -1.78), at(0.42, 2.2, -1.78), at(1, 2.62, -1.5), at(1.68, 2.66, -1.28)], 0.075, 'chrome', 40); k.bar(at(-0.78, 2.56, -1.58), at(0.78, 2.56, -1.58), 0.06, 'chrome', 8); k.add(new THREE.CapsuleGeometry(0.16, 0.56, 4, 12), 'paint', at(0, 2.56, -1.6), [0, 0, PI / 2]);
    both(s => { k.bar(at(s * 1.24, 2.64, -1.42), at(s * 1.78, 2.67, -1.25), 0.12, 'rubber', 10); glove(k, at(s * 1.5, 2.68, -1.35), s); k.bar(at(s * 1.2, 2.6, -1.56), at(s * 1.74, 2.56, -1.72), 0.035, 'steel', 6); k.add(slab(poly([[-0.5, -0.2], [-0.56, 0.1], [-0.3, 0.3], [-0.2, -0.2]]), 0.34, 0.05), 'white', at(s * 1.46, 2.66, -1.42)); });
    k.add(slab(poly([[-2.58, 2.5], [-2.94, 1.5], [-2.86, 1.42], [-2.46, 2.5]]), 0.52, 0.08, (y, z) => 0.72 + 0.28 * clamp(y - 1.4, 0, 1)), 'white', [0, -HEAD[1], -HEAD[2]]); k.box(0.56, 0.2, 0.08, 'lamp', at(0, 1.72, -2.94), [0.34, 0, 0]);
    k.add(slab(poly([[-5.7, 0.28], [-4.9, 0.6], [-3.6, 0.74], [-2.5, 0.66], [-2.1, 0.42], [-2.5, 0.5], [-3.6, 0.58], [-4.9, 0.44]]), 0.46, 0.06, (y, z) => 1 - Math.max(0, -z - 4) * 0.22), 'paint', [0, -HEAD[1], -HEAD[2]]); return k.done();
  }
  function motoSlider() { // bengalas de baixo, presas no eixo da roda
    const k = new Kit(); both(s => { k.bar([s * 0.5, -0.06, 0], [s * 0.5, 1.9, 0.9], 0.13, 'chrome', 12); k.add(new THREE.CapsuleGeometry(0.17, 0.36, 4, 10), 'steel', [s * 0.5, 0.06, -0.02], [0.44, 0, 0]); k.add(slab(poly([[-0.2, 0.2], [-0.34, 0.26], [0.34, 1.72], [0.5, 1.66]]), 0.05, 0.03), 'white', [s * 0.64, 0, 0]); }); k.bar([-0.68, 0, 0], [0.68, 0, 0], 0.1, 'steel', 10); k.box(0.16, 0.44, 0.4, 'paint', [0.36, 0.34, 0.5]); return k.done();
  }
  function swing() { // balança: do pivô (origem) até o eixo de trás, 2.5 para trás e um pouco para baixo
    const k = new Kit(), e = [0, -0.7, 2.45]; both(s => { const g = slab(poly([[-0.1, 0.16], [1.4, -0.1], [2.7, -0.56], [2.7, -0.84], [1.2, -0.6], [-0.1, -0.2]]), 0.07, 0.05); k.add(g, 'steel', [s * 0.5, 0, 0]); }); k.bar([-0.56, 0, 0], [0.56, 0, 0], 0.16, 'rim', 12); k.bar([-0.64, e[1], e[2]], [0.64, e[1], e[2]], 0.1, 'chrome', 10);
    k.add(new THREE.TorusGeometry(0.72, 0.07, 6, 32), 'paint', [-0.38, e[1], e[2]], [0, PI / 2, 0]); k.bar([-0.38, 0.16, -0.2], [-0.38, e[1] + 0.72, e[2]], 0.045, 'matte', 6); k.bar([-0.38, -0.2, -0.2], [-0.38, e[1] - 0.72, e[2]], 0.045, 'matte', 6); k.box(0.12, 0.3, 0.6, 'black', [-0.38, -0.66, 1.66], [0.2, 0, 0]); return k.done();
  }

  // ---- quadriciclo
  const QX = 2.42, QZ = 3.3, QY = -1.5;
  function quadBody() {
    const k = new Kit(), R = 2.14, arch = (a0, a1, w, t) => { const s = new THREE.Shape(); s.absarc(0, 0, R + t, a0, a1, false); s.absarc(0, 0, R, a1, a0, true); return slab(s, w, 0.07, (y, z) => 1 - Math.max(0, Math.abs(z) - 1.3) * 0.16, 2); };
    // chassi de tubo, motor e protetor
    both(s => { tube(k, [[s * 0.7, -0.9, -3.9], [s * 0.74, -1.5, -2.6], [s * 0.8, -1.6, 0], [s * 0.74, -1.5, 2.6], [s * 0.6, -0.7, 3.8]], 0.12, 'frame'); tube(k, [[s * 0.6, 0.2, -3.6], [s * 0.66, 0.4, -1], [s * 0.64, 0.3, 1.4], [s * 0.56, 0.1, 3.6]], 0.1, 'frame'); }); k.box(1.3, 1.5, 2.5, 'steel', [0, -0.8, -0.1]); k.add(new THREE.CylinderGeometry(0.56, 0.6, 1.7, 22), 'rim', [0, -0.95, 0.5], [0, 0, PI / 2]); k.box(1.5, 0.1, 6.2, 'black', [0, -1.72, 0]);
    // para-lamas sobre as rodas, com aba preta
    for (const z of [-QZ, QZ]) both(s => { k.add(arch(0.42, PI - 0.3, 0.86, 0.2), 'paint', [s * 2.14, QY + 0.28, z]); k.add(arch(0.5, PI - 0.38, 0.1, 0.26), 'black', [s * 2.98, QY + 0.26, z]); });
    // frente: capô inclinado, grade e faróis puxados
    k.add(loft([[-5.24, 0.9, 0.3, 0], [-5.1, 1.24, 0.5, 0.04], [-4.6, 1.4, 0.66, 0.16], [-3.8, 1.42, 0.72, 0.4], [-2.8, 1.2, 0.62, 0.7], [-2, 0.84, 0.44, 0.98], [-1.5, 0.62, 0.3, 1.1]], 3.2), 'paint'); k.add(loft([[-0.16, 0.5, 0.2, 0], [0, 0.66, 0.28, 0], [0.3, 0.66, 0.28, 0]], 4), 'matte', [0, -0.02, -5.18]); for (let i = 0; i < 5; i++) k.box(0.08, 0.5, 0.08, 'black', [-0.4 + i * 0.2, -0.02, -5.34], [-0.2, 0, 0]);
    both(s => { k.add(new THREE.SphereGeometry(0.34, 18, 12), 'black', [s * 0.96, 0.3, -4.98], [0, s * -0.2, s * 0.16], [1.28, 0.78, 0.7]); k.add(new THREE.SphereGeometry(0.3, 18, 12), 'lamp', [s * 0.97, 0.3, -5.06], [0, s * -0.2, s * 0.16], [1.22, 0.66, 0.66]); });
    // para-choque de tubo e guincho
    tube(k, [[-1.2, -0.9, -4.2], [-1.3, -0.7, -5.3], [-1.1, 0.5, -5.5], [0, 0.66, -5.56], [1.1, 0.5, -5.5], [1.3, -0.7, -5.3], [1.2, -0.9, -4.2]], 0.11, 'black', 48); k.bar([-1.28, -0.55, -5.4], [1.28, -0.55, -5.4], 0.1, 'black', 10); k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 14), 'steel', [0, -0.9, -4.9], [0, 0, PI / 2]); k.box(0.16, 0.22, 0.16, 'red', [0, -0.9, -5.24]);
    // corpo do meio, tanque e banco
    k.add(slab(poly([[-2, 1.44], [-1.5, 1.5], [-0.6, 1.24], [0, 0.96], [0, 0.1], [-1.8, 0.1]]), 0.66, 0.24), 'paint'); k.add(slab(poly([[-0.9, 1.04], [-0.5, 1.4], [0.6, 1.24], [2, 1.3], [2.9, 1.5], [3, 1], [0, 0.72]]), 0.66, 0.2), 'matte'); k.add(slab(poly([[1.5, 0.3], [1.7, 0.96], [3, 1.08], [4.7, 0.8], [5, 0.3], [4.8, 0], [2.6, 0.1]]), 1.3, 0.18), 'paint'); both(s => { k.box(0.5, 0.3, 0.1, 'red', [s * 1.06, 0.46, 5.02]); k.box(0.62, 0.42, 0.06, 'black', [s * 1.06, 0.46, 4.98]); });
    // estribos, com borda
    both(s => { k.box(1.14, 0.12, 2.6, 'black', [s * 1.72, -1.32, 0]); for (let i = 0; i < 6; i++) k.box(1, 0.06, 0.1, 'steel', [s * 1.72, -1.23, -1.05 + i * 0.42]); k.add(slab(poly([[-1.3, -1.3], [-1.66, -0.5], [-1.5, -0.4], [-1.1, -1.2]]), 0.5, 0.05), 'black', [s * 1.72, 0, 0]); });
    // bagageiros
    const rack = (z0, z1, w, y) => { for (const x of [-1, -0.5, 0, 0.5, 1]) k.bar([x * w, y, z0], [x * w, y, z1], 0.065, 'black', 7); for (const z of [z0, (z0 + z1) / 2, z1]) k.bar([-w, y, z], [w, y, z], 0.085, 'black', 8); both(s => { for (const z of [z0 + 0.2, z1 - 0.2]) k.bar([s * w * 0.7, y, z], [s * w * 0.6, y - 0.6, z], 0.07, 'black', 7); tube(k, [[s * w, y, z0], [s * w * 1.06, y + 0.24, lerp(z0, z1, 0.3)], [s * w * 1.06, y + 0.24, lerp(z0, z1, 0.7)], [s * w, y, z1]], 0.07, 'black', 20); }); }; rack(-4.7, -2.4, 1.75, 1.62); rack(2.9, 5, 1.8, 1.44);
    k.add(new THREE.CapsuleGeometry(0.26, 1, 4, 14), 'chrome', [1, -0.3, 4.1], [PI / 2, 0, 0]); k.add(new THREE.CylinderGeometry(0.15, 0.2, 0.2, 12), 'black', [1, -0.3, 4.96], [PI / 2, 0, 0]);
    legs(k, [0, 1.66, 1.1], [1.06, 1.3, -0.9], [1.6, -0.86, -0.32]); return k.done();
  }
  const QHEAD = [0, 1.3, -1.5];
  function quadBars() { const k = new Kit(), at = (x, y, z) => [x, y - QHEAD[1], z - QHEAD[2]]; k.bar(at(0, 0.8, -1.8), at(0, 2.2, -1.36), 0.14, 'black', 10); k.add(slab(poly([[-0.5, -0.1], [-0.6, 0.3], [-0.1, 0.52], [0.3, 0.3], [0.3, -0.1]]), 0.44, 0.12), 'black', at(0, 2.2, -1.4)); k.add(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 18), 'glass', at(0, 2.68, -1.36), [0.5, 0, 0]); tube(k, [at(-1.66, 2.6, -0.84), at(-0.9, 2.56, -1.14), at(-0.3, 2.3, -1.4), at(0.3, 2.3, -1.4), at(0.9, 2.56, -1.14), at(1.66, 2.6, -0.84)], 0.08, 'black', 36); both(s => { k.bar(at(s * 1.2, 2.58, -1.02), at(s * 1.74, 2.61, -0.8), 0.12, 'rubber', 10); glove(k, at(s * 1.48, 2.62, -0.92), s); k.bar(at(s * 1.16, 2.56, -1.2), at(s * 1.68, 2.52, -1.16), 0.035, 'steel', 6); }); return k.done(); }
  function quadArm() { const k = new Kit(); for (const z of [-0.62, 0.62]) { k.bar([0, 0.14, z], [1.5, 0, 0], 0.09, 'frame', 8); k.bar([0, -0.3, z], [1.5, -0.26, 0], 0.09, 'frame', 8); } k.bar([-0.2, -0.06, 0], [1.9, -0.06, 0], 0.12, 'steel', 10); k.add(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 16), 'steel', [1.56, -0.06, 0], [0, 0, PI / 2]); return k.done(); } // desenhado para a direita; do outro lado gira meia volta
  function coil() { const k = new Kit(); k.add(new THREE.CylinderGeometry(0.1, 0.1, 1, 10), 'chrome', [0, 0.5, 0]); k.add(new THREE.CylinderGeometry(0.17, 0.17, 0.36, 12), 'black', [0, 0.82, 0]); for (let i = 0; i < 7; i++) k.add(new THREE.TorusGeometry(0.22, 0.055, 6, 14), 'spring', [0, 0.12 + i * 0.11, 0], [PI / 2, 0, 0]); return k.done(); } // um de comprimento, de baixo para cima

  // ---- kart
  const WHEEL = [0, 0.5, -1.12], KX = 2.6, KZ = 2.9;
  function kartBody() {
    const k = new Kit();
    both(s => { tube(k, [[s * 1, -1.28, -3.9], [s * 1.2, -1.36, -2.6], [s * 1.06, -1.38, 0], [s * 1.3, -1.34, 2.4], [s * 1.2, -1.2, 3.9]], 0.14, 'chrome', 30, 10); k.bar([s * 1.1, -1.3, -2.9], [s * 2, -1, -2.9], 0.14, 'chrome', 10); tube(k, [[s * 1.1, -1.36, -1.7], [s * 2.1, -1.3, -1.5], [s * 2.2, -1.3, 1.3], [s * 1.2, -1.36, 1.6]], 0.1, 'chrome'); }); for (const z of [-3.8, -1.9, 0.2, 2, 3.8]) k.bar([-1.2, -1.34, z], [1.2, -1.34, z], 0.12, 'chrome', 10); k.box(2.1, 0.07, 4, 'black', [0, -1.46, -1.7]); k.bar([-2.2, -0.95, KZ], [2.2, -0.95, KZ], 0.15, 'steel', 14); k.add(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 26), 'steel', [-0.96, -0.95, KZ], [0, 0, PI / 2]); k.add(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 24), 'paint', [1, -0.95, KZ], [0, 0, PI / 2]);
    // bico baixo e largo, com abas, e o painel do número que sobe até o volante
    k.add(loft([[-5.24, 1.5, 0.12, -1.2], [-5.14, 1.9, 0.24, -1.17], [-4.8, 2.26, 0.36, -1.1], [-4.2, 2.42, 0.42, -1.04], [-3.7, 2.4, 0.38, -1.02], [-3.5, 2.3, 0.28, -1.02]]), 'paint'); k.add(loft([[-5.3, 1.7, 0.05, -1.44], [-4.6, 2.3, 0.07, -1.44], [-3.6, 2.36, 0.07, -1.44]]), 'black');
    k.add(loft([[-4.5, 0.5, 0.08, -0.8], [-4.3, 0.66, 0.16, -0.66], [-3.6, 0.82, 0.2, -0.26], [-2.8, 0.86, 0.2, 0.22], [-2.1, 0.78, 0.17, 0.66], [-1.7, 0.6, 0.08, 0.9]], 3.4), 'paint'); k.add(new THREE.CylinderGeometry(0.52, 0.52, 0.05, 32), 'white', [0, 0.36, -2.94], [-0.56, 0, 0]);
    { const e = new THREE.Euler(-0.56, 0, 0), n = (x, y, a, b, turn = 0) => { const q = new Q4().setFromEuler(e).multiply(new Q4().setFromAxisAngle(UP, turn)), p = V(-x, 0.05, y).applyEuler(e), o = new THREE.Euler().setFromQuaternion(q); k.box(a, 0.04, b, 'black', [p.x, 0.36 + p.y, -2.94 + p.z], [o.x, o.y, o.z]); }; n(0, 0.27, 0.46, 0.12); n(0.05, -0.04, 0.13, 0.62, -0.41); } // número 7
    // laterais altas
    both(s => { k.add(loft([[-2.06, 0.2, 0.16, -1.1], [-1.9, 0.34, 0.32, -1.04], [-1.4, 0.44, 0.46, -0.98], [0, 0.48, 0.54, -0.92], [1.2, 0.46, 0.5, -0.94], [1.66, 0.36, 0.36, -1.02], [1.8, 0.2, 0.18, -1.08]]), 'paint', [s * 2.42, 0, 0]); k.add(loft([[-1.2, 0.03, 0.1, -0.96], [0, 0.05, 0.2, -0.92], [1.1, 0.03, 0.1, -0.94]], 2.4), 'white', [s * 2.9, 0, 0]); });
    // banco concha, radiador de um lado e motor do outro
    k.add(loft([[-0.2, 0.6, 0.1, -1.2], [0.1, 0.78, 0.16, -1.14], [1.4, 0.8, 0.16, -1.1], [1.9, 0.7, 0.12, -1.06]]), 'matte'); k.add(loft([[0, 0.72, 0.12, 0], [0.3, 0.82, 0.17, 0], [1.5, 0.84, 0.16, 0], [2.3, 0.72, 0.13, 0], [2.62, 0.5, 0.07, 0]], 2.6), 'matte', [0, -1.16, 1.5], [-PI / 2 + 0.3, 0, 0]); both(s => k.add(slab(poly([[0.3, -1.2], [0.6, -0.3], [1.4, -0.1], [1.94, 0.9], [2.3, 0.9], [1.9, -1.1]]), 0.08, 0.05), 'black', [s * 0.82, 0, 0]));
    k.box(0.16, 1.3, 1, 'steel', [-1.5, -0.44, 1.5], [0, 0, 0.14]); for (let i = 0; i < 9; i++) k.box(0.2, 0.03, 0.94, 'black', [-1.5, -0.96 + i * 0.13, 1.5], [0, 0, 0.14]); k.box(0.8, 0.9, 1.1, 'rim', [1.66, -0.76, 1.9]); for (let i = 0; i < 6; i++) k.box(0.74, 0.05, 0.78, 'steel', [1.66, -0.24 + i * 0.12, 1.86]); k.add(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 12), 'paint', [1.66, 0.6, 1.86]); tube(k, [[1.7, -0.3, 2.3], [1.6, -0.1, 3], [1.1, -0.4, 3.7]], 0.15, 'chrome'); k.add(new THREE.CapsuleGeometry(0.28, 0.9, 5, 14), 'chrome', [0.5, -0.46, 3.8], [0, 0, PI / 2]); k.add(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 10), 'black', [-0.2, -0.46, 3.84], [0, 0, PI / 2]);
    // para-choque de trás e luzes
    k.add(loft([[-2.56, 0.14, 0.16, 0], [-2.36, 0.24, 0.3, 0], [-1.6, 0.28, 0.38, 0], [1.6, 0.28, 0.38, 0], [2.36, 0.24, 0.3, 0], [2.56, 0.14, 0.16, 0]]), 'black', [0, -1.06, 4.36], [0, PI / 2, 0]); both(s => { k.box(0.5, 0.18, 0.08, 'red', [s * 1.8, -0.98, 4.64]); k.bar([s * 0.7, -1.2, 3.7], [s * 0.7, -1, 4.2], 0.08, 'chrome', 8); k.add(new THREE.CapsuleGeometry(0.11, 0.42, 4, 12), 'lamp', [s * 1.56, -1.02, -4.98], [0, s * 0.3, PI / 2]); k.bar([s * 0.34, 0.5, -1.6], [s * 0.3, -1.3, -2.5], 0.06, 'steel', 8); });
    legs(k, [0, -0.5, 0.86], [0.78, 0.3, -1.3], [0.62, -0.84, -3]); return k.done();
  }
  function kartWheel() { const k = new Kit(); k.add(new THREE.TorusGeometry(0.66, 0.1, 10, 34), 'black', [0, 0, 0], [PI / 2, 0, 0]); k.add(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 14), 'steel'); for (const a of [PI / 2, PI * 1.17, PI * 1.83]) k.bar([0, 0, 0], [Math.cos(a) * 0.62, 0, -Math.sin(a) * 0.62], 0.07, 'steel', 7); both(s => { k.add(new THREE.SphereGeometry(0.24, 12, 8), 'black', [s * 0.66, 0.02, 0.06], [0, 0, 0], [0.9, 1, 1.25]); }); return k.done(); } // deitado no plano xz, gira no próprio eixo
  function kartHub() { const k = new Kit(); k.bar([0, 0, 0], [0.9, 0, 0], 0.12, 'steel', 10); k.box(0.2, 0.6, 0.3, 'steel', [0.2, 0, 0]); k.add(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 22), 'steel', [0.5, 0, 0], [0, 0, PI / 2]); return k.done(); }

  // ---- montagem: cada peça diz de onde pende. S traz, a cada quadro, as matrizes body, torso, steer, hub[i] e spin[i]
  const at = { body: S => S.body, torso: S => S.torso, steer: S => S.steer, hub: (i, x = 0) => (S, m) => m.copy(S.hub[i]).multiply(x ? new M4().makeTranslation(x, 0, 0) : I4), spin: i => S => S.spin[i] }, I4 = new M4(), va = V(), vb = V(), vq = new Q4();
  const joint = ([space, p], S, out) => out.set(...p).applyMatrix4(typeof space === 'number' ? S.hub[space] : S[space]);
  const stretch = (from, to) => (S, m) => { joint(from, S, va); joint(to, S, vb).sub(va); const l = vb.length() || 1e-3; return m.compose(va, vq.setFromUnitVectors(UP, vb.divideScalar(l)), V(1, l, 1)); }; // estica entre dois pontos
  const aim = (pivot, i, end, turn = 0) => { const rest = V(...end).normalize(), spin = new Q4().setFromAxisAngle(UP, turn), P0 = V(...pivot); return (S, m) => { va.copy(P0).applyMatrix4(S.body); vb.setFromMatrixPosition(S.hub[i]).sub(va); if (end[0]) { vb.z = 0; } else vb.x = 0; return m.compose(va, vq.setFromUnitVectors(rest, vb.normalize()).multiply(spin), ONE); }; }; // gira no pivô acompanhando a roda
  // torso: de onde o corpo dobra; fit: escala e altura do desenho da pintura; lean: quanto deita na curva (moto inteira ou só o corpo)
  const KIND = {
    moto: { wheels: [[0, -3.5], [0, 3.5]], hubs: [[0, 1], [2, 3]], head: HEAD, axis: V(0, 1, 0.46).normalize(), turn: 1, hip: [0, 1.72, 1.1], lean: 0.85, hang: -0.25, rise: 0.55, fit: [1.55, 0.4], pipe: [[0.72, 1.3, 4.1]], lamp: [0.22, 1.72, -3], prints: [[0, -3.5, 0.42], [0, 3.5, 0.5]], far: 0.86,
      parts: () => [[motoBody(), [at.body]], [motoFork(), [at.steer]], [motoSlider(), [at.hub(0)]], [swing(), [aim([0, -0.9, 1.05], 1, [0, -0.7, 2.45])]], [torso([0, 1.72, 1.1], [0, 3.72, -0.06], [0, 4.72, -0.56], [1.72, 3.1, -0.34], true), [at.torso]], [forearm(), [-1, 1].map(s => stretch(['torso', [s * 1.72, 3.1, -0.34]], ['steer', [s * 1.5, 2.72 - HEAD[1], -1.26 - HEAD[2]]]))]] },
    quad: { wheels: [[-QX, -QZ], [QX, -QZ], [-QX, QZ], [QX, QZ]], hubs: [[0], [1], [2], [3]], head: QHEAD, axis: V(0, 1, 0.3).normalize(), turn: 1, hip: [0, 1.66, 1.1], lean: -0.12, hang: 0.5, rise: 0.4, fit: [1.5, 0.7], pipe: [[1, -0.3, 5.1]], lamp: [1.06, 0.32, -5.1], far: 0.9,
      parts: () => [[quadBody(), [at.body]], [quadBars(), [at.steer]], [quadArm(), [0, 1, 2, 3].map(i => aim([i % 2 ? 0.66 : -0.66, -1.2, i < 2 ? -QZ : QZ], i, [i % 2 ? 1 : -1, -0.17, 0], i % 2 ? 0 : PI))], [coil(), [0, 1, 2, 3].map(i => stretch([i, [i % 2 ? -0.95 : 0.95, 0.1, i < 2 ? 0.34 : -0.34]], ['body', [i % 2 ? 0.8 : -0.8, 0.3, i < 2 ? -2.9 : 2.9]]))], [torso([0, 1.66, 1.1], [0, 3.72, 0.5], [0, 4.76, 0.1], [1.62, 3, 0.2], true), [at.torso]], [forearm(), [-1, 1].map(s => stretch(['torso', [s * 1.62, 3, 0.2]], ['steer', [s * 1.48, 2.68 - QHEAD[1], -0.84 - QHEAD[2]]]))]] },
    kart: { wheels: [[-KX, -KZ], [KX, -KZ], [-KX, KZ], [KX, KZ]], hubs: [[0], [1], [2], [3]], head: WHEEL, axis: V(0, 1, 0.9).normalize(), flat: true, turn: 2.6, hip: [0, -0.5, 0.9], lean: -0.06, hang: 0.22, rise: 0, fit: [1.7, 2.9], pipe: [[-0.4, -0.46, 4]], lamp: [1.56, -0.92, -5.1], far: 0.8,
      parts: () => [[kartBody(), [at.body]], [kartWheel(), [at.steer]], [kartHub(), [aim([-1.5, -1, -KZ], 0, [-1, 0, 0], PI), aim([1.5, -1, -KZ], 1, [1, 0, 0])]], [torso([0, -0.5, 0.9], [0, 1.66, 1.36], [0, 2.66, 1.2], [1.36, 0.7, 0.34], false), [at.torso]], [forearm(), [-1, 1].map(s => stretch(['torso', [s * 1.36, 0.7, 0.34]], ['steer', [s * 0.66, 0.06, 0.16]]))]] },
  };
  const KITS = {}, kitOf = kind => KITS[kind] ||= KIND[kind].parts().map(([geo, on]) => ({ geo, on })), TYRES = {}, tyre = (kind, tread, rim) => TYRES[kind + tread + (kind === 'quad' ? rim : '')] ||= kind === 'quad' ? Truck.wheel(tread, rim) : wheel(kind, tread);

  // Um veículo na cena. skin: material da lataria; rubber: dos pneus; coat: { color, alt, art } para os robôs, que levam a cor na própria peça
  function make(kind, skin, rubber, coat = null, tread = 'lama', rim = 0) {
    const K = KIND[kind], rig = Physics.RIGS[kind], g = new THREE.Group(), list = [], S = { body: new M4(), torso: new M4(), steer: new M4(), hub: K.wheels.map(() => new M4()), spin: K.wheels.map(() => new M4()) }, size = rig.R / 3.2, wide = rig.HALF / (kind === 'quad' ? 1.6 : kind === 'moto' ? 0.84 : 2.1), big = V(wide, size, size);
    const lot = (geo, mat, on) => { const m = new THREE.InstancedMesh(geo, mat, on.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); list.push({ m, on }); return m; }, dye = (geo, n) => { const q = new THREE.BufferGeometry(), c = new THREE.Color(coat.color).toArray(), a = [...new THREE.Color(coat.alt).toArray(), coat.art]; for (const k in geo.attributes) q.setAttribute(k, geo.attributes[k]); q.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(Array(n).fill(c).flat()), 3)); q.setAttribute('art', new THREE.InstancedBufferAttribute(new Float32Array(Array(n).fill(a).flat()), 4)); return q; };
    for (const { geo, on } of kitOf(kind)) lot(coat ? dye(geo, on.length) : geo, skin, on); const rolls = lot(tyre(kind, tread, rim), rubber, K.wheels.map((w, i) => at.spin(i)));
    const o = { kind, K, rig, g, S, lean: { x: 0, z: 0, vx: 0, vz: 0 }, up: 0, bar: 0, roll: 0, y: K.wheels.map(() => rig.HUBS[0].y - rig.REST), rolls, wear: (t, r) => { rolls.geometry = tyre(kind, t, r); } }, tmp = new M4(), q = new Q4(), e = new THREE.Euler(), p = V(), tilt = new M4();
    // b: corpo na física; p0 e q0: onde estava no passo anterior; acc: aceleração vista de dentro
    o.pose = (b, p0, q0, acc, alpha, dt) => {
      g.position.lerpVectors(p0, b.p, alpha); g.quaternion.slerpQuaternions(q0, b.q, alpha); o.roll = (o.roll - (b.speed || 0) / rig.R * dt) % (PI * 2); const a = b.angle || 0, L = o.lean, ground = -rig.stand, air = !b.grounded;
      // moto: na ladeira fica de pé, na curva deita para dentro, e quem pilota fica um pouco mais em pé; os outros: o chassi cede para fora e o corpo vai para dentro
      const side = Math.atan(acc.x / 90), tz = K.lean > 0.5 ? clamp(-side * K.lean - Math.asin(clamp(p.set(1, 0, 0).applyQuaternion(g.quaternion).y, -1, 1)) * (air ? 0 : 0.7), -0.72, 0.72) : clamp(-side * K.lean * 1.6, -0.1, 0.1), tx = clamp(-acc.z * 0.0011, -0.1, 0.1); for (let n = 0; n < 2; n++) { const h = dt / 2; L.vz += ((tz - L.z) * 90 - L.vz * 13) * h; L.z += L.vz * h; L.vx += ((tx - L.x) * 95 - L.vx * 9) * h; L.x += L.vx * h; } L.z = clamp(L.z, -0.8, 0.8); L.x = clamp(L.x, -0.13, 0.13);
      o.up = lerp(o.up, air ? 1 : clamp(Math.abs(acc.y || 0) / 260, 0, 0.5), Math.min(dt * 7, 1)); o.bar = lerp(o.bar, a, Math.min(dt * 14, 1));
      const whole = K.lean > 0.5 ? L.z : 0; tilt.makeTranslation(0, ground, 0).multiply(tmp.makeRotationZ(whole)).multiply(tmp.makeTranslation(0, -ground, 0)); // em volta de onde o pneu toca o chão
      S.body.makeRotationFromEuler(e.set(L.x, 0, K.lean > 0.5 ? 0 : L.z)).premultiply(tilt);
      S.torso.makeTranslation(...K.hip).multiply(tmp.makeRotationFromEuler(e.set(-L.x * 1.5 - o.up * 0.16, 0, clamp(-side * K.hang, -0.3, 0.3)))).multiply(tmp.makeTranslation(-K.hip[0], -K.hip[1] + o.up * K.rise, -K.hip[2])).premultiply(S.body);
      S.steer.makeTranslation(...K.head); if (K.flat) S.steer.multiply(tmp.makeRotationX(0.73)).multiply(tmp.makeRotationY(-o.bar * K.turn)); else S.steer.multiply(tmp.makeRotationFromQuaternion(q.setFromAxisAngle(K.axis, -o.bar * K.turn))); S.steer.premultiply(S.body);
      K.wheels.forEach(([x, z], i) => { let y = 0; for (const h of K.hubs[i]) y += rig.HUBS[h].y - b.lengths[h]; y /= K.hubs[i].length; o.y[i] = y > o.y[i] ? y : lerp(o.y[i], y, Math.min(dt * 25, 1)); const turn = z < 0 ? -o.bar : 0; S.hub[i].makeRotationY(turn).setPosition(x, o.y[i], z).premultiply(tilt); S.spin[i].compose(p.set(x, o.y[i], z), q.setFromEuler(e.set(o.roll, turn, 0, 'YXZ')), big).premultiply(tilt); e.order = 'XYZ'; });
      for (const { m, on } of list) { on.forEach((f, i) => m.setMatrixAt(i, f(S, tmp))); m.instanceMatrix.needsUpdate = true; }
    };
    o.still = () => { Object.assign(o.lean, { x: 0, z: 0, vx: 0, vz: 0 }); o.up = o.bar = 0; };
    o.cast = on => { for (const { m } of list) m.castShadow = on; }; // longe, a sombra não aparece: nem desenha
    return o;
  }
  // Parado, numa malha só: o fantasma
  function solid(kind) {
    const b = Physics.body(V(), 0, Physics.RIGS[kind]), o = make(kind, null, null), pos = [], nor = [], v = V(), m = new M4(), n3 = new THREE.Matrix3(); b.p.set(0, 0, 0); o.pose(b, b.p, b.q, V(), 1, 1);
    for (const part of o.g.children) for (let i = 0; i < part.count; i++) { part.getMatrixAt(i, m); n3.getNormalMatrix(m); const p = part.geometry.attributes.position, q = part.geometry.attributes.normal; for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(q, j).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return geo;
  }
  return { KIND, make, solid };
})();
