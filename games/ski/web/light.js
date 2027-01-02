// Luz, céu e neblina iguais para tudo, mais as peças usadas por quem constrói o cenário.
const makeLight = (world, renderer) => {
  const S = world.sun, v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(',')})`, sunDir = new THREE.Vector3(S.x, S.y, S.z);
  const SKY = `
    const vec3 SUN = ${v3([S.x, S.y, S.z])};
    vec3 skyColor(vec3 d){ float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0); vec3 c = mix(vec3(0.80,0.72,0.74), vec3(0.30,0.43,0.66), 1.0 - exp(-h * 2.6)); return c + vec3(1.0,0.62,0.36) * (pow(s, 5.0) * 0.26 + pow(s, 48.0) * 0.5); }
    vec3 mist(vec3 c, vec3 eye, vec3 p){ vec3 d = p - eye; float l = length(d); d /= l; float low = exp(-max(min(p.y, eye.y) - 40.0, 0.0) * 0.0035); float f = 1.0 - exp(-l * (0.00016 + 0.00030 * low)); return mix(c, skyColor(vec3(d.x, max(d.y, 0.0) * 0.6 + 0.02, d.z)), f); }`;
  const SUNLIGHT = [1.90, 1.32, 0.90], AMBIENT = [0.150, 0.210, 0.375];

  const tex = (data, w, format, type, o) => Object.assign(new THREE.DataTexture(data, w, w, format, type), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true }, o);
  const look = tex(world.look, world.N, THREE.RGBAFormat, THREE.UnsignedByteType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  // ruído que se repete sem emenda: R ondas largas, G grão fino, B veios, A pontos soltos para o brilho
  const noise = (() => {
    const n = 512, d = new Uint8Array(n * n * 4), rnd = (i, j, p, s) => { i = (i % p + p) % p; j = (j % p + p) % p; let h = Math.imul(i + s * 57, 374761393) + Math.imul(j + s * 131, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
    const val = (x, y, p, s) => { x *= p; y *= p; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = rnd(i, j, p, s), b = rnd(i + 1, j, p, s), c = rnd(i, j + 1, p, s), e = rnd(i + 1, j + 1, p, s); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, q = (j * n + i) * 4, f = (p, s) => val(x, y, p, s) * 0.5 + val(x, y, p * 2, s + 1) * 0.27 + val(x, y, p * 4, s + 2) * 0.15 + val(x, y, p * 8, s + 3) * 0.08; d[q] = f(8, 1) * 255; d[q + 1] = f(40, 7) * 255; d[q + 2] = (1 - Math.abs(f(10, 13) * 2 - 1) * 2.2) * 255; d[q + 3] = rnd(i, j, n, 21) * 255; }
    return tex(d, n, THREE.RGBAFormat, THREE.UnsignedByteType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  })();

  // inclinação já pronta do ruído (RG: ondas largas, BA: grão fino), para o chão ler uma vez em vez de quatro
  const slope = (() => { const n = 512, d = noise.image.data, o = new Uint8Array(n * n * 4), k = 7, at = (i, j, c) => d[((j & 511) * n + (i & 511)) * 4 + c]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j * n + i) * 4; for (const c of [0, 1]) { o[q + c * 2] = Math.min(Math.max(127.5 + (at(i + k, j, c) - at(i - k, j, c)) * 0.75, 0), 255); o[q + c * 2 + 1] = Math.min(Math.max(127.5 + (at(i, j + k, c) - at(i, j - k, c)) * 0.75, 0), 255); } } return tex(o, n, THREE.RGBAFormat, THREE.UnsignedByteType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }); })();

  const shared = { uSlope: { value: slope }, uLook: { value: look }, uNoise: { value: noise }, uSize: { value: world.size }, uFocus: { value: new THREE.Vector3() }, uSkier: { value: new THREE.Vector3() }, uNear: { value: 150 }, uTime: { value: 0 } };
  // materiais prontos do three ganham a mesma neblina e a sombra que os morros fazem
  const lit = (mat, { far = false, fade = false, sway = false, gate = false } = {}) => {
    mat.fog = false; mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, shared);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vCut; uniform vec3 uFocus, uSkier; uniform float uNear, uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vCut = 0.0;
        #ifdef USE_INSTANCING
          vec3 base = instanceMatrix[3].xyz;
          ${far ? 'transformed *= step(uNear, distance(base.xz, uFocus.xz));' : ''}
          ${sway ? 'transformed.x += sin(uTime * 1.3 + base.x) * 0.012 * position.y;' : ''}
          ${fade ? 'vec2 cs = uSkier.xz - cameraPosition.xz; float tt = clamp(dot(base.xz - cameraPosition.xz, cs) / dot(cs, cs), 0.0, 0.93); vCut = 1.0 - smoothstep(2.2, 4.2, distance(base.xz, cameraPosition.xz + cs * tt));' : ''}
        #endif`).replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 ww = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          ww = instanceMatrix * ww;
        #endif
        vAt = (modelMatrix * ww).xyz; ${gate ? 'vCut = 1.3 * (1.0 - smoothstep(9.0, 15.0, distance(vAt, cameraPosition)));' : ''} }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying float vCut; uniform sampler2D uLook; uniform float uSize;${SKY}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vCut > 0.0) { vec2 g = mod(floor(gl_FragCoord.xy), 4.0); float b = mod(g.x * 2.0 + g.y * 3.0 + mod(g.x + g.y, 2.0) * 5.0, 16.0) / 16.0; if (b < vCut * 0.82) discard; }`)
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= smoothstep(0.3, 0.7, texture2D(uLook, vAt.xz / uSize).b);'))
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mist(gl_FragColor.rgb, cameraPosition, vAt);\n#include <tonemapping_fragment>');
    };
    mat.customProgramCacheKey = () => `lit${far}${fade}${sway}${gate}`; return mat;
  };

  // ---------------------------------------------------------------- peças: junta formas coloridas numa malha só
  const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const merge = parts => {
    const P = [], N = [], C = [], c = new THREE.Color(), p = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const [geo, color, m] of parts) { const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, b = g.attributes.normal, k = g.attributes.color; if (m) nm.getNormalMatrix(m); if (color != null) c.set(color); for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); if (m) p.applyMatrix4(m); P.push(p.x, p.y, p.z); p.fromBufferAttribute(b, i); if (m) p.applyMatrix3(nm).normalize(); N.push(p.x, p.y, p.z); k && color == null ? C.push(k.getX(i), k.getY(i), k.getZ(i)) : C.push(c.r, c.g, c.b); } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return o;
  };
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), rod = (r, h, n = 6, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
  // haste entre dois pontos
  const between = (a, b, r, n = 6, r2 = r) => { const d = new THREE.Vector3().subVectors(b, a), g = rod(r, d.length(), n, r2); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const c = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5); g.translate(c.x, c.y, c.z); return g; };

  const sun = new THREE.DirectionalLight(new THREE.Color(...SUNLIGHT), Math.PI), sky = new THREE.HemisphereLight(new THREE.Color(0.30, 0.37, 0.60), new THREE.Color(0.42, 0.37, 0.44), Math.PI);
  sun.castShadow = true; Object.assign(sun.shadow, { bias: -0.0005, normalBias: 0.04, radius: 2.2 }); const cam = sun.shadow.camera; cam.left = cam.bottom = -58; cam.right = cam.top = 58; cam.near = 1; cam.far = 420; sun.shadow.mapSize.set(2048, 2048);
  const snap = new THREE.Vector3(), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize(), up = new THREE.Vector3().crossVectors(sunDir, right);
  const follow = p => { const t = 116 / sun.shadow.mapSize.x, a = Math.round(p.dot(right) / t) * t, b = Math.round(p.dot(up) / t) * t; snap.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(sunDir, p.dot(sunDir)); sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(sunDir, 210); sun.target.updateMatrixWorld(); shared.uFocus.value.copy(p); };
  return { sun, sky, sunDir, SKY, SUNLIGHT, AMBIENT, shared, look, noise, lit, merge, M, box, rod, between, follow, v3, tex };
};
