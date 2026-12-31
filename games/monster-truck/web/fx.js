// Visual realista por cima do estilo facetado: chão com barro, marcas de pneu e poças que refletem,
// luz de fim de tarde no ambiente, fachos de luz, desfoque de movimento e cor de cinema.
// Três níveis: 0 leve (desenho direto), 1 médio (tudo menos o reflexo das poças), 2 alto.
const Fx = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MAX_AO = 8, MAX_PUD = 8, POOL_Y = 0.12;
  let R = null, level = 0, W = 1, H = 1;
  const u = {
    uNoise: { value: null }, uTracks: { value: null }, uSpan: { value: new THREE.Vector4(1, 1, 1, 1) }, uPud: { value: Array.from({ length: MAX_PUD }, () => new THREE.Vector4(0, 0, 1, 1)) }, uPudN: { value: 0 },
    uAo: { value: Array.from({ length: MAX_AO }, () => new THREE.Vector4()) }, uAoS: { value: Array.from({ length: MAX_AO }, () => V()) }, uAoN: { value: 0 },
    uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uSun: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uMask: { value: 1 },
  };

  // 1. Ruído procedural: uma textura que se repete sem emenda, somando quatro escalas
  function noise() {
    const n = 256, d = new Uint8Array(n * n * 4), ch = [0, 1].map(seed => {
      const rnd = (x, y, p) => { const v = Math.sin((x % p + p) % p * 127.1 + (y % p + p) % p * 311.7 + p * 17.3 + seed * 74.7) * 43758.5453; return v - Math.floor(v); }, f = t => t * t * (3 - 2 * t);
      return (x, y) => { let s = 0, a = 0.5; for (let p = 8; p <= 64; p *= 2, a /= 2) { const X = x / n * p, Y = y / n * p, i = Math.floor(X), j = Math.floor(Y), q = f(X - i), w = f(Y - j); s += a * ((rnd(i, j, p) * (1 - q) + rnd(i + 1, j, p) * q) * (1 - w) + (rnd(i, j + 1, p) * (1 - q) + rnd(i + 1, j + 1, p) * q) * w); } return s / 0.9375; };
    });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] = ch[0](x, y) * 255; d[k + 1] = ch[1](x, y) * 255; d[k + 3] = 255; }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  // ---------------------------------------------------------------- 2. marcas de pneu
  // Cada passada é carimbada numa textura vista de cima; o chão usa como relevo, e o barro afunda.
  const tracks = (() => {
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), N = 160, pos = new Float32Array(N * 18), uv = new Float32Array(N * 12), geo = new THREE.BufferGeometry(); let rt = null, n = 0, fade = 0;
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float a = abs(vUv.x), groove = smoothstep(.8, .62, a), tread = smoothstep(.32, .5, abs(fract(vUv.y * .62 + a * .55) - .5) * 2.); gl_FragColor = vec4(groove * (.55 + .45 * tread), smoothstep(1., .86, a) * smoothstep(.66, .84, a), 0., 1.); }' }));
    mesh.frustumCulled = false;
    const wipe = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(vec3(1.01 / 255.), 0.); }' })); wipe.frustumCulled = false;
    scene.add(wipe, mesh);
    return {
      reset(v) {
        const X = v.hx + 4, Z = v.hz + 4; rt?.dispose(); const w = level === 1 ? 1024 : 2048;
        rt = new THREE.WebGLRenderTarget(w, Math.round(w * Z / X / 4) * 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        const old = R.getRenderTarget(), c = R.getClearColor(new THREE.Color()), a = R.getClearAlpha(); R.setRenderTarget(rt); R.setClearColor(0, 1); R.clear(); R.setRenderTarget(old); R.setClearColor(c, a);
        u.uTracks.value = rt.texture; u.uSpan.value.set(X, Z, 1 / (2 * X), 1 / (2 * Z)); n = 0;
      },
      stamp(ax, az, bx, bz, half, along) {
        if (!level || n >= N) return; const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.01 || l > 14) return;
        const ox = -dz / l * half, oz = dx / l * half, s = u.uSpan.value, P = [[ax + ox, az + oz, -1, along], [ax - ox, az - oz, 1, along], [bx + ox, bz + oz, -1, along + l], [bx - ox, bz - oz, 1, along + l]];
        [0, 1, 2, 2, 1, 3].forEach((k, i) => { const q = P[k]; pos[n * 18 + i * 3] = q[0] / s.x; pos[n * 18 + i * 3 + 1] = q[1] / s.y; uv[n * 12 + i * 2] = q[2]; uv[n * 12 + i * 2 + 1] = q[3]; }); n++;
      },
      flush(dt) {
        fade += dt; wipe.visible = fade > 0.4; if (wipe.visible) fade = 0; if (!rt || (!n && !wipe.visible)) return;
        geo.setDrawRange(0, n * 6); geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true; mesh.visible = n > 0;
        const auto = R.autoClear; R.autoClear = false; R.setRenderTarget(rt); R.render(scene, cam); R.setRenderTarget(null); R.autoClear = auto; n = 0;
      },
    };
  })();

  // ---------------------------------------------------------------- 1, 3 e 4. chão
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.55 });
  ground.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position;');
    s.fragmentShader = `varying vec3 vW; uniform sampler2D uNoise, uTracks, uRefl; uniform vec4 uSpan, uPud[${MAX_PUD}], uAo[${MAX_AO}]; uniform vec3 uAoS[${MAX_AO}], uSky, uSun, uSunC; uniform int uPudN, uAoN; uniform mat4 uReflM; uniform float uTime;
      float gPool, gWet, gAo, gMark;
      float lump(vec2 p){ return texture2D(uNoise, p * .021).r * 1.1 + texture2D(uNoise, p * .11).g * .42; }
      vec2 mark(vec2 p){ return texture2D(uTracks, p * uSpan.zw + .5).rg; }
      float relief(vec2 p){ vec2 m = mark(p); return lump(p) * .62 - m.r * .62 + m.g * .3; }
    ` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 P = vW.xz; float n1 = texture2D(uNoise, P * .0065).r, n2 = texture2D(uNoise, P * .07).g; vec2 mk = mark(P); gMark = mk.r;
        gPool = 0.; for (int i = 0; i < ${MAX_PUD}; i++) { if (i >= uPudN) break; vec4 q = uPud[i]; gPool = max(gPool, 1. - length((P - q.xy) / q.zw)); }
        gPool += (n2 - .5) * .22 + (n1 - .5) * .25; gPool *= step(vW.y, 1.); gWet = smoothstep(-.22, .12, gPool); gPool = smoothstep(.1, .17, gPool);
        diffuseColor.rgb *= .8 + n1 * .32 + n2 * .16;                         // terra manchada
        diffuseColor.rgb *= 1. - gMark * .42; diffuseColor.rgb += mk.g * .035; // sulco escuro, borda clara
        diffuseColor.rgb *= mix(vec3(1.), vec3(.42, .37, .4), gWet);          // barro molhado
        gAo = 1.; for (int i = 0; i < ${MAX_AO}; i++) { if (i >= uAoN) break; vec2 d = P - uAo[i].xy, f = uAo[i].zw, l = abs(vec2(-d.x * f.y + d.y * f.x, d.x * f.x + d.y * f.y)) - uAoS[i].xy; float e = length(max(l, 0.)) + min(max(l.x, l.y), 0.); gAo *= 1. - uAoS[i].z * smoothstep(4.5, -4., e); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(.97, .3, gWet); roughnessFactor = mix(roughnessFactor, .06, gPool); roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .68), gMark * .8);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float far = smoothstep(260., 60., length(vViewPosition)), e = .32, h0 = relief(vW.xz); vec3 g = vec3(relief(vW.xz + vec2(e, 0.)) - h0, 0., relief(vW.xz + vec2(0., e)) - h0) / e * far * (1. - gPool);
          vec2 w = vW.xz * .09; g += vec3(texture2D(uNoise, w + uTime * .021).r - .5, 0., texture2D(uNoise, w.yx - uTime * .017).g - .5) * .12 * gPool;
          vec3 flatN = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, gPool)); normal = normalize(flatN - (viewMatrix * vec4(g, 0.)).xyz); }`)
      .replace('#include <opaque_fragment>', `outgoingLight *= gAo;
        { vec3 E = normalize(cameraPosition - vW); 
          // 8. luz que atravessa a poeira rente ao chão quando se olha contra o sol
          outgoingLight += uSunC * diffuseColor.rgb * pow(max(dot(-E, uSun), 0.), 6.) * .5 * gAo;
          if (gPool > .01) { vec3 N = inverseTransformDirection(normal, viewMatrix); float fr = .1 + .9 * pow(1. - max(dot(E, N), 0.), 3.); vec3 mirror = uSky;
          #ifdef MIRROR
            vec4 q = uReflM * vec4(vW.x, ${POOL_Y}, vW.z, 1.); mirror = texture2D(uRefl, q.xy / q.w + N.xz * .22).rgb;
          #endif
            outgoingLight = mix(outgoingLight, mirror * .95, gPool * clamp(fr, 0., .88) * mix(.6, 1., gAo)); } }
        #include <opaque_fragment>`);
  };
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true });

  // Pintura dos carros: lataria reflete o céu, borracha não. O canal alfa avisa o desfoque para poupar os carros.
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.05, envMapIntensity: 0.9 });
  paint.onBeforeCompile = s => {
    s.uniforms.uMask = u.uMask; s.fragmentShader = 'uniform float uMask;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float shine = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); float roughnessFactor = mix(.92, roughness, smoothstep(.07, .2, shine));')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = uMask;');
  };

  // ---------------------------------------------------------------- 5. céu de fim de tarde como luz ambiente
  const envs = {};
  function environment(place) {
    if (envs[place.name]) return envs[place.name];
    const s = new THREE.Scene(), m = place.mood, dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(m.sky[0]) }, b: { value: new THREE.Color(m.sky[1]) }, c: { value: new THREE.Color(m.sky[2]) }, g: { value: new THREE.Color(m.dirt[0]).multiplyScalar(0.5) }, d: { value: V(...m.from).normalize() }, k: { value: new THREE.Color(m.sun) } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 p; uniform vec3 a, b, c, g, d, k; void main(){ vec3 n = normalize(p); float h = n.y; vec3 s = h < 0. ? g : mix(mix(c, b, smoothstep(0., .3, h)), a, smoothstep(.25, .9, h)); float t = max(dot(n, d), 0.); s += k * (pow(t, 900.) * 60. + pow(t, 24.) * 1.4 + pow(t, 4.) * .35); gl_FragColor = vec4(s, 1.); }' }));
    s.add(dome); const p = new THREE.PMREMGenerator(R), e = p.fromScene(s, 0, 1, 200).texture; p.dispose(); return envs[place.name] = e;
  }

  // ---------------------------------------------------------------- 10. fachos de luz
  const beam = (color, power) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, k: { value: power }, uNoise: u.uNoise, uTime: u.uTime },
    vertexShader: 'varying float l; varying vec3 n, e, w; void main(){ l = uv.y; vec4 q = modelViewMatrix * vec4(position, 1.); w = (modelMatrix * vec4(position, 1.)).xyz; n = normalMatrix * normal; e = -q.xyz; gl_Position = projectionMatrix * q; }',
    fragmentShader: 'varying float l; varying vec3 n, e, w; uniform vec3 c; uniform float k, uTime; uniform sampler2D uNoise; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 2.2), d = texture2D(uNoise, w.xz * .012 + w.y * .009 + uTime * .013).r; gl_FragColor = vec4(c * k * f * l * l * (.45 + d) , 0.);\n#include <colorspace_fragment>\n}' });
  const headMat = beam('#ffe9b8', 0.34), lampMat = beam('#ffe2ae', 0.16), cone = (r0, r1, len) => { const g = new THREE.CylinderGeometry(r0, r1, len, 20, 1, true); g.translate(0, -len / 2, 0); return g; }, headGeo = cone(0.35, 7, 46); headGeo.rotateX(-Math.PI / 2 * -1);
  function headlights() { const g = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(headGeo, headMat); m.position.set(s * 2.3, 1.1, -8); m.rotation.set(-0.05, -s * 0.05, 0); m.renderOrder = 3; g.add(m); } g.userData.beam = true; return g; }
  function floodBeams(list) { const g = new THREE.Group(), geo = cone(9, 44, 170); for (const [from, to] of list) { const m = new THREE.Mesh(geo, lampMat); m.position.copy(from); m.quaternion.setFromUnitVectors(V(0, -1, 0), to.clone().sub(from).normalize()); m.renderOrder = 3; g.add(m); } g.userData.beam = true; return g; }

  // ---------------------------------------------------------------- 7. reflexo plano nas poças
  const mirror = new THREE.PerspectiveCamera(), clip = new THREE.Plane(), q4 = new THREE.Vector4(); let reflRT = null, flip = 0;
  function reflect(scene, cam, hide) {
    if (!u.uPudN.value) return; // só se alguma poça estiver à vista
    let near = false; const p = V(); for (let i = 0; i < u.uPudN.value; i++) { const a = u.uPud.value[i]; p.set(a.x, 0, a.y); if (p.distanceTo(cam.position) > 260) continue; if (p.distanceTo(cam.position) < 40) { near = true; break; } p.project(cam); if (p.z < 1 && Math.abs(p.x) < 1.6 && Math.abs(p.y) < 1.6) { near = true; break; } } if (!near) return;
    const y = 2 * POOL_Y, dir = cam.getWorldDirection(V()), at = cam.position.clone().add(dir);
    mirror.position.set(cam.position.x, y - cam.position.y, cam.position.z); mirror.up.set(0, 1, 0).applyQuaternion(cam.quaternion); mirror.up.y *= -1; mirror.lookAt(at.x, y - at.y, at.z); mirror.near = cam.near; mirror.far = cam.far; mirror.updateMatrixWorld(); mirror.projectionMatrix.copy(cam.projectionMatrix); mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
    u.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    // Corta tudo abaixo da água com um plano de corte inclinado
    clip.set(V(0, 1, 0), -POOL_Y).applyMatrix4(mirror.matrixWorldInverse); const c = q4.set(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant), m = mirror.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    for (const o of hide) o.visible = false; const auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setRenderTarget(reflRT); R.clear(); R.render(scene, mirror); R.setRenderTarget(null); R.shadowMap.autoUpdate = auto; for (const o of hide) o.visible = true;
  }

  // ---------------------------------------------------------------- 11 e 12. desfoque, brilho e cor
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const pass = (uniforms, frag) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vUv;\n' + frag });
  const bright = pass({ t: { value: null }, px: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) c += min(texture2D(t, vUv + (vec2(x, y) * 2. - 1.) * px).rgb, vec3(6.)); c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.95, 1.9, l), 1.); }');
  const smear = pass({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, vUv).rgb * .227; c += (texture2D(t, vUv + d * 1.38).rgb + texture2D(t, vUv - d * 1.38).rgb) * .316; c += (texture2D(t, vUv + d * 3.23).rgb + texture2D(t, vUv - d * 3.23).rgb) * .0703; gl_FragColor = vec4(c, 1.); }');
  const final = pass({ t: { value: null }, z: { value: null }, b: { value: null }, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, blur: { value: 0 }, warm: { value: V(1, 1, 1) }, cool: { value: V(1, 1, 1) }, time: { value: 0 } }, `
    uniform sampler2D t, z, b; uniform mat4 inv, prev; uniform float blur, time; uniform vec3 warm, cool;
    void main(){
      vec4 c = texture2D(t, vUv); vec3 col = c.rgb;
      if (blur > 0. && c.a > .9) {
        vec4 w = inv * vec4(vec3(vUv, texture2D(z, vUv).r) * 2. - 1., 1.); vec4 o = prev * vec4(w.xyz / w.w, 1.); vec2 v = (vUv * 2. - 1. - o.xy / o.w) * .5 * blur; float l = length(v); v *= min(l, .045) / max(l, 1e-5);
        float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5, k = 1.; for (int i = 1; i < 8; i++) { vec4 s = texture2D(t, vUv + v * ((float(i) + j) / 7. - .5)); float a = step(.9, s.a); col += s.rgb * a; k += a; } col /= k;
      }
      col += texture2D(b, vUv).rgb * .55;
      col *= 1.34; float m = max(col.r, max(col.g, col.b)); col *= m > .72 ? (.72 + .28 * (1. - exp(-(m - .72) / .28 * .62))) / m : 1.; // só o clarão é comprimido
      float g = dot(col, vec3(.25, .65, .1)); col *= mix(cool, warm, smoothstep(.03, .6, g)); col = mix(vec3(g), col, 1.1);          // sombra fria, luz quente
      col = max(col, 0.); col = mix(col, col * col * (3. - 2. * col), .16);
      vec2 q = vUv - .5; col *= 1. - dot(q, q) * .55;
      col = pow(col, vec3(1. / 2.2)) + (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.99, 78.23))) * 43758.5) - .5) * .012;
      gl_FragColor = vec4(col, 1.);
    }`);
  let main = null, b1 = null, b2 = null; const prevVP = new THREE.Matrix4(), VP = new THREE.Matrix4();
  function draw(mat, target) { quad.material = mat; R.setRenderTarget(target); R.render(quad, quadCam); }
  function targets() {
    for (const t of [main, b1, b2, reflRT]) t?.dispose(); main = b1 = b2 = reflRT = null; if (!level) return;
    const half = { type: THREE.HalfFloatType }; main = new THREE.WebGLRenderTarget(W, H, { ...half, samples: level === 2 ? 4 : 2 }); main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    const w = Math.max(W >> 2, 1), h = Math.max(H >> 2, 1); b1 = new THREE.WebGLRenderTarget(w, h, { ...half, depthBuffer: false }); b2 = b1.clone();
    if (level === 2) { reflRT = new THREE.WebGLRenderTarget(Math.max(W >> 1, 1), Math.max(H >> 1, 1), half); u.uRefl.value = reflRT.texture; }
  }
  return {
    get level() { return level; }, u, paint, headlights, floodBeams, tracks, environment,
    init(renderer) { R = renderer; u.uNoise.value = noise(); },
    size(w, h) { w = Math.floor(w); h = Math.floor(h); if (w === W && h === H) return; W = w; H = h; targets(); },
    setLevel(l, place) { level = l; targets(); const d = l === 2 ? { MIRROR: '' } : {}; ground.defines = { STANDARD: '', ...d }; ground.needsUpdate = true; if (place) this.enter(place); },
    enter(place) { // chegou num lugar novo, ou mudou o nível
      const v = place.v, m = place.mood; (v.puddles || []).slice(0, MAX_PUD).forEach((p, i) => u.uPud.value[i].set(...p)); u.uPudN.value = (v.puddles || []).length;
      u.uSun.value.set(...m.from).normalize(); u.uSunC.value.set(m.sun); u.uSky.value.set(m.sky[1]).lerp(new THREE.Color(m.sky[2]), 0.4); final.uniforms.warm.value.set(...m.warm); final.uniforms.cool.value.set(...m.cool);
      tracks.reset(v); place.ground.forEach(g => { g.material = level ? ground : plain; }); place.group.traverse(o => { if (o.userData.beam) o.visible = level > 0; }); this.cut = true;
    },
    // 4. sombra de contato: list = [{ x, z, fx, fz, w, l, k }]
    contact(list) { u.uAoN.value = Math.min(list.length, MAX_AO); list.slice(0, MAX_AO).forEach((o, i) => { u.uAo.value[i].set(o.x, o.z, o.fx, o.fz); u.uAoS.value[i].set(o.w, o.l, o.k); }); },
    render(scene, cam, place, dt, now, calm) {
      u.uTime.value = calm ? 0 : now / 1000; u.uMask.value = level ? 0 : 1;
      if (!level) { R.render(scene, cam); return; }
      tracks.flush(dt); cam.updateMatrixWorld(); if (level === 2) reflect(scene, cam, place.unmirrored);
      R.setRenderTarget(main); R.clear(); R.render(scene, cam);
      VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.cut) { prevVP.copy(VP); this.cut = false; }
      bright.uniforms.t.value = main.texture; bright.uniforms.px.value.set(1 / W, 1 / H); draw(bright, b1);
      for (const r of [1, 2.2]) { smear.uniforms.t.value = b1.texture; smear.uniforms.d.value.set(r / b1.width, 0); draw(smear, b2); smear.uniforms.t.value = b2.texture; smear.uniforms.d.value.set(0, r / b1.height); draw(smear, b1); }
      const f = final.uniforms; f.t.value = main.texture; f.z.value = main.depthTexture; f.b.value = b1.texture; f.inv.value.copy(VP).invert(); f.prev.value.copy(prevVP); f.blur.value = calm ? 0 : Math.min(0.55 / 60 / Math.max(dt, 0.004), 1); f.time.value = now % 100; draw(final, null);
      prevVP.copy(VP);
    },
  };
})();
