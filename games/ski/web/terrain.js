// A neve. O chão é desenhado em quadrados que dobram de tamanho com a distância e se fundem na troca, e as marcas de esqui
// ficam guardadas em duas imagens vistas de cima: uma fina em volta do esquiador e uma larga para o resto da encosta.
const makeTerrain = (world, L, renderer, scene) => {
  const { N, CELL, H, n, size } = world, { shared, merge } = L;
  const hTex = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType); hTex.needsUpdate = true;
  const half = new Uint16Array(n * n * 2), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n * n; i++) { half[i * 2] = hf(world.clamp(world.lat[i], -45, 45)); half[i * 2 + 1] = hf(world.groom[i]); }
  const runTex = L.tex(half, n, THREE.RGFormat, THREE.HalfFloatType);

  // ---------------------------------------------------------------- marcas na neve
  const CAP = 110000, seg = new Float32Array(CAP * 4), kind = new Float32Array(CAP * 3); let total = 0, head = 0, base = 0, dirtyA = 1e9, dirtyB = -1;
  const makeQuads = (cap, a, b, usage) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seg', new THREE.InstancedBufferAttribute(a, 4).setUsage(usage)); g.setAttribute('kind', new THREE.InstancedBufferAttribute(b, 3).setUsage(usage)); g.instanceCount = 0; return g; };
  const fresh = { a: new Float32Array(512 * 4), b: new Float32Array(512 * 3), n: 0 }, gAll = makeQuads(CAP, seg, kind, THREE.DynamicDrawUsage), gNew = makeQuads(512, fresh.a, fresh.b, THREE.DynamicDrawUsage);
  const inkU = { uC: { value: new THREE.Vector2() }, uW: { value: 1 }, uTexel: { value: 1 }, uNoise: shared.uNoise };
  const ink = new THREE.ShaderMaterial({
    uniforms: inkU, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute vec4 seg; attribute vec3 kind; uniform vec2 uC; uniform float uW, uTexel; varying vec3 vK; varying float vU, vGain; varying vec2 vP;
      void main(){ vec2 d = seg.zw - seg.xy; float l = max(length(d), 1e-3); d /= l; float w = max(kind.x, uTexel * 2.0); vGain = min(kind.x / w * 1.4, 1.0); float e = kind.y > 1.5 ? 0.0 : min(0.06, l * 0.2); vec2 p = mix(seg.xy - d * e, seg.zw + d * e, position.x) + vec2(d.y, -d.x) * position.y * w; vU = position.y * w; vK = kind; vP = p; vec2 q = (p - uC) / uW * 2.0; gl_Position = vec4(q, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTexel; varying vec3 vK; varying float vU, vGain; varying vec2 vP;
      void main(){ float a = abs(vU), g, m, w = vK.x, s = vK.z; float soft = max(uTexel, 0.02);
        if (uTexel > 0.15) { g = (1.0 - smoothstep(0.0, 1.0, a / max(w, uTexel * 2.0))) * mix(0.55, 1.0, vGain); gl_FragColor = vec4(g * s * (vK.y < 0.5 ? 0.9 : 0.6), 0.0, g * s, 1.0); return; }
        if (vK.y < 0.5) { float q = abs(a - 0.16); g = 1.0 - smoothstep(0.045, 0.045 + soft * 1.4, q); m = smoothstep(0.05, 0.11, q) * (1.0 - smoothstep(0.11, 0.21, q)) * 0.55; }
        else { float r = texture2D(uNoise, vP * 0.55).g * 0.6 + texture2D(uNoise, vP * 0.16).r * 0.4, e = a / w; g = (1.0 - smoothstep(0.62, 0.9, e)) * (0.34 + 0.5 * r); m = smoothstep(0.6, 0.86, e) * (1.0 - smoothstep(0.88, 1.0, e)) * (0.5 + 0.9 * r); }
        gl_FragColor = vec4(g * s, m * s, 1.0 - smoothstep(0.8, 1.0, a / w), 1.0); }`,
  });
  const inkScene = new THREE.Scene(), all = new THREE.Mesh(gAll, ink), now = new THREE.Mesh(gNew, ink), still = new THREE.Camera(); all.frustumCulled = now.frustumCulled = false; inkScene.add(all, now);
  const sheet = (px, w, step) => ({ rt: new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: false }), w, px, step, c: new THREE.Vector2(1e9, 1e9) });
  const sheets = [sheet(2048, 120, 14), sheet(2048, 760, 110)];
  function mark(ax, az, bx, bz, w, k, s) { // k: 0 par de esquis, 1 derrapada, 2 buraco de queda
    const i = head; seg.set([ax, az, bx, bz], i * 4); kind.set([w, k, s], i * 3); head++; if (head >= CAP) head = base; total = Math.min(Math.max(total, head), CAP); dirtyA = Math.min(dirtyA, i); dirtyB = Math.max(dirtyB, i);
    if (fresh.n < 512) { fresh.a.set([ax, az, bx, bz], fresh.n * 4); fresh.b.set([w, k, s], fresh.n * 3); fresh.n++; }
  }
  const settle = () => { base = Math.min(head, CAP - 40000); fresh.n = 0; }; // as marcas que já estavam lá nunca são apagadas
  function drawMarks(x, z) {
    if (dirtyB >= 0) { for (const [at, k] of [[gAll.attributes.seg, 4], [gAll.attributes.kind, 3]]) { at.clearUpdateRanges?.(); at.addUpdateRange ? at.addUpdateRange(dirtyA * k, (dirtyB - dirtyA + 1) * k) : 0; at.needsUpdate = true; } gAll.instanceCount = total; dirtyA = 1e9; dirtyB = -1; }
    const old = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; gNew.attributes.seg.needsUpdate = gNew.attributes.kind.needsUpdate = true; gNew.instanceCount = fresh.n;
    for (const s of sheets) { const t = s.w / s.px, far = Math.hypot(x - s.c.x, z - s.c.y) > s.step; if (!far && !fresh.n) continue; if (far) s.c.set(Math.round(x / t) * t, Math.round(z / t) * t); inkU.uC.value.copy(s.c); inkU.uW.value = s.w; inkU.uTexel.value = t; all.visible = far; now.visible = !far; renderer.setRenderTarget(s.rt); if (far) { renderer.setClearColor(0, 1); renderer.clear(); } renderer.render(inkScene, still); }
    renderer.setRenderTarget(old); renderer.autoClear = ac; fresh.n = 0; U.uC0.value.copy(sheets[0].c); U.uC1.value.copy(sheets[1].c);
  }

  // ---------------------------------------------------------------- neve: cor e relevo de cada ponto
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {}]);
  Object.assign(U, { uH: { value: hTex }, uRun: { value: runTex }, uT0: { value: sheets[0].rt.texture }, uT1: { value: sheets[1].rt.texture }, uC0: { value: new THREE.Vector2() }, uC1: { value: new THREE.Vector2() }, uEye: { value: new THREE.Vector3() } }, shared);
  const vertex = patch => `#include <common>
    #include <shadowmap_pars_vertex>
    varying vec3 vAt; ${patch ? 'attribute float side; attribute float bump; varying vec3 vN; varying vec2 vF;' : `uniform highp sampler2D uH; attribute vec3 tile; uniform vec3 uEye;
    float hAt(vec2 p){ vec2 g = clamp(p / ${CELL.toFixed(2)}, vec2(0.0), vec2(${(N - 1.001).toFixed(3)})); ivec2 i = ivec2(floor(g)); vec2 f = fract(g); return mix(mix(texelFetch(uH, i, 0).r, texelFetch(uH, i + ivec2(1,0), 0).r, f.x), mix(texelFetch(uH, i + ivec2(0,1), 0).r, texelFetch(uH, i + ivec2(1,1), 0).r, f.x), f.y); }`}
    void main(){ ${patch ? 'vec3 p = position; vN = normal; vF = vec2(side, bump);' : `
      vec2 g = position.xz, w = tile.xy + g * tile.z; float far = distance(uEye, vec3(w.x, hAt(w), w.y)), m = smoothstep(tile.z * 2.1, tile.z * 2.9, far); g -= fract(g * 16.0) * m / 16.0; w = tile.xy + g * tile.z; vec3 p = vec3(w.x, hAt(w), w.y);`}
      vAt = p; vec4 worldPosition = vec4(p, 1.0), mvPosition = viewMatrix * worldPosition; vec3 transformedNormal = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
      #include <shadowmap_vertex>
      gl_Position = projectionMatrix * mvPosition; }`;
  const fragment = patch => `#include <common>
    #include <packing>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>
    varying vec3 vAt; ${patch ? 'varying vec3 vN; varying vec2 vF;' : ''}
    uniform sampler2D uLook, uNoise, uRun, uT0, uT1; uniform vec2 uC0, uC1; uniform vec3 uFocus; uniform float uSize, uTime;
    ${L.SKY}
    float rise(vec4 t){ return t.g * 0.75 - t.r; }
    void main(){
      vec2 P = vAt.xz; vec4 look = texture2D(uLook, P / uSize); float far = distance(cameraPosition, vAt), px = length(fwidth(P));
      vec3 B = vec3(look.r * 2.0 - 1.0, 0.0, look.g * 2.0 - 1.0); B.y = sqrt(max(1.0 - dot(B.xz, B.xz), 0.02)); ${patch ? 'if (vF.y < 0.012) discard; B = normalize(vN);' : ''}
      vec4 n1 = texture2D(uNoise, P / 61.0), n2 = texture2D(uNoise, P / 7.3);
      vec2 run = texture2D(uRun, P / uSize).rg; float lat = ${patch ? 'vF.x' : 'run.x'}, groom = ${patch ? '1.0' : 'smoothstep(0.35, 0.8, run.y + (n2.r - 0.5) * 0.5)'};

      // marcas
      vec2 q0 = (P - uC0) / ${sheets[0].w.toFixed(1)} + 0.5, q1 = (P - uC1) / ${sheets[1].w.toFixed(1)} + 0.5; float in0 = 1.0 - smoothstep(0.44, 0.49, max(abs(q0.x - 0.5), abs(q0.y - 0.5))), in1 = 1.0 - smoothstep(0.44, 0.49, max(abs(q1.x - 0.5), abs(q1.y - 0.5))); vec2 cut = vec2(0.0); float worn = 0.0, hole = 0.0;
      if (in0 > 0.0) { float e = ${(1 / sheets[0].px).toFixed(7)}; vec4 t = texture2D(uT0, q0); cut += in0 * 0.085 / ${(sheets[0].w / sheets[0].px * 2).toFixed(4)} * vec2(rise(texture2D(uT0, q0 + vec2(e, 0.0))) - rise(texture2D(uT0, q0 - vec2(e, 0.0))), rise(texture2D(uT0, q0 + vec2(0.0, e))) - rise(texture2D(uT0, q0 - vec2(0.0, e)))); worn = t.b * in0; hole = t.r * in0; }
      if (in0 < 1.0 && in1 > 0.0) { float e = ${(1 / sheets[1].px).toFixed(7)}, k = in1 * (1.0 - in0); vec4 t = texture2D(uT1, q1); cut += k * 0.30 / ${(sheets[1].w / sheets[1].px * 2).toFixed(4)} * vec2(rise(texture2D(uT1, q1 + vec2(e, 0.0))) - rise(texture2D(uT1, q1 - vec2(e, 0.0))), rise(texture2D(uT1, q1 + vec2(0.0, e))) - rise(texture2D(uT1, q1 - vec2(0.0, e)))); worn += t.b * k; hole += t.r * k * 0.8; }

      // relevo fino: listras da máquina na pista; ondas de vento e grão na neve solta
      vec2 dx = dFdx(P), dy = dFdy(P); float lx = dFdx(lat), ly = dFdy(lat), det = dx.x * dy.y - dx.y * dy.x; vec2 across = vec2(lx * dy.y - ly * dx.y, ly * dx.x - lx * dy.x) / (abs(det) < 1e-9 ? 1e-9 : det); float al = length(across), fine = 1.0 - smoothstep(0.07, 0.19, px);
      float good = smoothstep(0.75, 0.92, al) * (1.0 - smoothstep(1.08, 1.3, al)), comb = groom * good * (1.0 - worn) * (0.55 + 0.45 * smoothstep(0.35, 0.6, n1.r)); vec2 tilt = cut;
      tilt += across / max(al, 0.1) * cos(lat * 18.5) * 0.30 * comb * fine; tilt += across / max(al, 0.1) * smoothstep(0.90, 1.0, cos(lat * 1.2566)) * sin(lat * 1.2566) * 0.35 * comb;
      vec2 o = vec2(0.013, 0.0); float loose = 1.0 - groom, near = 1.0 - smoothstep(0.03, 0.12, px);
      vec4 w1 = vec4(texture2D(uNoise, P / 23.0 + o.xy).r, texture2D(uNoise, P / 23.0 - o.xy).r, texture2D(uNoise, P / 23.0 + o.yx).r, texture2D(uNoise, P / 23.0 - o.yx).r); tilt += (w1.xz - w1.yw) * (0.16 + 0.42 * loose) * (1.0 - smoothstep(0.8, 2.5, px));
      vec2 R = mat2(0.86, 0.5, -0.5, 0.86) * P / vec2(5.5, 1.5); vec4 w2 = vec4(texture2D(uNoise, R + o.xy).g, texture2D(uNoise, R - o.xy).g, texture2D(uNoise, R + o.yx).g, texture2D(uNoise, R - o.yx).g); tilt += (w2.xz - w2.yw) * (0.07 * near + 0.14 * loose * near + worn * 0.4 * near);
      vec3 n = normalize(vec3(B.x / B.y - tilt.x, 1.0, B.z / B.y - tilt.y));

      // pedra onde é íngreme
      float steep = 1.0 - B.y + (n1.b - 0.5) * 0.10 + (n2.r - 0.5) * 0.09, rock = ${patch ? '0.0' : 'smoothstep(0.235, 0.285, steep) * (1.0 - groom)'};
      float shade = smoothstep(0.3, 0.7, look.b), tree = smoothstep(0.35, 0.95, look.a), around = 1.0 - smoothstep(40.0, 52.0, distance(vAt, uFocus)); shade *= mix(tree, 1.0, around); if (around > 0.0) shade *= mix(1.0, getShadowMask(), around);
      float d = dot(n, SUN), day = max(d, 0.0); vec3 view = normalize(cameraPosition - vAt);
      vec3 sunc = ${L.v3(L.SUNLIGHT)}, sky = ${L.v3(L.AMBIENT)};
      vec3 snow = vec3(0.90, 0.915, 0.95) * (1.0 - 0.16 * hole); float up = 0.62 + 0.38 * n.y; vec3 c = snow * (sunc * day * shade + sky * up * (0.80 + 0.2 * tree) + vec3(0.20, 0.13, 0.13) * (1.0 - n.y + 0.3));
      c += snow * vec3(0.55, 0.22, 0.20) * shade * smoothstep(0.34, 0.0, abs(d - 0.06)) * 0.28; // a luz entra na neve e sai rosada na virada da sombra
      vec3 hv = normalize(SUN + view); c += sunc * shade * pow(max(dot(n, hv), 0.0), 42.0) * 0.10;
      float spark = texture2D(uNoise, P * 1.9).a * texture2D(uNoise, P * 1.9 + view.xz * 0.35).a; c += sunc * shade * smoothstep(0.93, 0.99, spark) * (1.0 - smoothstep(0.008, 0.035, px)) * 1.6;
      if (rock > 0.0) { vec2 k = vec2((P.x + P.y) * 0.035, vAt.y * 0.03); vec4 r1 = texture2D(uNoise, k), r2 = texture2D(uNoise, k.yx * vec2(5.0, 3.0) + P * 0.02); vec4 r3 = texture2D(uNoise, vec2((P.x - P.y) * 0.011, vAt.y * 0.055)), r4 = texture2D(uNoise, P / 17.0); float crack = smoothstep(0.55, 0.95, r3.b) * 0.5 + smoothstep(0.6, 1.0, r1.b) * 0.5; vec3 rc = mix(vec3(0.060, 0.054, 0.078), vec3(0.20, 0.165, 0.185), smoothstep(0.25, 0.75, r2.g * 0.5 + r4.g * 0.5)) * (1.0 - 0.62 * crack); vec3 rn = normalize(B + vec3(r1.r + r4.r - 1.0, (r3.g - 0.5) * 0.8, r2.r + r4.g - 1.0) * 1.25); float ledge = smoothstep(0.60, 0.70, rn.y * 0.62 + r3.r * 0.26 + r4.r * 0.22); rc = rc * (sunc * max(dot(rn, SUN), 0.0) * shade + sky * 0.75); c = mix(c, mix(rc, c, ledge * 0.9), rock); }
      gl_FragColor = vec4(mist(c, cameraPosition, vAt), 1.0);
    }`;
  const snow = patch => new THREE.ShaderMaterial({ uniforms: U, lights: true, vertexShader: vertex(patch), fragmentShader: fragment(patch), ...(patch ? { polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 } : {}) });

  // ---------------------------------------------------------------- malha por distância
  const D = 32, LEAF = 24, TOP = 7, pos = [], idx = []; for (let j = 0; j <= D; j++) for (let i = 0; i <= D; i++) pos.push(i / D, 0, j / D); for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { const a = j * (D + 1) + i, b = a + 1, c = a + D + 1, d = c + 1; (i + j) % 2 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); }
  const MAXT = 700, tiles = new THREE.InstancedBufferAttribute(new Float32Array(MAXT * 3), 3).setUsage(THREE.DynamicDrawUsage), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.setAttribute('tile', tiles);
  const ground = new THREE.Mesh(geo, snow(false)); ground.frustumCulled = false; ground.receiveShadow = true; scene.add(ground);
  const levels = []; { const m = size / LEAF, k = LEAF / CELL, lo = new Float32Array(m * m).fill(1e9), hi = new Float32Array(m * m).fill(-1e9); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = Math.min(Math.floor(j / k), m - 1) * m + Math.min(Math.floor(i / k), m - 1), y = H[j * N + i]; if (y < lo[q]) lo[q] = y; if (y > hi[q]) hi[q] = y; } levels.push({ m, lo, hi }); for (let l = 1; l <= TOP; l++) { const p = levels[l - 1], w = p.m / 2, a = new Float32Array(w * w).fill(1e9), b = new Float32Array(w * w).fill(-1e9); for (let j = 0; j < p.m; j++) for (let i = 0; i < p.m; i++) { const q = (j >> 1) * w + (i >> 1); a[q] = Math.min(a[q], p.lo[j * p.m + i]); b[q] = Math.max(b[q], p.hi[j * p.m + i]); } levels.push({ m: w, lo: a, hi: b }); } }
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), bb = new THREE.Box3(); let count = 0;
  const walk = (l, i, j, e) => { const v = levels[l], s = LEAF * 2 ** l, q = j * v.m + i; bb.min.set(i * s, v.lo[q] - 3, j * s); bb.max.set((i + 1) * s, v.hi[q] + 3, (j + 1) * s); if (!frustum.intersectsBox(bb)) return; if (l && bb.distanceToPoint(e) < s * 1.45) { for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) walk(l - 1, i * 2 + a, j * 2 + b, e); return; } if (count < MAXT) tiles.setXYZ(count++, i * s, j * s, s); };
  function update(camera) { pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv); count = 0; U.uEye.value.copy(camera.position); walk(TOP, 0, 0, camera.position); geo.instanceCount = count; tiles.needsUpdate = true; return count; }

  // ---------------------------------------------------------------- rampas: a mesma neve, sobre o chão
  { const P = [], Nn = [], S = [], B = [], I = [], nv = new THREE.Vector3();
    for (const f of world.feats) {
      const ts = [], us = []; if (f.kind === 'jump') { for (let t = 0; t < f.run - 0.1; t += 0.6) ts.push(t); ts.push(f.run - 0.02, f.run + 0.1, f.run + 0.3); for (let t = f.run + 1; t < f.to; t += 1.1) ts.push(t); ts.push(f.to); } else for (let t = -5; t <= 0; t += t > -0.5 ? 0.06 : 0.45) ts.push(t);
      const w = f.wide, hw = f.kind === 'jump' ? f.half : 0.9; for (const u of [-1, -0.75, -0.5, -0.25, 0]) us.push(-hw + u * (w - hw)); for (let u = -hw + 0.8; u < hw; u += 0.8) us.push(u); for (const u of [0, 0.25, 0.5, 0.75, 1]) us.push(hw + u * (w - hw));
      const o = P.length / 3, cols = us.length; for (const t of ts) for (const u of us) { const x = f.x + f.dx * t + f.dz * u, z = f.z + f.dz * t - f.dx * u, y = world.ground(x, z), h = world.shape(f, t, u); P.push(x, y + h, z); world.normal(x, z, nv, t < f.run && t > f.run - 0.5 ? 0.08 : 0.3); Nn.push(nv.x, nv.y, nv.z); S.push(u); B.push(h); }
      for (let j = 0; j < ts.length - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = o + j * cols + i, b = a + 1, c = a + cols, d = c + 1; I.push(a, b, c, b, d, c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('side', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('bump', new THREE.Float32BufferAttribute(B, 1)); g.setIndex(I);
    const mat = snow(true); mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); scene.add(m); }

  // ---------------------------------------------------------------- serras ao longe, costuradas na borda do mapa
  { const K = 288, ds = [-6, 40, 130, 320, 700, 1300, 2200, 3400, 5000, 7500, 11000], P = [], I = [], C = []; const nz = world.noise;
    for (let r = 0; r < ds.length; r++) for (let k = 0; k <= K; k++) { const t = k / K * 4, s = Math.floor(t) % 4, f = t % 1, e = size - 3, [bx, bz] = s === 0 ? [f * e, 0] : s === 1 ? [e, f * e] : s === 2 ? [e - f * e, e] : [0, e - f * e], cx = bx - size / 2, cz = bz - size / 2, l = Math.hypot(cx, cz), x = bx + cx / l * ds[r], z = bz + cz / l * ds[r], keep = Math.exp(-Math.max(ds[r], 0) / 420), south = Math.max((z - size / 2) / Math.hypot(x - size / 2, z - size / 2), 0), big = (Math.pow(Math.abs(nz(x / 1500 + 9, z / 1500)), 0.8) * 900 + Math.abs(nz(x / 520, z / 520 + 4)) * 300 + nz(x / 210, z / 210) * 90) * (0.55 + 0.45 * Math.min(ds[r] / 3000, 1)) * (1 - 0.35 * south) - 60; P.push(x, world.ground(Math.min(Math.max(bx, 4), size - 4), Math.min(Math.max(bz, 4), size - 4)) * keep + big * (1 - keep) - (r ? 0 : 1.5), z); }
    for (let r = 0; r < ds.length - 1; r++) for (let k = 0; k < K; k++) { const a = r * (K + 1) + k, b = a + 1, c = a + K + 1, d = c + 1; I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide, vertexShader: 'varying vec3 vAt, vN; void main(){ vAt = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform sampler2D uNoise; uniform float uSize; varying vec3 vAt, vN; ${L.SKY} void main(){ vec3 n = normalize(vN); if (n.y < 0.0) n = -n; vec4 a = texture2D(uNoise, vAt.xz / 900.0), b = texture2D(uNoise, vAt.xz / 210.0); n = normalize(n + vec3(a.r - 0.5, 0.0, b.r - 0.5) * 0.3); float rock = smoothstep(0.17, 0.27, 1.0 - n.y + (b.b - 0.5) * 0.25); vec3 c = mix(vec3(0.9, 0.915, 0.95), vec3(0.16, 0.135, 0.16), rock) * (${L.v3(L.SUNLIGHT)} * max(dot(n, SUN), 0.0) + ${L.v3(L.AMBIENT)} * 0.95); float away = smoothstep(0.0, 1500.0, max(max(-vAt.x, vAt.x - uSize), max(-vAt.z, vAt.z - uSize))); vec3 d = normalize(vAt - cameraPosition); c = mix(c, skyColor(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.02, d.z)), 0.52 * away); gl_FragColor = vec4(mist(c, cameraPosition, vAt), 1.0); }` })); m.frustumCulled = false; scene.add(m); }
  { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ uniforms: shared, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }', fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec3 vD; ${L.SKY} void main(){ vec3 d = normalize(vD), c = skyColor(d); float h = max(d.y, 0.02); vec2 q = d.xz / (h + 0.25) * 0.16; float k = texture2D(uNoise, q + uTime * 0.0006).r * 0.65 + texture2D(uNoise, q * 2.7 + 0.3).r * 0.35; k = smoothstep(0.46, 0.74, k) * smoothstep(0.02, 0.25, d.y); c = mix(c, vec3(1.0, 0.86, 0.82) * (0.95 + 0.4 * pow(max(dot(d, SUN), 0.0), 4.0)), k * 0.6); gl_FragColor = vec4(c, 1.0); }` })); m.frustumCulled = false; m.renderOrder = -10; scene.add(m); }
  return { mark, settle, drawMarks, update, U, get tiles() { return count; }, get marks() { return total; }, mats: [ground.material] };
};
