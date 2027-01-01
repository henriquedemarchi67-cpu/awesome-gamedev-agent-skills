// Estrada da Morte: direção, quedas, ônibus, pedras, câmera, sons e telas.
// Números em settings.js, traçado em road.js, física em physics.js, cenário em world.js, imagem em fx.js, modelos em truck.js.
(async () => {
  const $ = id => document.getElementById(id), P = Physics, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cfg = Settings, { M, LENGTH, stages, gaps, slides, rocks: rockSites, falls: waterfalls, level: roadY, left, right, locate } = Road;
  const { clamp, lerp } = THREE.MathUtils, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, rand = (a, b) => a + Math.random() * (b - a), app = $('app'), root = document.documentElement;
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, meters = v => Math.round(v).toLocaleString('pt-BR');

  // ---------------------------------------------------------------- progresso neste navegador; o que era do estádio fica guardado
  const KEY = 'monster-truck-maluco', save = { tune: {}, mute: false, quality: 'auto', road: { best: {}, last: 0 } };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* sem armazenamento */ }
  if (!save.road || typeof save.road.best !== 'object') save.road = { best: {}, last: 0 }; if (!['auto', 0, 1, 2].includes(save.quality)) save.quality = 'auto';
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* segue sem salvar */ } };
  const KNOBS = [['speed', 'Velocidade', 0.6, 1.6], ['accel', 'Arrancada', 0.5, 2], ['turn', 'Força da curva', 0.5, 1.8], ['grip', 'Aderência', 0.4, 1.6], ['gravity', 'Gravidade', 0.5, 1.8], ['camera', 'Distância da câmera', 0.6, 1.6]], tune = {};
  for (const [k, , lo, hi] of KNOBS) tune[k] = clamp(+save.tune?.[k] || 1, lo, hi);

  // ---------------------------------------------------------------- cena
  let renderer; const say = t => { $('start').textContent = t; };
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { return say('Este aparelho não abre jogos 3D'); }
  let ratio = Math.min(devicePixelRatio, 1.75), level = save.quality === 'auto' ? (matchMedia('(pointer:coarse)').matches ? 1 : 2) : save.quality; const autoLevel = level;
  renderer.setPixelRatio(ratio); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false; Fx.init(renderer); Fx.setLevel(level);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 1.5, 16000), hemi = new THREE.HemisphereLight('#cfe0ea', '#4a5a38', 1.5), sun = new THREE.DirectionalLight('#fff', 3), S = 150;
  scene.fog = new THREE.FogExp2('#ccd', 0.0004); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.5; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 900 }); scene.add(hemi, sun, sun.target);
  await Fx.load(p => say(`Carregando ${Math.round(p * 70)}%`)); Fx.ready(); const breathe = () => new Promise(r => setTimeout(r, 20));
  if (document.fonts) await Promise.race([document.fonts.load('800 84px Overpass'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  say('Montando a serra'); await breathe(); World.build(); scene.add(World.group); say('Montando o caminhão'); await breathe();

  // ---------------------------------------------------------------- caminhão
  const mesh = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
  const me = (() => { const g = new THREE.Group(), wheel = Truck.wheel(), axle = Truck.axle(), wheels = P.HUBS.map(h => { const w = new THREE.Object3D(); w.position.set(h.x, h.y - 1.4, h.z); w.rotation.order = 'YXZ'; return w; }), axles = [-5.2, 5.2].map(z => { const a = new THREE.Object3D(); a.position.set(0, -2.4, z); return a; }), many = (geo, list) => { const m = new THREE.InstancedMesh(geo, Fx.paint, list.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return { m, list }; }, parts = [many(wheel, wheels), many(axle, axles)], lights = Fx.headlights(); g.add(mesh(Truck.body(), Fx.paint), lights); scene.add(g); const o = Road.pose(20 * M); return { g, wheels, axles, parts, lights, b: P.body(o.p, o.yaw), p0: o.p.clone(), q0: new THREE.Quaternion(), roll: 0, steer: 0 }; })();
  let camReady = false, here = { s: 0, u: 0 }; const prints = new Map();
  function warp(pose) { Object.assign(me.b, P.body(pose.p, pose.yaw)); me.p0.copy(me.b.p); me.q0.copy(me.b.q); me.steer = 0; camReady = false; prints.clear(); Fx.tracks.reset(); const q = locate(me.b.p.x, me.b.p.z); here = { s: q.s, u: q.u }; World.update(q.s, me.b.p, true); }

  // ---------------------------------------------------------------- pedras e ônibus
  const physics = Road.physics, boulderGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 4), a = g.attributes.position, v = V(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const f = 0.82 + 0.2 * Math.sin(v.x * 3.1 + v.y * 2.3) * Math.cos(v.z * 2.7 + 1) + 0.1 * Math.sin(v.x * 7 + v.z * 6) + 0.06 * Math.sin(v.y * 13 + v.x * 9); a.setXYZ(i, v.x * f, v.y * f * 0.86, v.z * f); } g.computeVertexNormals(); return g; })(), boulderMat = (() => { const two = t => { const c = t.clone(); c.repeat.set(3, 1.5); c.needsUpdate = true; return c; }; return new THREE.MeshStandardMaterial({ map: two(Fx.tex.rock), normalMap: two(Fx.tex.rockN), roughness: 0.95 }); })();
  const still = [], rolling = [], piles = []; const stone = (s, u, r) => { const p = Road.point(s, u), y = Road.profile(s, u), m = mesh(boulderGeo, boulderMat); m.position.set(p.x, y + r * 0.45, p.z); m.rotation.set(s, u, s * 2); m.scale.setScalar(r); scene.add(m); return { m, s, u, r }; };
  rockSites.forEach((o, i) => { const s = o.s; for (const [ds, u, r] of [[10 * M, right(s + 10 * M) - 1.8, 3.6], [13.5 * M, right(s + 13.5 * M) - 3.6, 1.8], [7.5 * M, right(s + 7.5 * M) - 1, 2.6]]) { const p = Road.point(s + ds, u), y = Road.profile(s + ds, u); piles.push(World.placed(s + ds, V(p.x, y + r * 0.45, p.z), new THREE.Euler(s + ds, u, (s + ds) * 2), r)); still.push({ s: s + ds, x: p.x, z: p.z, y: y + r * 0.45 - r, r: r * 0.92, h: r * 1.5, kind: 'stone' }); } const k = stone(s - 14 * M, 0, 4.4 + Road.hash(i) * 1.6); k.m.visible = false; rolling.push({ ...k, state: 'wait', v: V(), site: s - 14 * M }); }); World.crowd(boulderGeo, boulderMat, piles, true);
  const busGeo = Truck.bus(), buses = Road.buses.map(o => { const m = mesh(busGeo, Fx.solid); scene.add(m); return { m, home: o.s, parked: o.parked, s: o.s, v: 0, go: false, honk: 0, sh: null }; });
  function busPlace(o) { const u = right(o.s) - 6.6, p = Road.point(o.s, u), f = 13, ya = Road.profile(clamp(o.s + f, 0, LENGTH), u), yb = Road.profile(clamp(o.s - f, 0, LENGTH), u); o.m.position.set(p.x, (ya + yb) / 2 + 0.05, p.z); o.m.rotation.order = 'YXZ'; const yaw = Road.heading(o.s) + Math.PI; o.m.rotation.set(Math.atan2(yb - ya, f * 2), yaw, 0); o.sh = { x: p.x, z: p.z, fx: -Math.sin(yaw), fz: -Math.cos(yaw), w: 4.5, l: 15.4 }; }
  function resetWorld() { for (const r of rolling) { r.state = 'wait'; r.m.visible = false; } for (const o of buses) { o.s = o.parked ? o.home : o.home + 52 * M; o.v = 0; o.go = false; busPlace(o); } } resetWorld();
  // Empurra o caminhão para fora de algo que não cede
  function shove(n, depth, px, pz, vx = 0, vz = 0, give = 1.25) { const b = me.b; b.p.x += n.x * depth; b.p.z += n.z * depth; const vn = (b.v.x - vx) * n.x + (b.v.z - vz) * n.z; if (vn >= 0) return 0; b.v.x -= n.x * vn * give; b.v.z -= n.z * vn * give; b.w.y += clamp(((pz - b.p.z) * n.x - (px - b.p.x) * n.z) * -vn * 0.006, -2, 2); return -vn; }
  function traffic(dt, s) {
    const b = me.b, flat = P.flat(b, P.BOX); physics.solids = still.filter(o => Math.abs(o.s - s) < 60 * M);
    for (const o of buses) {
      const d = o.s - s; o.m.visible = Math.abs(d) < 900 * M && World.visibleAt(o.s); if (Math.abs(d) > 260 * M) continue;
      if (!o.parked && !o.go && d > 0 && d < 190 * M) { o.go = true; horn(0.35); } const want = o.go && o.s > o.home - 52 * M && !(d > 0 && d < 9 * M && Math.abs(b.v.length()) < 6) ? 24 : 0; o.v += clamp(want - o.v, -30 * dt, 12 * dt); if (o.v > 0.01) { o.s -= o.v * dt; busPlace(o); }
      o.honk -= dt; if (o.go && d > 0 && d < 60 * M && o.honk < 0 && o.v > 5) { horn(0.8); o.honk = 2.6; }
      if (Math.abs(d) > 20 * M) continue; const c = P.boxes(flat, o.sh), dy = b.p.y - 4.6 - o.m.position.y; if (!c || dy > 11) continue;
      if (dy > 8) { b.p.y += (11 - dy) * 0.3; b.v.y = Math.max(b.v.y, 0); b.grounded = Math.max(b.grounded, 1); continue; }
      const hard = shove({ x: -c.x, z: -c.z }, c.depth, c.px, c.pz, o.sh.fx * o.v, o.sh.fz * o.v); o.v *= 0.9; if (hard > 6) { bang(hard); if (o.honk < 1.8) { horn(0.9); o.honk = 2.4; } }
    }
    for (const r of rolling) {
      const d = r.site - s;
      if (r.state === 'wait') { if (run && !run.wait && d > 30 * M && d < 30 * M + Math.max(b.v.length(), 30) * 1.15) { r.state = 'roll'; const h = World.crest(r.site) * 0.8, p = Road.point(r.site, World.wallU(r.site, h) - 3); r.p = V(p.x, roadY(r.site) + h, p.z); const t = Road.heading(r.site); r.v.set(-Math.cos(t) * 9, -6, Math.sin(t) * 9); r.m.visible = true; rumble(1.6); for (let i = 0; i < 16; i++) puff(r.p, V(rand(-8, 8), rand(-6, 6), rand(-8, 8)), rand(5, 11), rand(1, 1.8), '#a89c86', 0.5); } continue; }
      if (r.state === 'gone') continue; r.v.y -= 90 * dt; r.p.addScaledVector(r.v, dt); const q = locate(r.p.x, r.p.z), y = Road.profile(q.s, q.u) + r.r * 0.8, t = Road.heading(q.s), ox = -Math.cos(t), oz = Math.sin(t);
      if (r.p.y < y && q.u < right(q.s) + 4) { if (r.v.y < -14) { bang(Math.min(-r.v.y, 60) * clamp(1 - Math.abs(d) / (120 * M), 0, 1) * 0.7, true); for (let i = 0; i < 12; i++) puff(V(r.p.x, y - r.r, r.p.z), V(rand(-14, 14), rand(2, 9), rand(-14, 14)), rand(4, 9), rand(0.7, 1.3), '#9c8c74', 0.55); chips(r.p, 7); } r.p.y = y; r.v.y = Math.abs(r.v.y) * 0.32; const out = r.v.x * ox + r.v.z * oz; r.v.x += ox * (21 - out) * 0.5; r.v.z += oz * (21 - out) * 0.5; } else if (q.u > right(q.s) - 2) { r.v.x += ox * 30 * dt; r.v.z += oz * 30 * dt; }
      const w = r.v.length(); if (w > 1) r.m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(r.v.z, 0, -r.v.x).normalize(), w / r.r * dt)); r.m.position.copy(r.p);
      if (Math.abs(b.p.y - r.p.y) < r.r + 5) { const c = P.circle(flat, r.p.x, r.p.z, r.r); if (c) { const hard = shove({ x: c.x, z: c.z }, c.depth, c.px, c.pz, r.v.x, r.v.z, 0.8); r.v.x -= c.x * 16; r.v.z -= c.z * 16; r.v.y += 8; if (hard > 4) bang(hard + 14); } }
      if (r.p.y < roadY(q.s) - 130 * M) { r.state = 'gone'; r.m.visible = false; }
    }
  }

  // ---------------------------------------------------------------- poeira, lama e respingos: cartões macios; pedrinhas: pedaços sólidos
  const DUST = 420, dust = (() => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const at = { where: 4, tint: 4 }, a = {}; for (const k in at) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(DUST * at[k]), at[k]); a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); } const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: Fx.tex.puff }, lit: { value: new THREE.Color() } }, vertexShader: 'attribute vec4 where, tint; varying vec2 vUv; varying vec4 c; void main(){ float a = where.x * 3. + where.z; vec2 p = position.xy; p = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); vUv = uv; c = tint; vec4 q = viewMatrix * vec4(where.xyz, 1.); q.xy += p * where.w; gl_Position = projectionMatrix * q; }', fragmentShader: 'uniform sampler2D t; uniform vec3 lit; varying vec2 vUv; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb * lit, texture2D(t, vUv).a * c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return { m, a, list: Array.from({ length: DUST }, () => ({ life: 0, max: 1, p: V(), v: V(), size: 1, c: new THREE.Color(), k: 1, fall: 0 })), next: 0 }; })();
  function puff(p, v, size, life, color, k = 0.5, fall = 0) { const o = dust.list[dust.next++ % DUST]; o.p.copy(p); o.v.copy(v); o.size = size; o.life = o.max = life; o.c.set(color); o.k = k; o.fall = fall; }
  const CHIPS = 90, chip = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5), new THREE.MeshStandardMaterial({ color: '#8d8069', roughness: 1 }), CHIPS), chipList = Array.from({ length: CHIPS }, () => ({ life: 0, p: V(), v: V(), r: 0 })); chip.frustumCulled = false; chip.castShadow = true; scene.add(chip); let chipNext = 0;
  function chips(p, n, v = V(), low = 0) { for (let i = 0; i < n; i++) { const o = chipList[chipNext++ % CHIPS]; o.p.copy(p); o.p.y += low; o.v.set(rand(-16, 16), rand(8, 30), rand(-16, 16)).addScaledVector(v, 0.4); o.life = rand(1, 2.2); o.r = rand(0.3, 1.2); } }
  const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tS = V();
  function particles(dt) {
    const { where, tint } = dust.a; dust.list.forEach((o, i) => { o.life = Math.max(0, o.life - dt); if (!o.life) { where.array[i * 4 + 3] = 0; return; } o.v.y -= o.fall * dt; o.v.multiplyScalar(1 - Math.min(dt * (o.fall ? 0.3 : 1.6), 0.9)); o.p.addScaledVector(o.v, dt); const k = o.life / o.max; where.setXYZW(i, o.p.x, o.p.y, o.p.z, o.size * (o.fall ? 1 : 1.7 - k)); tint.setXYZW(i, o.c.r, o.c.g, o.c.b, o.k * Math.min(k * 1.6, 1) * Math.min((1 - k) * 8, 1)); }); where.needsUpdate = tint.needsUpdate = true;
    dust.m.material.uniforms.lit.value.copy(World.now.sun).multiplyScalar(0.11 * World.now.pow + 0.36);
    chip.visible = chipList.some(o => o.life > 0); if (chip.visible) chipList.forEach((o, i) => { if (o.life > 0) { o.life -= dt; o.v.y -= 90 * dt; o.p.addScaledVector(o.v, dt); const h = physics.height(o.p.x, o.p.z) + 0.2; if (o.p.y < h) { o.p.y = h; o.v.y = Math.abs(o.v.y) * 0.35; o.v.x *= 0.7; o.v.z *= 0.7; } } const r = o.life > 0 ? o.r * Math.min(o.life * 3, 1) : 0; chip.setMatrixAt(i, tM.compose(o.p, tQ.setFromEuler(new THREE.Euler(o.p.x, o.p.y, o.p.z)), tS.setScalar(r))); }); chip.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- sons, todos sintetizados
  let audio = null;
  function wake() {
    if (audio) return audio.ctx.resume(); const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const ctx = new AC(), out = ctx.createGain(); out.gain.value = save.mute ? 0 : 0.5; out.connect(ctx.destination);
    const filter = ctx.createBiquadFilter(), engine = ctx.createGain(); filter.type = 'lowpass'; filter.frequency.value = 300; engine.gain.value = 0; filter.connect(engine).connect(out); const osc = ['sawtooth', 'square', 'sawtooth'].map((t, i) => { const o = ctx.createOscillator(); o.type = t; o.frequency.value = [40, 20, 41][i]; o.connect(filter); o.start(); return o; });
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = (type, f, q) => { const s = ctx.createBufferSource(), w = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; w.type = type; w.frequency.value = f; w.Q.value = q; g.gain.value = 0; s.connect(w).connect(g).connect(out); s.start(0, Math.random()); return g; };
    audio = { ctx, out, filter, engine, osc, noise, wind: hiss('bandpass', 520, 0.5), gravel: hiss('bandpass', 1500, 0.7), fall: hiss('lowpass', 1900, 0.3), turbo: hiss('bandpass', 2600, 2) };
  }
  function burst(freq, time, volume) { if (!audio) return; const { ctx, out, noise } = audio, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(50, t + time); g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + time); s.connect(f).connect(g).connect(out); s.start(t, Math.random(), time); }
  function tone(freq, time, delay = 0, type = 'triangle', vol = 0.3) { if (!audio) return; const { ctx, out } = audio, o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay; o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + time * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + time); o.connect(g).connect(out); o.start(t); o.stop(t + time); }
  const horn = v => { for (const f of [311, 392, 466]) tone(f, 0.7, 0, 'sawtooth', 0.07 * v); }, rumble = t => burst(220, t, 0.9); let shake = 0;
  function bang(hard, soft) { shake = Math.max(shake, clamp(hard / 60, 0, 1.2)); burst(soft ? 260 : 620, 0.35, clamp(hard / 50, 0.15, 1)); }

  // ---------------------------------------------------------------- controles
  const keys = new Set(), press = { gas: false, brake: false, turbo: false }; let wheel = 0, wheelId = null, turned = false;
  const touchOn = () => root.classList.add('touch'); if (matchMedia('(pointer:coarse)').matches) touchOn();
  const spot = e => turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
  const release = () => { keys.clear(); for (const k in press) { press[k] = false; $(k).classList.remove('down'); } wheel = 0; wheelId = null; $('wheel').firstChild.style.transform = ''; };
  const sheets = ['pause', 'map', 'result'], open = () => sheets.some(k => !$(k).hidden);
  addEventListener('keydown', e => { if (e.target.matches?.('select,input')) return; const k = e.code; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k) && !open()) e.preventDefault(); if (e.repeat) return; keys.add(k); if (k === 'Escape' || k === 'KeyP') !run ? 0 : $('pause').hidden ? pause() : resume(); if (k === 'KeyR' && run && !open()) respawn(); if (k === 'KeyF') full(); });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', release); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchOn(); });
  for (const k in press) { const b = $(k), set = v => { press[k] = v; b.classList.toggle('down', v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); set(true); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(false)); }
  { const w = $('wheel'), move = e => { if (e.pointerId !== wheelId) return; const half = w.offsetWidth / 2, d = clamp((spot(e).x - w.offsetLeft - half) / (half - 30), -1, 1); wheel = Math.sign(d) * Math.abs(d) ** 1.35; w.firstChild.style.transform = `translateX(${d * (half - 44)}px)`; }; w.addEventListener('pointerdown', e => { e.preventDefault(); wheelId = e.pointerId; w.setPointerCapture?.(e.pointerId); move(e); }); w.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) w.addEventListener(t, e => { if (e.pointerId !== wheelId) return; wheelId = null; wheel = 0; w.firstChild.style.transform = ''; }); }
  function readInput() {
    const on = (...c) => c.some(k => keys.has(k)); let throttle = (on('KeyW', 'ArrowUp') || press.gas || press.turbo ? 1 : 0) - (on('KeyS', 'ArrowDown') || press.brake ? 1 : 0), steer = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + wheel, turbo = on('Space', 'ShiftLeft') || press.turbo;
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p?.connected); if (pad) { const v = b => pad.buttons[b]?.value || 0; if (Math.abs(pad.axes[0]) > 0.12) steer += pad.axes[0]; throttle += v(7) - v(6); turbo ||= v(0) > 0.5; }
    return { throttle: clamp(throttle, -1, 1), steer: clamp(steer, -1, 1), turbo };
  }

  // ---------------------------------------------------------------- corrida: trecho, tempo, quedas
  let run = null, fuel = 100, spent = false, turboOn = false, lost = null, flipped = 0, stuck = 0, noteT = 0, bigT = 0, mud = 0, time = 0, safe = 0;
  const big = (t, d = 0.9) => { $('big').textContent = t; bigT = d; }, note = (t, d = 2.6) => { $('note').textContent = t; noteT = d; }, fade = on => $('fade').classList.toggle('on', on);
  // Velocidade mínima para cada buraco, pela conta do salto
  for (const g of gaps) { const slope = (roadY(g.a) - roadY(g.a - 3)) / 3, drop = roadY(g.a) - roadY(g.b); let v = 30; for (; v < 190; v++) { const c = Math.cos(Math.atan(slope)), vy = v * c * slope, t = (vy + Math.sqrt(vy * vy + 2 * cfg.gravity * Math.max(drop, 0.1))) / cfg.gravity; if (v * c * t > g.w + 9) break; } g.need = v; }
  const KMH = 3.6 / M, hazards = [...gaps.map(g => ({ kind: 'gap', s: g.a, end: g.b, g })), ...slides.map(d => ({ kind: 'slide', s: d.a, end: d.b })), ...rockSites.map(r => ({ kind: 'rock', s: r.s - 14 * M, end: r.s + 14 * M }))].sort((a, b) => a.s - b.s);
  const startOf = i => i ? stages[i].from - 30 * M : 14 * M;
  function startStage(i) { while (todo.length) prepare(...todo.shift()); for (const k of sheets) $(k).hidden = true; $('title').hidden = true; $('hud').hidden = false; fade(false); lost = null; flipped = 0; fuel = 100; spent = false; release(); resetWorld(); warp(Road.pose(startOf(i))); safe = startOf(i); run = { stage: i, first: i, clock: 0, falls: 0, wait: 3, said: 4, total: 0, allFalls: 0, done: [] }; save.road.last = i; store(); marks(); last = performance.now(); }
  function grade(i, clock, falls) { const stars = 1 + (clock <= stages[i].gold ? 1 : 0) + (falls === 0 ? 1 : 0), b = save.road.best[i]; save.road.best[i] = { time: b ? Math.min(b.time, clock) : clock, stars: Math.max(b?.stars || 0, stars) }; store(); return stars; }
  const star = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  function endStage() {
    const i = run.stage, n = grade(i, run.clock, run.falls); run.done.push(n); run.total += run.clock; run.allFalls += run.falls; [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.28, k * 0.1));
    if (i < stages.length - 1) { note(`${star(n)}  ${stages[i].name} em ${mmss(run.clock)}. Agora: ${stages[i + 1].name}`, 5); run.stage++; run.clock = 0; run.falls = 0; save.road.last = run.stage; store(); marks(); return; }
    run.over = true; const R = $('result'); R.querySelector('h2').textContent = run.first ? 'Você chegou ao vale!' : 'Você desceu a estrada inteira!'; $('stars').textContent = star(Math.min(...run.done)); R.querySelector('p').textContent = `Tempo: ${mmss(run.total)}. ${run.allFalls === 0 ? 'Nenhuma queda!' : run.allFalls === 1 ? '1 queda.' : run.allFalls + ' quedas.'}`; save.road.last = 0; store(); setTimeout(() => { if (run?.over) { release(); R.hidden = false; } }, 1600);
  }
  // Volta para um ponto seguro: antes do buraco que faltou pular, ou um pouco atrás
  function respawn() {
    if (!run || run.over) return; let s = Math.max(safe - 22 * M, startOf(run.stage)); const g = gaps.find(g => s > g.a - 85 * M && s < g.b + 10 * M); if (g) s = safe > g.b + 4 * M ? g.b + 10 * M : g.a - 85 * M; const d = slides.find(d => s > d.a - 14 * M && s < d.b + 8 * M); if (d) s = d.a - 18 * M;
    lost = null; flipped = 0; stuck = 0; fuel = 100; for (const r of rolling) if (r.site > s) { r.state = 'wait'; r.m.visible = false; } warp(Road.pose(Math.max(s, 14 * M))); safe = Math.max(s, 14 * M); fade(false);
  }
  const DT = 1 / 60;
  function step() {
    time += DT; const b = me.b, raw = open() || lost || run?.over ? { throttle: run?.over ? -0.2 : 0, steer: 0, turbo: false } : readInput(), locked = !run || run.wait > 0;
    if (run && run.wait > 0) { run.wait -= DT * 1.3; const n = Math.ceil(run.wait); if (n < run.said && n <= 3) { run.said = n; if (n > 0) { big(n); tone(440, 0.18); } else { big('Desce!'); tone(880, 0.45); run.wait = 0; } } } else if (run && !run.over) run.clock += DT;
    if (!raw.turbo) spent = false; turboOn = raw.turbo && !spent && fuel > 0 && !locked && raw.throttle > 0.05; fuel = clamp(fuel + (turboOn ? -30 : 17) * DT, 0, 100); if (fuel <= 0) spent = true; me.steer += (raw.steer - me.steer) * Math.min(DT * 9, 1);
    me.p0.copy(b.p); me.q0.copy(b.q); const t = cfg.truck; P.step(b, { throttle: raw.throttle, steer: me.steer, turbo: turboOn, locked: locked || (run?.over && b.v.length() < 30) }, { speed: t.speed * tune.speed, accel: t.accel * tune.accel, grip: t.grip * tune.grip, turn: tune.turn }, cfg.gravity * tune.gravity, DT, physics);
    const q = locate(b.p.x, b.p.z); here = { s: q.s, u: q.u }; traffic(DT, here.s); wheels();
    if (b.hit > 12) { bang(b.hit); chips(b.p.clone().addScaledVector(V(-physics.wall(b.p.x, b.p.z).x, 0, -physics.wall(b.p.x, b.p.z).z), 6), 4); }
    if (b.impact > 14) { bang(b.impact * 0.9, true); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; puff(V(b.p.x + Math.cos(a) * 6, b.p.y - 5, b.p.z + Math.sin(a) * 6), V(Math.cos(a) * 20, 4, Math.sin(a) * 20), 7, 1.1, '#a5906f', 0.5); } chips(b.p, 8, b.v, -5); }
    if (!run || run.over) return; const y = roadY(here.s), up = V(0, 1, 0).applyQuaternion(b.q).y;
    if (b.grounded >= 3 && here.u > -left(here.s) && !Road.gapAt(here.s)) safe = Math.max(here.s, safe - 200 * M);
    if (!lost && (b.p.y < y - 7 * M || here.u < -left(here.s) - 9 * M)) { lost = { t: 0, y: b.p.y, cam: camera.position.clone() }; run.falls++; note(gaps.some(g => here.s > g.a - 2 * M && here.s < g.b + 3 * M) ? 'Faltou velocidade!' : 'Caiu!', 2); }
    if (lost) { lost.t += DT; if (lost.t > 1.9) fade(true); if (lost.t > 2.25) respawn(); return; }
    flipped = up < 0.3 && b.v.length() < 25 ? flipped + DT : 0; if (flipped > 1.4) respawn();
    stuck = raw.throttle > 0.5 && !locked && b.v.length() < 2 ? stuck + DT : 0; if (stuck > 2.5) { note('Dê ré ou toque na seta para voltar à estrada.', 3); stuck = 0; }
    if (here.s > (run.stage < stages.length - 1 ? stages[run.stage].to : LENGTH - 45 * M)) endStage();
  }
  // Marcas de pneu, poeira, lama e pedrinhas que caem da beirada
  const PRINT = P.HUBS.map(h => V(h.x, 0, h.z)); let along = 0;
  function wheels() {
    const b = me.b, v = b.v.length(), n = World.now, wet = clamp(n.wet * 1.5, 0, 1); along += Math.abs(b.speed) * DT; const falling = waterfalls.some(f => Math.abs(f.s - here.s) < 7 * M); mud = clamp(mud + (v > 20 && b.grounded ? DT * 0.018 * (0.4 + wet) : 0) - (falling ? DT * 0.5 : 0), 0.1, 1);
    PRINT.forEach((h, i) => {
      const p = h.clone().setY(P.HUBS[i].y - b.lengths[i] - P.R).applyQuaternion(b.q).add(b.p), on = b.grounded && p.y < physics.height(p.x, p.z) + 0.7, q = locate(p.x, p.z), s = q.s, u = q.u, old = prints.get(i); if (on && old) Fx.tracks.stamp(old[0], old[1], s, u, 1.55, along); if (on) prints.set(i, [s, u]); else prints.delete(i);
      if (on && v > 12 && Math.random() < v * 0.0042) puff(p, V(rand(-3, 3), rand(2, 7), rand(-3, 3)).addScaledVector(b.v, 0.12), rand(4, 9) * (1 - wet * 0.5), rand(0.8, 1.7), wet > 0.5 ? '#9a8d78' : '#b39a74', 0.42 * (1 - wet * 0.65));
      if (on && (wet > 0.35 || falling) && v > 16 && Math.random() < v * 0.003) puff(p, V(rand(-9, 9), rand(10, 24), rand(-9, 9)).addScaledVector(b.v, 0.35), rand(0.8, 2), 0.7, falling ? '#dfe7e8' : '#5d4c38', 0.8, 60);
      if (on && v > 20 && Math.random() < 0.02) chips(p, 1, b.v); if (on && u < -left(s) + 1.5 && Math.random() < 0.3) { chips(p, 2, V(0, 0, 0)); }
    });
  }

  // ---------------------------------------------------------------- desenho e câmera
  const camLook = V(0, 0, -1), camPos = V(), focus = V(); let lens = 0, showcase = null;
  function drawTruck(alpha, dt) {
    const b = me.b; me.g.position.lerpVectors(me.p0, b.p, alpha); me.g.quaternion.slerpQuaternions(me.q0, b.q, alpha); me.roll = (me.roll - (b.speed || 0) / P.R * dt) % (Math.PI * 2); const a = b.angle || 0;
    me.wheels.forEach((w, i) => { const h = P.HUBS[i], y = h.y - b.lengths[i]; w.position.y = y > w.position.y ? y : lerp(w.position.y, y, Math.min(dt * 25, 1)); w.rotation.set(me.roll, i < 2 ? -a : a * 0.6, 0); }); me.axles.forEach((x, i) => { const l = me.wheels[i * 2].position.y, r = me.wheels[i * 2 + 1].position.y; x.position.y = (l + r) / 2; x.rotation.z = Math.atan2(r - l, 10); });
    for (const { m, list } of me.parts) { list.forEach((o, i) => { o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }
  }
  function follow(dt) {
    focus.copy(me.g.position); shake = Math.max(shake - dt * 3.2, 0);
    if (lost) { camera.position.lerp(lost.cam.clone().add(V(0, 7, 0)), 1 - Math.exp(-3 * dt)); camera.lookAt(focus); return; } // a câmera fica na beira e vê a queda
    const b = me.b, v = b.v, speed = v.length(), dir = !b.grounded && speed > 15 ? v.clone() : V(0, 0, -1).applyQuaternion(b.q); dir.y = 0; if (dir.lengthSq() < 0.05) dir.copy(camLook); dir.normalize(); if (!camReady) { camLook.copy(dir); Fx.cut = true; } else camLook.lerp(dir, 1 - Math.exp(-4.6 * dt)).normalize();
    focus.y += 5; const far = (29 + speed * 0.05) * tune.camera, y = focus.y + 10 * tune.camera; camPos.set(focus.x - camLook.x * far, camReady ? camPos.y + (y - camPos.y) * (1 - Math.exp(-9 * dt)) : y, focus.z - camLook.z * far); camReady = true;
    const q = locate(camPos.x, camPos.z), s = q.s, lim = right(s) - 3.5; if (q.u > lim) { const t = Road.point(s, lim); camPos.x = t.x; camPos.z = t.z; } camPos.y = Math.max(camPos.y, roadY(s) + 6); camera.position.copy(camPos); camera.lookAt(focus.clone().addScaledVector(camLook, 12));
    if (!calm) { const t = performance.now() * 0.038; camera.translateX(Math.sin(t) * shake * 0.7); camera.translateY(Math.cos(t * 1.3) * shake * 0.7); } const fov = 62 + (camera.aspect < 1 ? 12 : 0) + (calm ? 0 : clamp(speed / 150, 0, 1) * 13 + (turboOn ? 6 : 0)); camera.fov += (fov - camera.fov) * Math.min(dt * 6, 1); camera.updateProjectionMatrix();
  }
  // Abertura: o caminhão parado na beira, visto do vazio
  { let best = { k: -1 }; for (let s = stages[2].from; s < stages[3].to; s += 5 * M) { const k = Road.bend(s); if (k > best.k && gaps.every(g => Math.abs(g.a - s) > 130 * M) && buses.every(o => Math.abs(o.home - s) > 110 * M)) best = { k, s }; } showcase = best.s; }
  function openTitle() { run = null; lost = null; resetWorld(); const s = showcase - 4 * M; warp(Road.pose(s, -left(s) + 9.5)); $('title').hidden = false; $('hud').hidden = true; fade(false); startLook(); }
  function titleView(now) { const t = calm ? 0 : Math.sin(now * 0.00013), wide = clamp(1.25 / camera.aspect, 0.85, 1.9), s = showcase + (11 + t * 9) * M, p = Road.point(s, -(left(s) + (17 + 3 * wide) * M * wide)); camera.fov = 46; camera.updateProjectionMatrix(); camera.position.set(p.x, me.g.position.y + (2 + 3 * t) * M, p.z); const q = Road.point(showcase + (camera.aspect > 1 ? 9 : 0) * M, 0); camera.lookAt(q.x, me.g.position.y - (camera.aspect > 1 ? 1 : 2.5) * M, q.z); focus.copy(me.g.position); }

  let skyKey = -1;
  function light(s, now) {
    const n = World.weather(s), k = Fx.sky; scene.fog.color.copy(n.fog); scene.fog.density = n.dens; sun.color.copy(n.sun); sun.intensity = n.pow; hemi.intensity = n.hemi; k.top.value.copy(n.top); k.low.value.copy(n.low); k.sunC.value.copy(n.sun); k.cover.value = n.cover; k.glow.value = clamp(n.pow / 4.2, 0.25, 1.2);
    Fx.u.uWet.value = n.wet; Fx.u.uSunC.value.copy(n.sun).multiplyScalar(n.pow); Fx.u.uMud.value = mud; Fx.beam.uniforms.k.value = n.lamp * 0.5; me.lights.visible = n.lamp > 0.03; Fx.water.uniforms.light.value = 0.5 + n.pow * 0.11; Fx.grade.warm.value.set(...n.warm); Fx.grade.cool.value.set(...n.cool); Fx.grade.expo.value = n.expo;
    if (n.key !== skyKey) { skyKey = n.key; scene.environment = Fx.environment(n.key, '#26331f'); } const near = waterfalls.reduce((m, f) => Math.min(m, Math.abs(f.s - s)), 1e9) / M; lens = calm ? 0 : lerp(lens, near < 9 && run ? 1 : n.rain * 0.28, 0.06); Fx.grade.lens.value = lens; return near;
  }

  // ---------------------------------------------------------------- painel
  const ICON = { gap: 'M15 38h9M40 41h9M24 31c5-9 12-9 17 0M41 31l1-6M41 31l-6-1', slide: 'M26 18v28M37 18l-3 12 5 5-3 11', rock: 'M22 18l10 28M39 22v.1M43 32v.1M38 42v.1', bus: 'M22 22h20v18H22zM22 31h20M26 44v.1M38 44v.1' }; let warnKey = '';
  function marks() { const t = stages[run.stage]; $('line').innerHTML = gaps.filter(g => g.a >= t.from && g.a < t.to).map(g => `<b style="left:${(g.a - t.from) / (t.to - t.from) * 100}%;width:5px"></b>`).join('') + '<i></i>'; $('stage').textContent = `${run.stage + 1}. ${t.name}`; }
  function hud() {
    const b = me.b, t = stages[run.stage], s = here.s, kmh = b.v.length() * KMH; $('speed').firstChild.textContent = Math.round(kmh); $('fuel').firstChild.style.transform = `scaleX(${fuel / 100})`; $('clock').textContent = mmss(run.clock); $('line').lastChild.style.left = clamp((s - t.from) / (t.to - t.from), 0, 1) * 100 + '%'; $('alt').textContent = `${meters(Road.altitude(roadY(s)))} m de altitude`;
    let w = hazards.find(h => h.end > s && h.s - s < (h.kind === 'gap' ? 170 : 95) * M), txt = ''; const bus = buses.find(o => o.s > s && o.s - s < 120 * M); if (bus && (!w || w.s > bus.s)) w = { kind: 'bus', s: bus.s }; const W = $('warn'); W.hidden = !w || !!lost || run.wait > 0; if (W.hidden) { warnKey = ''; return; }
    const d = Math.max(0, Math.round((w.s - s) / M / 5) * 5); let head, sub, mood = ''; if (w.kind === 'gap') { const need = Math.ceil(w.g.need * KMH / 5) * 5; head = `Pule a ${need} km/h`; sub = `${w.g.turbo ? 'Use o turbo. ' : ''}Buraco em ${d} m`; mood = kmh >= need ? 'ok' : 'low'; } else { head = { slide: 'Encoste na pedra', rock: 'Pedras caindo', bus: 'Ônibus' }[w.kind]; sub = `em ${d} m`; } txt = head + sub + mood; if (txt !== warnKey) { warnKey = txt; W.className = mood; W.querySelector('strong').textContent = head; W.querySelector('span').textContent = sub; $('icon').setAttribute('d', ICON[w.kind]); }
  }

  function size() { const w = turned ? innerHeight : innerWidth, h = turned ? innerWidth : innerHeight; renderer.setSize(w, h, false); Fx.size(w * ratio, h * ratio); camera.aspect = w / h; camera.updateProjectionMatrix(); if (!$('map').hidden) chart(); }
  let last = performance.now(), bank = 0, frame = 0, slow = 0.016; const todo = []; // variações de material ainda por compilar
  function loop(now) {
    requestAnimationFrame(loop); const real = (now - last) / 1000, dt = clamp(real, 0, 0.1); last = now; frame++; if (!$('pause').hidden || !$('map').hidden) return;
    if (!run && todo.length && frame > 20) prepare(...todo.shift());
    // Aparelho lento: baixa o nível, depois a nitidez, depois as sombras
    if (real < 0.5 && document.hasFocus()) { slow = lerp(slow, real, 0.03); if (frame > 150 && slow > 0.027) { slow = 0.016; frame = 0; if (save.quality === 'auto' && level > 0) setLevel(level - 1); else if (ratio > 1) { ratio = Math.max(ratio * 0.75, 1); renderer.setPixelRatio(ratio); size(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sun.castShadow = false; } } }
    bank += dt; let n = 0; while (bank >= DT && n++ < 6) { step(); bank -= DT; } if (n >= 6) bank = 0; drawTruck(bank / DT, dt); const s = here.s, near = light(s, now); if (run) { follow(dt); hud(); } else titleView(now);
    if ((noteT -= dt) < 0 && noteT > -1) $('note').textContent = ''; if ((bigT -= dt) < 0 && bigT > -1) $('big').textContent = '';
    if (turboOn) for (const x of [-2.75, 2.75]) puff(V(x, 0.1, 8.4).applyQuaternion(me.b.q).add(me.g.position), V(0, 1, 16).applyQuaternion(me.b.q).add(me.b.v.clone().multiplyScalar(0.85)), rand(1.4, 2.4), 0.22, Math.random() < 0.5 ? '#ffd9a0' : '#ff9a4a', 0.9);
    for (const f of waterfalls) if (Math.abs(f.s - s) < 130 * M && Math.random() < 0.8) { const p = Road.point(f.s + rand(-6, 6), right(f.s) - rand(1, 6)); puff(V(p.x, roadY(f.s) + 0.5, p.z), V(rand(-5, 5), rand(4, 13), rand(-5, 5)), rand(5, 12), rand(0.8, 1.6), '#e6edee', 0.34); }
    particles(dt); World.update(s, camera.position, false, !run || !!lost); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(Fx.SUN, 420);
    if (audio) { const t = audio.ctx.currentTime, v = Math.abs(me.b.speed || 0), gear = v % 34 / 34, f = 36 + v * 0.2 + gear * 36 + (me.b.grounded ? 0 : 26) + (turboOn ? 16 : 0), set = (p, x, k = 0.08) => p.setTargetAtTime(x, t, k); set(audio.osc[0].frequency, f, 0.05); set(audio.osc[1].frequency, f / 2, 0.05); set(audio.osc[2].frequency, f * 1.01, 0.05); set(audio.filter.frequency, 210 + v * 5); set(audio.engine.gain, run ? 0.13 + v / 1200 : 0.05); set(audio.wind.gain, 0.03 + clamp(v / 1400, 0, 0.1) + (lost ? 0.25 : 0)); set(audio.gravel.gain, me.b.grounded ? clamp(v / 900, 0, 0.11) : 0); set(audio.fall.gain, clamp(1 - near / 90, 0, 1) ** 2 * 0.5); set(audio.turbo.gain, turboOn ? 0.12 : 0); }
    renderer.info.reset(); Fx.render(scene, camera, dt, now, calm, s);
  }
  function setLevel(l) { level = l; Fx.setLevel(l); World.setSpan(l); World.update(here.s, camera.position, true); size(); }

  // ---------------------------------------------------------------- telas
  // Tela cheia: a do navegador quando existe; no iPhone, que não tem, o jogo deita e ocupa a página toda
  const real = () => document.fullscreenElement || document.webkitFullscreenElement, turn = on => { turned = on; root.classList.toggle('turn', on); release(); size(); };
  async function full() {
    wake(); if (real()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); turn(false); return; } if (turned) return turn(false);
    const ask = root.requestFullscreen || root.webkitRequestFullscreen; let ok = false; if (ask) try { await ask.call(root, { navigationUI: 'hide' }); ok = true; } catch (e) { /* segue com o jogo deitado */ }
    if (ok) try { await screen.orientation.lock('landscape'); } catch (e) { /* o aparelho decide */ } await new Promise(r => setTimeout(r, 250)); if (innerHeight > innerWidth && root.classList.contains('touch')) turn(true); else if (!ok) note('O jogo já ocupa todo o espaço que o aplicativo libera.', 3);
  }
  addEventListener('resize', () => { if (turned && innerWidth > innerHeight) { turned = false; root.classList.remove('turn'); } size(); }); for (const k of ['full', 'full0', 'pauseFull']) $(k).onclick = full;
  function pause() { if (!run || run.over) return; release(); sliders(); $('pause').hidden = false; if (audio) audio.out.gain.value = 0; } const resume = () => { for (const k of ['pause', 'map']) $(k).hidden = true; last = performance.now(); if (audio) audio.out.gain.value = save.mute ? 0 : 0.5; };
  $('menu').onclick = pause; $('resume').onclick = resume; $('back').onclick = () => { if (run && !run.wait) respawn(); }; $('restart').onclick = () => { resume(); startStage(run.stage); }; for (const k of ['openMap', 'pauseMap', 'toMap']) $(k).onclick = () => { $('result').hidden = true; $('map').hidden = false; chart(); };
  $('closeMap').onclick = () => { $('map').hidden = true; if (run?.over) openTitle(); else if ($('pause').hidden) last = performance.now(); };
  const muteLook = () => { $('mute').textContent = save.mute ? 'Som desligado' : 'Som ligado'; $('mute').setAttribute('aria-pressed', save.mute); }; $('mute').onclick = () => { save.mute = !save.mute; store(); muteLook(); };
  // Mapa: a foto de satélite de verdade, com a estrada e os trechos
  function chart() {
    const box = $('chart'), c = box.querySelector('canvas'), k = Math.min(devicePixelRatio, 2), w = box.clientWidth, h = box.clientHeight; c.width = w * k; c.height = h * k; const x = c.getContext('2d'), img = Fx.tex.sat.image, W = (Road.nx - 1) * Road.cell, H = (Road.ny - 1) * Road.cell; let a = 1e9, b = -1e9, e = 1e9, f = -1e9; for (let i = 0; i < Road.N; i += 9) { a = Math.min(a, Road.X[i]); b = Math.max(b, Road.X[i]); e = Math.min(e, Road.Z[i]); f = Math.max(f, Road.Z[i]); }
    const pad = 46, z = Math.min((w - pad * 2) / (b - a), (h - pad * 2) / (f - e)), ox = w / 2 - (a + b) / 2 * z, oy = h / 2 - (e + f) / 2 * z, px = v => ox + v * z, py = v => oy + v * z; x.scale(k, k); x.drawImage(img, px(Road.west), py(Road.north), W * z, H * z);
    const path = (from, to) => { x.beginPath(); for (let s = from; s <= to; s += 20 * M) { const p = Road.point(s, 0); x[s === from ? 'moveTo' : 'lineTo'](px(p.x), py(p.z)); } }; x.lineJoin = x.lineCap = 'round'; path(0, LENGTH); x.lineWidth = 9; x.strokeStyle = '#17170f'; x.stroke(); stages.forEach((t, i) => { path(t.from, t.to); x.lineWidth = 4.5; x.strokeStyle = i % 2 ? '#eef1ea' : '#f6c21c'; x.stroke(); }); for (const g of gaps) { const p = Road.point(g.a, 0); x.beginPath(); x.arc(px(p.x), py(p.z), 3.4, 0, 7); x.fillStyle = '#c5231b'; x.fill(); }
    $('pins').innerHTML = stages.map((t, i) => { const p = Road.point(t.from, 0); return `<button data-go="${i}" aria-label="Trecho ${i + 1}, ${t.name}" style="left:${px(p.x)}px;top:${py(p.z)}px">${i + 1}</button>`; }).join('');
    $('list').innerHTML = stages.map((t, i) => { const r = save.road.best[i], n = gaps.filter(g => g.a >= t.from && g.a < t.to).length; return `<button data-go="${i}"><span>${i + 1}</span><span>${t.name}</span><em>${r ? star(r.stars) : ''}</em><small>${meters(Road.altitude(roadY(t.from)))} m de altitude, ${n} buracos${r ? `, recorde ${mmss(r.time)}` : ''}</small></button>`; }).join('');
  }
  $('map').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { wake(); resume(); startStage(+b.dataset.go); } });
  function sliders() { $('quality').value = save.quality; muteLook(); $('sliders').innerHTML = KNOBS.map(([k, n, lo, hi]) => `<label for="k-${k}">${n}<output id="o-${k}">${Math.round(tune[k] * 100)}%</output><input id="k-${k}" type="range" min="${lo}" max="${hi}" step="0.05" value="${tune[k]}"></label>`).join(''); }
  $('sliders').addEventListener('input', e => { const k = e.target.id.slice(2); tune[k] = +e.target.value; $('o-' + k).textContent = Math.round(tune[k] * 100) + '%'; save.tune = { ...tune }; store(); });
  $('quality').onchange = e => { const v = e.target.value; save.quality = v === 'auto' ? v : +v; store(); frame = 0; setLevel(v === 'auto' ? autoLevel : +v); };
  $('reset').onclick = () => { for (const [k] of KNOBS) tune[k] = 1; save.tune = {}; store(); sliders(); };
  $('copy').onclick = async () => { const t = 'Ajustes: ' + KNOBS.map(([k, n]) => `${n} ${Math.round(tune[k] * 100)}%`).join(', '); try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copiado'; } catch (e) { $('copy').textContent = 'Não deu para copiar'; } setTimeout(() => { $('copy').textContent = 'Copiar ajustes'; }, 1800); };
  const startLook = () => { const l = save.road.last; $('start').textContent = l > 0 && stages[l] ? `Continuar no ${l + 1}` : 'Descer'; $('start').disabled = false; $('openMap').hidden = $('full0').hidden = false; };
  $('start').onclick = () => { wake(); resume(); startStage(stages[save.road.last] ? save.road.last : 0); $('start').blur(); }; $('again').onclick = () => { wake(); startStage(0); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); audio?.ctx.suspend(); } else audio?.ctx.resume(); });

  // Compila todos os materiais antes de jogar: desenha um quadro com um exemplar de cada. Chuva, cascata, poeira, turbo e
  // marca de pneu entram aqui. A variação em uso sai na tela de carregamento; as outras (gráfico leve ou com efeitos,
  // com ou sem sombra) ficam prontas com a tela inicial aberta, ou na hora da largada se a pessoa for rápida.
  function prepare(l, shadow) {
    const part = World.sample(), seen = new Set(), old = [], had = renderer.shadowMap.enabled, lvl = level; scene.add(part.g);
    scene.traverse(o => { old.push([o, o.visible, o.frustumCulled]); if (!o.material) { o.visible = true; return; } const key = [o.material].flat().map(m => m.uuid) + [!!o.isInstancedMesh, !!o.instanceColor, o.castShadow, o.receiveShadow]; o.visible = !seen.has(key); o.frustumCulled = false; seen.add(key); for (const m of [o.material].flat()) m.needsUpdate = true; });
    if (l !== lvl) Fx.setLevel(l); renderer.shadowMap.enabled = sun.castShadow = shadow; Fx.tracks.stamp(here.s, 0, here.s + 2, 0, 1, 0); Fx.render(scene, camera, DT, 0, calm, here.s); Fx.tracks.reset();
    renderer.shadowMap.enabled = sun.castShadow = had; if (l !== lvl) Fx.setLevel(lvl); Fx.cut = true; for (const [o, v, f] of old) { o.visible = v; o.frustumCulled = f; } part.free(); slow = 0.016; frame = 0;
  }
  for (const k of [[level, false], [level ? 0 : 1, true], [level ? 0 : 1, false]]) todo.push(k);
  World.setSpan(level); say('Preparando a descida'); await breathe();
  for (const t of stages) light(t.from + 12 * M, 0); lens = 0; light(here.s, 0); // os reflexos do céu dos seis climas
  Fx.size(64, 36); renderer.setSize(64, 36, false); prepare(level, true); size(); openTitle(); light(here.s, 0); requestAnimationFrame(loop);
  if (location.hash === '#teste') window.jogo = { me, save, camera, renderer, scene, buses, rolling, step, startStage, respawn, warp, setLevel, openTitle, press, drive: f => { Object.assign(press, f); }, steer: v => { wheel = v; }, get run() { return run; }, get here() { return here; }, get lost() { return lost; }, get level() { return level; }, get turned() { return turned; }, get fuel() { return fuel; } };
})().catch(e => { console.error(e); const s = document.getElementById('start'); s.textContent = 'Algo quebrou. Recarregue a página'; });
