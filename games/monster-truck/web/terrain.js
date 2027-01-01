// A serra de verdade em volta da estrada. Geometry clipmaps: anéis de malha centrados na câmera, cada um com o dobro do
// espaçamento do anterior, que leem a altura de uma textura e se fundem na borda para não haver degrau nem salto.
// As alturas vêm de dados reais com erosão hidráulica (tools/build_tracks.py); a cor mistura camadas de chão (texture
// splatting) pela inclinação, pela mata, pela água e pela altitude, por cima da foto de satélite.
const makeTerrain = img => {
  const { M, near, far, BASE } = Road, { clamp, lerp } = THREE.MathUtils, SUN = Fx.SUN, L = Road.track.look || {}, Y0 = BASE * M;
  const lin = (t, o = {}) => Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true }, o);

  // ---------------------------------------------------------------- alturas: em unidades do jogo, com cópias cada vez mais lisas
  const SUNK = 9 * M; // debaixo da faixa da estrada o morro afunda, e quem aparece é a malha detalhada da estrada
  function heights(o, pad, sink) {
    const nx = Math.ceil((o.nx + 1) / pad) * pad, ny = Math.ceil((o.ny + 1) / pad) * pad, a = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) { const q = Math.min(j, o.ny - 1) * o.nx; for (let i = 0; i < nx; i++) a[j * nx + i] = (o.low + o.data[q + Math.min(i, o.nx - 1)] * o.unit - BASE) * M; }
    sink?.(a, nx, ny); const mipmaps = [{ data: a, width: nx, height: ny }]; let p = a, w = nx, h = ny;
    for (let k = pad; k > 1; k /= 2) { // cada cópia fica exatamente sobre os pontos pares da anterior
      const W = w / 2, H = h / 2, b = new Float32Array(W * H), at = (i, j) => p[clamp(j, 0, h - 1) * w + clamp(i, 0, w - 1)];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i * 2, y = j * 2; b[j * W + i] = at(x, y) * 0.25 + (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) * 0.125 + (at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1)) * 0.0625; }
      mipmaps.push({ data: b, width: W, height: H }); p = b; w = W; h = H;
    }
    const t = new THREE.DataTexture(a, nx, ny, THREE.RedFormat, THREE.FloatType); t.mipmaps = mipmaps; t.generateMipmaps = false; t.minFilter = THREE.NearestMipmapNearestFilter; t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return { t, mipmaps, nx, ny };
  }
  const { cell, west, north, fcell, fwest } = Road;
  const hNear = heights(near, 64, (a, nx) => {
    for (let j = 0; j < near.ny; j++) for (let i = 0; i < near.nx; i++) { if (img.dist[j * near.nx + i] > 34 * 4) continue; const { s, u, i: k } = Road.locate(west + i * cell, north + j * cell), e = Road.extent(s, u < 0 ? -1 : 1), d = Math.hypot(west + i * cell - Road.X[k], north + j * cell - Road.Z[k]); if (d > e - 1.5 * M || (s <= 0 || s >= Road.LENGTH) && d > 8 * M) continue; const q = j * nx + i, t = clamp((e - d) / (9 * M), 0, 1); const g = u < 0 ? -1 : 1, o = Math.abs(u) - Road.half(s, g), c = cell / M > 9 ? cell : cell * 1.2; let h = Math.min(a[q], Road.profile(s, u)); for (const k of [-1.1, -0.55, 0, 0.55, 1.1]) h = Math.min(h, Road.flank(s, g, Math.max(o + k * c, 0))); a[q] = h - 2 * M - SUNK * t; }
  }), hFar = heights(far, 64, (a, nx) => { // por baixo do mapa fino, o mapa largo desce
    const X = Math.abs(west), Z = Math.abs(north); for (let j = 0; j < far.ny; j++) for (let i = 0; i < far.nx; i++) { const x = Math.abs(fwest + i * fcell), z = Math.abs(fwest + j * fcell); if (x < X - 6 * fcell && z < Z - 6 * fcell) a[j * nx + i] -= 0; } });

  // ---------------------------------------------------------------- inclinação, mata e água; sombra que um morro faz no outro
  function shade(o, c) { // varre o mapa a partir do sol levando a altura da sombra
    const { nx, ny } = o, H = new Float32Array(nx * ny), S = new Float32Array(nx * ny), out = new Uint8Array(nx * ny); for (let i = 0; i < H.length; i++) H[i] = o.low + o.data[i] * o.unit;
    const sx = Math.sign(SUN.x) || 1, k = SUN.z / Math.abs(SUN.x), fall = SUN.y / Math.abs(SUN.x) * c;
    for (let n = 0; n < nx; n++) { const i = sx < 0 ? n : nx - 1 - n, p = i + sx; for (let j = 0; j < ny; j++) { const q = j * nx + i; let s = -1e9; if (n) { const b = clamp(j + k, 0, ny - 1), f = Math.floor(b), g = Math.min(f + 1, ny - 1); s = lerp(Math.max(S[f * nx + p], H[f * nx + p]), Math.max(S[g * nx + p], H[g * nx + p]), b - f) - fall; } S[q] = s; out[q] = clamp(255 - (s - H[q] + 6) / 26 * 255, 0, 255); } } return out;
  }
  function slopes(o, c, mask) {
    const { nx, ny } = o, d = new Uint8Array(nx * ny * 4), g = (i, j) => o.data[clamp(j, 0, ny - 1) * nx + clamp(i, 0, nx - 1)] * o.unit;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (g(i - 1, j) - g(i + 1, j)) / (2 * c), z = (g(i, j - 1) - g(i, j + 1)) / (2 * c), l = 127 / Math.hypot(x, 1, z), q = (j * nx + i) * 4, m = mask && (Math.min(j >> 1, mask.h - 1) * mask.w + Math.min(i >> 1, mask.w - 1)) * 3; d[q] = 128 + x * l; d[q + 1] = 128 + z * l; d[q + 2] = mask ? mask.o[m] : 90; d[q + 3] = mask ? mask.o[m + 1] : 0; }
    return lin(new THREE.DataTexture(d, nx, ny));
  }
  function picture(p, o, sh) { // foto de satélite com a sombra no quarto canal
    const { w, h, o: c } = p, n = w * h, d = new Uint8Array(n * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x, a = x / (w - 1) * (o.nx - 1), b = y / (h - 1) * (o.ny - 1), i = Math.min(Math.floor(a), o.nx - 2), j = Math.min(Math.floor(b), o.ny - 2), u = a - i, v = b - j, q = j * o.nx + i; d[k * 4] = c[k * 3]; d[k * 4 + 1] = c[k * 3 + 1]; d[k * 4 + 2] = c[k * 3 + 2]; d[k * 4 + 3] = lerp(lerp(sh[q], sh[q + 1], u), lerp(sh[q + o.nx], sh[q + o.nx + 1], u), v); }
    return lin(new THREE.DataTexture(d, w, h), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
  }
  const sNear = shade(near, near.cell), sFar = shade(far, far.cell); // junto da estrada quem faz sombra é a luz do jogo
  for (let i = 0; i < sNear.length; i++) { const t = clamp((img.dist[i] / 4 - 30) / 33, 0, 1); sNear[i] = lerp(255, sNear[i], t); }
  const maps = { hNear: hNear.t, hFar: hFar.t, nNear: slopes(near, near.cell, img.mask), nFar: slopes(far, far.cell), pNear: picture(img.photo, near, sNear), pFar: picture(img.wide, far, sFar) };

  // ---------------------------------------------------------------- malha: um ladrilho só, repetido por anel
  const Q = 16, LEVELS = 8, MAX = 420, H0 = [6, 5, 4][Fx.level] * M, tile = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) pos.push(i, 0, j); for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const o = j * (Q + 1) + i; idx.push(o, o + Q + 1, o + 1, o + 1, o + Q + 1, o + Q + 2); }
  tile.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tile.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); tile.setIndex(idx);
  const inst = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), box = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); inst.setUsage(THREE.DynamicDrawUsage); box.setUsage(THREE.DynamicDrawUsage); tile.setAttribute('tile', inst); tile.setAttribute('hole', box);
  const u = { uEye: { value: new THREE.Vector3() }, uNear: { value: new THREE.Vector4(west, north, cell, 0) }, uNearN: { value: new THREE.Vector2(near.nx, near.ny) }, uFar: { value: new THREE.Vector4(fwest, fwest, fcell, 0) }, uFarN: { value: new THREE.Vector2(far.nx, far.ny) }, uH0: { value: H0 }, uSnow: { value: new THREE.Vector2(((L.snow || 9000) - BASE) * M, 420 * M) }, uLand: { value: new THREE.Vector3(...(L.land || [0.86, 0.84, 0.9])) }, uBlend: { value: new THREE.Vector3(...(L.splat || [1, 1, 1])) } }; for (const k in maps) u[k] = { value: maps[k] };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.55 });
  const HEIGHT = `uniform highp sampler2D hNear, hFar; uniform vec4 uNear, uFar; uniform vec2 uNearN, uFarN;
    float tap(highp sampler2D t, vec2 g, int m){ vec2 q = g / float(1 << m), i = floor(q), f = q - i; ivec2 a = ivec2(i), e = textureSize(t, m) - 1; ivec2 o = clamp(a, ivec2(0), e), p = clamp(a + 1, ivec2(0), e); return mix(mix(texelFetch(t, o, m).r, texelFetch(t, ivec2(p.x, o.y), m).r, f.x), mix(texelFetch(t, ivec2(o.x, p.y), m).r, texelFetch(t, p, m).r, f.x), f.y); }
    float lod(highp sampler2D t, vec2 g, float l){ l = clamp(l, 0., 5.99); int m = int(l); float f = l - float(m); float a = tap(t, g, m); return f < .004 ? a : mix(a, tap(t, g, m + 1), f); }
    float inside(vec2 w){ vec2 g = (w - uNear.xy) / uNear.z; vec2 e = min(g, uNearN - 1. - g); return smoothstep(1., 9., min(e.x, e.y)); }
    float ground(vec2 w, float step){ float k = inside(w), l = log2(step), a = 0., b = 0.; if (k > 0.) a = lod(hNear, (w - uNear.xy) / uNear.z, l - log2(uNear.z)); if (k < 1.) b = lod(hFar, (w - uFar.xy) / uFar.z, l - log2(uFar.z)); return mix(b, a, k); }\n`;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, Fx.u, u);
    s.vertexShader = `attribute vec4 tile, hole; uniform vec3 uEye; varying vec2 vXZ; varying vec4 vHole; varying float vY;\n` + HEIGHT + s.vertexShader
      .replace('#include <begin_vertex>', `vec2 base = tile.xy + position.xz * tile.z; float halfw = 64. * tile.z; vec2 dd = abs(base - uEye.xz) / halfw; float morph = clamp((max(dd.x, dd.y) - .72) / .2, 0., 1.);
        vec2 odd = fract((base - 0.01 * tile.z * 0.) / (tile.z * 2.) + .001); odd = step(.25, odd) * step(odd, vec2(.75)); base -= odd * tile.z * morph;
        vec3 transformed = vec3(base.x, ground(base, tile.z * exp2(morph)), base.y); vXZ = base; vHole = hole; vY = transformed.y;`);
    s.fragmentShader = `varying vec2 vXZ; varying vec4 vHole; varying float vY; uniform sampler2D nNear, nFar, pNear, pFar, t_rock, t_rockN, t_gravel, t_green, t_canopy, t_noise; uniform vec4 uNear, uFar; uniform vec2 uNearN, uFarN, uSnow; uniform vec3 uSunC, uLand, uBlend, uRock, uDirt, uGreen; uniform float uWet; float gSun, gRough; vec3 gN;
      float luma(vec3 c){ return dot(c, vec3(.3, .6, .1)); }\n` + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', 'if (vXZ.x > vHole.x && vXZ.x < vHole.z && vXZ.y > vHole.y && vXZ.y < vHole.w) discard;')
      .replace('#include <color_fragment>', `
        vec2 w = vXZ, p = w / ${M.toFixed(1)}, a = ((w - uNear.xy) / uNear.z + .5) / uNearN, b = ((w - uFar.xy) / uFar.z + .5) / uFarN; vec2 e = min(a, 1. - a) * uNearN; float k = smoothstep(1., 9., min(e.x, e.y)), far = length(vViewPosition) / ${M.toFixed(1)}, near = 1. - smoothstep(160., 1400., far);
        vec4 m = texture2D(nFar, b), ph = texture2D(pFar, b); if (k > 0.) { m = mix(m, texture2D(nNear, a), k); ph = mix(ph, texture2D(pNear, a), k); }
        vec3 N; N.xz = (m.xy * 255. - 128.) / 127.; N.y = sqrt(max(1. - dot(N.xz, N.xz), .01)); gSun = ph.a;
        vec4 n1 = texture2D(t_noise, p / 410.), n2 = texture2D(t_noise, p / 61.); float slope = 1. - N.y, grain = n2.r - .5, alt = vY / ${M.toFixed(1)};
        // Pesos das camadas: pedra no íngreme, cascalho no pé e nas grotas, mato e copa onde a foto é verde, neve no alto
        float veg = clamp(m.b * 1.15 + grain * .35, 0., 1.), flow = m.a; vec4 g; g.x = smoothstep(.2, .46, slope + grain * .22 + (n1.g - .5) * .12); g.z = veg * (1. - g.x * .7); g.y = max(1. - g.x - g.z, 0.) + flow * .35; g.w = 0.; float snow = smoothstep(uSnow.x, uSnow.x + uSnow.y, vY + grain * 260. * ${M.toFixed(1)} + N.z * 90. * ${M.toFixed(1)}) * (1. - smoothstep(.34, .62, slope + grain * .2)); g.xyz *= uBlend;
        vec2 side = abs(N.x) > abs(N.z) ? vec2(p.y, alt) : vec2(p.x, alt); vec3 rn = texture2D(t_rockN, side / 46.).rgb, rc = texture2D(t_rock, side / 46.).rgb; float cn = texture2D(t_canopy, p / 64.).r, big = texture2D(t_canopy, p.yx / 190. + .4).r; vec3 gc = texture2D(t_gravel, p / 21.).rgb, mc = texture2D(t_green, p / 17.).rgb;
        vec3 q = g.xyz * (vec3(rn.b, luma(gc) * 1.6, cn) + .3); float top = max(q.x, max(q.y, q.z)) - .22; q = max(q - top, 0.); q /= q.x + q.y + q.z;
        vec3 land = ph.rgb * uLand, tone = (rc / .36) * q.x + (gc / .26) * q.y + mix(mc / .2, vec3(cn * 1.75), .8) * q.z, own = rc * uRock * q.x + gc * uDirt * q.y + mc * uGreen * (.5 + cn) * q.z;
        vec3 body = land * mix(vec3(1.), tone, .35 + .5 * near); body = mix(body, own * 1.15, near * .55 * (1. - q.z * .5)); body *= mix(1., big * 1.6, .45 * q.z) * (.78 + .44 * n1.r);
        float river = smoothstep(.74, .84, flow) * (1. - smoothstep(.1, .2, slope)) * k; body = mix(body, vec3(.16, .2, .19) + .5 * smoothstep(.52, .7, n2.g), river); gRough = mix(1., .25, river);
        body = mix(body, vec3(.86, .9, .96) * (.85 + .2 * n2.g), snow); diffuseColor.rgb = body; gN = N; vec3 bump = (abs(N.x) > abs(N.z) ? vec3(0., rn.y * 2. - 1., rn.x * 2. - 1.) : vec3(rn.x * 2. - 1., rn.y * 2. - 1., 0.)) * q.x * 1.1 * (1. - snow); vec2 cg = vec2(dFdx(cn), dFdy(cn)); gN = normalize(gN + bump * (.3 + .7 * near) + vec3(n2.r - .5, 0., n2.g - .5) * .5 * near);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= gSun; reflectedLight.directSpecular *= gSun;');
  };
  const mesh = new THREE.Mesh(tile, mat); mesh.frustumCulled = false; mesh.receiveShadow = false; mesh.castShadow = false;

  // ---------------------------------------------------------------- quais ladrilhos entram: só o que a câmera alcança e o anel de dentro não cobre
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), ball = new THREE.Sphere(); let count = 0;
  function update(cam) {
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(vp); const e = cam.position; u.uEye.value.copy(e); let n = 0, hx0 = 0, hz0 = 0, hx1 = 0, hz1 = 0;
    for (let l = 0; l < LEVELS; l++) {
      const h = H0 * 2 ** l, snap = h * 2, B = Q * h, cx = Math.round(e.x / snap) * snap, cz = Math.round(e.z / snap) * snap, x0 = cx - 4 * B, z0 = cz - 4 * B;
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        const x = x0 + i * B, z = z0 + j * B; if (l && x >= hx0 && x + B <= hx1 && z >= hz0 && z + B <= hz1) continue; if (n >= MAX) break;
        const mx = x + B / 2, mz = z + B / 2; let lo = 1e9, hi = -1e9; for (const [a, b] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const y = Road.natural(mx + a * B, mz + b * B); lo = Math.min(lo, y); hi = Math.max(hi, y); } ball.center.set(mx, (lo + hi) / 2, mz); ball.radius = Math.hypot(B * 0.72, (hi - lo) / 2 + B * 0.3 + 20 * M); if (!frustum.intersectsSphere(ball)) continue;
        inst.setXYZW(n, x, z, h, l); const c = h * 0.02; if (l) box.setXYZW(n, hx0 + c, hz0 + c, hx1 - c, hz1 - c); else box.setXYZW(n, 1, 1, 0, 0); n++;
      }
      hx0 = x0; hz0 = z0; hx1 = x0 + 8 * B; hz1 = z0 + 8 * B;
    }
    tile.instanceCount = count = n; inst.needsUpdate = box.needsUpdate = true;
  }
  return { mesh, update, get tiles() { return count; }, maps, mat, free() { tile.dispose(); mat.dispose(); for (const k in maps) maps[k].dispose(); } };
};

// Baixa os mapas de uma pista; cada uma só vem quando é escolhida
const loadMaps = async (id, progress = () => {}) => {
  let n = 0; const step = v => { progress(++n / 6); return v; };
  if (!globalThis.TrackData?.[id]) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = `maps/${id}.js`; e.onload = ok; e.onerror = () => no(new Error('mapa ' + id)); document.head.append(e); }); step();
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const open = async f => { const i = new Image(); i.src = `maps/${id}${f}`; await i.decode(); return i; }, list = (await Promise.all(['-h.png', '-f.png', '-m.png', '.jpg', '-f.jpg'].map(f => open(f).then(step))));
  const read = i => { c.width = i.naturalWidth; c.height = i.naturalHeight; x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height * 3); for (let a = 0, b = 0; a < d.length; a += 4) { o[b++] = d[a]; o[b++] = d[a + 1]; o[b++] = d[a + 2]; } return { w: c.width, h: c.height, o }; };
  const T = TrackData[id], [h, f, mask, photo, wide] = list.map(read); for (const [k, p] of [['near', h], ['far', f]]) { const a = T[k].data = new Uint16Array(p.w * p.h); for (let i = 0; i < a.length; i++) a[i] = p.o[i * 3] * 256 + p.o[i * 3 + 1]; }
  const dist = new Uint8Array(h.w * h.h); for (let i = 0; i < dist.length; i++) dist[i] = h.o[i * 3 + 2]; c.width = c.height = 1; return { dist, mask, photo, wide, image: list[3] };
};
