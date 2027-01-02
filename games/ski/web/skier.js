// O corpo de quem esquia, igual para o jogador e para os outros: um esqueleto de 16 ossos que se mexe pela física.
// A cada quadro: física -> alvo de quadril, peito, mãos e pés -> joelhos e cotovelos calculados -> ossos.
// Na queda o corpo fica solto (pontos ligados por ossos, com peso e atrito) e depois se levanta.
// Medidas em metros do modelo; +x é a esquerda do esquiador, +z a frente.
const makeBodies = async (L, scene, world, most) => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), clamp = THREE.MathUtils.clamp, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), SCALE = 1.15;
  const S = SkierModel, unpack = async (t, T) => { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)); return new T(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); };

  // ---------------------------------------------------------------- malhas e cores
  const geometry = async o => {
    const g = new THREE.BufferGeometry(), at = (n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm)); at('position', Float32Array.from(await unpack(o.pos, Int16Array), x => x / 32000), 3); at('normal', await unpack(o.nor, Int8Array), 3, true); at('skinIndex', await unpack(o.skin, Uint8Array), 4); at('skinWeight', await unpack(o.weight, Uint8Array), 4, true); at('part', await unpack(o.part, Uint8Array), 2, true); g.setIndex(new THREE.BufferAttribute(await unpack(o.idx, Uint16Array), 1));
    if (o.uv) at('uv', await unpack(o.uv, Uint16Array), 2, true); if (o.col) { const c = await unpack(o.col, Uint8Array), t = new THREE.Color(), f = new Float32Array(c.length); for (let i = 0; i < c.length; i += 3) { t.setRGB(c[i] / 255, c[i + 1] / 255, c[i + 2] / 255, THREE.SRGBColorSpace); f[i] = t.r; f[i + 1] = t.g; f[i + 2] = t.b; } at('color', f, 3); } return g;
  };
  const picture = async (src, srgb) => { const i = new Image(); i.src = src; await i.decode(); const t = new THREE.Texture(i); t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const [full, low, far] = await Promise.all([S.full, S.low, S.far].map(geometry)); let map = null, normalMap = null; try { [map, normalMap] = await Promise.all([picture(S.map, true), picture(S.normal)]); } catch { }
  const lin = x => Math.pow(x, 2.2), ref = S.ref.map(lin), ball = new THREE.Sphere(V(0, 0, 0), 2.2);
  // a roupa troca de cor sem perder as dobras: fica a claridade do desenho, muda a cor
  const cloth = (rich, look) => {
    const m = L.lit(rich && map ? new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.62, metalness: 0 }) : new THREE.MeshLambertMaterial({ vertexColors: !rich })), base = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = sh => { base(sh); sh.uniforms.uJacket = { value: look.jacket }; sh.uniforms.uPants = { value: look.pants }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 part; varying vec2 vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = part;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPart; uniform vec3 uJacket, uPants;').replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 c = diffuseColor.rgb; float y = dot(c, vec3(0.3, 0.55, 0.15)); ${rich ? 'float j = smoothstep(0.04, 0.16, c.b - c.r) * smoothstep(0.02, 0.3, vPart.x);' : 'float j = vPart.x;'}
          c = mix(c, uJacket * clamp(0.22 + 0.78 * y / ${ref[0].toFixed(4)}, 0.0, 1.9), j); c = mix(c, uPants * clamp(0.3 + 0.7 * y / ${Math.max(ref[1], 0.004).toFixed(4)}, 0.0, 2.2), vPart.y * (1.0 - j)); diffuseColor.rgb = c; }`); }; m.customProgramCacheKey = () => key + 'cloth' + !!rich; return m;
  };
  // esquis com cintura, ponta virada e fixação; bastão com punho e roseta
  const skiGeo = (() => { const g = new THREE.BoxGeometry(0.1, 0.02, 1.66, 4, 1, 26), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), a = Math.abs(z) / 0.83, tip = Math.max(a - 0.80, 0) / 0.2; p.setX(i, p.getX(i) * (0.68 + 0.42 * a * a) * (1 - 0.86 * Math.pow(tip, 2.6))); p.setY(i, p.getY(i) * (1 - 0.35 * a) + tip * tip * (z > 0 ? 0.115 : 0.05)); } g.computeVertexNormals(); const B = L.box, M = L.M; return L.merge([[g, '#ffffff', M(0, 0.011, 0.07)], [B(0.058, 0.014, 0.50), '#15171d', M(0, 0.025, 0)], [B(0.072, 0.05, 0.085), '#1d2028', M(0, 0.05, 0.185)], [B(0.076, 0.07, 0.085), '#1d2028', M(0, 0.055, -0.165)], [B(0.03, 0.03, 0.05), '#e8e8ee', M(0, 0.085, -0.215)]]); })();
  const poleGeo = L.merge([[L.rod(0.0075, 1.1, 7, 0.0095), '#20232b', L.M(0, -0.50, 0)], [L.rod(0.018, 0.13, 8), '#101218', L.M(0, 0.0, 0)], [L.rod(0.048, 0.012, 10, 0.02), '#2a2e38', L.M(0, -0.97, 0)], [L.rod(0.003, 0.06, 5, 0.008), '#c9ccd6', L.M(0, -1.07, 0)]]);
  const gear = (g, n) => { const m = new THREE.InstancedMesh(g, L.lit(new THREE.MeshLambertMaterial({ vertexColors: true })), n); m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const w = new THREE.Color(1, 1, 1); for (let i = 0; i < n; i++) m.setColorAt(i, w); scene.add(m); return m; }, skis = gear(skiGeo, most * 2), poles = gear(poleGeo, most * 2), none = M4().makeScale(0, 0, 0); let taken = 0;

  // ---------------------------------------------------------------- o esqueleto parado, como veio no modelo
  const J = Object.fromEntries(Object.entries(S.joints).map(([k, a]) => [k, V(...a)])), flip = (v, s) => V(v.x * s, v.y, v.z), len = (a, b) => J[a].distanceTo(J[b]), A1 = len('shoulder', 'elbow'), A2 = len('elbow', 'wrist'), L1 = len('hip', 'knee'), L2 = len('knee', 'ankle');
  const bx = V(), by = V(), bz = V(), frame = (o, p, y, hint) => { by.copy(y).normalize(); bz.copy(hint).addScaledVector(by, -hint.dot(by)); if (bz.lengthSq() < 1e-8) bz.set(0.01, 0.3, 1).addScaledVector(by, -by.z); bz.normalize(); bx.crossVectors(by, bz); return o.makeBasis(bx, by, bz).setPosition(p); };
  const soleN = V(0, 1, S.sole.slope).normalize(), bind = [], local = {};
  for (const k of ['pelvis', 'spine', 'chest']) bind.push(M4().setPosition(J[k])); bind.push(M4().setPosition(J.neck));
  for (const s of [1, -1]) {
    const sh = flip(J.shoulder, s), el = flip(J.elbow, s), wr = flip(J.wrist, s), hip = flip(J.hip, s), kn = flip(J.knee, s), an = flip(J.ankle, s), aw = wr.clone().sub(sh).normalize(), bend = el.clone().sub(sh); bend.addScaledVector(aw, -bend.dot(aw)).normalize();
    const sole = V(s * (0.144 + (0.264 - 0.03) * S.sole.toe), S.sole.y - 0.234 * S.sole.slope, -0.03), go = V(s * S.sole.toe, -S.sole.slope, 1), f = frame(M4(), sole, soleN, go);
    bind.push(frame(M4(), sh, el.clone().sub(sh), bend), frame(M4(), el, wr.clone().sub(el), bend), frame(M4(), wr, V(-0.062 * s, 1, 0), wr.clone().sub(el)), frame(M4(), hip, kn.clone().sub(hip), Z), frame(M4(), kn, an.clone().sub(kn), Z), f); local[s] = { ankle: an.clone().applyMatrix4(f.clone().invert()), grip: V(s * 0.342, 0.05, 0.138).applyMatrix4(bind[bind.length - 4].clone().invert()) };
  }
  const inverses = bind.map(m => m.clone().invert()), SIDE = [1, -1], STAND = 0.855, REACH = (L1 + L2) * 0.992;
  const off = (a, b) => J[a].clone().sub(J[b]), oSpine = off('spine', 'pelvis'), oChest = off('chest', 'spine'), oNeck = off('neck', 'chest'), oHip = SIDE.map(s => flip(off('hip', 'pelvis'), s)), oSh = SIDE.map(s => flip(J.shoulder, s).sub(J.chest)), HEAD = 0.20;

  // pontos do corpo solto: 0 quadril 1 pescoço 2 cabeça, e por lado 3 ombro 5 cotovelo 7 mão 9 coxa 11 joelho 13 tornozelo
  const LINKS = []; { const P0 = [J.pelvis, J.neck, V(0, J.neck.y + HEAD, 0.02)]; for (const k of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) for (const s of SIDE) P0.push(flip(J[k], s)); const add = (a, b, k = 1) => LINKS.push([a, b, P0[a].distanceTo(P0[b]) * SCALE, k]); for (const i of [3, 4]) { add(i, 1); add(i, 0, 0.5); add(i, 2, 0.25); add(i, i + 2); add(i + 2, i + 4); } add(3, 4); add(9, 10); add(0, 1); add(1, 2); add(0, 2, 0.2); for (const i of [9, 10]) { add(i, 0); add(i, 1, 0.35); add(i, i + 2); add(i + 2, i + 4); } add(3, 10, 0.3); add(4, 9, 0.3); }
  const APART = [[3, 7, 0.20], [4, 8, 0.20], [9, 13, 0.34], [10, 14, 0.34], [13, 14, 0.2], [11, 12, 0.18], [2, 11, 0.3], [2, 12, 0.3], [7, 0, 0.2], [8, 0, 0.2]].map(([a, b, d]) => [a, b, d * SCALE]);

  const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), up = V(), q1 = Q(), q2 = Q(), m1 = M4(), m2 = M4(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), turnQ = (o, x, y, z) => o.setFromEuler(eu.set(x, y, z));
  // dobra de dois ossos: devolve o meio; a ponta é trazida para dentro do alcance
  const bendAt = (a, b, l1, l2, hint, o) => { t1.subVectors(b, a); let d = t1.length() || 1e-4; t1.multiplyScalar(1 / d); d = clamp(d, Math.abs(l1 - l2) + 0.06, (l1 + l2) * 0.998); b.copy(a).addScaledVector(t1, d); const c = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - c * c, 0)); t2.copy(hint).addScaledVector(t1, -hint.dot(t1)); if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1).addScaledVector(t1, -t1.z); hint.copy(t2.normalize()); return o.copy(a).addScaledVector(t1, c).addScaledVector(t2, h); };

  function make({ rich = false } = {}) {
    const id = taken++, look = { jacket: new THREE.Color('#1f6fd1'), pants: new THREE.Color('#17305c'), ski: new THREE.Color('#f2b21d') }, bones = bind.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }), skeleton = new THREE.Skeleton(bones, inverses), mesh = new THREE.SkinnedMesh(rich ? full : low, cloth(rich, look)); mesh.bind(skeleton, M4()); mesh.bindMode = 'detached'; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.boundingSphere = ball; mesh.castShadow = true; scene.add(mesh); let dull = null;
    const root = { p: V(), q: Q(), m: M4(), inv: M4() };
    // alvo do corpo neste quadro, no espaço do esquiador
    const T = { pel: V(0, 0.8, 0), pelQ: Q(), cheQ: Q(), headQ: Q(), foot: [V(), V()], footQ: [Q(), Q()], knee: [V(0, 0, 1), V(0, 0, 1)], hand: [V(0.4, 0.9, 0.3), V(-0.4, 0.9, 0.3)], elbow: [V(0, -0.3, -1), V(0, -0.3, -1)], pole: [V(0, 1, 0), V(0, 1, 0)] }, G = { pel: V(), pelQ: Q(), cheQ: Q(), headQ: Q(), foot: [V(), V()], footQ: [Q(), Q()], hand: [V(), V()] };
    const P = { spine: V(), chest: V(), neck: V(), sh: [V(), V()], el: [V(), V()], wr: [V(), V()], hip: [V(), V()], kn: [V(), V()], an: [V(), V()], head: V() };
    const s = { c: 0.3, lean: 0, twist: 0, air: 0, plough: 0, hock: 0, hockS: 1, tuck: 0, push: 0, ball: 0, wrap: 0, grab: 0, seat: 0, rail: 0, wob: 0, high: 0, wasG: true, y: 0, vy: 0, z: 0, plant: [0, 0], side: 0, t: Math.random() * 9, rise: 1, was: false, look: 0, tip: [0, 0], up: [0, 0] }, hv = [V(), V()], hp = [V(0.4, 0.9, 0.3), V(-0.4, 0.9, 0.3)], vOld = V(), U = V(0, 1, 0), aL = V(), rag = { on: false, p: Array.from({ length: 15 }, V), o: Array.from({ length: 15 }, V), left: 0 }, loose = [0, 1].map(() => ({ on: false, p: V(), q: Q(), v: V(), w: V() })), ease = (k, to, r, dt) => s[k] += (to - s[k]) * (1 - Math.exp(-r * dt)), feet = [{ x: 0, y: 0, z: 0, yaw: 0, on: false }, { x: 0, y: 0, z: 0, yaw: 0, on: false }];

    // ------------------------------------------------ pose viva
    function pose(b, dt, seated) {
      const air = !b.grounded && !b.rail && !seated, st = s; st.t += dt; const slow = clamp(1 - (b.speed - 7) / 4, 0, 1), lean = seated ? 0 : b.lean;
      ease('lean', lean, 9, dt); ease('air', air && b.air > 0.06 ? 1 : 0, air ? 7 : 12, dt); ease('plough', b.grounded ? b.brake * slow : 0, 8, dt); const hock = b.grounded ? b.brake * (1 - slow) : 0; if (st.hock < 0.05) st.hockS = Math.abs(b.lean) > 0.06 ? Math.sign(b.lean) : st.hockS; ease('hock', hock, hock ? 6 : 8, dt); ease('tuck', b.grounded ? b.tuck : 0, 6, dt); ease('push', b.grounded ? b.push : 0, 7, dt); ease('ball', air ? b.ball : 0, 14, dt); ease('wrap', air ? b.wrap : 0, 10, dt); ease('grab', air ? b.grab * (1 - b.ball) : 0, 9, dt); ease('seat', seated ? 1 : 0, 8, dt); ease('rail', b.rail ? 1 : 0, 9, dt); ease('wob', b.wob || 0, 10, dt);
      ease('high', air ? smooth(0.5, 1.5, b.air + b.T) : 0, air ? 7 : 5, dt); // salto de verdade ou só um pulinho: muda o quanto ele recolhe as pernas e abre os braços
      const ready = air ? smooth(0.42, 0.12, b.T) * (1 - st.ball) : 0, want = seated ? 0.8 : air ? 0.40 + 0.20 * st.high - (0.26 + 0.18 * st.high) * ready + 0.34 * st.grab + 0.46 * st.ball : 0.20 + b.crouch * 0.68 + Math.abs(st.lean) * 0.26 + Math.min(b.load, 1.9) * 0.07 + st.hock * 0.28 + st.plough * 0.12 + st.tuck * 0.22 + st.rail * 0.25 + st.push * 0.10 * (1 + Math.sin(b.stride * 2)); ease('c', clamp(want, 0, 1), air ? 9 : 11, dt); const c = clamp(st.c + st.y, 0, 1.05);
      // mola do quadril: as pernas engolem as ondas do chão e o impacto do pouso
      up.copy(Y).applyQuaternion(b.q); aL.copy(b.v).sub(vOld); const hit = b.grounded && !st.wasG && !seated ? clamp(aL.dot(up), 0, 12) : 0; st.wasG = b.grounded; aL.multiplyScalar(1 / Math.max(dt, 1e-3)); vOld.copy(b.v); st.vy += hit * 0.8; // o pouso entra inteiro: joelhos dobram e tronco desce na medida da queda
      const press = b.grounded ? clamp(aL.dot(up), -14, 90) : 0; st.vy += (-st.y * (st.y > 0.08 && st.vy < 0 ? 75 : 150) - st.vy * 15 + press * 0.62) * dt; /* dobra depressa, estica devagar */ st.y = clamp(st.y + st.vy * dt, -0.22, 0.6);

      const th = st.lean * 0.98, sn = Math.sin(th), cs = Math.cos(th), hy = st.hock * st.hockS * 1.12, back = -0.30 * st.hock, k = Math.sin(b.stride) * st.push, H = lerp(STAND, 0.43, Math.min(c, 1)) * (1 - 0.10 * st.ball), fold = (0.30 + 0.50 * c) * (1 - st.air * 0.35) + 0.42 * st.tuck + 0.25 * st.push + st.ball * 0.70 + st.grab * 0.5 - st.seat * 0.55, lag = -st.lean * 0.42 - hy * 0.10 + (air ? b.Ls * 0.10 : 0) + st.rail * 0.25;
      T.pel.set(sn * H + k * 0.10, cs * H, back * H - 0.02 - 0.17 * c * (1 - st.air * 0.6) + st.ball * 0.03 - st.seat * 0.32);
      turnQ(T.pelQ, fold * 0.42, hy * 0.62 + lag * 0.3, -th * 0.62 - k * 0.10 + st.rail * 0); turnQ(T.cheQ, fold, lag + hy * 0.12, -th * 0.15 + k * 0.10 + st.wob * 0.22 * Math.sin(st.t * 13));
      // a cabeça procura o caminho: entra na curva antes do corpo e, no mortal, procura o chão
      ease('look', clamp(b.turn * 0.42 + (air ? b.Ls * 0.16 : 0), -0.85, 0.85), 7, dt); const nod = b.flip > 1 ? -0.45 : b.flip < -1 ? 0.5 : 0; ease('nod', nod, 8, dt); turnQ(T.headQ, 0.10 + fold * 0.18 * (1 - st.tuck) + (st.nod || 0) + st.ball * 0.5, st.look + hy * 0.05, -th * 0.12);

      const calm = 1 - st.air, skid = Math.sin(st.t * 1.7) * 0.02;
      SIDE.forEach((e, i) => {
        const inner = clamp(st.lean * e, -1, 1), ph = Math.sin(b.stride + (e > 0 ? 0 : Math.PI)), out = Math.max(-ph, 0) * st.push, lift = Math.max(-ph, 0) * Math.max(Math.cos(b.stride + (e > 0 ? 0 : Math.PI)) + 0.35, 0) * st.push, wide = 0.125 + st.push * 0.12 + st.plough * 0.24 + Math.abs(st.lean) * 0.06 + st.air * 0.02 - st.ball * 0.03 - st.tuck * 0.0 + st.wob * 0.05;
        t3.set(e * (wide + out * 0.26), lift * 0.13, inner * 0.13 * calm - out * 0.26 + st.air * skid * e); if (Math.abs(hy) > 0.01) t3.applyAxisAngle(Y, hy); T.foot[i].copy(t3); if (air) T.foot[i].y += 0.05 * st.grab;
        const yaw = hy - e * st.plough * 0.36 + e * st.push * 0.34 + (air ? e * 0.03 * Math.sin(st.t * 3) : 0), pitch = air ? -0.12 * (1 - st.ball) + 0.10 * ready + st.grab * -0.2 : -lift * 0.3 - 0; t4.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); t5.set(sn * 1.05 - e * st.plough * 0.35 + st.grab * 0.15 * e, cs, back * 1.25); frame(m1, t1.set(0, 0, 0), t5.addScaledVector(t4, -t5.dot(t4)), t4); T.footQ[i].setFromRotationMatrix(m1);
        T.foot[i].y += Math.abs(T.footQ[i].x * 0 + 2 * (T.footQ[i].x * T.footQ[i].y + T.footQ[i].w * T.footQ[i].z)) * 0.034 * calm; // no canto do esqui a bota sobe um pouco
        T.knee[i].set(e * (0.10 + 0.20 * st.ball) + sn * 0.55 - e * st.plough * 0.35, 0.18, 1).applyAxisAngle(Y, hy * 0.85 + yaw * 0.3);
      });
      if (b.grounded && !seated && st.rise >= 1 && far2 === false) hug();
      reach();

      // mãos
      spine(); const arms = Math.sin(b.stride) ** 2 * 2 - 1, twistQ = turnQ(q1, fold * 0.25, lag + hy * 0.12, -th * 0.12);
      SIDE.forEach((e, i) => {
        const inner = st.lean * e, h = t3; if (b.grounded && Math.abs(b.turn) > 0.25 && Math.sign(b.turn) === e && st.side !== e) { st.side = e; if (b.speed > 4 && !b.brake) st.plant[i] = 1; } const pl = Math.sin(Math.min(1 - st.plant[i], 1) * Math.PI) * (st.plant[i] > 0 ? 1 : 0); st.plant[i] = Math.max(st.plant[i] - dt * 2.5, 0);
        h.set(e * (0.15 + Math.abs(st.lean) * 0.07), -0.23 - inner * 0.10, 0.31); h.x += pl * 0.03 * e; h.y -= pl * 0.02; h.z += pl * 0.13; // pronto, com o bastão marcando a entrada da curva
        h.lerp(t4.set(-e * 0.045, -0.16, 0.37), st.tuck); h.lerp(t4.set(e * 0.17, lerp(-0.14, -0.38, arms * 0.5 + 0.5), lerp(0.36, -0.22, arms * 0.5 + 0.5)), st.push * 0.95); // patinando, os dois braços empurram juntos
        const roll = st.t * 5.2 + i * 2.2, wild = clamp(Math.abs(b.flip) * 0.06 + st.wob, 0, 1); const loose2 = Math.max(st.rail * 0.9, wild); h.lerp(t4.set(e * (0.24 + 0.09 * loose2 + 0.02 * Math.sin(roll)), lerp(-0.19, -0.05, loose2) + e * 0.02 + (0.025 + 0.18 * wild) * Math.sin(roll), lerp(0.25, 0.14, loose2) + (0.02 + 0.17 * wild) * Math.cos(roll)), Math.max(st.air * lerp(0.35, 1, Math.max(st.high, wild)), st.rail * 0.9, st.wob * 0.8) * (1 - st.ball)); // no ar as mãos ficam à frente e baixas; só abrem para equilibrar h.lerp(t4.set(e * 0.02, -0.20, 0.25), st.wrap * (1 - st.ball)); h.lerp(t4.set(e * 0.05, -0.36, 0.26), st.seat);
        h.applyQuaternion(twistQ).add(P.sh[i]); if (st.ball > 0.02) h.lerp(t4.copy(P.kn[i]).lerp(P.an[i], 0.42).add(t5.set(e * 0.07, 0, 0.07)), smooth(0.25, 0.85, st.ball)); // encolhido, abraça as canelas
        if (st.grab > 0.02) { if (e > 0) h.lerp(t4.copy(T.foot[i]).add(t5.set(0.07, 0.10, 0.02).applyQuaternion(T.footQ[i])), smooth(0.2, 0.9, st.grab)); else h.lerp(t4.copy(P.sh[i]).add(t5.set(-0.34, 0.26, -0.06)), st.grab); }
        // braço tem peso: chega atrasado e passa um pouco do ponto
        const w = 17 + 10 * st.ball; hv[i].addScaledVector(t4.subVectors(h, hp[i]), w * w * dt).multiplyScalar(Math.exp(-dt * w * 1.35)); if (b.grounded) hv[i].y -= clamp(press, -10, 60) * 0.045 * dt * 10 + hit * 0.16; hp[i].addScaledVector(hv[i], dt); if (hp[i].distanceToSquared(h) > 0.12) hp[i].lerp(h, 0.4); T.hand[i].copy(hp[i]);
        T.elbow[i].set(e * (0.75 - 0.35 * st.tuck), -0.45 - 0.3 * st.tuck, -0.65).applyQuaternion(twistQ);
        t5.set(-e * 0.16, 0.66, 0.62); t5.lerp(t4.set(-e * 0.05, 1, -0.05 + 0.5 * (1 - st.plant[i])), pl); t5.lerp(t4.set(e * 0.04, 0.10, 1), st.tuck); t5.lerp(t4.set(-e * 0.06, 0.75, lerp(0.1, 1.1, arms * 0.5 + 0.5)), st.push); t5.lerp(t4.set(-e * 0.10, 0.55, 0.85), st.air * lerp(0.4, 1, st.high)); t5.lerp(t4.set(0, 0.35, 1), Math.max(st.ball, st.wrap * 0.6)); t5.lerp(t4.set(-e * 0.25, 0.9, 0.2), st.seat); T.pole[i].copy(t5.applyQuaternion(twistQ)).normalize();
      });
    }
    // cada esqui deita no chão que tem embaixo: ponta e cauda seguem a neve
    function hug() { for (let i = 0; i < 2; i++) { if (T.foot[i].y > 0.07) continue; t3.copy(T.foot[i]).applyMatrix4(root.m); t4.set(0, 0, 0.62 * SCALE).applyQuaternion(q1.copy(root.q).multiply(T.footQ[i])); const a = world.height(t3.x + t4.x, t3.z + t4.z) - t3.y - t4.y, c = world.height(t3.x - t4.x, t3.z - t4.z) - t3.y + t4.y, m = world.height(t3.x, t3.z) - t3.y, tip = clamp((a - c) / (1.24 * SCALE), -0.35, 0.35), rise = clamp(Math.max(m, (a + c) / 2) / SCALE, -0.12, 0.3); s.tip[i] += (tip - s.tip[i]) * 0.5; s.up[i] += (rise - s.up[i]) * 0.5; T.foot[i].y += s.up[i]; T.footQ[i].multiply(q2.setFromAxisAngle(X, -s.tip[i])); } }
    // quadril desce até os dois pés estarem ao alcance
    function reach() { for (let n = 0; n < 3; n++) for (let i = 0; i < 2; i++) { t1.copy(local[SIDE[i]].ankle).applyQuaternion(T.footQ[i]).add(T.foot[i]); t2.copy(oHip[i]).applyQuaternion(T.pelQ).add(T.pel); t3.subVectors(t1, t2); const d = t3.length(); if (d > REACH) T.pel.addScaledVector(t3, (d - REACH) / d); P.an[i].copy(t1); P.hip[i].copy(t2); } for (let i = 0; i < 2; i++) { P.hip[i].copy(oHip[i]).applyQuaternion(T.pelQ).add(T.pel); bendAt(P.hip[i], P.an[i], L1, L2, T.knee[i], P.kn[i]); } }
    function spine() { q2.slerpQuaternions(T.pelQ, T.cheQ, 0.5); P.spine.copy(oSpine).applyQuaternion(T.pelQ).add(T.pel); P.chest.copy(oChest).applyQuaternion(q2).add(P.spine); P.neck.copy(oNeck).applyQuaternion(T.cheQ).add(P.chest); for (let i = 0; i < 2; i++) P.sh[i].copy(oSh[i]).applyQuaternion(T.cheQ).add(P.chest); P.head.set(0, HEAD, 0.02).applyQuaternion(T.headQ).add(P.neck); }
    const unit = V(1, 1, 1), put = (k, m) => bones[k].matrixWorld.copy(m);
    function solve() { // do alvo aos 16 ossos
      reach(); spine(); put(0, m1.compose(T.pel, T.pelQ, unit)); put(1, m1.compose(P.spine, q2, unit)); put(2, m1.compose(P.chest, T.cheQ, unit)); put(3, m1.compose(P.neck, T.headQ, unit));
      for (let i = 0; i < 2; i++) { const o = 4 + i * 6; P.wr[i].copy(T.hand[i]); bendAt(P.sh[i], P.wr[i], A1, A2, T.elbow[i], P.el[i]); put(o, frame(m1, P.sh[i], t3.subVectors(P.el[i], P.sh[i]), T.elbow[i])); put(o + 1, frame(m1, P.el[i], t4.subVectors(P.wr[i], P.el[i]), T.elbow[i])); t4.normalize(); t5.copy(T.pole[i]); const d = t5.dot(t4), lim = 0.55; if (d > lim || d < -0.92) { t5.addScaledVector(t4, (d > lim ? lim : -0.92) - d).normalize(); } put(o + 2, frame(m1, P.wr[i], t5, t4)); // o punho tem limite
        if (!far2) { m2.copy(m1).multiply(m1.identity().setPosition(local[SIDE[i]].grip)); m2.premultiply(root.m); poles.setMatrixAt(id * 2 + i, m2); } else poles.setMatrixAt(id * 2 + i, none);
        put(o + 3, frame(m1, P.hip[i], t3.subVectors(P.kn[i], P.hip[i]), T.knee[i])); put(o + 4, frame(m1, P.kn[i], t3.subVectors(P.an[i], P.kn[i]), T.knee[i])); put(o + 5, m1.compose(T.foot[i], T.footQ[i], unit)); }
    } let far2 = false;

    // ------------------------------------------------ corpo solto
    function letGo(b) { root.m.compose(root.p, root.q, t1.setScalar(SCALE)); const w = [T.pel, P.neck, P.head, P.sh[0], P.sh[1], P.el[0], P.el[1], P.wr[0], P.wr[1], P.hip[0], P.hip[1], P.kn[0], P.kn[1], P.an[0], P.an[1]], spin = t5.copy(b.tumble).multiplyScalar(0.55); rag.on = true; rag.left = 0; w.forEach((p, i) => { rag.p[i].copy(p).applyMatrix4(root.m); t2.subVectors(rag.p[i], root.p).addScaledVector(up, -0.8); t3.crossVectors(spin, t2).clampLength(0, 7).add(b.v); rag.o[i].copy(rag.p[i]).addScaledVector(t3, -1 / 120); });
      loose.forEach((l, i) => { l.on = true; l.p.copy(T.foot[i]).applyMatrix4(root.m); l.q.copy(root.q).multiply(T.footQ[i]); l.v.copy(b.v).multiplyScalar(0.8).add(t1.set((Math.random() - 0.5) * 4, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 4)); l.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(13); }); }
    function flop(b, dt) {
      rag.left = Math.min(rag.left + dt, 0.05); const h = 1 / 120, { p, o } = rag;
      while (rag.left >= h) { rag.left -= h; for (let i = 0; i < 15; i++) { t1.subVectors(p[i], o[i]).multiplyScalar(0.9985); if (t1.lengthSq() > 0.09) t1.setLength(0.3); o[i].copy(p[i]); p[i].add(t1); p[i].y -= 9.8 * h * h; }
        t1.set(b.p.x - p[0].x, 0, b.p.z - p[0].z); const gap = t1.length(); if (gap > 0.15) { t1.multiplyScalar(0.05 * (gap - 0.15) / gap); for (let i = 0; i < 15; i++) { p[i].add(t1); o[i].addScaledVector(t1, 0.7); } } // não se separa de onde a física está
        for (let n = 0; n < 5; n++) { for (const [a, c, d, k] of LINKS) { t1.subVectors(p[c], p[a]); const l = t1.length() || 1e-4; t1.multiplyScalar((l - d) / l * 0.5 * k); p[a].add(t1); p[c].sub(t1); } for (const [a, c, d] of APART) { t1.subVectors(p[c], p[a]); const l = t1.length() || 1e-4; if (l < d) { t1.multiplyScalar((l - d) / l * 0.5); p[a].add(t1); p[c].sub(t1); } }
          t2.subVectors(p[1], p[0]); t3.subVectors(p[9], p[10]); t4.crossVectors(t3, t2).normalize(); for (const i of [11, 12]) { const k = t5.copy(p[i - 2]).add(p[i + 2]).multiplyScalar(0.5).sub(p[i]).dot(t4); if (k > 0) { p[i].addScaledVector(t4, k); p[i + 2].addScaledVector(t4, -k * 0.4); } } } // joelho só dobra para trás
        for (let i = 0; i < 15; i++) { const r = (i === 2 ? 0.16 : i < 5 || i === 9 || i === 10 ? 0.13 : 0.07) * SCALE, y = world.height(p[i].x, p[i].z) + r; if (p[i].y < y) { const sink = y - p[i].y; p[i].y = y; o[i].lerp(p[i], 0.045 + Math.min(sink * 1.2, 0.12)); } } }
      for (const l of loose) if (l.on) { l.v.y -= 9.8 * dt; l.p.addScaledVector(l.v, dt); const y = world.height(l.p.x, l.p.z) + 0.03; if (l.p.y < y) { l.p.y = y; l.v.y = Math.abs(l.v.y) * 0.25; l.v.multiplyScalar(Math.exp(-dt * 2.6)); l.w.multiplyScalar(Math.exp(-dt * 6)); world.normal(l.p.x, l.p.z, t1); t2.copy(Y).applyQuaternion(l.q); q1.setFromUnitVectors(t2, t1.multiplyScalar(t2.dot(t1) < 0 ? -1 : 1)); q2.identity().slerp(q1, Math.min(dt * 7, 1)); l.q.premultiply(q2); } const a = l.w.length(); if (a > 0.05) l.q.premultiply(q1.setFromAxisAngle(t2.copy(l.w).multiplyScalar(1 / a), a * dt)); }
    }
    // dos pontos soltos para o alvo do corpo
    function gather(o) {
      const p = rag.p, g = gather.p ||= Array.from({ length: 15 }, V); for (let i = 0; i < 15; i++) g[i].copy(p[i]).applyMatrix4(root.inv); t1.subVectors(g[1], g[0]); frame(m1, t2.set(0, 0, 0), t1, t3.crossVectors(t4.subVectors(g[9], g[10]), t1)); o.pelQ.setFromRotationMatrix(m1); frame(m1, t2.set(0, 0, 0), t1, t3.crossVectors(t4.subVectors(g[3], g[4]), t1)); o.cheQ.setFromRotationMatrix(m1); const ahead = V().copy(Z).applyQuaternion(o.cheQ); frame(m1, t2.set(0, 0, 0), t4.subVectors(g[2], g[1]), ahead); o.headQ.setFromRotationMatrix(m1); o.pel.copy(g[0]); const fwd = V().copy(Z).applyQuaternion(o.pelQ);
      for (let i = 0; i < 2; i++) { const sh = g[3 + i], el = g[5 + i], ha = g[7 + i], hip = g[9 + i], kn = g[11 + i], an = g[13 + i]; o.hand[i].copy(ha); frame(m1, t2.set(0, 0, 0), t4.subVectors(kn, an).addScaledVector(fwd, 0.08), t3.copy(fwd).addScaledVector(t4, 0)); o.footQ[i].setFromRotationMatrix(m1); o.foot[i].copy(local[SIDE[i]].ankle).applyQuaternion(o.footQ[i]).negate().add(an); if (o === T) { T.knee[i].copy(kn).addScaledVector(hip, -0.5).addScaledVector(an, -0.5).addScaledVector(fwd, 0.05); T.elbow[i].copy(el).addScaledVector(sh, -0.5).addScaledVector(ha, -0.5).addScaledVector(ahead, -0.05); T.pole[i].subVectors(el, ha).normalize().addScaledVector(Y, 0.3).normalize(); } }
    }

    function update(b, dt, { seated = false, detail = 2, back = false } = {}) { // detail: 2 perto, 1 médio, 0 longe
      const down = b.down > 0; dt = Math.min(dt, 0.1); far2 = detail === 0; if (!rich) { const g = detail === 2 ? low : far; if (mesh.geometry !== g) mesh.geometry = g; } mesh.visible = true; mesh.castShadow = detail > 0;
      if (down && !rag.on && !back) letGo(b); if (!down && s.was) { s.rise = back ? 1 : 0; rag.on = false; vOld.copy(b.v); if (back) loose.forEach(l => l.on = false); } s.was = down;
      if (down && rag.on) { if (!back) flop(b, dt); root.p.copy(rag.p[0]); root.q.copy(b.q).identity(); root.m.compose(root.p, root.q, t1.setScalar(SCALE)); root.inv.copy(root.m).invert(); gather(T); }
      else {
        // no ar o corpo gira em volta do próprio peso, não dos pés
        root.q.copy(b.q); if (b.pivot) root.q.multiply(q1.setFromAxisAngle(Y, b.pivot)); up.copy(Y).applyQuaternion(root.q); const free = !b.grounded && !b.rail && !seated; if (free) { world.normal(b.p.x, b.p.z, t1); t1.lerp(Y, 0.5).normalize(); U.lerp(t1, Math.min(dt * 1.6, 1)).normalize(); } else U.lerp(up, 1 - Math.exp(-dt * 16)).normalize(); const hc = 0.82 * SCALE; root.p.copy(b.p).addScaledVector(U, hc).addScaledVector(up, -hc); root.m.compose(root.p, root.q, t1.setScalar(SCALE)); root.inv.copy(root.m).invert(); pose(b, dt, seated);
        if (s.rise < 1) { s.rise = Math.min(s.rise + dt / 1.05, 1); const k = smooth(0.05, 1, s.rise), low = Math.sin(Math.PI * k) * 0.22; gather(G); t5.copy(T.pel); const py = lerp(G.pel.y, T.pel.y, smooth(0.25, 1, k)); T.pel.lerpVectors(G.pel, t5, smooth(0, 0.7, k)); T.pel.y = Math.max(py, 0.2 + low * 0.5); T.pelQ.slerpQuaternions(G.pelQ, q1.copy(T.pelQ), smooth(0, 0.65, k)); T.cheQ.slerpQuaternions(G.cheQ, q1.copy(T.cheQ), smooth(0, 0.55, k)); T.headQ.slerpQuaternions(G.headQ, q1.copy(T.headQ), smooth(0, 0.6, k)); for (let i = 0; i < 2; i++) { const f = smooth(0, 0.5, k); T.foot[i].lerpVectors(G.foot[i], t5.copy(T.foot[i]), f); T.footQ[i].slerpQuaternions(G.footQ[i], q1.copy(T.footQ[i]), f); T.hand[i].lerpVectors(G.hand[i], t5.copy(T.hand[i]), k); } }
      }
      solve(); mesh.matrix.copy(root.m); mesh.matrixWorld.copy(root.m);
      for (let i = 0; i < 2; i++) { const l = loose[i], f = feet[i]; m2.compose(T.foot[i], T.footQ[i], unit).premultiply(root.m); f.x = m2.elements[12]; f.y = m2.elements[13]; f.z = m2.elements[14]; f.yaw = Math.atan2(m2.elements[8], m2.elements[10]); f.on = b.grounded && !down && s.rise > 0.7 && T.foot[i].y - s.up[i] < 0.07;
        if (l.on) { if (!down) { const k = smooth(0.25, 0.75, s.rise); m2.decompose(t1, q1, t2); if (k >= 1) l.on = false; else { t1.lerpVectors(l.p, t3.copy(t1), k); q1.slerpQuaternions(l.q, q2.copy(q1), k); m2.compose(t1, q1, t2); } } else m2.compose(l.p, l.q, t2.setScalar(SCALE)); } skis.setMatrixAt(id * 2 + i, m2); }
    }
    const hide = () => { if (!mesh.visible) return; mesh.visible = false; for (let i = 0; i < 2; i++) { skis.setMatrixAt(id * 2 + i, none); poles.setMatrixAt(id * 2 + i, none); } };
    const reset = b => { rag.on = s.was = false; s.rise = 1; s.y = s.vy = 0; vOld.copy(b.v); loose.forEach(l => l.on = false); U.copy(Y).applyQuaternion(b.q); hv.forEach(v => v.set(0, 0, 0)); };
    const paint = o => { look.jacket.set(o.jacket); look.pants.set(o.pants); look.ski.set(o.ski); for (let i = 0; i < 2; i++) skis.setColorAt(id * 2 + i, look.ski); skis.instanceColor.needsUpdate = true; };
    paint({ jacket: '#1f6fd1', pants: '#17305c', ski: '#f2b21d' }); return { mesh, update, hide, reset, paint, feet, state: s, rag, T, P, root };
  }
  const flush = () => { skis.instanceMatrix.needsUpdate = poles.instanceMatrix.needsUpdate = true; };
  return { make, flush };
};
if (typeof module !== 'undefined') module.exports = makeBodies;
