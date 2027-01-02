// Marcas na neve. Cada esqui arrasta uma fita contínua: as bordas de um pedaço são as do seguinte, então a curva não quebra.
// As fitas são desenhadas de cima em três folhas: fina em volta do jogador (2 cm por ponto), média e larga para a encosta.
// Em cada folha: R fundo do sulco, G neve empurrada para a borda, B onde as listras da máquina sumiram.
const makeTracks = (world, L, renderer, phone) => {
  const CAP = 176000, A = new Float32Array(CAP * 4), B = new Float32Array(CAP * 4), K = new Float32Array(CAP * 4), GRID = 16, cells = new Map(); let head = 0, total = 0, base = 0, dirtyA = 1e9, dirtyB = -1;
  const quads = (a, b, k) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [n, d] of [['ea', a], ['eb', b], ['kind', k]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(d, 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g; };
  const set = n => ({ a: new Float32Array(n * 4), b: new Float32Array(n * 4), k: new Float32Array(n * 4), n: 0, cap: n }), fresh = set(900), pick = set(48000), gAll = quads(A, B, K), gNew = quads(fresh.a, fresh.b, fresh.k), gPick = quads(pick.a, pick.b, pick.k);
  const ink = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Vector2() }, uW: { value: 1 }, uTexel: { value: 1 }, uNoise: L.shared.uNoise }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    // kind: x raspado 0..1, y força, z lado da borda, w 1 = par de esquis numa fita só
    vertexShader: `attribute vec4 ea, eb, kind; uniform vec2 uC; uniform float uW, uTexel; varying vec4 vK; varying float vU, vW; varying vec2 vP;
      void main(){ vec2 l = mix(ea.xy, eb.xy, position.x), r = mix(ea.zw, eb.zw, position.x), h = (l - r) * 0.5; float w = max(length(h), 1e-4); vec2 d = h / w; float m = 0.10 + 0.12 * kind.x + uTexel * 2.5; vU = position.y * (w + m); vW = w; vK = kind; vP = (l + r) * 0.5 + d * vU; gl_Position = vec4((vP - uC) / uW * 2.0, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTexel; varying vec4 vK; varying float vU, vW; varying vec2 vP;
      void main(){ float e = abs(vU), w = vW, smear = vK.x; if (vK.w > 0.5) { e = abs(e - 0.145); w = 0.05; }
        float s = max(uTexel * 1.3, 0.016), W = max(w, uTexel * 0.95), gain = pow(min(w / W, 1.0), 0.65), n = texture2D(uNoise, vP * 0.55).g * 0.6 + texture2D(uNoise, vP * 0.17).r * 0.4;
        float groove = 1.0 - smoothstep(W * 0.15, W + s * 0.5, e), flatb = (1.0 - smoothstep(W - s, W + s * 0.6, e)) * (0.30 + 0.42 * n);
        float lip = smoothstep(W * 0.7, W + 0.018 + s * 0.6, e) * (1.0 - smoothstep(W + 0.035 + s, W + 0.085 + 0.11 * smear + s * 1.6, e)), side = vK.w > 0.5 ? 0.6 : 0.45 + 0.55 * max(sign(vU) * vK.z, 0.0);
        gl_FragColor = vec4(mix(groove, flatb, smear) * vK.y * gain, lip * side * vK.y * gain * (0.45 + 0.9 * n) * (1.0 + 0.6 * smear), (1.0 - smoothstep(W * 0.9, W + s + 0.02, e)) * gain, 1.0); }`,
  });
  const stage = new THREE.Scene(), mesh = new THREE.Mesh(gNew, ink), still = new THREE.Camera(); mesh.frustumCulled = false; stage.add(mesh);
  const px = phone ? 1536 : 2048, sheet = (w, step) => ({ rt: new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: false }), w, step, c: new THREE.Vector2(1e9, 1e9) }), sheets = [sheet(phone ? 36 : 44, 5), sheet(200, 24), sheet(1000, 130)];

  function put(a, b, c, d, e, f, g, h, k0, k1, k2, k3) { const i = head, o = i * 4; A[o] = a; A[o + 1] = b; A[o + 2] = c; A[o + 3] = d; B[o] = e; B[o + 1] = f; B[o + 2] = g; B[o + 3] = h; K[o] = k0; K[o + 1] = k1; K[o + 2] = k2; K[o + 3] = k3; const q = (Math.floor(a / GRID) << 10) + Math.floor(b / GRID); let l = cells.get(q); if (!l) cells.set(q, l = []); if (l[l.length - 1] !== i) l.push(i); dirtyA = Math.min(dirtyA, i); dirtyB = Math.max(dirtyB, i); head++; total = Math.max(total, head); if (head >= CAP) head = base; if (fresh.n < fresh.cap) copy(i, fresh); }
  function copy(i, s) { const o = i * 4, t = s.n * 4; for (let j = 0; j < 4; j++) { s.a[t + j] = A[o + j]; s.b[t + j] = B[o + j]; s.k[t + j] = K[o + j]; } s.n++; }
  function gather(x, z, r) { pick.n = 0; const a = Math.floor((x - r) / GRID), b = Math.floor((x + r) / GRID), c = Math.floor((z - r) / GRID), d = Math.floor((z + r) / GRID); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const q = (i << 10) + j, l = cells.get(q); if (l) for (const k of l) if (pick.n < pick.cap && Math.floor(A[k * 4] / GRID) === i && Math.floor(A[k * 4 + 1] / GRID) === j) copy(k, pick); } }

  // a ponta que desenha: uma por esqui
  const pen = () => {
    const o = { on: false, x: 0, z: 0, a: 0, h: 0, lx: 0, lz: 0, rx: 0, rz: 0, k: [0, 0, 0, 0] };
    o.lift = () => { if (o.on) { const x = o.x + Math.sin(o.a) * 0.28, z = o.z + Math.cos(o.a) * 0.28; put(o.lx, o.lz, o.rx, o.rz, x, z, x, z, ...o.k); } o.on = false; }; // a ponta fecha em bico
    o.to = (x, z, dir, half, smear, force, edge = 0, pair = 0, gap = 0.3, loose = 0.45) => { // dir: para onde o esqui anda; a fita fica atravessada a isso
      if (o.on && Math.abs((x - o.x) * Math.cos(dir) - (z - o.z) * Math.sin(dir)) > 0.05 + loose * Math.hypot(x - o.x, z - o.z)) o.lift(); // o pé pulou de lado: a marca acaba e começa outra
      const far = Math.hypot(x - o.x, z - o.z), bend = Math.abs(Math.atan2(Math.sin(dir - o.a), Math.cos(dir - o.a))); if (o.on && (far < 0.07 || far < gap && bend < 0.05 && Math.abs(half - o.h) < 0.03)) return; const nx = Math.cos(dir) * half, nz = -Math.sin(dir) * half, lx = x + nx, lz = z + nz, rx = x - nx, rz = z - nz;
      if (o.on && far < 4 && bend < 2) put(o.lx, o.lz, o.rx, o.rz, lx, lz, rx, rz, smear, force, edge, pair); else { const X = x - Math.sin(dir) * 0.28, Z = z - Math.cos(dir) * 0.28; put(X, Z, X, Z, lx, lz, rx, rz, smear, force, edge, pair); } o.k[0] = smear; o.k[1] = force; o.k[2] = edge; o.k[3] = pair; o.on = true; o.x = x; o.z = z; o.a = dir; o.h = half; o.lx = lx; o.lz = lz; o.rx = rx; o.rz = rz; };
    o.ski = (b, f) => { if (!f.on || b.speed < 0.35) return o.lift(); const skate = b.push > 0.3 && !b.brake, dir = skate ? f.yaw : Math.atan2(b.v.x, b.v.z), slip = Math.abs(Math.sin(f.yaw - dir)), half = 0.045 + 0.92 * Math.max(slip - 0.03, 0), smear = world.smooth(0.07, 0.24, half); o.to(f.x, f.z, dir, half, smear, Math.min(0.40 + 0.45 * b.powder + 0.26 * Math.abs(b.lean) + 0.2 * b.brake, 1), -Math.sign(b.lean), 0, 0.3, skate ? 0.8 : 0.45); }; // patinando, cada esqui risca para onde aponta
   
    o.plain = (b, i) => { if (!b.grounded || b.down || b.speed < 0.35) return o.lift(); const e = i ? -0.145 : 0.145; o.ski(b, { on: true, yaw: b.yaw, x: b.p.x + Math.cos(b.yaw) * e, z: b.p.z - Math.sin(b.yaw) * e }); };
    o.body = b => { if (!b.touch || b.speed < 0.6) return o.lift(); o.to(b.p.x, b.p.z, Math.atan2(b.v.x, b.v.z), 0.30 + 0.16 * Math.abs(Math.sin(b.down * 9)), 1, 0.9); };
    return o;
  };

  async function load(t) { // o rastro de quem desceu antes
    if (!t) return; const un = async s => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); }, hd = new Uint16Array(await un(t.head)), d = new Int8Array(await un(t.body)); let q = 0; const p = pen();
    for (let l = 0; l < t.lines; l++) { let x = hd[l * 3] * 2, z = hd[l * 3 + 1] * 2; const n = hd[l * 3 + 2], X = [], Z = [], W = []; for (let i = 0; i < n; i++) { x += d[q++]; z += d[q++]; W.push(d[q++] / 90); X.push(x / 32); Z.push(z / 32); } const old = 0.46 + 0.34 * ((l * 7919 % 97) / 97); for (let i = 1; i < n - 1; i++) W[i] = (W[i - 1] + W[i] * 2 + W[i + 1]) / 4; for (const e of [0.145, -0.145]) { p.lift(); for (let i = 0; i < n; i++) { const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1), dir = Math.atan2(X[b] - X[a], Z[b] - Z[a]), half = 0.045 + 0.8 * Math.max(W[i] - 0.03, 0); p.to(X[i] + Math.cos(dir) * e, Z[i] - Math.sin(dir) * e, dir, half, world.smooth(0.07, 0.24, half), old, 0, 0); } } }
    base = Math.min(head, CAP - 56000); fresh.n = 0;
  }

  const U = { uC: ink.uniforms.uC.value, out: [0, 1, 2].map(i => ({ value: new THREE.Vector2() })) }, touch = g => { for (const n of ['ea', 'eb', 'kind']) { const at = g.attributes[n]; at.clearUpdateRanges?.(); at.needsUpdate = true; } };
  function draw(x, z, dx = 0, dz = 0) {
    const old = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; if (fresh.n) { touch(gNew); gNew.instanceCount = fresh.n; } let moved = false;
    sheets.forEach((s, i) => {
      const t = s.w / px, cx = x + (i ? 0 : dx), cz = z + (i ? 0 : dz), far = Math.hypot(cx - s.c.x, cz - s.c.y), again = far > s.step && !(moved && far < s.step * 2.5 && i); if (!again && !fresh.n) return; if (again) { moved = true; s.c.set(Math.round(cx / t) * t, Math.round(cz / t) * t); }
      U.uC.copy(s.c); ink.uniforms.uW.value = s.w; ink.uniforms.uTexel.value = t; renderer.setRenderTarget(s.rt);
      if (again) { if (i < 2) { gather(s.c.x, s.c.y, s.w / 2 + 3); touch(gPick); gPick.instanceCount = pick.n; mesh.geometry = gPick; } else { if (dirtyB >= 0) { for (const n of ['ea', 'eb', 'kind']) { const at = gAll.attributes[n]; at.clearUpdateRanges?.(); at.addUpdateRange?.(dirtyA * 4, (dirtyB - dirtyA + 1) * 4); at.needsUpdate = true; } dirtyA = 1e9; dirtyB = -1; } gAll.instanceCount = total; mesh.geometry = gAll; } renderer.setClearColor(0, 1); renderer.clear(); } else mesh.geometry = gNew;
      renderer.render(stage, still); U.out[i].value.copy(s.c);
    }); renderer.setRenderTarget(old); renderer.autoClear = ac; fresh.n = 0;
  }

  // leitura pela neve: qual folha usar depende de quanto chão cabe num ponto da tela
  const F = x => x.toFixed(6), W = sheets.map(s => F(s.w)), E = F(1 / px), D = sheets.map(s => F(s.w / px * 2)), sunLen = Math.hypot(world.sun.x, world.sun.z), GLSL = `
    uniform sampler2D uT0, uT1, uT2; uniform vec2 uM0, uM1, uM2;
    float rise(vec4 t){ return t.g * 0.55 - t.r; }
    vec2 dent(sampler2D s, vec2 q){ const float e = ${E}; return vec2(rise(texture2D(s, q + vec2(e, 0.0))) - rise(texture2D(s, q - vec2(e, 0.0))), rise(texture2D(s, q + vec2(0.0, e))) - rise(texture2D(s, q - vec2(0.0, e)))); }
    float inside(vec2 q){ vec2 a = abs(q - 0.5); return 1.0 - smoothstep(0.455, 0.495, max(a.x, a.y)); }
    void marks(vec2 P, float px, out vec2 cut, out float worn, out float hole, out float dark){
      vec2 q0 = (P - uM0) / ${W[0]} + 0.5, q1 = (P - uM1) / ${W[1]} + 0.5, q2 = (P - uM2) / ${W[2]} + 0.5; cut = vec2(0.0); worn = hole = dark = 0.0;
      float k0 = inside(q0) * (1.0 - smoothstep(0.06, 0.13, px)), k1 = inside(q1) * (1.0 - smoothstep(0.35, 0.8, px)) * (1.0 - k0), k2 = inside(q2) * (1.0 - k0 - k1) * (1.0 - smoothstep(2.0, 5.0, px));
      if (k0 > 0.0) { vec4 t = texture2D(uT0, q0); cut += k0 * 0.105 / ${D[0]} * dent(uT0, q0); worn += t.b * k0; hole += t.r * k0; float h = rise(t); vec2 s = vec2(${F(world.sun.x / sunLen)}, ${F(world.sun.z / sunLen)}) / ${W[0]}; for (int i = 1; i < 4; i++) { float d = 0.035 * float(i); dark = max(dark, k0 * smoothstep(0.0, 0.028, (rise(texture2D(uT0, q0 + s * d)) - h) * 0.13 - d * ${F(world.sun.y / sunLen * 0.8)})); } }
      if (k1 > 0.0) { vec4 t = texture2D(uT1, q1); cut += k1 * 0.15 / ${D[1]} * dent(uT1, q1); worn += t.b * k1; hole += t.r * k1; }
      if (k2 > 0.0) { vec4 t = texture2D(uT2, q2); cut += k2 * 0.26 / ${D[2]} * dent(uT2, q2); worn += t.b * k2 * 0.6; hole += t.r * k2 * 0.7; }
    }`;
  const uniforms = {}; sheets.forEach((s, i) => { uniforms['uT' + i] = { value: s.rt.texture }; uniforms['uM' + i] = U.out[i]; });
  return { pen, load, draw, GLSL, uniforms, get count() { return total; } };
};
