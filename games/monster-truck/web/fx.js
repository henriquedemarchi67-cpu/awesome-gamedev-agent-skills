// Imagem: materiais do chão, da mata e da lataria, marcas de pneu, poças, névoa, brilho, desfoque e cor.
// Três níveis: 0 leve (desenho direto), 1 médio, 2 alto (mais nitidez e mais estrada detalhada à frente).
const Fx = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M = Settings.meter, SUN = V(-0.62, 0.6, -0.5).normalize();
  let R = null, level = 1, W = 1, H = 1; const ease = t => t * t * (3 - 2 * t), hash = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  // Névoa: mais densa no fundo do vale e acesa na direção do sol
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n { vec4 fw = vec4(transformed, 1.);\n #ifdef USE_INSTANCING\n fw = instanceMatrix * fw;\n #endif\n vFogW = (modelMatrix * fw).xyz; }\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogW; uniform float fogDensity;
    vec4 mist(vec3 w){ vec3 d = w - cameraPosition; float l = length(d); float f = 1. - exp(-l * fogDensity * (1. + .9 * clamp(-d.y / 1100., 0., 1.))); vec3 c = fogColor * (.94 + .5 * pow(max(dot(d / l, vec3(${SUN.toArray().map(v => v.toFixed(3))})), 0.), 5.)); return vec4(c, f); }\n#endif`;
  C.fog_fragment = '#ifdef USE_FOG\n { vec4 m = mist(vFogW); gl_FragColor.rgb = mix(gl_FragColor.rgb, m.rgb, m.a); }\n#endif';

  const u = { uTread: { value: 0 }, uCoat: { value: 0 }, uClear: { value: 0 }, uBounce: { value: new THREE.Color(0) }, uTracks: { value: null }, uSunD: { value: SUN }, uScat: { value: new THREE.Vector4() }, uGlint: { value: 0 }, uUnder: { value: [0, 1, 2].map(() => new THREE.Vector4(1e6, 0, 0, 1)) }, uUnderK: { value: [0, 1, 2].map(() => new THREE.Vector4(1, 1, 0, 0)) }, uTime: { value: 0 }, uWet: { value: 0.3 }, uSunC: { value: new THREE.Color() }, uMask: { value: 1 }, uMud: { value: 0 }, uGrime: { value: new THREE.Vector3() }, uWind: { value: 1 }, uRock: { value: new THREE.Vector3(1, 1, 1) }, uDirt: { value: new THREE.Vector3(1, 1, 1) }, uGreen: { value: new THREE.Vector3(1, 1, 1) }, uBand: { value: 0 }, uRiver: { value: new THREE.Vector3() }, tRiver: { value: null }, uGrit: { value: 0.55 }, uWorn: { value: 0.2 }, uIce: { value: 0 }, uSand: { value: 0 }, uLush: { value: 1 }, uReach: { value: 1e5 }, uHere: { value: 0 }, uFine: { value: 1 }, uNear: { value: new THREE.Vector4() }, uNearN: { value: new THREE.Vector2(1, 1) }, uSnow: { value: new THREE.Vector2(1e6, 1) }, uLand: { value: new THREE.Vector3(1, 1, 1) }, uBlend: { value: new THREE.Vector3(1, 1, 1) }, nNear: { value: null }, pNear: { value: null } }, tex = {};
  // As três camadas de chão mudam com a pista: pedra, terra e cobertura. dress baixa as que faltam e solta as que sobraram
  const wears = look => ({ rock: look.rock || 'rock', gravel: look.soil || 'soil', green: look.cover || 'green' });
  const maps = { canopy: 'tex/canopy.jpg', canopyN: 'tex/canopy-n.jpg', leaves: 'tex/leaves.webp', puff: 'tex/puff.webp' };
  async function fetchAll(list, progress) {
    const l = new THREE.TextureLoader(); let done = 0;
    await Promise.all(list.map(async ([k, url]) => {
      const t = await l.loadAsync(url); t.anisotropy = k === 'leaves' ? Math.min(4, R.capabilities.getMaxAnisotropy()) : Math.min(8, R.capabilities.getMaxAnisotropy()); if (!/N$|canopy|puff/.test(k)) t.colorSpace = THREE.SRGBColorSpace;
      if (!/leaves|puff/.test(k)) t.wrapS = t.wrapT = THREE.RepeatWrapping; tex[k] = t; progress?.(++done / list.length);
    }));
  }
  async function dress(look) {
    const want = new Set(Object.values(wears(look)).flatMap(n => [n, n + 'N'])); await fetchAll([...want].filter(k => !tex[k]).map(k => [k, `tex/${k.replace(/N$/, '-n')}.jpg`]));
    for (const k in tex) if (!want.has(k) && !maps[k] && k !== 'noise') { tex[k].dispose(); delete tex[k]; }
  }
  async function load(progress) {
    await fetchAll(Object.entries(maps), progress);
    // Ruído que se repete, para manchas, poças e nuvens
    const n = 128, d = new Uint8Array(n * n * 4), ch = [0, 1].map(seed => { const rnd = (x, y, p) => hash((x % p + p) % p + ((y % p + p) % p) * 57 + p * 13, seed + 3), f = ease; return (x, y) => { let s = 0, a = 0.5; for (let p = 4; p <= 64; p *= 2, a /= 2) { const X = x / n * p, Y = y / n * p, i = Math.floor(X), j = Math.floor(Y), q = f(X - i), w = f(Y - j); s += a * ((rnd(i, j, p) * (1 - q) + rnd(i + 1, j, p) * q) * (1 - w) + (rnd(i, j + 1, p) * (1 - q) + rnd(i + 1, j + 1, p) * q) * w); } return s / 0.97; }; });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] = ch[0](x, y) * 255; d[k + 1] = ch[1](x, y) * 255; d[k + 3] = 255; }
    const t = tex.noise = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    for (const k in tex) u['t_' + k] = { value: tex[k] }; for (const k of ['rock', 'gravel', 'green']) { u['t_' + k] = { value: null }; u['t_' + k + 'N'] = { value: null }; }
  }

  // ---------------------------------------------------------------- marcas de pneu, no espaço da estrada
  const SPAN = 160 * M, SIDE = 12 * M;
  const tracks = (() => {
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), N = 128, pos = new Float32Array(N * 18), uv = new Float32Array(N * 12), geo = new THREE.BufferGeometry(); let rt = null, n = 0;
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv; void main(){ float a = abs(vUv.x), g = smoothstep(.85, .62, a), t = smoothstep(.3, .5, abs(fract(vUv.y * .55 + a * .6) - .5) * 2.); gl_FragColor = vec4(g * (.5 + .5 * t), smoothstep(1., .86, a) * smoothstep(.66, .84, a), 0., 1.); }' }));
    const wipe = new THREE.Mesh(new THREE.PlaneGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0, depthTest: false, fog: false })), wipe2 = wipe.clone(); for (const m of [mesh, wipe, wipe2]) m.frustumCulled = false; scene.add(wipe, wipe2, mesh); mesh.renderOrder = 1;
    const X = s => ((s / SPAN) % 1 + 1) % 1 * 2 - 1;
    return {
      reset() { if (!rt) { rt = new THREE.WebGLRenderTarget(4096, 512, { depthBuffer: false, generateMipmaps: false }); rt.texture.wrapS = THREE.RepeatWrapping; u.uTracks.value = rt.texture; } const old = R.getRenderTarget(), c = R.getClearColor(new THREE.Color()), a = R.getClearAlpha(); R.setRenderTarget(rt); R.setClearColor(0, 1); R.clear(); R.setRenderTarget(old); R.setClearColor(c, a); n = 0; },
      stamp(s0, u0, s1, u1, half, along) {
        const ds = s1 - s0, du = u1 - u0, l = Math.hypot(ds, du); if (!level || n > N - 2 || l < 0.01 || l > 14) return;
        const os = -du / l * half, ou = ds / l * half, x0 = X(s0), P = [[s0 + os, u0 + ou, -1, along], [s0 - os, u0 - ou, 1, along], [s1 + os, u1 + ou, -1, along + l], [s1 - os, u1 - ou, 1, along + l]];
        for (const wrap of x0 > 0.96 ? [0, -2] : x0 < -0.96 ? [0, 2] : [0]) { [0, 1, 2, 2, 1, 3].forEach((k, i) => { const q = P[k]; pos[n * 18 + i * 3] = x0 + (q[0] - s0) / SPAN * 2 + wrap; pos[n * 18 + i * 3 + 1] = q[1] / SIDE; uv[n * 12 + i * 2] = q[2]; uv[n * 12 + i * 2 + 1] = q[3]; }); n++; }
      },
      flush(s) {
        if (!rt) return; u.uHere.value = s / M; const x = X(s + 70 * M); for (const [m, o] of [[wipe, 0], [wipe2, x > 0 ? -2 : 2]]) { m.position.x = x + o; m.scale.x = 0.3; }
        geo.setDrawRange(0, n * 6); geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true; mesh.visible = n > 0; const auto = R.autoClear; R.autoClear = false; R.setRenderTarget(rt); R.render(scene, cam); R.setRenderTarget(null); R.autoClear = auto; n = 0;
      },
    };
  })();

  // ---------------------------------------------------------------- materiais
  const FRAME = 'mat3 frameOf(vec3 N, vec3 p, vec2 q){ vec3 a = dFdx(p), b = dFdy(p); vec2 c = dFdx(q), d = dFdy(q); vec3 x = cross(b, N), y = cross(N, a); vec3 T = x * c.x + y * d.x, B = x * c.y + y * d.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); return mat3(T * k, B * k, N); }\n';
  // Pedra projetada pelo mundo, nos dois planos que mais olham para ela: não estica nem acompanha a curva da malha.
  // P em metros; c = cor, b = inclinação do relevo no mundo, h = altura
  const STONE = `float luma(vec3 c){ return dot(c, vec3(.3, .6, .1)); }
    void stone(vec3 p, vec3 dx, vec3 dy, vec3 n, float size, out vec3 c, out vec3 b, out float h){
      p /= size; dx /= size; dy /= size; vec3 a = abs(n); bool mx = a.x <= a.y && a.x <= a.z, my = !mx && a.y <= a.z;
      vec2 w = clamp((vec2(mx ? a.z : a.x, my ? a.z : a.y) - .5) / .5, .0, 1.); w = w * w * w + vec2(1e-4, 0.); w /= w.x + w.y; c = b = vec3(0.); h = 0.;
      if (w.x > .02) { vec2 q = mx ? p.xy : p.zy, qx = mx ? dx.xy : dx.zy, qy = mx ? dy.xy : dy.zy; vec3 t = textureGrad(t_rockN, q, qx, qy).rgb; vec2 m = (t.xy * 2. - 1.) * w.x; c += textureGrad(t_rock, q, qx, qy).rgb * w.x; b += mx ? vec3(m, 0.) : vec3(0., m.y, m.x); h += t.b * w.x; }
      if (w.y > .02) { vec2 q = my ? p.xy : p.xz, qx = my ? dx.xy : dx.xz, qy = my ? dy.xy : dy.xz; vec3 t = textureGrad(t_rockN, q, qx, qy).rgb; vec2 m = (t.xy * 2. - 1.) * w.y; c += textureGrad(t_rock, q, qx, qy).rgb * w.y; b += my ? vec3(m, 0.) : vec3(m.x, 0., m.y); h += t.b * w.y; }
    }
    // Três tamanhos juntos: o bloco, a massa da montanha, que quebra a repetição, e a lasca, só de perto
    void cliff(vec3 p, vec3 dx, vec3 dy, vec3 n, float far, out vec3 c, out vec3 b, out float h){
      vec3 c2, b2; float h2; stone(p + 31., dx, dy, n, 41., c2, b2, h2); c = c2; b = b2 * 1.3; h = h2; float f = 1. - smoothstep(180., 420., far);
      if (f > 0.) { vec3 c1, b1; float h1; stone(p, dx, dy, n, 9., c1, b1, h1); c = mix(c, c1 * mix(1., luma(c2) / .19, .7), f); b = mix(b, b1 * 1.25 + b2 * .8, f); h = mix(h, h1 * .65 + h2 * .35, f); }
      f = (1. - smoothstep(18., 45., far)) * uFine; if (f > 0.) { vec3 c3, b3; float h3; stone(p + 7., dx, dy, n, 2.3, c3, b3, h3); c *= mix(1., luma(c3) / .19, .55 * f); b += b3 * .6 * f; h += (h3 - .5) * .3 * f; }
    }\n`;
  // A cor da serra, pela foto de satélite e pelas camadas de chão. A beira da estrada usa a mesma conta, e por isso emenda.
  // FAR: também lê o mapa largo; só a serra precisa
  // skin: chão visto de cima no plano e de frente no íngreme, para a textura não esticar
  // Areia: a mesma conta na pista e na duna, por isso não há emenda. Ondas finas do vento perto, manchas largas longe, e a face da queda lisa
  const LAND = `vec3 sandy(vec3 P, vec3 dx, vec3 dy, vec3 n, float far, out vec3 bend){
      vec2 p = P.xz, q = mat2(.8, .6, -.6, .8) * p / 31. + .37, a = p / 7.5; float close = 1. - smoothstep(35., 190., far), slick = smoothstep(.1, .165, 1. - n.y), m1 = texture2D(t_noise, p / 53.).r, m2 = texture2D(t_noise, p / 340.).g;
      vec2 ax = dx.xz / 7.5, ay = dy.xz / 7.5, qx = mat2(.8, .6, -.6, .8) * dx.xz / 31., qy = mat2(.8, .6, -.6, .8) * dy.xz / 31.; vec3 t1 = textureGrad(t_rock, a, ax, ay).rgb, t2 = textureGrad(t_rock, q, qx, qy).rgb, c = mix(t2, t1 * mix(1., luma(t2) / .33, .5), .2 + .35 * close);
      vec2 b1 = textureGrad(t_rockN, a, ax, ay).rg * 2. - 1., b2 = textureGrad(t_rockN, q, qx, qy).rg * 2. - 1.; b2 = vec2(.8 * b2.x + .6 * b2.y, -.6 * b2.x + .8 * b2.y); vec2 b = b1 * close * (.16 + .2 * m1) + b2 * .42 * (1. - smoothstep(300., 1100., far));
      vec2 wd = vec2(.78, .626); float wp = dot(p, wd) / .62 + 2.6 * texture2D(t_noise, p / 23.).g + 1.1 * texture2D(t_noise, p / 7.).b, fine = (1. - smoothstep(.1, .42, length(vec2(dot(dx.xz, wd), dot(dy.xz, wd))) / .62)) * (1. - slick) * smoothstep(.25, .6, m1 + .25), wv = sin(wp * 6.2832); b += wd * cos(wp * 6.2832 + .5 * wv) * .2 * fine; c *= 1. + .05 * wv * fine; // ondinhas que o vento risca, só de perto e só na subida
      bend = vec3(b.x, 0., b.y) * (1. - .75 * slick);
      return mix(c, vec3(.6, .33, .15), .25 * slick) * uDirt * (.86 + .2 * m1) * (.9 + .2 * m2); }
    vec3 skin(sampler2D t, vec3 p, vec3 dx, vec3 dy, vec3 n, float size){
      p /= size; dx /= size; dy /= size; float k = smoothstep(.72, .5, abs(n.y)); vec3 c = vec3(0.); if (k < 1.) c = textureGrad(t, p.xz, dx.xz, dy.xz).rgb * (1. - k);
      if (k > 0.) { bool x = abs(n.x) > abs(n.z); c += k * textureGrad(t, x ? p.zy : p.xy, x ? dx.zy : dx.xy, x ? dy.zy : dy.xy).rgb; } return c; }
    void landAt(vec3 P, vec3 dx, vec3 dy, float far, out vec3 body, out vec3 N, out vec3 bend, out float rough, out float sun){
      vec2 w = P.xz * ${M.toFixed(1)}, p = P.xz, a = ((w - uNear.xy) / uNear.z + .5) / uNearN; float vY = P.y * ${M.toFixed(1)}, near = 1. - smoothstep(160., 1400., far), k = 1.; vec3 fn = normalize(cross(dy, dx) + 1e-7); float blur = 3. * smoothstep(.25, .6, 1. - abs(fn.y)) * near; // foto vista de cima vira listra no íngreme
      #ifdef FAR
      vec2 b = ((w - uFar.xy) / uFar.z + .5) / uFarN, e = min(a, 1. - a) * uNearN; k = smoothstep(1., 9., min(e.x, e.y)); vec4 m = texture2D(nFar, b), ph = texture2D(pFar, b); if (k > 0.) { m = mix(m, texture2D(nNear, a), k); ph = mix(ph, texture2D(pNear, a, blur), k); }
      #else
      vec4 m = texture2D(nNear, a), ph = texture2D(pNear, a, blur);
      #endif
      N.xz = (m.xy * 255. - 128.) / 127.; N.y = sqrt(max(1. - dot(N.xz, N.xz), .01)); sun = ph.a;
      if (uSand > .5) { body = sandy(P, dx, dy, N, far, bend); N = normalize(N + bend); rough = .93; return; }
      vec4 n1 = texture2D(t_noise, p / 410.), n2 = texture2D(t_noise, p / 61.); float slope = 1. - N.y, grain = n2.r - .5;
      // Pesos das camadas: pedra no íngreme, cascalho no pé e nas grotas, mato e copa onde a foto é verde, neve no alto
      float here = 1. - smoothstep(150., 700., far), veg = clamp(m.b * 1.15 + grain * .35 + uLush * .55 * here * (1. - smoothstep(.1, .3, slope)), 0., 1.), flow = m.a; vec4 g; g.x = smoothstep(.2, .46, slope + grain * .22 + (n1.g - .5) * .12); g.z = veg * (1. - g.x * .7); g.y = max(1. - g.x - g.z, 0.) + flow * .35; float scree = smoothstep(.1, .2, slope) * (1. - smoothstep(.3, .42, slope)) * smoothstep(.5, .72, n1.b * .55 + n2.b * .45 + flow * .2) * (1. - uLush * .55), crag = smoothstep(.07, .2, slope) * smoothstep(.62, .76, n1.r * .5 + n2.g * .5) * (1. - uLush * .35); g.z *= 1. - .8 * max(scree, crag); g.y += scree * .9; g.x = max(g.x, crag * .85); g.w = 0.; float snow = smoothstep(uSnow.x, uSnow.x + uSnow.y, vY + grain * 260. * ${M.toFixed(1)} + N.z * 90. * ${M.toFixed(1)}) * (1. - smoothstep(.34, .62, slope + grain * .2)); g.xyz *= uBlend;
      vec3 rc = vec3(.19), rb = vec3(0.); float rh = .5; if (g.x > .02) cliff(P, dx, dy, N, far, rc, rb, rh); float cn = skin(t_canopy, P, dx, dy, fn, 64.).r, big = texture2D(t_canopy, p.yx / 190. + .4).r, grass = uLush * (1. - smoothstep(240., 900., far)); cn = mix(cn, .3 + .34 * (n2.r * .5 + n1.g * .5) + cn * .12, .35 + .6 * grass); big = mix(big, .36 + .5 * n1.b, .5 + .45 * grass); vec3 gc = mix(skin(t_gravel, P, dx, dy, fn, 21.), skin(t_gravel, P, dx, dy, fn, 5.), 1. - smoothstep(40., 160., far)), mc = mix(skin(t_green, P, dx, dy, fn, 17.), skin(t_green, P, dx, dy, fn, 5.), 1. - smoothstep(40., 160., far));
      vec3 q = g.xyz * (vec3(rh, luma(gc) * 1.6, cn) + .3); float top = max(q.x, max(q.y, q.z)) - .22; q = max(q - top, 0.); q /= q.x + q.y + q.z;
      vec3 land = ph.rgb * uLand, tone = (rc / .3) * q.x + (gc / .26) * q.y + mix(mc / .2, vec3(cn * 1.75), .8) * q.z, own = rc * uRock * q.x + gc * uDirt * q.y + mc * uGreen * (.5 + cn) * q.z;
      if (uIce > .5) { // planalto nevado: neve em tudo, pedra só no íngreme, mata escura ao longe e o lago
        vec3 sn = mix(vec3(luma(ph.rgb)), ph.rgb, .7) * uLand, fresh = skin(t_green, P, dx, dy, fn, 27.) * uGreen * (.86 + .26 * n1.r) * (.94 + .12 * n2.g); body = mix(sn, fresh, .3 + .65 * near); body = mix(body, rc * uRock, smoothstep(.3, .7, g.x) * .75);
        body = mix(body, vec3(.05, .075, .07) + cn * .16, smoothstep(.25, .6, m.b + grain * .3) * .75 * smoothstep(120., 420., far)); float edge = flow + (n2.g - .5) * .3 + (n1.g - .5) * .2, lake = smoothstep(.42, .5, edge) * k;
        vec2 iq = p / 23.; vec3 ic = mix(textureGrad(t_gravel, iq, dx.xz / 23., dy.xz / 23.).rgb, texture2D(t_gravel, p.yx / 131. + .3).rgb, .3 + .4 * (1. - near)) * uDirt; float powder = smoothstep(.5, .68, n2.r * .55 + n1.b * .45 + (1. - smoothstep(.5, .75, edge)) * .3);
        body = mix(body, mix(ic, fresh, powder * .8), lake); rough = mix(.96, mix(.13, .8, powder), lake); bend = vec3(n2.r - .5, 0., n2.g - .5) * .35 * near * (1. - lake) + rb * smoothstep(.3, .7, g.x) * .6; N = normalize(mix(N, vec3(0., 1., 0.), lake) + bend); return;
      }
      body = land * mix(vec3(1.), tone, .35 + .5 * near); body = mix(body, own * 1.15, near * uGrit * (1. - q.z * .5) + here * q.z * uLush * .45); body *= mix(1., big * 1.6, .45 * q.z) * (.78 + .44 * n1.r);
      // Rio: a textura guarda a distância com sinal até o meio, a distância pura, a meia largura e a queda; a margem é uma curva lisa em qualquer distância
      vec4 rv = texture2D(tRiver, a) * vec4(127.5, 127.5, 15.94, 1.); rv.x -= 64.; float away = rv.y < 7. ? abs(rv.x) : rv.y, foot = length(dx.xz) + length(dy.xz), edge = away - rv.z + (n2.g - .5) * 2.6 * step(.6, rv.z), river = rv.z > .3 ? clamp(.5 - edge / max(foot, .35), 0., 1.) * k : 0., bank = rv.z > .3 ? (1. - smoothstep(0., 3.5 + n2.r * 5., edge)) * k : 0.; rough = 1.;
      #ifndef FAR
      { float c = 1. - smoothstep(.06, .22, 1. - abs(fn.y)); river *= c; bank *= c; }
      #endif
      body = mix(body, gc * vec3(.95, .93, .9), bank * .85) * (1. - .5 * bank * (1. - smoothstep(.2, 1.9, edge))); // praia de pedra, molhada junto da água
      vec2 stir = vec2(0.);
      if (river > .002) {
        // A água desce: o desenho anda no sentido da corrente em duas fases que se revezam, esticado ao longo dela
        vec2 tx = vec2(1. / uNearN.x, 0.), ty = vec2(0., 1. / uNearN.y), gr = vec2(texture2D(tRiver, a + tx).r - texture2D(tRiver, a - tx).r, texture2D(tRiver, a + ty).r - texture2D(tRiver, a - ty).r), rt = gr / max(length(gr), 1e-4), run = vec2(rt.y, -rt.x);
        float steep = clamp(rv.w * 1.6 + slope * .8, 0., 1.), speed = 2.2 + 7. * steep, f1 = fract(uTime * .45), f2 = fract(f1 + .5), mixer = abs(f1 * 2. - 1.); vec2 o1 = run * speed * f1 * 1.1, o2 = run * speed * f2 * 1.1, hop = run * (.5 + 1.1 * steep);
        #define RUN(z, k) mix(texture2D(t_noise, (p - o1) / z) * .5 + texture2D(t_noise, (p - o1 - hop * z * .07) / z) * .5, texture2D(t_noise, (p - o2) / z + k) * .5 + texture2D(t_noise, (p - o2 - hop * z * .07) / z + k) * .5, mixer)
        vec4 wa = RUN(7., .37), wb = RUN(23., .61); stir = (wa.rg * .7 + wb.gr - .85) * (.25 + .75 * near) * (.5 + steep);
        float deep = smoothstep(-.3, -3.6, edge); vec4 wc = RUN(2.6, .19); float foam = smoothstep(.55, .68, wa.b * .34 + wb.r * .36 + mix(.5, wc.g, near) * .3 + steep * .34 + .1 * smoothstep(-1.6, -.1, edge) - .06); stir += (wc.rg - .5) * .8 * near;
        vec3 water = mix(uRiver * 1.3 + gc * .16, uRiver * .55, deep) * (.8 + .5 * wa.r); water = mix(water, vec3(.8, .86, .87), foam * (.45 + .5 * steep)); body = mix(body, water, river); rough = mix(1., mix(.07, .55, foam * (.4 + .6 * steep)), river);
      }
      body = mix(body, vec3(.86, .9, .96) * (.85 + .2 * n2.g), snow); bend = rb * q.x * (1. - snow) * (.35 + .65 * near) + vec3(n2.r - .5, 0., n2.g - .5) * .5 * near * (1. - river); bend = mix(bend, vec3(stir.x, 0., stir.y) * .3, river); N = normalize(mix(N, vec3(0., 1., 0.), river * .8) + bend);
    }\n`;
  // Luz que entra na neve, na areia e no barro e sai pelo lado da sombra; e os grãos que faíscam de perto
  const SCAT = `uniform vec3 uSunD; uniform vec4 uScat; uniform float uGlint;
    vec3 scatter(vec3 n, vec3 v){ vec3 l = (viewMatrix * vec4(uSunD, 0.)).xyz; float d = dot(n, l), wrap = max((d + .55) / 1.55, 0.) - max(d, 0.), back = pow(max(dot(-v, l), 0.), 3.) * max(.35 - d * .3, 0.); return uScat.rgb * uScat.w * (wrap + back); }
    float glint(vec3 p, vec3 v, float far){ vec3 g = floor(p * 26.), h = fract(sin(vec3(dot(g, vec3(127.1, 311.7, 74.7)), dot(g, vec3(269.5, 183.3, 246.1)), dot(g, vec3(113.5, 271.9, 124.6)))) * 43758.5); vec3 m = normalize(vec3((h.x - .5) * 2., .4 + h.y * .6, (h.z - .5) * 2.)); return uGlint * smoothstep(.994, .9995, dot(m, normalize(uSunD + v))) * (1. - smoothstep(9., 26., far)); }\n`;
  // Estrada, paredão e barranco. way = (s, arco, u) em metros; mat = pesos (terra, pedra, mato, molhado);
  // dim = (sombra do canto, luz de lampião, s desde a largada, quanto já é serra)
  const strip = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  strip.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec3 way; attribute vec4 mat, dim; uniform float uHere; varying vec3 vWay, vP, vWN; varying vec4 vMat, vDim;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vWay = way; vMat = mat; vDim = vec4(dim.xy, dim.z - uHere, dim.w); vP = position / ${M.toFixed(1)}; vWN = normal;`);
    s.fragmentShader = `varying vec3 vWay, vP, vWN; varying vec4 vMat, vDim; uniform vec3 uRock, uDirt, uGreen, uLand, uBlend, uRiver; uniform vec4 uNear; uniform vec2 uNearN, uSnow; uniform float uBand, uLush, uFine, uGrit, uWorn, uIce, uSand; uniform sampler2D t_rock, t_rockN, t_gravel, t_gravelN, t_green, t_greenN, t_canopy, t_noise, uTracks, nNear, pNear, tRiver; uniform float uWet, uTime, uMask; uniform vec3 uSunC; uniform vec4 uUnder[3], uUnderK[3];
      float gSnow, gWet, gPool, gLand, gRough, gSun; vec3 gN, gRockB, gLandN;\n` + SCAT + FRAME + STONE + LAND + s.fragmentShader
      .replace('#include <color_fragment>', `
        vec2 q = vWay.xy; float n1 = texture2D(t_noise, q / 50.).r, n2 = texture2D(t_noise, q / 12.5).g, n3 = texture2D(t_noise, q / 200.).r, far = length(vViewPosition) / ${M.toFixed(1)}; vec3 dx = dFdx(vP), dy = dFdy(vP), wn = normalize(vWN);
        vec2 gq = q / mix(4., 17., uIce); vec3 gn = texture2D(t_gravelN, gq).rgb, mn = texture2D(t_greenN, q / 5.).rgb, gc = texture2D(t_gravel, gq).rgb, mc = texture2D(t_green, q / 5.).rgb;
        vec3 rc = vec3(.19), rb = vec3(0.); float rh = .5; if (vMat.y > .01) cliff(vP, dx, dy, wn, far, rc, rb, rh);
        gc = mix(gc, gc * vec3(1.12, 1.03, .9), n1) * (.8 + .5 * n3); mc *= mix(vec3(.55, .6, .5), vec3(1.15, 1.05, .8), n2); mc = mix(mc, mc * vec3(1.35, 1.1, .6), smoothstep(.55, .75, n3) * .6);
        vec2 hz = vec2((vP.x + vP.z) / 700., (vP.x - vP.z) / 420.); float bed = texture2D(t_noise, vec2(hz.x + .3, vP.y / 46.)).r * .65 + texture2D(t_noise, vec2(hz.y, vP.y / 13.)).g * .35; rc *= mix(vec3(1.), mix(vec3(.62, .6, .64), vec3(1.34, 1.24, 1.1), smoothstep(.3, .7, bed)), uBand);
        float mire = smoothstep(.3, .75, vMat.w + (n2 - .5) * .7) * step(.02, vMat.w); gc = mix(gc, gc * .35 + vec3(.06, .04, .024) * (.6 + .8 * n2), mire * .85); gn = mix(gn, vec3(gn.xy * .45 + .275, gn.z * .5), mire);
        gc *= uDirt * mix(1. + uWorn, 1. - uWorn, smoothstep(.9, 1.04, vMat.x)); mc *= uGreen; rc *= uRock; float foot = clamp(vMat.x * 1.7, 0., 1.) * step(.01, vMat.y); rc = mix(rc, rc * .45 + gc * .75, smoothstep(.1, .8, foot + (n2 - .5) * .7) * .7); // poeira da estrada no pé da pedra
        float packed = 0., powder = 0.; if (uIce > .5) { packed = vMat.w * (.75 + .4 * n1); mc = texture2D(t_green, q / 7.).rgb * uGreen * (.93 + .14 * n2) * mix(vec3(1.), vec3(.76, .83, .91), packed); powder = smoothstep(.5, .72, n1 * .5 + n2 * .5); gc = mix(mix(texture2D(t_gravel, gq).rgb, texture2D(t_gravel, q.yx / 71. + .3).rgb, .25) * uDirt, mc, powder * .6); mire = 0.; }
        vec3 w = vMat.xyz; if (uIce > .5) { w.x = smoothstep(.34, .6, vMat.x + (n2 - .5) * .45 * step(.01, vMat.x) * step(vMat.x, .99)); w.z = 1. - w.x; gn = vec3(mix(vec2(.5), gn.xy, .45), .5); rh = .3; mn.b = .5; } else { w.z += (n1 - .5) * .55 * step(.02, w.y + w.z) * (1. - w.x); float seam = min(w.x, w.y) * 2.; w.x += (n2 - .46) * 1.5 * seam + (n1 - .5) * .8 * seam; w.z += smoothstep(.5, .72, n1) * seam * .5 * uLush; } vec3 k = max(w, 0.) * (vec3(gn.b, rh * 1.1 + .1, mn.b) + .25); k.x += w.x * .2; float top = max(k.x, max(k.y, k.z)) - .16; k = max(k - top, 0.); k /= k.x + k.y + k.z;
        // Capim no meio da pista
        float au = vWay.z + (n3 - .5) * 2.2, mid = smoothstep(.7, .1, abs(au)) * smoothstep(.42, .6, n1) * k.x * uLush; k.z += mid * .32; k.x -= mid * .32;
        // Marca de pneu: o desenho se repete a cada 160 m, então só vale perto do caminhão, onde já foi limpo
        float fresh = smoothstep(-76., -56., vDim.z) * (1. - smoothstep(48., 56., vDim.z)) * mix(k.x, k.z + k.x * .3, uIce) * step(abs(vWay.z), 11.9); vec2 tv = vec2(vWay.x / 160., vWay.z / 24. + .5); vec4 tk = texture2D(uTracks, tv) * fresh;
        vec3 sandB = vec3(0.), ground = gc * k.x + rc * k.y + mc * k.z;
        if (uSand > .5) { ground = sandy(vP, dx, dy, wn, far, sandB); float dash = smoothstep(.13, .05, abs(vMat.x - .55)) * smoothstep(.04, .1, abs(fract(q.x / 5.) - .5) - .18 - .1 * n2); ground *= 1. - .42 * dash * (1. - smoothstep(60., 190., far)); k = vec3(1., 0., 0.); } // tracinhos riscados na areia marcam a beira
        diffuseColor.rgb *= vDim.x * ground;
        float water = (vMat.w + uWet * (1. - vDim.y * .6)) * (1. - uIce); gWet = clamp(water * (.55 + n2) - k.z * .35, 0., 1.);
        gPool = smoothstep(.56, .63, (1. - n1) * .62 + (1. - n2) * .26 + vMat.w * .2 + uWet * .16 - gn.b * .1) * k.x * step(.05, water);
        diffuseColor.rgb *= 1. - tk.r * .42; diffuseColor.rgb += tk.g * .03; diffuseColor.rgb *= mix(1., .48, gWet * (1. - k.z * .6)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055, .045, .034), gPool * .8);
        vec3 t = (gn * 2. - 1.) * k.x * 1.1 + (mn * 2. - 1.) * 1.2 * k.z * (1. - packed * .55); gSnow = uIce * k.x * (1. - powder * .8);
        if (fresh > .1 && far < 70.) { float h0 = tk.r - tk.g * .5; vec2 a = texture2D(uTracks, tv + vec2(1. / 3000., 0.)).rg * fresh, b = texture2D(uTracks, tv + vec2(0., 1. / 380.)).rg * fresh; t.xy += vec2(a.r - a.g * .5 - h0, b.r - b.g * .5 - h0) * 1.6; }
        t.xy = mix(t.xy, (texture2D(t_noise, q / 2. + uTime * .05).rg - .5) * .1, gPool); t.xy *= mix(1., .25, smoothstep(60., 420., far)); t.z = max(t.z, .35); gN = normalize(t); gRockB = rb * k.y * mix(1., .45, smoothstep(90., 500., far)); if (uSand > .5) { gN = normalize(vec3(mix(t.xy, vec2(0.), 1. - min(tk.r * 2., 1.)), 1.)); gRockB = sandB; }
        // A encosta vira a serra aos poucos, com uma borda quebrada pelo ruído
        gLand = smoothstep(.12, .88, vDim.w + (n2 - .5) * .5 * step(.02, vDim.w) + (n1 - .5) * .3 * step(.02, vDim.w)); gRough = gSun = 1.; gLandN = wn;
        if (gLand > .004) { vec3 body, bd; landAt(vP, dx, dy, far, body, gLandN, bd, gRough, gSun); gSun = mix(1., gSun, gLand); diffuseColor.rgb = mix(diffuseColor.rgb, body, gLand); gWet *= 1. - gLand; gPool *= 1. - gLand; } float leafy = k.z * (1. - gLand);
        // Sombra de contato: o chão escurece embaixo do caminhão, até na sombra e de noite
        float under = 1.; for (int i = 0; i < 3; i++) { vec2 o = vP.xz - uUnder[i].xy, e = abs(vec2(o.x * uUnder[i].w - o.y * uUnder[i].z, o.x * uUnder[i].z + o.y * uUnder[i].w)) - uUnderK[i].xy; float d = length(max(e, 0.)) + min(max(e.x, e.y), 0.); under *= 1. - uUnderK[i].z * smoothstep(1.3, -1.1, d); } diffuseColor.rgb *= under;
        #include <color_fragment>`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(mix(mix(.96, .42, gWet), .05, gPool), .12, gSnow), gRough, gLand);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(frameOf(normal, -vViewPosition, q) * gN + (viewMatrix * vec4(gRockB, 0.)).xyz); normal = normalize(mix(normal, (viewMatrix * vec4(gLandN, 0.)).xyz, gLand));')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= gSun; reflectedLight.directSpecular = min(reflectedLight.directSpecular * gSun, vec3(1.1));')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = 1. - .09 * (1. - uMask) * (1. - smoothstep(.1, .5, roughnessFactor));')
      .replace('#include <opaque_fragment>', 'vec3 toEye = normalize(vViewPosition); outgoingLight += uSunC * (diffuseColor.rgb * scatter(normal, toEye) * .32 * mix(1., gSun, .6) + glint(vP, normalize((vec4(toEye, 0.) * viewMatrix).xyz), far) * (uIce > .5 ? k.z + .15 : 1.) * under); outgoingLight += uSunC * diffuseColor.rgb * leafy * .07 + vDim.y * vDim.y * vec3(1.9, 1.15, .5) * diffuseColor.rgb;\n#include <opaque_fragment>');
  };
  const rockAll = strip.clone(); rockAll.side = THREE.DoubleSide; rockAll.onBeforeCompile = strip.onBeforeCompile; // pedra solta: túneis, balcões e pilares
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.2, 1.5) });
  // Folhas: cartões recortados que balançam e deixam o sol passar
  const leafHead = 'attribute vec3 leaf; varying vec3 vLeaf; uniform float uTime, uWind;\n', leafMove = `vLeaf = vec3((leaf.xy + uv * vec2(.96, .95) + vec2(.02, .004)) / 4., leaf.z);
    { vec3 o = instanceMatrix[3].xyz; float up = leaf.y > 1.5 && leaf.y < 2.5 && leaf.x < .5 ? 1. - uv.y : uv.y; float a = uTime * 1.7 + o.x * .07 + o.z * .05; transformed.xz += vec2(sin(a) + .5 * sin(a * 2.3 + uv.x * 4.), cos(a * 1.1)) * .035 * up * up * uWind; }`;
  const leaves = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true });
  leaves.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = leafHead + 'varying float vUp, vRound; uniform float uReach;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(position.x * 1.5, .25 + position.y * .75, position.z * 1.5)); // luz de copa redonda, e não de cartão').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + leafMove + ' vUp = uv.y; vRound = uv.x; transformed *= 1. - smoothstep(uReach * .8, uReach, distance(instanceMatrix[3].xz, cameraPosition.xz)); // ao longe, a mata cresce aos poucos');
    s.fragmentShader = 'varying vec3 vLeaf; varying float vUp, vRound; uniform sampler2D t_leaves; uniform vec3 uSunC;\n' + s.fragmentShader
      .replace('#include <color_fragment>', 'vec4 lf = texture2D(t_leaves, vLeaf.xy, -1.1); { vec3 flatN = cross(dFdx(vViewPosition), dFdy(vViewPosition)); lf.a *= smoothstep(.06, .3, abs(dot(flatN, vViewPosition)) / max(length(flatN) * length(vViewPosition), 1e-6)); } /* de quina, o cartão some em vez de virar uma placa */ lf.a *= smoothstep(0., .05, vUp - .1 * pow(abs(vRound * 2. - 1.), 2.) - .012 * sin(vRound * 41.)) * smoothstep(0., .07, .5 - abs(vRound - .5) - .022 * (1. + sin(vUp * 31. + vLeaf.z * 40.))) * smoothstep(0., .05, 1. - vUp - .012 * (1. + sin(vRound * 33. + vLeaf.z * 20.))); diffuseColor.a = clamp((lf.a - .4) / max(fwidth(lf.a) * 1.3, .25) + .5, 0., 1.); if (diffuseColor.a < .1) discard; diffuseColor.rgb = lf.rgb * mix(mix(vec3(.74, .82, .72), vec3(1.42, 1.26, .92), vLeaf.z), vec3(1.05), smoothstep(.45, .7, lf.b)) * (.7 + .42 * vUp);')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; // dos dois lados, a mesma luz')
      .replace('#include <opaque_fragment>', 'outgoingLight += uSunC * diffuseColor.rgb * .1 * vUp;\n#include <opaque_fragment>');
  };
  const leafShade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.4, side: THREE.DoubleSide });
  leafShade.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = leafHead + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + leafMove); s.fragmentShader = 'varying vec3 vLeaf; uniform sampler2D t_leaves;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a = texture2D(t_leaves, vLeaf.xy).a;'); };
  // Lataria, cromado, borracha e vidro num material só; a lama sobe com a corrida. O alfa avisa o desfoque para poupar os carros
  // Pintura: o = lugar na lataria (x lado, y altura, z comprimento, frente negativa). Tudo por conta, sem textura: trocar não compila nada
  const LIVERY = `
  float tri(float x){ return abs(fract(x) * 2. - 1.); } vec2 tri2(vec2 x){ return abs(fract(x + .25) * 2. - 1.); }
  vec3 livery(vec3 o, float side, vec3 base, vec3 alt, float art){
    float q = mix(o.x + 7., o.y, side), e = clamp(fwidth(q) + fwidth(o.z), .012, .3), k = 0.;
    if (art < .5) return base;
    if (art < 1.5) { float a = abs(o.x); k = mix(smoothstep(.3 - e, .3 + e, a) * (1. - smoothstep(1.02 - e, 1.02 + e, a)), smoothstep(1.34 - e, 1.34 + e, o.y) * (1. - smoothstep(1.86 - e, 1.86 + e, o.y)) + smoothstep(1.98 - e, 1.98 + e, o.y) * (1. - smoothstep(2.1 - e, 2.1 + e, o.y)), side); }
    else if (art < 2.5) { vec2 c = vec2(q, o.z) / .7, f = clamp((tri2(c * .5) - .5) / max(e * .8, .02), -1., 1.); float far = smoothstep(-5.5, 2.5, floor(c.y) * .7), s = f.x * f.y * .5 + .5; k = s * step(fract(sin(dot(floor(c), vec2(12.9, 78.2))) * 437.5) * .9, far); }
    else if (art < 3.5) { float z = o.z + 8., w = q + .22 * sin(z * 1.25) + .1 * sin(z * 2.9 + q), t = tri(w * .78), l = 2.2 + 6.4 * pow(t, 1.35) + 1.9 * tri(w * .31 + .2); float d = l - z, g = e * 3.; k = smoothstep(-g, g, d); alt = mix(alt, mix(alt, vec3(1., .78, .2), .7), smoothstep(.7 - g, .9 + g, d) * (1. - smoothstep(1.5, 3.4, d))); }
    else if (art < 4.5) { float z = o.z * .2, y = mix(abs(o.x) - 1.1, o.y - 1.72, side), b = (tri(z) - .5) * 1.5 + (tri(z * 2. + .3) - .5) * .5, w = .34 * (1. - smoothstep(3., 7.6, abs(o.z))) + .06, d = abs(y - b); k = 1. - smoothstep(w - e, w + e, d); base = mix(base, base * .35, (1. - smoothstep(w + .1 - e, w + .1 + e, d)) * (1. - k)); }
    else { float n = texture2D(t_noise, vec2(q * 1.5, o.z) * .085 + .13).r, m = texture2D(t_noise, vec2(o.z, q * 1.5) * .07 + .61).r, g = .012 + e * .03; base = mix(base, base * .32, smoothstep(.53 - g, .53 + g, m)); k = smoothstep(.55 - g, .55 + g, n); }
    return mix(base, alt, clamp(k, 0., 1.));
  }`, skin = { uBase: { value: new THREE.Color('#c5231b') }, uAlt: { value: new THREE.Color('#eceae2') }, uSkin: { value: new THREE.Vector3(0.2, 0.2, 0) }, uRim: { value: new THREE.Color('#d5d9dd') }, uRimF: { value: new THREE.Vector2(0.14, 1) } }; // uSkin: aspereza, metal e desenho
  const metal = (mud, wheel, grow, coat = { value: 0 }, tint = false, mine = false, fit = [1, 0]) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.15 }); m.customProgramCacheKey = () => `metal${!!wheel}${!!grow}${tint}${mine}`; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uMud: mud, uCoat: coat, uFit: { value: new THREE.Vector2(...fit) } }, mine ? skin : {}); s.vertexShader = 'attribute vec2 finish; varying vec2 vFin; varying vec3 vO; varying float vUp, vSide;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFin = finish; vO = position; vUp = normal.y; vSide = abs(normal.x);' + (tint ? ' vTint = tint; vArt = art;' : '') + (grow ? ' transformed *= 1. - smoothstep(uReach * .8, uReach, distance(instanceMatrix[3].xz, cameraPosition.xz));' : '')); if (grow) s.vertexShader = 'uniform float uReach;\n' + s.vertexShader; if (tint) { s.vertexShader = 'attribute vec3 tint; attribute vec4 art; varying vec3 vTint; varying vec4 vArt;\n' + s.vertexShader; s.fragmentShader = 'varying vec3 vTint; varying vec4 vArt;\n' + s.fragmentShader; }
    s.fragmentShader = 'varying vec2 vFin; varying vec3 vO; varying float vUp, vSide; uniform float uMask, uMud, uCoat, uClear; uniform vec3 uGrime, uBounce; uniform sampler2D t_noise; float gMud; vec2 gFin;\n' + (tint || mine ? LIVERY + ' uniform vec2 uFit;\n' : '') + (mine ? ' uniform vec3 uBase, uAlt, uSkin, uRim; uniform vec2 uRimF;\n' : '') + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + ' gFin = vFin;\n' + (tint || mine ? ' float coat = step(abs(vFin.x - .22), .004);' + (wheel ? '' : ' coat = max(coat, step(abs(vFin.x - .4), .004) * step(abs(vFin.y - .1), .02) * step(.5, ' + (mine ? 'uSkin.z' : 'vArt.w') + '));') + ' if (coat > .5) { ' + (mine ? 'diffuseColor.rgb = ' + (wheel ? 'uBase' : 'livery(vec3(vO.x, vO.y + uFit.y, vO.z) * uFit.x, smoothstep(.55, .8, vSide), uBase, uAlt, uSkin.z)') + '; gFin = uSkin.xy;' : 'diffuseColor.rgb = livery(vec3(vO.x, vO.y + uFit.y, vO.z) * uFit.x, smoothstep(.55, .8, vSide), vTint, vArt.rgb, vArt.w);') + ' }\n' + (mine && wheel ? ' if (abs(vFin.x - .14) < .004) { diffuseColor.rgb = uRim; gFin = uRimF; }\n' : '') : '') + ' { float n = texture2D(t_noise, vO.zy * .05 + vO.x * .03).r * .7 + texture2D(t_noise, vO.zx * .21 + vO.y * .17).g * .5; ' + (wheel ? 'float r = length(vO.yz), low = smoothstep(1.5, 2.1, r); n = texture2D(t_noise, vO.zy * .13 + vO.x * .09).r * .6 + texture2D(t_noise, vec2(atan(vO.z, vO.y) * .64 + vO.x * .2, r * .35)).g * .5; gMud = smoothstep(.34, .6, n * .6 + uMud * mix(.34, .78, low) - .06) * clamp(uMud * 2.2, 0., mix(.62, mix(.95, .72, smoothstep(2.96, 3.12, r)), low)); gMud *= 1. - uClear * smoothstep(2.9, 3.02, r) * .8;' : 'gMud = smoothstep(.5, .72, n + uMud * (1.05 - vO.y * .22) * .75 - .18) * clamp(uMud * 1.6, 0., .93); gMud = max(gMud, step(.05, vFin.x) * step(.01, uCoat) * smoothstep(.62, .9, vUp) * smoothstep(.0, .22, n + uCoat - .78) * min(.35 + uCoat, .96));') + ' diffuseColor.rgb = mix(diffuseColor.rgb, uGrime * (.6 + n * .6), gMud); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (.55 - .45 * inverseTransformDirection(normal, viewMatrix).y);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(gFin.x, .95, gMud);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gFin.y * (1. - gMud);').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = uMask;'); }; return m; };
  const paint = metal(u.uMud, false, false, u.uCoat, false, true), myTyre = metal(u.uTread, true, false, { value: 0 }, false, true), rival = metal({ value: 0.42 }, false, false, u.uCoat, true), // os robôs: a mesma lataria, cada um com a sua cor
    suits = {}, suit = (kind, fit) => suits[kind] ||= { paint: metal(u.uMud, false, false, u.uCoat, false, true, fit), rival: metal({ value: 0.42 }, false, false, u.uCoat, true, false, fit) }, // moto, quadriciclo e kart: o desenho da pintura encolhe junto
    ghost = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec3 n, e; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float k; varying vec3 n, e; void main(){ float f = pow(1. - abs(dot(normalize(n), normalize(e))), 1.4); gl_FragColor = vec4(mix(vec3(.1, .42, .75), vec3(.75, .95, 1.), f), (.2 + .62 * f) * k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), ghostZ = new THREE.MeshBasicMaterial({ colorWrite: false }),
    tyre = metal(u.uTread, true), solid = metal({ value: 0.55 }), clean = metal({ value: 0 }), firs = metal({ value: 0 }, false, true), fur = metal({ value: 0 }); fur.side = firs.side = THREE.DoubleSide; firs.envMapIntensity = 0.8; fur.envMapIntensity = 0.5;
  const firShade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); // material próprio, para o three.js não trocar de shader de sombra no meio da corrida
  // Cascata: fios de água que descem
  const water = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: u.uTime, t_noise: { value: null }, light: { value: 1 } },
    vertexShader: 'varying vec2 vUv;\n#include <fog_pars_vertex>\nvoid main(){ vUv = uv; vec3 transformed = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);\n#include <fog_vertex>\n}',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D t_noise; uniform float uTime, light;\n#include <fog_pars_fragment>\nvoid main(){ vec2 p = vUv; float w = (texture2D(t_noise, vec2(p.y * .31, .2)).r - .5) * .22, x = p.x + w, a = texture2D(t_noise, vec2(x * 1.1, p.y * .10 - uTime * .22)).r, b = texture2D(t_noise, vec2(x * 3.1 + .4, p.y * .16 - uTime * .36)).g, c = texture2D(t_noise, vec2(x * 7.3, p.y * .34 - uTime * .6)).r, e = smoothstep(.02, .3, x) * smoothstep(.98, .7, x); float d = smoothstep(.34, .62, a * .4 + b * .35 + c * .25 + (e - .6) * .3) * e; gl_FragColor = vec4(mix(vec3(.5, .58, .6), vec3(.95, .98, 1.), smoothstep(.35, .7, b * .5 + c * .5)) * light, d * .94 * smoothstep(0., .06, p.y));\n#include <fog_fragment>\n}' });

  // ---------------------------------------------------------------- céu
  const sky = { sunD: u.uSunD, top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, cover: { value: 0.5 }, uTime: u.uTime, t_noise: { value: null }, glow: { value: 1 }, stars: { value: 0 } };
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: sky, vertexShader: 'varying vec3 p; void main(){ p = position; vec4 q = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = q.xyww; }',
    fragmentShader: `varying vec3 p; uniform vec3 top, low, sunC, sunD; uniform float cover, uTime, glow, stars; uniform sampler2D t_noise; void main(){ vec3 n = normalize(p); float h = max(n.y, 0.); vec3 c = mix(low, top, pow(smoothstep(-.02, .75, h), .62)); float t = max(dot(n, sunD), 0.);
      vec2 q = n.xz / (h + .16) * .11; float a = texture2D(t_noise, q + uTime * .0012).r * .62 + texture2D(t_noise, q * 2.7 - uTime * .002).g * .28 + texture2D(t_noise, q * 7.).r * .1, d = smoothstep(.76 - cover * .4, .99 - cover * .36, a); float shade = smoothstep(.35, .9, texture2D(t_noise, q + vec2(-.018, -.014)).r);
      if (stars > 0.) { vec3 g = n * 160., i = floor(g); float h1 = fract(sin(dot(i, vec3(127.1, 311.7, 74.7))) * 43758.5); c += vec3(.8, .88, 1.) * stars * step(.985, h1) * smoothstep(.5, .1, length(fract(g) - .5)) * (.3 + .7 * fract(h1 * 977.)) * smoothstep(.02, .3, h) * (1. - d); }
      c += sunC * (pow(t, 6.) * .16 + pow(t, 60.) * .35 + pow(t, 1400.) * 14. * (1. - d * .96)) * glow; c = mix(c, mix(vec3(1.), sunC, .3) * (1.02 - shade * .34) * (.72 + .5 * pow(t, 5.)), d * smoothstep(0., .14, h) * .92); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const envs = new Map(), rts = []; let bake = null; // um gerador só para todos os climas; criar um por clima compilaria tudo de novo
  function environment(key, ground) { if (envs.has(key)) return envs.get(key); const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), skyMat), g = new THREE.Mesh(new THREE.SphereGeometry(80, 24, 12, 0, 7, Math.PI * 0.52, Math.PI / 2), new THREE.MeshBasicMaterial({ color: ground, side: THREE.BackSide, fog: false })), p = bake ||= new THREE.PMREMGenerator(R); s.add(m, g); const rt = p.fromScene(s, 0.02, 1, 200), e = rt.texture; rts.push(rt); for (const o of [m, g]) o.geometry.dispose(); g.material.dispose(); envs.set(key, e); return e; }
  function forget() { for (const t of rts.splice(0)) t.dispose(); envs.clear(); }
  // Cores e pedra de cada pista
  // grime: a sujeira da lataria é do chão de cada pista
  function bind(look = {}) { u.uGrime.value.set(...(look.grime || [0.2, 0.145, 0.09])); const on = wears(look); for (const k in on) { u['t_' + k].value = tex[on[k]]; u['t_' + k + 'N'].value = tex[on[k] + 'N']; } u.uRiver.value.set(...(look.river || [0.13, 0.17, 0.15])); u.uRock.value.set(...(look.stone || [1, 1, 1])); u.uDirt.value.set(...(look.dirt || [1, 1, 1])); u.uGreen.value.set(...(look.green || [1, 1, 1])); u.uBand.value = look.band || 0; u.uGrit.value = look.grit ?? 0.55; u.uWorn.value = look.worn ?? 0.2; u.uIce.value = look.ice ? 1 : 0; u.uSand.value = look.sand ? 1 : 0; u.uLush.value = look.lush ?? 1; u.uWind.value = look.wind || 1; SUN.set(-0.62, look.sunUp ?? 0.6, -0.5).normalize(); u.uScat.value.set(...(look.scat || [0.9, 0.6, 0.35, 0.1])); u.uGlint.value = look.glint || 0; grade.heat.value = look.heat || 0; sky.stars.value = look.stars || 0; forget(); }

  // Faróis: um cone fraco, que a névoa deixa ver
  const beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying float l; varying vec3 n, e; void main(){ l = uv.y; vec4 q = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -q.xyz; gl_Position = projectionMatrix * q; }', fragmentShader: 'varying float l; varying vec3 n, e; uniform float k; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 2.); gl_FragColor = vec4(vec3(1., .93, .78) * k * f * l * l, 0.);\n#include <colorspace_fragment>\n}' });
  function headlights(x = 2.2, y = 1.7, z = -8.1) { const geo = new THREE.CylinderGeometry(0.4, 8, 60, 20, 1, true); geo.translate(0, -30, 0); geo.rotateX(Math.PI / 2); const g = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(geo, beam); m.position.set(s * x, y, z); m.rotation.set(-0.06, -s * 0.03, 0); m.renderOrder = 3; g.add(m); } return g; }

  // ---------------------------------------------------------------- pós: brilho, desfoque, gotas na lente e cor
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const pass = (uniforms, frag) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv;\n' + frag });
  const bright = pass({ t: { value: null }, px: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) c += min(texture2D(t, vUv + (vec2(x, y) * 2. - 1.) * px).rgb, vec3(5.)); c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.8, 1.8, l), 1.); }');
  const smear = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vUv).rgb * .227; c += (texture2D(t, vUv + d * 1.38).rgb + texture2D(t, vUv - d * 1.38).rgb) * .316; c += (texture2D(t, vUv + d * 3.23).rgb + texture2D(t, vUv - d * 3.23).rgb) * .0703; gl_FragColor = vec4(c, 1.); }');
  const grade = { sat: { value: 1.1 }, warm: { value: V(1, 1, 1) }, cool: { value: V(1, 1, 1) }, expo: { value: 1 }, lens: { value: 0 }, heat: { value: 0 } };
  const final = pass({ t: { value: null }, z: { value: null }, b: { value: null }, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, blur: { value: 0 }, time: { value: 0 }, asp: { value: 1 }, vp: { value: new THREE.Matrix4() }, eye: { value: V() }, up: { value: V(0, 1, 0) }, ...grade }, `
    uniform sampler2D t, z, b; uniform mat4 inv, prev, vp; uniform float blur, time, expo, lens, asp, heat, sat; uniform vec3 warm, cool, eye, up;
    float lin(float d){ return 105000. / (70000. - d * 69998.5); } // da câmera até o ponto; perto 1,5 e longe 70000, como na câmera do jogo
    vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5); }
    vec2 drops(vec2 v, float n, float seed){ vec2 g = v * vec2(asp, 1.) * n, i = floor(g), r = h2(i + seed + floor(time * .35 + h2(i).x) * 7.); float life = fract(time * .35 + h2(i).x), s = .07 + .13 * r.x; vec2 d = fract(g) - .3 - r * .4; d.y += life * life * .12; float l = length(d * vec2(1., .82)); return r.y < lens * .55 ? d / s * smoothstep(s, s * .55, l) * smoothstep(1., .6, life) : vec2(0.); }
    vec3 aces(vec3 x){ return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main(){
      vec2 uv = vUv; if (lens > .01) { vec2 d = drops(uv, 5., 1.) + drops(uv, 9., 5.) * .7; uv -= d * .028; }
      if (heat > 0.) { float far = smoothstep(250., 1500., lin(texture2D(z, uv).r)); vec2 o = uv + vec2(sin(uv.y * 210. + time * 7.) + sin(uv.y * 97. - time * 5.), sin(uv.x * 60. + uv.y * 130. + time * 6.)) * .0011 * heat * far; if (texture2D(t, o).a > .9) uv = o; } // o ar quente treme ao longe
      vec4 c = texture2D(t, uv); vec3 col = c.rgb;
      if (blur > 0. && c.a > .9) { vec4 w = inv * vec4(vec3(uv, min(texture2D(z, uv).r, .9997)) * 2. - 1., 1.); vec4 o = prev * vec4(w.xyz / w.w, 1.); vec2 v = (uv * 2. - 1. - o.xy / o.w) * .5 * blur; float l = length(v); v *= min(l, .04) / max(l, 1e-5);
        float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5, k = 1.; for (int i = 1; i < 8; i++) { vec4 s = texture2D(t, uv + v * ((float(i) + j) / 7. - .5)); float a = step(.9, s.a); col += s.rgb * a; k += a; } col /= k; }
      // Espelho: poça, gelo e rio marcam no alfa quanto refletem; o raio anda pela imagem até bater no cenário
      float mir = c.a > .9 ? (1. - c.a) / .09 : 0.;
      if (mir > .03) {
        vec4 w = inv * vec4(vec3(uv, texture2D(z, uv).r) * 2. - 1., 1.); vec3 P = w.xyz / w.w, d = normalize(P - eye), n = mix(up, vec3(0., 1., 0.), smoothstep(150., 400., distance(P, eye))); n.xz += (h2(floor(P.xz * 3.)) - .5) * .012; n = normalize(n);
        vec3 r = reflect(d, n), q = P + n * .4; float st = .9 + .5 * h2(gl_FragCoord.xy).x, ok = 1.; vec2 at = uv;
        for (int i = 0; i < 18; i++) { q += r * st; vec4 o = vp * vec4(q, 1.); if (o.w < 1.) { ok = 0.; break; } vec3 e = o.xyz / o.w * .5 + .5; at = e.xy; if (at.x < 0. || at.x > 1. || at.y > 1. || at.y < 0.) break; float gap = o.w - lin(texture2D(z, at).r); if (gap > .15 && gap < st * 1.8 + 2.) { vec3 a = q - r * st, e2 = q; for (int k = 0; k < 5; k++) { vec3 m = (a + e2) * .5; vec4 p = vp * vec4(m, 1.); vec2 mt = p.xy / p.w * .5 + .5; if (p.w - lin(texture2D(z, mt).r) > 0.) { e2 = m; at = mt; } else a = m; } break; } st *= 1.42; }
        vec2 rim = smoothstep(vec2(0.), vec2(.09), at) * smoothstep(vec2(0.), vec2(.09), 1. - at); float fres = .1 + .9 * pow(1. - max(dot(-d, n), 0.), 4.);
        vec4 seen = texture2D(t, clamp(at, 0., 1.)); col = mix(col, min(seen.rgb, vec3(6.)), clamp(fres * mir * 1.25, 0., .85) * mix(.4, 1., step(.5, seen.a)) // o próprio caminhão aparece de leve
          * ok * rim.x * rim.y * step(0., r.y + .2));
      }
      col += texture2D(b, uv).rgb * .32; col *= expo; float g = dot(col, vec3(.25, .65, .1)); col *= mix(cool, warm, smoothstep(.02, .6, g)); col = aces(col * .82); col = max(mix(vec3(dot(col, vec3(.25, .65, .1))), col, sat), 0.);
      vec2 q = vUv - .5; col *= 1. - dot(q, q) * .42; col = pow(col, vec3(1. / 2.2)) + (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.99, 78.23))) * 43758.5) - .5) * .014; gl_FragColor = vec4(col, 1.);
    }`);
  let main = null, b1 = null, b2 = null; const prevVP = new THREE.Matrix4(), VP = new THREE.Matrix4();
  const draw = (mat, target) => { quad.material = mat; R.setRenderTarget(target); R.render(quad, quadCam); };
  function targets() { for (const t of [main, b1, b2]) t?.dispose(); main = b1 = b2 = null; if (!level) return; const half = { type: THREE.HalfFloatType }; main = new THREE.WebGLRenderTarget(W, H, { ...half, samples: level === 2 ? 4 : 2 }); main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); b1 = new THREE.WebGLRenderTarget(Math.max(W >> 2, 1), Math.max(H >> 2, 1), { ...half, depthBuffer: false }); b2 = b1.clone(); }
  return {
    get level() { return level; }, u, SUN, STONE, LAND, SPAN, strip, rockAll, bulb, leaves, leafShade, paint, myTyre, skin, rival, suit, ghost, ghostZ, tyre, firs, firShade, solid, clean, fur, water, sky, skyMat, beam, grade, SCAT, tex, tracks, environment, bind, headlights, load, dress, cut: true,
    init(r) { R = r; R.toneMapping = THREE.ACESFilmicToneMapping; },
    ready() { sky.t_noise.value = water.uniforms.t_noise.value = tex.noise; tracks.reset(); },
    // Quem faz sombra de contato no chão: lugar em metros, rumo, meia largura, meio comprimento e força
    under(i, x, z, fx, fz, w, l, k) { const c = Math.hypot(fx, fz) || 1; u.uUnder.value[i].set(x / M, z / M, fx / c, fz / c); u.uUnderK.value[i].set(w / M, l / M, k, 0); },
    floor(n) { final.uniforms.up.value.copy(n); },
    size(w, h) { w = Math.floor(w); h = Math.floor(h); if (w === W && h === H) return; W = w; H = h; targets(); },
    setLevel(l) { level = l; u.uFine.value = l ? 1 : 0; targets(); this.cut = true; },
    render(scene, cam, dt, now, calm, s) {
      u.uTime.value = calm ? 0 : now / 1000 % 1000; u.uMask.value = level ? 0 : 1; if (!level) { R.toneMappingExposure = grade.expo.value * 1.25; R.render(scene, cam); return; }
      tracks.flush(s); cam.updateMatrixWorld(); R.setRenderTarget(main); R.clear(); R.render(scene, cam); VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.cut) { prevVP.copy(VP); this.cut = false; }
      bright.uniforms.t.value = main.texture; bright.uniforms.px.value.set(1 / W, 1 / H); draw(bright, b1);
      for (const r of [1, 2.4]) { smear.uniforms.t.value = b1.texture; smear.uniforms.d.value.set(r / b1.width, 0); draw(smear, b2); smear.uniforms.t.value = b2.texture; smear.uniforms.d.value.set(0, r / b1.height); draw(smear, b1); }
      const f = final.uniforms; f.t.value = main.texture; f.z.value = main.depthTexture; f.b.value = b1.texture; f.inv.value.copy(VP).invert(); f.vp.value.copy(VP); f.eye.value.setFromMatrixPosition(cam.matrixWorld); f.prev.value.copy(prevVP); f.blur.value = calm ? 0 : Math.min(0.5 / 60 / Math.max(dt, 0.004), 1); f.time.value = now / 1000 % 100; f.asp.value = W / H; draw(final, null); prevVP.copy(VP);
    },
  };
})();
