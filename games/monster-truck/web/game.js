// O jogo: escolha de pista, direção, quedas, trânsito, pedras, câmera, sons e telas.
// Números em settings.js, climas em looks.js, traçado em road.js, física em physics.js, serra em terrain.js, cenário em world.js,
// imagem em fx.js, modelos em truck.js, trem e Yeti em wild.js.
(async () => {
  const $ = id => document.getElementById(id), P = Physics, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cfg = Settings, M = cfg.meter, TRACKS = Object.keys(cfg.tracks);
  // O que muda com a pista; openTrack preenche
  let LENGTH, stages, gaps, slides, rockSites, waterfalls, roadY, left, right, half, sd, locate, physics, look, ride;
  const { clamp, lerp } = THREE.MathUtils, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, rand = (a, b) => a + Math.random() * (b - a), app = $('app'), root = document.documentElement;
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, meters = v => Math.round(v).toLocaleString('pt-BR');

  // ---------------------------------------------------------------- progresso neste navegador; o que era do estádio fica guardado
  const KEY = 'monster-truck-maluco', save = { tune: {}, mute: false, quality: 'auto', road: { best: {}, last: 0 }, tracks: null, pick: null };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* sem armazenamento */ }
  if (!save.road || typeof save.road.best !== 'object') save.road = { best: {}, last: 0 }; if (!['auto', 0, 1, 2].includes(save.quality)) save.quality = 'auto';
  if (!save.tracks || typeof save.tracks !== 'object' || Array.isArray(save.tracks)) save.tracks = { 'morte/normal': { ...save.road.best } }; // recordes da versão de uma estrada só
  const pick = { track: 'morte', diff: 0, size: 3, start: save.pick ? 0 : save.road.last || 0, ...save.pick }; if (pick.easy) pick.diff = Math.max(pick.diff - 1, 0); delete pick.easy;
  // O Fácil existiu por um tempo, no começo da lista (marca easy); a pista guardada também pode ter saído do jogo
  if (!TRACKS.includes(pick.track)) pick.track = 'morte'; for (const k in save.tracks) { const t = save.tracks[k]; if (!t || typeof t !== 'object') delete save.tracks[k]; else for (const i in t) if (!(t[i]?.time > 0)) delete t[i]; } pick.diff = clamp(pick.diff | 0, 0, cfg.levels.length - 1); pick.size = clamp(pick.size | 0, 0, 3); pick.start = clamp(pick.start | 0, 0, cfg.tracks[pick.track].stages.length - 1);
  const best = (t = pick.track, d = pick.diff) => save.tracks[`${t}/${cfg.levels[d].id}`] || {};
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* segue sem salvar */ } };
  const KNOBS = [['speed', 'Velocidade', 0.6, 1.6], ['accel', 'Arrancada', 0.5, 2], ['turn', 'Força da curva', 0.5, 1.8], ['grip', 'Aderência', 0.4, 1.6], ['gravity', 'Gravidade', 0.5, 1.8], ['camera', 'Distância da câmera', 0.6, 1.6]], tune = {};
  for (const [k, , lo, hi] of KNOBS) tune[k] = clamp(+save.tune?.[k] || 1, lo, hi);

  // ---------------------------------------------------------------- cena
  let renderer; const say = t => { $('start').textContent = t; };
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { return say('Este aparelho não abre jogos 3D'); }
  let ratio = Math.min(devicePixelRatio, 1.75), level = save.quality === 'auto' ? (matchMedia('(pointer:coarse)').matches ? 1 : 2) : save.quality; const autoLevel = level;
  renderer.setPixelRatio(ratio); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false; Fx.init(renderer); Fx.setLevel(level);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 1.5, 70000), hemi = new THREE.HemisphereLight('#cfe0ea', '#4a5a38', 1.5), sun = new THREE.DirectionalLight('#fff', 3), S = 150;
  scene.fog = new THREE.FogExp2('#ccd', 0.0004); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.5; sun.shadow.radius = 3; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 900 }); scene.add(hemi, sun, sun.target);
  const lantern = new THREE.SpotLight('#ffe9c4', 0, 130 * M, 0.5, 0.75, 1.1); // farol de verdade, só nas pistas escuras
  await Fx.load(p => say(`Carregando ${Math.round(p * 50)}%`)); Fx.ready(); const breathe = () => new Promise(r => setTimeout(r, 20));
  if (document.fonts) await Promise.race([document.fonts.load('800 84px Overpass'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});

  // ---------------------------------------------------------------- caminhão
  const mesh = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; };
  const me = (() => { const g = new THREE.Group(), wheel = Truck.wheel(), axle = Truck.axle(), wheels = P.HUBS.map(h => { const w = new THREE.Object3D(); w.position.set(h.x, h.y - 1.4, h.z); w.rotation.order = 'YXZ'; return w; }), axles = [-5.2, 5.2].map(z => { const a = new THREE.Object3D(); a.position.set(0, -2.4, z); return a; }), many = (geo, list) => { const m = new THREE.InstancedMesh(geo, geo === wheel ? Fx.tyre : Fx.paint, list.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return { m, list }; }, shocks = [], links = [], parts = [many(wheel, wheels), many(axle, axles)], lights = Fx.headlights(); for (const z of [-1, 1]) for (const s of [-1, 1]) { for (const d of [-0.75, 0.75]) { const o = new THREE.Object3D(); o.userData = { s, z, a: V(s * 2.15, 1.7, z * 5.2 + d * 1.1), b: V(s * 2.95, 0.15, d) }; shocks.push(o); } const l = new THREE.Object3D(); l.userData = { s, z, a: V(s * 1.35, -1.3, z), b: V(s * 2.2, 0, 0) }; links.push(l); } parts.push(many(Truck.shock(), shocks), many(Truck.link(), links)); const body = mesh(Truck.body(), Fx.paint); g.add(body, lights); lantern.target.position.set(0, -4, -60); g.add(lantern.target); scene.add(g); const o = V(); return { g, body, shocks, links, lean: { x: 0, z: 0, vx: 0, vz: 0 }, acc: V(), wheels, axles, parts, lights, b: P.body(o, 0), p0: V(), q0: new THREE.Quaternion(), roll: 0, steer: 0 }; })();
  // O caminhão se veste para a pista: pneu de gelo na neve, e por cima o que cai ou voa ali
  const TYRES = { road: me.parts[0].m.geometry, snow: null }, GROUND = new THREE.Color(); function dressTruck() { me.parts[0].m.geometry = look.ice ? TYRES.snow ||= Truck.wheel(true) : TYRES.road; Fx.u.uCoat.value = look.coat || 0; Fx.u.uClear.value = look.clear || 0; GROUND.set(look.ground); }
  let camReady = false, here = { s: 0, u: 0 }; const prints = new Map();
  function warp(pose) { Object.assign(me.b, P.body(pose.p, pose.yaw)); me.p0.copy(me.b.p); me.q0.copy(me.b.q); me.steer = 0; Object.assign(me.lean, { x: 0, z: 0, vx: 0, vz: 0 }); me.acc.set(0, 0, 0); camReady = false; prints.clear(); Fx.tracks.reset(); const q = locate(me.b.p.x, me.b.p.z); here = { s: q.s, u: q.u }; camera.position.copy(me.b.p); camera.updateMatrixWorld(); World.update(q.s, camera, true); }

  // ---------------------------------------------------------------- pedras e ônibus
  const boulderGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 4), a = g.attributes.position, v = V(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const f = 0.82 + 0.2 * Math.sin(v.x * 3.1 + v.y * 2.3) * Math.cos(v.z * 2.7 + 1) + 0.1 * Math.sin(v.x * 7 + v.z * 6) + 0.06 * Math.sin(v.y * 13 + v.x * 9); a.setXYZ(i, v.x * f, v.y * f * 0.86, v.z * f); } g.computeVertexNormals(); return g; })(), boulderMat = new THREE.MeshStandardMaterial({ roughness: 0.95 }), boulderSkin = () => { const two = t => { const c = t.clone(); c.repeat.set(3, 1.5); c.needsUpdate = true; return c; }; boulderMat.map?.dispose(); boulderMat.normalMap?.dispose(); boulderMat.map = two(Fx.u.t_rock.value); boulderMat.normalMap = two(Fx.u.t_rockN.value); };
  let still = [], rolling = [], rides = [], rideGeo = null; const stone = (s, u, r) => { const p = Road.point(s, u), y = Road.profile(s, u), m = mesh(boulderGeo, boulderMat); m.position.set(p.x, y + r * 0.45, p.z); m.rotation.set(s, u, s * 2); m.scale.setScalar(r); scene.add(m); return { m, s, u, r }; };
  const ridePlace = o => { const u = lerp(ride.off - left(o.s), right(o.s) - ride.off, (1 + Road.side(o.s)) / 2), p = Road.point(o.s, u), f = ride.l * 0.85, ya = Road.profile(clamp(o.s + f, 0, LENGTH), u), yb = Road.profile(clamp(o.s - f, 0, LENGTH), u); o.m.position.set(p.x, (ya + yb) / 2 + 0.05, p.z); o.m.rotation.order = 'YXZ'; const yaw = Road.heading(o.s) + Math.PI; o.m.rotation.set(Math.atan2(yb - ya, f * 2), yaw, 0); o.sh = { x: p.x, z: p.z, fx: -Math.sin(yaw), fz: -Math.cos(yaw), w: ride.w, l: ride.l }; };
  function populate() { // pedras, trânsito e pilares da pista aberta
    for (const o of [...rolling, ...rides]) scene.remove(o.m); rideGeo?.dispose(); still = []; const piles = [];
    rolling = rockSites.map((o, i) => { const s = o.s; for (const [d, off, r] of [[10 * M, 1.8, 3.6], [13.5 * M, 3.6, 1.8], [7.5 * M, 1, 2.6]]) { const q = s + d, g = sd(q), room = left(q) + right(q) - 13.2 - Road.hard.free * M, u = g * (half(q, g) - Math.min(off, room - r * 0.92)), p = Road.point(q, u), y = Road.profile(q, u); piles.push(World.placed(q, V(p.x, y + r * 0.45, p.z), new THREE.Euler(q, u, q * 2), r)); still.push({ s: q, x: p.x, z: p.z, y: y + r * 0.45 - r, r: r * 0.92, h: r * 1.5, kind: 'stone' }); } const k = stone(s - 14 * M, 0, 4.4 + Road.hash(i) * 1.6); k.m.visible = false; return { ...k, state: 'wait', v: V(), site: s - 14 * M }; }); World.crowd(boulderGeo, boulderMat, piles, true);
    for (const o of Road.pillars) { const r = 0.8 * M; for (let s = o.a + r; s <= o.b - r + 0.1; s += Math.max((o.b - o.a - 2 * r) / 2, 0.5)) { const q = Road.point(s, o.side * (half(s, o.side) + r + 0.25 * M)); still.push({ s, x: q.x, z: q.z, y: roadY(s), r, h: o.roof, kind: 'stone' }); } }
    rideGeo = Truck.ride(Road.track.traffic); rides = Road.buses.map(o => { const m = mesh(rideGeo, Fx.solid); if (look.spot) { m.add(Fx.headlights(...ride.lamp)); for (const x of [-1, 1]) { const b = new THREE.Mesh(bulbGeo, Fx.bulb); b.position.set(x * ride.lamp[0], ride.lamp[1], ride.lamp[2]); m.add(b); } } scene.add(m); return { m, home: o.s, parked: o.parked, s: o.s, v: 0, go: false, honk: 0, sh: null }; });
    train?.free(); yeti?.free(); train = yeti = null; if (look.ice) { const G = { boost: () => turboOn, scene, mesh, puff, chips, shove, bang, note, tone, trainHorn, roar, whoosh: () => burst(1100, 0.4, 0.35), thud: v => { if (v > 0.03) { burst(130, 0.24, 0.9 * v); shake = Math.max(shake, 0.35 * v); } }, me, rand, level: pick.diff, ballGeo: boulderGeo, ballMat: snowMat, escaped: () => { fuel = 100; tone(880, 0.14); tone(1175, 0.24, 0.1); } }; train = Wild.train(G); yeti = Wild.yeti(G); }
  }
  let train = null, yeti = null; const snowMat = new THREE.MeshStandardMaterial({ color: '#f1f6fd', roughness: 0.95 });
  // Checkpoint: dois postes e duas linhas de luz, amarelos até você passar e verdes depois
  const PASSED = new THREE.Color('#1fce4c'), NEXT = new THREE.Color('#ffc412'), MISSED = new THREE.Color('#ff3a22');
  const flags = (() => { const g = new THREE.CylinderGeometry(1.5, 1.5, 150, 12, 1, true); g.translate(0, 73, 0); const c = [], a = g.attributes.position; for (let i = 0; i < a.count; i++) c.push(1, 1, 1, a.getY(i) > 1 ? 0 : 0.8); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); const post = new THREE.InstancedMesh(Truck.flag(), Fx.clean, 8), beam = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false }), 4); post.castShadow = true; for (const m of [post, beam]) { m.setColorAt(0, NEXT); m.frustumCulled = false; scene.add(m); } return { post, beam, key: '' }; })();
  function raise() { // só redesenha quando muda
    const { post, beam } = flags, on = !!run && !run.over; post.visible = beam.visible = on; if (!on) return; const key = `${Road.id}${Road.diff}/${run.ck}/${run.missed}`; if (key === flags.key) return; flags.key = key; const m = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0), q = new THREE.Quaternion();
    for (let i = 0; i < 4; i++) for (const g of [0, 1]) { // o que passou, o próximo e mais dois
      const c = Road.checks[run.ck + i], k = i * 2 + g, hue = i === 0 ? PASSED : run.missed && i === 1 ? MISSED : NEXT; if (c && (i || run.ck)) { const sg = g ? 1 : -1, u = sg * (half(c.s, sg) + (Road.open ? 3 : -0.5)), p = Road.point(c.s, u); p.y = Road.profile(c.s, u); m.compose(p, q.setFromAxisAngle(V(0, 1, 0), Road.heading(c.s)), V(1, 1, 1)); } else m.copy(none);
      post.setMatrixAt(k, m); post.setColorAt(k, hue); if (i < 2) { beam.setMatrixAt(k, m); beam.setColorAt(k, hue); }
    }
    for (const o of [post, beam]) o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true;
  }
  const bulbGeo = new THREE.SphereGeometry(0.42, 10, 8);
  function resetWorld() { for (const r of rolling) { r.state = 'wait'; r.hit = false; r.m.visible = false; } for (const o of rides) { o.s = o.parked ? o.home : o.home + 52 * M; o.v = 0; o.go = false; ridePlace(o); } train?.reset(-1); yeti?.reset(-1); }
  // Empurra o caminhão para fora de algo que não cede
  function shove(n, depth, px, pz, vx = 0, vz = 0, give = 1.25) { const b = me.b; b.p.x += n.x * depth; b.p.z += n.z * depth; const vn = (b.v.x - vx) * n.x + (b.v.z - vz) * n.z; if (vn >= 0) return 0; b.v.x -= n.x * vn * give; b.v.z -= n.z * vn * give; b.w.y += clamp(((pz - b.p.z) * n.x - (px - b.p.x) * n.z) * -vn * 0.006, -2, 2); return -vn; }
  function traffic(dt, s) {
    const b = me.b, flat = P.flat(b, P.BOX); physics.solids = still.filter(o => Math.abs(o.s - s) < 60 * M);
    for (const o of rides) {
      const d = o.s - s; o.m.visible = Math.abs(d) < 900 * M && World.visibleAt(o.s); if (Math.abs(d) > 260 * M) continue;
      if (!o.parked && !o.go && d > 0 && d < 190 * M) { o.go = true; horn(0.35); } const want = o.go && o.s > o.home - 52 * M && !(d > 0 && d < 9 * M && Math.abs(b.v.length()) < 6) ? ride.v : 0; o.v += clamp(want - o.v, -30 * dt, 12 * dt); if (o.v > 0.01) { o.s -= o.v * dt; ridePlace(o); }
      o.honk -= dt; if (o.go && d > 0 && d < 60 * M && o.honk < 0 && o.v > 5) { horn(0.8); o.honk = 2.6; }
      if (Math.abs(d) > 20 * M) continue; const c = P.boxes(flat, o.sh), dy = b.p.y - 4.6 - o.m.position.y, H = ride.h; if (!c || dy > H) continue;
      if (dy > H - 3) { b.p.y += (H - dy) * 0.3; b.v.y = Math.max(b.v.y, 0); b.grounded = Math.max(b.grounded, 1); continue; }
      const hard = shove({ x: -c.x, z: -c.z }, c.depth, c.px, c.pz, o.sh.fx * o.v, o.sh.fz * o.v); o.v *= 0.9; if (hard > 6) { bang(hard); if (o.honk < 1.8) { horn(0.9); o.honk = 2.4; } }
    }
    for (const r of rolling) {
      const d = r.site - s;
      if (r.state === 'wait') { if (run && !run.wait && d > 30 * M && d < 30 * M + Math.max(b.v.length(), 30) * 1.15) { r.state = 'roll'; r.t = 0; const g = sd(r.site), h = World.crest(r.site) * 0.8, p = Road.point(r.site, World.wallU(r.site, h) - (3 + Road.talus(r.site)) * g); r.p = V(p.x, roadY(r.site) + h, p.z); const t = Road.heading(r.site); r.v.set(-Math.cos(t) * 9 * g, -6, Math.sin(t) * 9 * g); r.m.visible = true; rumble(1.6); for (let i = 0; i < 16; i++) puff(r.p, V(rand(-8, 8), rand(-6, 6), rand(-8, 8)), rand(5, 11), rand(1, 1.8), '#a89c86', 0.5); } continue; }
      if (r.state === 'gone') continue; r.v.y -= 90 * dt; r.p.addScaledVector(r.v, dt); const q = locate(r.p.x, r.p.z), y = Road.profile(q.s, q.u) + r.r * 0.8, t = Road.heading(q.s), g = sd(q.s), ox = -Math.cos(t) * g, oz = Math.sin(t) * g, qs = q.s, qu = q.u * g;
      if (r.p.y < y && qu < half(qs, g) + 4) { if (r.v.y < -14) { bang(Math.min(-r.v.y, 60) * clamp(1 - Math.abs(d) / (120 * M), 0, 1) * 0.7, true); for (let i = 0; i < 12; i++) puff(V(r.p.x, y - r.r, r.p.z), V(rand(-14, 14), rand(2, 9), rand(-14, 14)), rand(4, 9), rand(0.7, 1.3), '#9c8c74', 0.55); chips(r.p, 7); } r.p.y = y; r.v.y = Math.abs(r.v.y) * 0.32; const out = r.v.x * ox + r.v.z * oz; r.v.x += ox * (21 - out) * 0.5; r.v.z += oz * (21 - out) * 0.5; } else if (qu > half(qs, g) - 2) { r.v.x += ox * 30 * dt; r.v.z += oz * 30 * dt; }
      const w = r.v.length(); if (w > 1) r.m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(r.v.z, 0, -r.v.x).normalize(), w / r.r * dt)); r.m.position.copy(r.p);
      if (Math.abs(b.p.y - r.p.y) < r.r + 5) { const c = P.circle(flat, r.p.x, r.p.z, r.r); if (c) { r.hit = true; const hard = shove({ x: c.x, z: c.z }, c.depth, c.px, c.pz, r.v.x, r.v.z, 0.8); r.v.x -= c.x * 16; r.v.z -= c.z * 16; r.v.y += 8; if (hard > 4) bang(hard + 14); } }
      r.t += dt; if (r.t > 5 && qu < -half(qs, -g) - 8 * M && r.v.length() < 9) { r.state = 'gone'; continue; } // parou lá embaixo
      if (r.p.y < roadY(qs) - 130 * M || qu < -150 * M) { r.state = 'gone'; r.m.visible = false; }
    }
  }

  // ---------------------------------------------------------------- poeira, lama e respingos: cartões macios; pedrinhas: pedaços sólidos
  const DUST = 420, dust = (() => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const at = { where: 4, tint: 4 }, a = {}; for (const k in at) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(DUST * at[k]), at[k]); a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); } const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: Fx.tex.puff }, lit: { value: new THREE.Color() } }, vertexShader: 'attribute vec4 where, tint; varying vec2 vUv; varying vec4 c; void main(){ float a = where.x * 3. + where.z; vec2 p = position.xy; p = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)); vUv = uv; c = tint; vec4 q = viewMatrix * vec4(where.xyz, 1.); q.xy += p * where.w; gl_Position = projectionMatrix * q; }', fragmentShader: 'uniform sampler2D t; uniform vec3 lit; varying vec2 vUv; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb * lit, texture2D(t, vUv).a * c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return { m, a, list: Array.from({ length: DUST }, () => ({ life: 0, max: 1, p: V(), v: V(), size: 1, c: new THREE.Color(), k: 1, fall: 0 })), next: 0 }; })();
  const pales = {}, pale = c => look.splash ? c : pales[c] ||= `#${new THREE.Color(c).lerp(new THREE.Color('#fff6e6'), 0.5).getHexString()}`; // a neve já é branca
  function puff(p, v, size, life, color, k = 0.5, fall = 0) { const o = dust.list[dust.next++ % DUST]; o.p.copy(p); o.v.copy(v); o.size = size; o.life = o.max = life; o.c.set(color); o.k = k; o.fall = fall; }
  const CHIPS = 90, chip = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5), new THREE.MeshStandardMaterial({ color: '#8d8069', roughness: 1 }), CHIPS), chipList = Array.from({ length: CHIPS }, () => ({ life: 0, p: V(), v: V(), r: 0 })); chip.frustumCulled = false; chip.castShadow = true; scene.add(chip); let chipNext = 0;
  function chips(p, n, v = V(), low = 0) { for (let i = 0; i < n; i++) { const o = chipList[chipNext++ % CHIPS]; o.p.copy(p); o.p.y += low; o.v.set(rand(-16, 16), rand(8, 30), rand(-16, 16)).addScaledVector(v, 0.4); o.life = rand(1, 2.2); o.r = rand(0.3, 1.2); } }
  const UPV = V(0, 1, 0), tV = V(), tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tS = V();
  const chipColor = () => chip.material.color.set(look.chip || '#8d8069');
  function particles(dt) {
    const { where, tint } = dust.a; dust.list.forEach((o, i) => { o.life = Math.max(0, o.life - dt); if (!o.life) { where.array[i * 4 + 3] = 0; return; } o.v.y -= o.fall * dt; o.v.multiplyScalar(1 - Math.min(dt * (o.fall ? 0.3 : 1.6), 0.9)); o.p.addScaledVector(o.v, dt); const k = o.life / o.max; where.setXYZW(i, o.p.x, o.p.y, o.p.z, o.size * (o.fall ? 1 : 1.7 - k)); tint.setXYZW(i, o.c.r, o.c.g, o.c.b, o.k * Math.min(k * 1.6, 1) * Math.min((1 - k) * 18, 1)); }); where.needsUpdate = tint.needsUpdate = true;
    dust.m.material.uniforms.lit.value.copy(World.now.sun).multiplyScalar(0.11 * World.now.pow + 0.36); if (look.splash) { const c = dust.m.material.uniforms.lit.value, l = Math.max(c.r, c.g, c.b); c.setRGB(l * 0.95, l * 0.98, l); } // na neve a luz quente deixaria o pó bege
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
  function voice(freqs, time, volume, { type = 'sawtooth', low = 1500, attack = 0.1, fall = 1, growl = 0, hiss = 0 } = {}) { // acorde ou grito: osciladores num filtro, com tremor e sopro
    if (!audio) return; const { ctx, out, noise } = audio, t = ctx.currentTime, f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = low; f.Q.value = growl ? 3 : 0.5; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(volume, t + attack); g.gain.setValueAtTime(volume, t + time * 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + time); f.connect(g).connect(out);
    for (const q of freqs) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(q * (growl ? 0.7 : 1), t); if (growl) o.frequency.linearRampToValueAtTime(q * 1.25, t + time * 0.25); o.frequency.exponentialRampToValueAtTime(q * fall, t + time); o.connect(f); o.start(t); o.stop(t + time); }
    if (growl) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = growl; d.gain.value = volume * 0.7; l.connect(d).connect(g.gain); l.start(t); l.stop(t + time * 0.9); } if (hiss) { const n = ctx.createBufferSource(), d = ctx.createGain(); n.buffer = noise; d.gain.value = hiss; n.connect(d).connect(f); n.start(t, Math.random(), time); }
  }
  const trainHorn = v => voice([277, 330, 392, 466, 554], 1.7, 0.085 * v, { attack: 0.12 }), roar = v => { voice([78, 79.6, 117, 156], 1.9, 0.34 * v, { low: 720, fall: 0.55, growl: 27, hiss: 0.9 }); shake = Math.max(shake, 0.3 * v); };
  function bang(hard, soft) { rumble2(clamp(hard / 45, 0.2, 1), 220); shake = Math.max(shake, clamp(hard / 60, 0, 1.2)); burst(soft ? 260 : 620, 0.35, clamp(hard / 50, 0.15, 1)); }

  // ---------------------------------------------------------------- controles
  const keys = new Set(), press = { gas: false, brake: false, turbo: false, hand: false }; let wheel = 0, wheelId = null, turned = false;
  const touchOn = () => root.classList.add('touch'); if (matchMedia('(pointer:coarse)').matches) touchOn();
  const spot = e => turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
  const release = () => { keys.clear(); for (const k in press) { press[k] = false; $(k).classList.remove('down'); } wheel = 0; wheelId = null; };
  const sheets = ['pause', 'map', 'result'], open = () => sheets.some(k => !$(k).hidden);
  addEventListener('keydown', e => { if (e.target.matches?.('select,input')) return; const k = e.code; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k) && !open() && (run || !e.target.matches?.('button'))) e.preventDefault(); if (e.repeat) return; keys.add(k); if (k === 'Escape' && !$('map').hidden) $('closeMap').click(); else if (k === 'Escape' || k === 'KeyP') !run ? 0 : $('pause').hidden ? pause() : resume(); if (k === 'KeyR' && run && !open()) respawn(); if (k === 'KeyF') full(); });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', release); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchOn(); });
  for (const k in press) { const b = $(k), set = v => { press[k] = v; b.classList.toggle('down', v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); set(true); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(false)); }
  { const w = $('wheel'), move = e => { if (e.pointerId !== wheelId) return; const half = w.offsetWidth / 2, d = clamp((spot(e).x - w.offsetLeft - half) / (half - 14), -1, 1); wheel = Math.sign(d) * Math.abs(d) ** 1.6; }; w.addEventListener('pointerdown', e => { e.preventDefault(); wheelId = e.pointerId; w.setPointerCapture?.(e.pointerId); move(e); }); w.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) w.addEventListener(t, e => { if (e.pointerId !== wheelId) return; wheelId = null; wheel = 0; }); }
  // Controle (PS5, Xbox): na corrida dirige; nos menus, direcional ou alavanca escolhe e X confirma
  const padNow = () => { try { return [...(navigator.getGamepads?.() || [])].find(p => p?.connected && p.buttons.length > 9) || null; } catch { return null; } }; // alguns navegadores bloqueiam dentro de outra página
  let padOn = false, padWas = {}; const rumble2 = (k, ms) => { if (padOn) try { padNow()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.6 })?.catch?.(() => {}); } catch {} };
  const sel = b => { document.querySelector('.sel')?.classList.remove('sel'); if (b) { b.classList.add('sel'); b.scrollIntoView?.({ block: 'nearest' }); } };
  addEventListener('pointerdown', () => { padOn = false; root.classList.remove('pad'); sel(); });
  const sheetUp = () => ['map', 'result', 'pause'].map($).find(s => !s.hidden) || (run ? null : $('title'));
  function padMenu() {
    const p = padNow(); if (!p) { if (padOn) { padOn = false; root.classList.remove('pad'); sel(); if (matchMedia('(pointer:coarse)').matches) touchOn(); if (run && !run.over && !open()) pause(); } return; }
    const x = p.axes[0] || 0, y = p.axes[1] || 0, now = { ok: p.buttons[0].pressed, no: p.buttons[1].pressed, tri: p.buttons[3].pressed, opt: p.buttons[9].pressed, next: !!p.buttons[13]?.pressed || !!p.buttons[15]?.pressed || Math.max(x, y) > 0.6, prev: !!p.buttons[12]?.pressed || !!p.buttons[14]?.pressed || Math.min(x, y) < -0.6 }, hit = k => now[k] && !padWas[k];
    if (!padOn && (p.buttons.some(b => b.pressed) || Math.abs(x) > 0.5 || Math.abs(y) > 0.5)) { padOn = true; root.classList.add('pad'); root.classList.remove('touch'); release(); note('Controle conectado', 1.6); }
    if (padOn) {
      const box = sheetUp(), area = box?.id === 'map' ? $('side') : box;
      if (area) {
        const all = [...area.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent), main = area.querySelector('#go,#again,#resume,#start'), cur = all.find(b => b.classList.contains('sel')) || (sel(main), main);
        if (hit('next')) sel(all[(all.indexOf(cur) + 1) % all.length]); else if (hit('prev')) sel(all[(all.indexOf(cur) + all.length - 1) % all.length]);
        else if (hit('ok')) { const i = all.indexOf(cur); cur?.click(); if (sheetUp() === box) { const now = [...area.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent); sel(now[i]); } else sel(); }
        else if (hit('no')) { if (box.id === 'map') $('closeMap').click(); else if (box.id === 'pause') resume(); } else if (hit('opt') && box.id === 'pause') resume();
      } else if (run) { sel(); if (hit('opt')) pause(); else if (hit('tri') && !run.wait) respawn(); }
    }
    padWas = now;
  }
  function readInput() {
    const on = (...c) => c.some(k => keys.has(k)); let throttle = (on('KeyW', 'ArrowUp') || press.gas || press.turbo ? 1 : 0) - (on('KeyS', 'ArrowDown') || press.brake ? 1 : 0), steer = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + wheel, turbo = on('Space', 'ShiftLeft') || press.turbo, hand = on('KeyC', 'KeyE') || press.hand;
    const pad = padNow(); if (pad) { const v = b => pad.buttons[b]?.value || 0, x = pad.axes[0] || 0, d = Math.max(Math.abs(x) - 0.1, 0) / 0.9; steer += Math.sign(x) * d ** 1.3; throttle += v(7) - v(6); turbo ||= v(0) > 0.5; if (v(0) > 0.5 && !v(6)) throttle = 1; hand ||= [1, 2, 4, 5].some(b => v(b) > 0.5); }
    return { throttle: clamp(throttle, -1, 1), steer: clamp(steer, -1, 1), turbo, hand };
  }

  // ---------------------------------------------------------------- corrida: trecho, tempo, quedas
  { let t = ''; for (let v = 0; v <= 180; v += 10) { const a = (v / 180 * 270 - 135) * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a), big = v % 30 === 0, p = r => `${(70 + x * r).toFixed(1)} ${(70 + y * r).toFixed(1)}`; t += `<path d="M${p(60)}L${p(big ? 53 : 56)}" stroke="${v >= 120 ? '#e8321f' : '#eef1ea'}" stroke-width="${big ? 2.4 : 1.2}"/>`; if (big && v && v < 180) t += `<text x="${(70 + x * 39).toFixed(1)}" y="${(73.4 + y * 39).toFixed(1)}">${v}</text>`; } $('ticks').innerHTML = t; }
  let busy = true, run = null, fuel = 100, spent = false, turboOn = false, lost = null, flipped = 0, stuck = 0, noteT = 0, bigT = 0, mud = 0, time = 0, drop = 0;
  const big = (t, d = 0.9) => { $('big').textContent = t; bigT = d; }, note = (t, d = 2.6) => { $('note').textContent = t; noteT = d; }, fade = on => $('fade').classList.toggle('on', on);
  // Velocidade mínima para cada buraco, pela conta do salto
  function needs() { for (const g of gaps) { const slope = (roadY(g.a) - roadY(g.a - 3)) / 3, drop = roadY(g.a) - roadY(g.b); let v = 30; for (; v < 190; v++) { const c = Math.cos(Math.atan(slope)), vy = v * c * slope, t = (vy + Math.sqrt(vy * vy + 2 * cfg.gravity * Math.max(drop, 0.1))) / cfg.gravity; if (v * c * t > g.w + 9) break; } g.need = v; } }
  const KMH = 3.6 / M; let hazards = []; const dangers = () => [...gaps.map(g => ({ kind: 'gap', s: g.a, end: g.b, g })), ...slides.map(d => ({ kind: 'slide', s: d.a, end: d.b })), ...rockSites.map(r => ({ kind: 'rock', s: r.s - 14 * M, end: r.s + 14 * M })), ...Road.bridges.map(b => ({ kind: 'bridge', s: b.a, end: b.b })), ...Road.covers.map(c => ({ kind: c.kind, s: c.a, end: c.a + 10 * M })), ...Road.ridges.filter(o => o.h > 80 * M).map(o => ({ kind: 'dune', s: o.s, end: o.s })), ...Road.patches.map(o => ({ kind: 'ice', s: o.s - o.a, end: o.s + o.a * 0.5 })), ...Road.lakes.filter(l => l[0] > 0).map(l => ({ kind: 'lake', s: l[0], end: l[0] + 30 * M }))].sort((a, b) => a.s - b.s);
  const lastOf = (i, z = pick.size) => Math.min(i + cfg.sizes[z].n, stages.length) - 1; // último trecho da corrida
  const startOf = i => i ? stages[i].from - 30 * M : 14 * M;
  function startStage(i, only) { // only: recomeça sem mudar o fim da corrida
    while (todo.length) prepare(...todo.shift()); for (const k of sheets) $(k).hidden = true; $('title').hidden = true; $('hud').hidden = false; fade(false); lost = null; flipped = away = 0; fuel = 100; spent = false; release(); resetWorld(); warp(Road.pose(startOf(i)));
    run = { stage: i, first: i, origin: only ? run.origin : i, end: only ? run.end : lastOf(i), clock: 0, falls: 0, wait: 3, said: 4, total: 0, allFalls: 0, done: [], drift: 0, ck: Road.checks.findIndex(c => c.start === i), missed: false }; drift.p = drift.hold = 0; pick.start = i; keep(); marks(); last = performance.now();
  }
  const keep = () => { save.pick = { ...pick }; store(); };
  function grade(i, clock, falls) { const B = save.tracks[`${pick.track}/${cfg.levels[pick.diff].id}`] ||= {}, stars = 1 + (clock <= stages[i].gold ? 1 : 0) + (falls === 0 ? 1 : 0), b = B[i]; B[i] = { time: b ? Math.min(b.time, clock) : clock, stars: Math.max(b?.stars || 0, stars) }; store(); return stars; }
  const star = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  function endStage() {
    const i = run.stage, n = grade(i, run.clock, run.falls); run.done.push(n); run.total += run.clock; run.allFalls += run.falls; [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.28, k * 0.1));
    if (i < run.end) { note(`${star(n)}  ${stages[i].name} em ${mmss(run.clock)}. Agora: ${stages[i + 1].name}`, 5); run.stage++; run.clock = 0; run.falls = 0; if (pick.size === 3) { pick.start = run.stage; keep(); } marks(); return; }
    run.over = true; const R = $('result'); R.querySelector('h2').textContent = run.end === stages.length - 1 && !run.first ? 'Pista inteira!' : run.end === stages.length - 1 ? Road.track.goal + '!' : 'Chegou!'; $('stars').textContent = star(Math.min(...run.done)); R.querySelector('p').textContent = `Tempo: ${mmss(run.total)}. ${run.allFalls === 0 ? 'Nenhuma queda!' : run.allFalls === 1 ? '1 queda.' : run.allFalls + ' quedas.'}${run.drift > 25 ? ` Drift: ${meters(run.drift)} pontos.` : ''}`; if (pick.size === 3) { pick.start = 0; keep(); } setTimeout(() => { if (run?.over) { release(); R.hidden = false; } }, 1600);
  }
  // Volta para o último checkpoint, ou para o ponto pedido
  function respawn(at) {
    if (!run || run.over) return; const s = typeof at === 'number' ? at : Road.checks[run.ck].s; lost = null; away = flipped = stuck = drop = 0; fuel = 100; run.missed = false; for (const r of rolling) if (r.site > s) { r.state = 'wait'; r.hit = false; r.m.visible = false; } for (const o of rides) if (!o.parked && Math.abs(o.s - s) < 22 * M) { o.s = s - 45 * M; ridePlace(o); } train?.reset(s); yeti?.reset(s); warp(Road.pose(s)); fade(false);
  }
  // Fora da pista: cinco segundos para voltar. Passou disso, morre e recomeça onde saiu (no lugar livre mais perto, para trás)
  const AWAY = 5; let away = 0, kept = 0;
  function outside(out) {
    const far = out > (Road.open ? (away ? 2 : 5) : away ? 1 : 3) * M; if (!far) { if (away > 0.4) tone(880, 0.1, 0, 'triangle', 0.14); away = 0; kept = here.s; return false; }
    const was = Math.ceil(AWAY - away); away += DT; const n = Math.ceil(AWAY - away); if (n < was && n > 0) { if (n < 4) big(n); tone(n > 1 ? 520 : 700, 0.14, 0, 'square', 0.11); } if (away < AWAY) return false;
    const from = Road.checks[run.ck].s; let s = Math.max(kept, from); while (s > from && !(Road.clear(s) && Math.abs(Road.bend(s)) * M < 0.06)) s -= 2 * M; lost = { t: 0.9, y: me.b.p.y, cam: camera.position.clone(), back: Math.max(s, from) }; run.falls++; note('Ficou fora da pista!', 2); tone(220, 0.5, 0, 'square', 0.13); return true;
  }
  // Passar perto do próximo ponto vale; passar direto por ele, não: o jogo manda voltar
  function checkpoints() {
    const C = Road.checks, c = C[run.ck + 1]; if (!c || lost) return; const g = here.u < 0 ? -1 : 1;
    if (Math.abs(here.s - c.s) < 5 * M && Math.abs(here.u) < half(c.s, g) + (Road.open ? 26 : 6) * M) { run.ck++; if (run.missed) note('Checkpoint! Pode seguir', 1.6); run.missed = false; { const e = $('alt'); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); } tone(988, 0.09, 0, 'triangle', 0.16); tone(1319, 0.16, 0.07, 'triangle', 0.16); return; }
    const was = run.missed; run.missed = here.s > c.s + 16 * M || (was && here.s > c.s + 5 * M); if (run.missed && !was) { note('Você pulou um checkpoint', 2.4); tone(330, 0.3, 0, 'square', 0.12); }
  }
  const DT = 1 / 60, drift = { p: 0, hold: 0 };
  // Andar de lado no gelo soma pontos e enche o turbo
  function driftScore(b) {
    const k = Math.abs(b.slide || 0), v = b.v.length(); if (!run || run.over || lost) { drift.p = 0; return; }
    if ((b.held > 0 || b.icy > 0.5) && k > 0.22 && v > 26 && Math.abs(here.u) < half(here.s, here.u < 0 ? -1 : 1) + 8 * M) { drift.p += k * v * DT * 2; drift.hold = 0.45; if (drift.p > 25) note(`Drift ${Math.round(drift.p)}`, 0.9); }
    else if (drift.p && (drift.hold -= DT) <= 0) { if (drift.p > 25) { run.drift += drift.p; fuel = Math.min(fuel + drift.p / 6, 100); note(`Drift ${Math.round(drift.p)}! Turbo carregado`, 1.6); tone(880, 0.14); tone(1175, 0.2, 0.09); } drift.p = 0; }
  }
  // Volante com peso: vira num ritmo firme e volta para o meio um pouco mais depressa
  const heavy = (now, want) => { const d = want - now, back = Math.abs(want) < Math.abs(now) || want * now < 0, most = (back ? 5.5 : 3.4) * DT; return now + clamp(d * DT * 9, -most, most); };
  function step() {
    time += DT; const b = me.b, raw = open() || lost || run?.over ? { throttle: run?.over ? -0.2 : 0, steer: 0, turbo: false, hand: false } : readInput(), locked = !run || run.wait > 0;
    if (run && run.wait > 0) { run.wait -= DT * 1.3; const n = Math.ceil(run.wait); if (n < run.said && n <= 3) { run.said = n; if (n > 0) { big(n); tone(440, 0.18); } else { big('Vai!'); tone(880, 0.45); run.wait = 0; } } } else if (run && !run.over) run.clock += DT;
    if (!raw.turbo) spent = false; turboOn = raw.turbo && !spent && fuel > 0 && !locked && raw.throttle > 0.05; fuel = clamp(fuel + (turboOn ? -30 : 17) * DT, 0, 100); if (fuel <= 0) spent = true; me.steer = heavy(me.steer, raw.steer);
    me.p0.copy(b.p); me.q0.copy(b.q); const t = cfg.truck, v0 = b.v.clone(); P.step(b, { throttle: raw.throttle, steer: me.steer, hand: raw.hand, turbo: turboOn, locked: locked || (run?.over && b.v.length() < 30) }, { speed: t.speed * tune.speed, accel: t.accel * tune.accel, grip: t.grip * tune.grip, turn: tune.turn }, cfg.gravity * tune.gravity, DT, physics);
    me.acc.lerp(b.v.clone().sub(v0).divideScalar(DT).applyQuaternion(b.q.clone().conjugate()), 0.16); // para inclinar a carroceria
    const q = locate(b.p.x, b.p.z), leap = Math.abs(q.s - here.s) > 25 * M, wasY = roadY(here.s); here = { s: q.s, u: q.u }; traffic(DT, here.s); { const on = !!run && !run.wait && !run.over && !lost; train?.step(DT, here.s, on); yeti?.step(DT, here.s, on); } driftScore(b); wheels(); // leap: caiu da estrada e a mais próxima virou outra curva da serra
    if (b.hit > 12) { bang(b.hit); chips(b.p.clone().addScaledVector(V(-physics.wall(b.p.x, b.p.z).x, 0, -physics.wall(b.p.x, b.p.z).z), 6), 4); }
    if (b.impact > 14) { bang(b.impact * 0.9, true); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; puff(V(b.p.x + Math.cos(a) * 6, b.p.y - 5, b.p.z + Math.sin(a) * 6), V(Math.cos(a) * 20, 4, Math.sin(a) * 20), 7, 1.1, look.dust || '#a5906f', 0.5); } chips(b.p, 8, b.v, -5); }
    if (!run || run.over) return; const y = roadY(here.s), up = V(0, 1, 0).applyQuaternion(b.q).y;
    const g = here.u < 0 ? -1 : 1, out = Math.abs(here.u) - half(here.s, g), depth = Road.climb(here.s, g), hole = gaps.some(g => here.s > g.a - 2 * M && here.s < g.b + 3 * M), low = out > 0 && depth > -45 * M && !hole ? Math.min(depth, 0) - 5 * M : -7 * M;
    // Queda é só de verdade: no buraco ou penhasco abaixo. No campo aberto, sair da pista dá cinco segundos para voltar
    const cliff = Road.climb(here.s, g) < -4 * M; drop = cliff && out > 1.5 * M && b.p.y < y - 6.5 * M ? drop + DT : 0;
    const fell = hole ? b.p.y < y - 7 * M : Road.open ? false : leap ? b.p.y < wasY - 6 * M : cliff && (b.p.y < y + low || (out > 9 * M && depth < -45 * M) || drop > 0.5);
    if (!lost && fell) { lost = { t: 0, y: b.p.y, cam: camera.position.clone() }; run.falls++; note(hole ? 'Faltou velocidade!' : 'Caiu!', 2); }
    checkpoints(); if (!lost) outside(out);
    if (lost) { lost.t += DT; if (lost.t > 1.9) fade(true); if (lost.t > 2.25) respawn(lost.back); return; }
    flipped = up < 0.3 && b.v.length() < 25 ? flipped + DT : 0; if (flipped > 1.4) respawn();
    stuck = raw.throttle > 0.5 && !locked && b.v.length() < 2 ? stuck + DT : 0; if (stuck > 2.5) { note('Dê ré ou toque na seta para voltar ao checkpoint.', 3); stuck = 0; }
    const next = Road.checks[run.ck + 1]; if (here.s > Math.min(stages[run.stage].to, LENGTH - 45 * M) && (!next || next.s > stages[run.stage].to)) endStage();
  }
  // Marcas de pneu, poeira, lama e pedrinhas que caem da beirada
  let tread = 0.1; const PRINT = P.HUBS.map(h => V(h.x, 0, h.z)); let along = 0;
  function wheels() {
    const b = me.b, v = b.v.length(), n = World.now, wet = clamp(n.wet * 1.5, 0, 1); along += Math.abs(b.speed) * DT; const falling = waterfalls.some(f => Math.abs(f.s - here.s) < 7 * M); const iced = look.ice ? Road.ice(here.s, here.u) : 0, dirty = v > 14 && b.grounded ? (1 - iced) * (look.sand || look.ice ? 1 : 0.5 + wet * 0.5) : 0; // cada chão suja do seu jeito; o gelo limpo não suja, e vai limpando o pneu
    mud = clamp(mud + DT * 0.016 * dirty - (falling ? DT * 0.5 : 0), 0.1, 1); tread = clamp(tread + DT * 0.16 * dirty - (v > 14 && b.grounded ? DT * 0.3 * iced : 0) - (falling ? DT * 0.6 : 0), 0.04, 1);
    PRINT.forEach((h, i) => {
      const p = h.clone().setY(P.HUBS[i].y - b.lengths[i] - P.R).applyQuaternion(b.q).add(b.p), on = b.grounded && p.y < physics.height(p.x, p.z) + 0.7, q = locate(p.x, p.z), s = q.s, u = q.u, old = prints.get(i); if (on && old) Fx.tracks.stamp(old[0], old[1], s, u, 1.55, along); if (on) prints.set(i, [s, u]); else prints.delete(i);
      if (on && v > 9 && Math.random() < 0.06 + v * 0.0046 + Math.abs(b.slide || 0) * 0.5) puff(p, V(rand(-4, 4), rand(4, 11), rand(-4, 4)).addScaledVector(b.v, 0.62), rand(6, 12) * (1 - wet * 0.4), rand(0.9, 1.9), pale(wet > 0.5 ? look.splash || '#9a8d78' : look.dust || '#b39a74'), 0.6 * (1 - wet * 0.55)); // mais clara que o chão, para aparecer
      if (on && (wet > 0.35 || falling) && v > 16 && Math.random() < v * 0.003) puff(p, V(rand(-9, 9), rand(10, 24), rand(-9, 9)).addScaledVector(b.v, 0.35), rand(0.8, 2), 0.7, falling ? '#dfe7e8' : look.splash || '#5d4c38', 0.8, 60);
      if (on && v > 20 && Math.random() < 0.02) chips(p, 1, b.v); if (on && Math.abs(u) > half(s, u < 0 ? -1 : 1) - 1.5 && Math.random() < 0.3) { chips(p, 2, V(0, 0, 0)); }
    });
  }

  // ---------------------------------------------------------------- desenho e câmera
  const camLook = V(0, 0, -1), camPos = V(), focus = V(); let lens = 0, showcase = null;
  function drawTruck(alpha, dt) {
    const b = me.b; me.g.position.lerpVectors(me.p0, b.p, alpha); me.g.quaternion.slerpQuaternions(me.q0, b.q, alpha); me.roll = (me.roll - (b.speed || 0) / P.R * dt) % (Math.PI * 2); const a = b.angle || 0;
    me.wheels.forEach((w, i) => { const h = P.HUBS[i], y = h.y - b.lengths[i]; w.position.y = y > w.position.y ? y : lerp(w.position.y, y, Math.min(dt * 25, 1)); w.rotation.set(me.roll, i < 2 ? -a : a * 0.6, 0); }); me.axles.forEach((x, i) => { const l = me.wheels[i * 2].position.y, r = me.wheels[i * 2 + 1].position.y; x.position.y = (l + r) / 2; x.rotation.z = Math.atan2(r - l, 10); });
    // A carroceria deita para fora da curva, empina na arrancada e mergulha na freada, com mola; os amortecedores acompanham
    { const L = me.lean, tz = clamp(me.acc.x * 0.00165, -0.17, 0.17), tx = clamp(-me.acc.z * 0.0013, -0.09, 0.09); for (let n = 0; n < 2; n++) { const h = dt / 2; L.vz += ((tz - L.z) * 95 - L.vz * 7.5) * h; L.z += L.vz * h; L.vx += ((tx - L.x) * 95 - L.vx * 7.5) * h; L.x += L.vx * h; } L.z = clamp(L.z, -0.22, 0.22); L.x = clamp(L.x, -0.12, 0.12); const B = me.body; B.rotation.set(L.x, 0, L.z); B.position.set(0, -0.8, 0).sub(V(0, -0.8, 0).applyEuler(B.rotation)); B.updateMatrix(); }
    for (const o of [...me.shocks, ...me.links]) { const { s, z, a, b: low } = o.userData, x = me.axles[z > 0 ? 1 : 0], A = tS.copy(a).applyMatrix4(me.body.matrix), y = x.position.y + Math.sin(x.rotation.z) * low.x + low.y, D = tV.set(low.x, y, z * 5.2 + low.z).sub(A); o.position.set(low.x, y, z * 5.2 + low.z); o.scale.set(1, D.length(), 1); o.quaternion.setFromUnitVectors(UPV, D.normalize().negate()); }
    for (const { m, list } of me.parts) { list.forEach((o, i) => { o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }
  }
  function follow(dt) {
    focus.copy(me.g.position); shake = Math.max(shake - dt * 3.2, 0);
    if (lost) { camera.position.lerp(lost.cam.clone().add(V(0, 7, 0)), 1 - Math.exp(-3 * dt)); camera.lookAt(focus); return; } // a câmera fica na beira e vê a queda
    const b = me.b, v = b.v, speed = v.length(), dir = !b.grounded && speed > 15 ? v.clone() : V(0, 0, -1).applyQuaternion(b.q); dir.y = 0; if (dir.lengthSq() < 0.05) dir.copy(camLook); dir.normalize(); if (!camReady) { camLook.copy(dir); Fx.cut = true; } else camLook.lerp(dir, 1 - Math.exp(-4.6 * dt)).normalize();
    focus.y += 5; const far = (29 + speed * 0.05) * tune.camera, y = focus.y + 10 * tune.camera; camPos.set(focus.x - camLook.x * far, camReady ? camPos.y + (y - camPos.y) * (1 - Math.exp(-9 * dt)) : y, focus.z - camLook.z * far); camReady = true;
    const q = locate(camPos.x, camPos.z), s = q.s, inn = Road.covered(s).k > 0.3, lo = Road.wallness(s, -1) > 0.5 || inn ? 3.5 - left(s) : -1e9, hi = Road.wallness(s, 1) > 0.5 || inn ? right(s) - 3.5 : 1e9; let cu = q.u; if (cu > hi || cu < lo) { cu = clamp(cu, lo, hi); const t = Road.point(s, cu); camPos.x = t.x; camPos.z = t.z; } camPos.y = Math.max(Math.min(camPos.y, Road.roofAt(s, cu) - 2.2), roadY(s) + 6); if (Math.abs(cu) > half(s, cu < 0 ? -1 : 1)) camPos.y = Math.max(camPos.y, physics.height(camPos.x, camPos.z) + 6); camera.position.copy(camPos); camera.lookAt(focus.clone().addScaledVector(camLook, 12));
    if (!calm) { const t = performance.now() * 0.038; camera.translateX(Math.sin(t) * shake * 0.7); camera.translateY(Math.cos(t * 1.3) * shake * 0.7); } const fov = 62 + (camera.aspect < 1 ? 12 : 0) + (calm ? 0 : clamp(speed / 150, 0, 1) * 13 + (turboOn ? 6 : 0)); camera.fov += (fov - camera.fov) * Math.min(dt * 6, 1); camera.updateProjectionMatrix();
  }
  // Abertura: o caminhão parado na beira, visto do vazio
  function pickView() { const signs = [...stages.map(t => t.i ? t.from : 30 * M), ...gaps.map(g => g.a - 75 * M), ...slides.map(d => d.a - 45 * M), ...rockSites.map(o => o.s - 55 * M)]; let b = { k: -9 }; for (let s = 220 * M; s < LENGTH - 220 * M; s += 5 * M) { const g = sd(s), c = Road.covers.find(c => s > c.a - 15 * M && s < c.b + 15 * M), k = Road.bend(s) * g + Road.dropness(s, -g) * 0.02 + Road.wallness(s, g) * 0.02 + (c ? (look.spot && c.a < s - 30 * M && c.b > s + 30 * M ? 0.05 : -0.05) : 0); if (k > b.k && signs.every(q => s < q - 45 * M || s > q + 25 * M) && gaps.every(g => Math.abs(g.a - s) > 110 * M) && rides.every(o => Math.abs(o.home - s) > 100 * M) && Road.slides.every(o => s < o.a - 30 * M || s > o.b + 30 * M)) b = { k, s }; } showcase = b.s; }
  function openTitle() { run = null; $('note').textContent = ''; lost = null; resetWorld(); const s = showcase - 4 * M, g = -sd(s); warp(Road.pose(s, g * (half(s, g) - 9.5))); $('title').hidden = false; $('hud').hidden = true; fade(false); startLook(); }
  function titleView(now) { const t = calm ? 0 : Math.sin(now * 0.00013), wide = clamp(1.25 / camera.aspect, 0.85, 1.9), s = showcase + (11 + t * 9) * M, g = -sd(showcase), p = Road.point(s, g * (half(s, g) + (17 + 3 * wide) * M * wide)); camera.fov = 46; camera.updateProjectionMatrix(); camera.position.set(p.x, Math.max(me.g.position.y + (2 + 3 * t) * M, Road.natural(p.x, p.z) + 5 * M), p.z); const q = Road.point(showcase + (camera.aspect > 1 ? 9 : 0) * M, 0); camera.lookAt(q.x, me.g.position.y - (camera.aspect > 1 ? 1 : 2.5) * M, q.z); focus.copy(me.g.position); }

  let skyKey = -1;
  // Sombra de contato do caminhão e dos dois veículos mais perto, e a inclinação do chão para o reflexo nas poças
  const slopeA = V(), slopeB = V();
  function shadeUnder(s) {
    const b = me.b, f = V(0, 0, -1).applyQuaternion(b.q), high = b.p.y - physics.height(b.p.x, b.p.z) - 5.4; Fx.under(0, b.p.x, b.p.z, -f.x, -f.z, 5.6, 8.6, 0.72 * clamp(1 - high / 14, 0, 1));
    const by = rides.filter(o => o.sh && Math.abs(o.s - s) < 160 * M).sort((a, c) => Math.abs(a.s - s) - Math.abs(c.s - s)); for (let i = 0; i < 2; i++) { const h = by[i]?.sh; if (h) Fx.under(i + 1, h.x, h.z, h.fx, h.fz, h.w * 0.9, h.l * 0.95, 0.72); else Fx.under(i + 1, 1e6, 0, 0, 1, 1, 1, 0); }
    if (look.ice) { Fx.floor(slopeA.set(0, 1, 0)); return; } Road.point(Math.max(s - 2 * M, 0), 0, slopeA); slopeA.y = roadY(Math.max(s - 2 * M, 0)); Road.point(Math.min(s + 12 * M, LENGTH), 0, slopeB); slopeB.y = roadY(Math.min(s + 12 * M, LENGTH)); slopeB.sub(slopeA); const l = Math.hypot(slopeB.x, slopeB.z) || 1, k = slopeB.y / l; Fx.floor(slopeA.set(-slopeB.x / l * k, 1, -slopeB.z / l * k).normalize());
  }
  function light(s, now) {
    const n = World.weather(s), k = Fx.sky; scene.fog.color.copy(n.fog); scene.fog.density = n.dens; sun.color.copy(n.sun); sun.intensity = n.pow * (1 + (0.6 / 0.997 - Fx.SUN.y) * 0.9); hemi.intensity = n.hemi; k.top.value.copy(n.top); k.low.value.copy(n.low); k.sunC.value.copy(n.sun); k.cover.value = n.cover; k.glow.value = clamp(n.pow / 4.2, 0.25, 1.2);
    Fx.u.uWet.value = n.wet; Fx.u.uSunC.value.copy(n.sun).multiplyScalar(n.pow); Fx.u.uMud.value = mud; Fx.u.uTread.value = tread; Fx.u.uBounce.value.copy(GROUND).multiplyScalar(0.25 + n.pow * 0.42); Fx.beam.uniforms.k.value = n.lamp * 0.5; me.lights.visible = n.lamp > 0.03; if (look.spot) { lantern.intensity = 900 * n.lamp; lantern.position.set(0, 3.2, -6).applyQuaternion(me.g.quaternion).add(me.g.position); } Fx.water.uniforms.light.value = 0.5 + n.pow * 0.11; Fx.grade.warm.value.set(...n.warm); Fx.grade.cool.value.set(...n.cool); Fx.grade.expo.value = n.expo;
    if (n.key !== skyKey) { skyKey = n.key; scene.environment = Fx.environment(n.key, look.ground); } const near = waterfalls.reduce((m, f) => Math.min(m, Math.abs(f.s - s)), 1e9) / M; lens = calm ? 0 : lerp(lens, near < 9 && run ? 1 : look.ice ? 0 : n.rain * 0.28, 0.06); Fx.grade.lens.value = lens; return near;
  }

  // ---------------------------------------------------------------- painel
  const ICON = { gap: 'M15 38h9M40 41h9M24 31c5-9 12-9 17 0M41 31l1-6M41 31l-6-1', slide: 'M26 18v28M37 18l-3 12 5 5-3 11', rock: 'M22 18l10 28M39 22v.1M43 32v.1M38 42v.1', bus: 'M22 22h20v18H22zM22 31h20M26 44v.1M38 44v.1', bridge: 'M14 36h36M20 36v8M32 36v8M44 36v8M14 30q18-10 36 0', half: 'M18 20h24q6 2 2 8M18 20v26M26 44h16', tunnel: 'M20 46V32q12-20 24 0v14', dune: 'M14 44q14-2 20-18q3 14 16 18z', ice: 'M32 18v28M20 25l24 14M44 25l-24 14', lake: 'M32 18v28M20 25l24 14M44 25l-24 14', arrow: 'M32 46V19M21 30l11-12 11 12', train: 'M23 19h18v18H23zM23 28h18M26 37l-5 8M38 37l5 8M24 42h16', yeti: 'M21 45V32q0-13 11-13t11 13v13M27 30v.1M37 30v.1M27 38q5-4 10 0' }; let warnKey = '';
  function marks() { const t = stages[run.stage]; $('line').innerHTML = gaps.filter(g => g.a >= t.from && g.a < t.to).map(g => `<b style="left:${(g.a - t.from) / (t.to - t.from) * 100}%;width:5px"></b>`).join('') + '<i></i>'; $('stage').textContent = `${run.stage + 1}. ${t.name}`; }
  function hud() {
    const b = me.b, t = stages[run.stage], s = here.s, kmh = b.v.length() * KMH; $('kmh').textContent = Math.round(kmh); $('wheel').firstElementChild.style.transform = `rotate(${Math.sign(me.steer) * Math.abs(me.steer) ** 0.63 * 115}deg)`; $('needle').style.transform = `rotate(${clamp(kmh / 180, 0, 1) * 270 - 135}deg)`; $('fuel').style.strokeDashoffset = 100 - fuel; $('turbo').classList.toggle('dry', spent || fuel < 4); $('clock').textContent = mmss(run.clock); $('line').lastChild.style.left = clamp((s - t.from) / (t.to - t.from), 0, 1) * 100 + '%'; { const C = Road.checks, a = C.findIndex(c => c.start === run.stage), b = C.findIndex(c => c.start === run.stage + 1), n = (b < 0 ? C.length : b) - a; $('alt').textContent = `Checkpoint ${clamp(run.ck - a + 1, 1, n)} de ${n}`; }
    let w = hazards.find(h => h.end > s && h.s - s < (h.kind === 'gap' ? 170 : 95) * M), txt = ''; const bus = rides.find(o => o.s > s && o.s - s < 120 * M); if (bus && (!w || w.s > bus.s)) w = { kind: 'bus', s: bus.s }; const next = Road.checks[run.ck + 1], out = Math.abs(here.u) - half(s, here.u < 0 ? -1 : 1); if (train && train.on && train.site > s - 5 * M && train.site - s < 300 * M && train.due > -7) w = { kind: 'train', s: train.site }; if (yeti && (yeti.chasing || yeti.throwing)) w = { kind: 'yeti', s }; if (next && run.missed) w = { kind: 'arrow', s, next }; if (away > 0.35) w = { kind: 'arrow', s, back: true, next: { s: Math.min(s + 22 * M, LENGTH) } }; const W = $('warn'); W.hidden = !w || !!lost || run.wait > 0; if (W.hidden) { warnKey = ''; return; }
    const d = Math.max(0, Math.round((w.s - s) / M / 5) * 5); let head, sub, mood = ''; let turnBy = 0; if (w.kind === 'arrow') { const p = Road.point(w.next.s, 0), a = Math.atan2(p.x - b.p.x, -(p.z - b.p.z)) - Math.atan2(camLook.x, -camLook.z); turnBy = Math.round(a * 57.3 / 10) * 10; head = w.back ? 'Volte para a pista' : 'Volte ao checkpoint'; sub = w.back ? `em ${Math.ceil(AWAY - away)} s` : `a ${Math.round(Math.hypot(p.x - b.p.x, p.z - b.p.z) / M / 5) * 5} m`; mood = 'low'; } else if (w.kind === 'train') { head = 'Trem!'; sub = `${train.due > 4.5 ? 'Passe antes ou espere' : 'Espere ele passar'}${d > 15 ? `, a ${d} m` : ''}`; mood = 'low'; } else if (w.kind === 'yeti') { head = yeti.chasing ? 'Fuja do Yeti!' : 'Yeti à vista'; sub = yeti.chasing ? `Use o turbo. Ele está a ${Math.round(yeti.dist)} m` : 'Desvie das bolas de neve'; mood = 'low'; } else if (w.kind === 'gap') { const need = Math.ceil(w.g.need * KMH / 5) * 5; head = `Pule a ${need} km/h`; sub = `${w.g.turbo ? 'Use o turbo. ' : ''}Buraco em ${d} m`; mood = kmh >= need ? 'ok' : 'low'; } else { head = { slide: 'Encoste na pedra', rock: 'Pedras caindo', bus: ride.name, bridge: 'Ponte balançando', half: 'Teto de pedra', tunnel: 'Túnel', dune: 'Duna gigante', ice: 'Gelo na pista', lake: 'Lago congelado' }[w.kind]; sub = `em ${d} m`; } txt = head + sub + mood + turnBy; if (txt !== warnKey) { warnKey = txt; W.className = mood; W.querySelector('strong').textContent = head; W.querySelector('span').textContent = sub; $('icon').setAttribute('d', ICON[w.kind]); $('icon').setAttribute('transform', `rotate(${turnBy} 32 32)`); }
  }

  function size() { const w = turned ? innerHeight : innerWidth, h = turned ? innerWidth : innerHeight; renderer.setSize(w, h, false); Fx.size(w * ratio, h * ratio); camera.aspect = w / h; camera.updateProjectionMatrix(); if (!$('map').hidden) menu(); }
  let last = performance.now(), bank = 0, frame = 0, slow = 0.016; const todo = []; // variações de material ainda por compilar
  function loop(now) {
    requestAnimationFrame(loop); const real = (now - last) / 1000, dt = clamp(real, 0, 0.1); last = now; frame++; if (!busy) padMenu(); if (busy || !$('pause').hidden || !$('map').hidden) return;
    if (!run && todo.length && frame > 20) prepare(...todo.shift());
    // Aparelho lento: baixa o nível, depois a nitidez, depois as sombras
    if (real < 0.5 && document.hasFocus()) { slow = lerp(slow, real, 0.03); if (frame > 150 && slow > 0.027) { slow = 0.016; frame = 0; if (save.quality === 'auto' && level > 0) setLevel(level - 1); else if (ratio > 1) { ratio = Math.max(ratio * 0.75, 1); renderer.setPixelRatio(ratio); size(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sun.castShadow = false; } } }
    bank += dt; let n = 0; while (bank >= DT && n++ < 6) { step(); bank -= DT; } if (n >= 6) bank = 0; drawTruck(bank / DT, dt); const s = here.s, near = light(s, now); if (run) { follow(dt); hud(); } else titleView(now);
    if ((noteT -= dt) < 0 && noteT > -1) $('note').textContent = ''; if ((bigT -= dt) < 0 && bigT > -1) $('big').textContent = '';
    if (turboOn) for (const x of [-2.75, 2.75]) puff(V(x, 0.1, 8.4).applyQuaternion(me.b.q).add(me.g.position), V(0, 1, 16).applyQuaternion(me.b.q).add(me.b.v.clone().multiplyScalar(0.85)), rand(1.4, 2.4), 0.22, Math.random() < 0.5 ? '#ffd9a0' : '#ff9a4a', 0.9);
    if (look.blow && Math.random() < 0.45 * look.blow[1]) { const q = Math.min(s + rand(-10, 75) * M, LENGTH), p = Road.point(q, rand(-34, 30) * M); p.y = physics.height(p.x, p.z) + rand(0.5, 3.5); puff(p, V(rand(20, 34), rand(0, 2.5), rand(6, 14)), rand(7, 17), rand(1.2, 2.2), look.blow[0], rand(0.08, 0.2)); } // vento rasteiro
    for (const f of waterfalls) if (Math.abs(f.s - s) < 130 * M && Math.random() < 0.8) { const g = sd(f.s), p = Road.point(f.s + rand(-6, 6), g * (half(f.s, g) - rand(1, 6))); puff(V(p.x, roadY(f.s) + 0.5, p.z), V(rand(-5, 5), rand(4, 13), rand(-5, 5)), rand(5, 12), rand(0.8, 1.6), '#e6edee', 0.34); }
    shadeUnder(s); raise(); train?.draw(time, s); yeti?.draw(); particles(dt); camera.updateMatrixWorld(); World.update(s, camera, false, !run || !!lost, time); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(Fx.SUN, 420);
    if (audio) { const t = audio.ctx.currentTime, v = Math.abs(me.b.speed || 0), gear = v % 34 / 34, f = 36 + v * 0.2 + gear * 36 + (me.b.grounded ? 0 : 26) + (turboOn ? 16 : 0), set = (p, x, k = 0.08) => p.setTargetAtTime(x, t, k); set(audio.osc[0].frequency, f, 0.05); set(audio.osc[1].frequency, f / 2, 0.05); set(audio.osc[2].frequency, f * 1.01, 0.05); set(audio.filter.frequency, 210 + v * 5); set(audio.engine.gain, run ? 0.13 + v / 1200 : 0.05); set(audio.wind.gain, 0.03 + clamp(v / 1400, 0, 0.1) + (lost ? 0.25 : 0)); set(audio.gravel.gain, me.b.grounded ? clamp(v / 900, 0, 0.11) + Math.abs(me.b.slide || 0) * 0.1 : 0); set(audio.fall.gain, clamp(1 - near / 90, 0, 1) ** 2 * 0.5); set(audio.turbo.gain, turboOn ? 0.12 : 0); }
    renderer.info.reset(); Fx.render(scene, camera, dt, now, calm, s);
  }
  function setLevel(l) { level = l; Fx.setLevel(l); World.setSpan(l); World.update(here.s, camera, true); size(); }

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
  $('menu').onclick = pause; $('resume').onclick = resume; $('back').onclick = () => { if (run && !run.wait) respawn(); }; $('restart').onclick = () => { resume(); startStage(run.stage, true); }; for (const k of ['openMap', 'pauseMap', 'toMap']) $(k).onclick = () => { $('result').hidden = true; $('map').hidden = false; want = { ...pick }; menu(); };
  $('closeMap').onclick = () => { $('map').hidden = true; if (run?.over) openTitle(); else if ($('pause').hidden) last = performance.now(); };
  const muteLook = () => { $('mute').textContent = save.mute ? 'Som desligado' : 'Som ligado'; $('mute').setAttribute('aria-pressed', save.mute); }; $('mute').onclick = () => { save.mute = !save.mute; store(); muteLook(); };
  // Escolha: pista, tamanho, dificuldade e de onde sair, em cima da foto de satélite de verdade
  let want = { ...pick }; const photos = {}, km = v => (Math.round(v / 100) / 10).toLocaleString('pt-BR') + ' km';
  const peek = id => photos[id] ||= (async () => { if (!globalThis.TrackData?.[id]) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = `maps/${id}.js`; e.onload = ok; e.onerror = no; document.head.append(e); }); const img = new Image(); img.src = `maps/${id}.jpg`; await img.decode(); return { img, route: routeOf(id), near: TrackData[id].near }; })().catch(e => { delete photos[id]; throw e; });
  function menu() {
    const T = cfg.tracks[want.track], n = T.stages.length, end = Math.min(want.start + cfg.sizes[want.size].n, n), B = best(want.track, want.diff), seg = (list, key) => list.map((o, i) => `<button data-${key}="${i}" aria-pressed="${want[key] === i}">${o.name}</button>`).join('');
    $('tracks').innerHTML = TRACKS.map(id => { const t = cfg.tracks[id], b = best(id, want.diff), got = Object.values(b).reduce((s, r) => s + r.stars, 0); return `<button data-track="${id}" aria-pressed="${id === want.track}"><span>${t.name}</span><em>${got}/${t.stages.length * 3} ★</em><small>${t.place}</small></button>`; }).join('');
    $('diff').innerHTML = seg(cfg.levels, 'diff'); $('size').innerHTML = seg(cfg.sizes, 'size'); $('about').textContent = `${T.about}. ${cfg.levels[want.diff].about}.`;
    const r = B[want.start]; $('from').textContent = `Sai do trecho ${want.start + 1}, ${T.stages[want.start].name}${r ? `: ${star(r.stars)} ${mmss(r.time)}` : ''}`; $('go').textContent = want.start ? `Correr do ${want.start + 1} ao ${end}`.replace(`do ${end} ao ${end}`, `o trecho ${end}`) : 'Correr';
    const id = want.track; $('chart').classList.add('wait'); peek(id).then(o => { if (id === want.track) { $('chart').classList.remove('wait'); chart(o, T, end); } }).catch(() => { $('from').textContent = 'O mapa não carregou. Verifique a internet e toque na pista de novo.'; });
  }
  function chart({ img, route, near }, T, end) {
    const box = $('chart'), c = box.querySelector('canvas'), k = Math.min(devicePixelRatio, 2), w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; c.width = w * k; c.height = h * k; const x = c.getContext('2d'), W = (near.nx - 1) * near.cell, H = (near.ny - 1) * near.cell; let a = 1e9, b = -1e9, e = 1e9, f = -1e9; for (const [p, q] of route) { a = Math.min(a, p); b = Math.max(b, p); e = Math.min(e, q); f = Math.max(f, q); }
    const pad = 46, z = Math.min((w - pad * 2) / (b - a), (h - pad * 2) / (f - e)), ox = w / 2 - (a + b) / 2 * z, oy = h / 2 - (e + f) / 2 * z, px = v => ox + v * z, py = v => oy + v * z, N = route.length - 1, n = T.stages.length, at = i => Math.round(N * i / n); x.scale(k, k); x.drawImage(img, px(-W / 2), py(-H / 2), W * z, H * z);
    const path = (i, j) => { x.beginPath(); for (let q = i; q <= j; q++) x[q === i ? 'moveTo' : 'lineTo'](px(route[q][0]), py(route[q][1])); }; x.lineJoin = x.lineCap = 'round'; path(0, N); x.lineWidth = 8; x.strokeStyle = '#17170f'; x.stroke(); x.lineWidth = 3.5; x.strokeStyle = '#eef1ea'; x.stroke(); path(at(want.start), at(end)); x.lineWidth = 6; x.strokeStyle = '#f6c21c'; x.stroke();
    $('pins').innerHTML = T.stages.map((t, i) => { const p = route[at(i)]; return `<button data-start="${i}" aria-pressed="${i === want.start}" aria-label="Sair do trecho ${i + 1}, ${t.name}" style="left:${px(p[0])}px;top:${py(p[1])}px">${i + 1}</button>`; }).join(''); $('long').textContent = `${km((at(end) - at(want.start)) * 10)}, de ${meters(route[at(want.start)][2])} a ${meters(route[at(end)][2])} m de altitude`;
  }
  $('map').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.track) { if (d.track !== want.track) want = { ...want, track: d.track, start: 0 }; } else if (d.diff) want.diff = +d.diff; else if (d.size) want.size = +d.size; else if (d.start) want.start = +d.start; else return; menu(); const [k, v] = Object.entries(d)[0]; $('map').querySelector(`[data-${k}="${v}"]`)?.focus({ preventScroll: true }); });
  $('go').onclick = async () => { if (busy) return; wake(); const o = want; Object.assign(pick, o); keep(); if (Road.id !== o.track || Road.diff !== o.diff) { if (!await openTrack()) return; } resume(); startStage(o.start); };
  function sliders() { $('quality').value = save.quality; muteLook(); $('sliders').innerHTML = KNOBS.map(([k, n, lo, hi]) => `<label for="k-${k}">${n}<output id="o-${k}">${Math.round(tune[k] * 100)}%</output><input id="k-${k}" type="range" min="${lo}" max="${hi}" step="0.05" value="${tune[k]}"></label>`).join(''); }
  $('sliders').addEventListener('input', e => { const k = e.target.id.slice(2); tune[k] = +e.target.value; $('o-' + k).textContent = Math.round(tune[k] * 100) + '%'; save.tune = { ...tune }; store(); });
  $('quality').onchange = e => { const v = e.target.value; save.quality = v === 'auto' ? v : +v; store(); frame = 0; setLevel(v === 'auto' ? autoLevel : +v); };
  $('reset').onclick = () => { for (const [k] of KNOBS) tune[k] = 1; save.tune = {}; store(); sliders(); };
  $('copy').onclick = async () => { const t = 'Ajustes: ' + KNOBS.map(([k, n]) => `${n} ${Math.round(tune[k] * 100)}%`).join(', '); try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copiado'; } catch (e) { $('copy').textContent = 'Não deu para copiar'; } setTimeout(() => { $('copy').textContent = 'Copiar ajustes'; }, 1800); };
  const startLook = () => { const T = Road.track; document.querySelector('#title h1').textContent = T.name; $('sub').textContent = `${T.place}. ${T.about}.`; $('mode').textContent = `${cfg.sizes[pick.size].name}, ${Road.hard.name.toLowerCase()}`; $('start').textContent = pick.size === 3 && pick.start ? `Continuar no ${pick.start + 1}` : 'Correr'; $('start').disabled = false; $('openMap').hidden = $('full0').hidden = false; };
  $('start').onclick = () => { wake(); resume(); startStage(pick.start); $('start').blur(); }; $('again').onclick = () => { wake(); startStage(run ? run.origin : pick.start); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); audio?.ctx.suspend(); } else audio?.ctx.resume(); });

  // Compila todos os materiais antes de jogar: desenha um quadro com um exemplar de cada. Chuva, cascata, poeira, turbo e
  // marca de pneu entram aqui. A variação em uso sai na tela de carregamento; as outras (gráfico leve ou com efeitos,
  // com ou sem sombra) ficam prontas com a tela inicial aberta, ou na hora da largada se a pessoa for rápida.
  const shades = [0, 1].map(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); // sombra de quem tem textura: material próprio, para o three.js não trocar de shader no meio da corrida
  function prepare(l, shadow) {
    const casts = []; scene.traverse(o => { if (o.userData.casts && !o.castShadow) { casts.push(o); o.castShadow = true; } if (o.castShadow && o.material?.map && !o.customDepthMaterial) o.customDepthMaterial = shades[o.isInstancedMesh ? 1 : 0]; });
    const part = World.sample(), seen = new Set(), old = [], had = renderer.shadowMap.enabled, lvl = level; scene.add(part.g);
    scene.traverse(o => { old.push([o, o.visible, o.frustumCulled]); if (!o.material) { o.visible = true; return; } const key = [o.material].flat().map(m => m.uuid) + [!!o.isInstancedMesh, !!o.instanceColor, o.castShadow, o.receiveShadow]; o.visible = !seen.has(key) || o.children.length > 0; o.frustumCulled = false; seen.add(key); for (const m of [o.material].flat()) m.needsUpdate = true; });
    if (l !== lvl) Fx.setLevel(l); renderer.shadowMap.enabled = sun.castShadow = shadow; Fx.tracks.stamp(here.s, 0, here.s + 2, 0, 1, 0); for (let i = shadow ? 2 : 1; i--;) { scene.traverse(o => { if (o.customDepthMaterial) o.customDepthMaterial.needsUpdate = true; }); Fx.render(scene, camera, DT, 0, calm, here.s); } Fx.tracks.reset(); // o shader de sombra muda no segundo quadro
    renderer.shadowMap.enabled = sun.castShadow = had; if (l !== lvl) Fx.setLevel(lvl); Fx.cut = true; for (const [o, v, f] of old) { o.visible = v; o.frustumCulled = f; } for (const o of casts) o.castShadow = false; part.free(); slow = 0.016; frame = 0;
  }
  // Monta a pista escolhida no lugar da que estava aberta
  async function openTrack() {
    const id = pick.track, T = cfg.tracks[id], tell = (t, p) => { $('loadText').textContent = t; $('loadBar').style.transform = `scaleX(${p})`; say(t); }; busy = true; release(); $('load').hidden = false; tell('Baixando ' + T.name, 0.05); await breathe();
    let maps; try { [maps] = await Promise.all([loadMaps(id, p => tell('Baixando ' + T.name, 0.05 + p * 0.45)), Fx.dress(T.look)]); } catch (e) { console.error(e); tell('O mapa não baixou. Verifique a internet.', 0); if (!Road) return false; await new Promise(r => setTimeout(r, 2200)); $('load').hidden = true; Object.assign(pick, { track: Road.id, diff: Road.diff, start: 0 }); keep(); want = { ...pick }; busy = false; menu(); startLook(); return false; }
    tell('Abrindo a estrada', 0.55); await breathe(); if (World) { World.free(); run = null; lost = null; } look = T.look; ride = Truck.RIDES[T.traffic]; Road = makeRoad(id, pick.diff); ({ LENGTH, stages, gaps, slides, rocks: rockSites, falls: waterfalls, level: roadY, left, right, half, sd, locate, physics } = Road); Fx.bind(look); boulderSkin(); chipColor(); skyKey = -1; if (look.spot) scene.add(lantern); else scene.remove(lantern);
    tell('Levantando a serra', 0.62); await breathe(); World = makeWorld(maps); World.build(); scene.add(World.group); tell('Espalhando os perigos', 0.78); await breathe(); populate(); resetWorld(); needs(); hazards = dangers(); pickView(); World.setSpan(level); dressTruck(); hemi.groundColor.set(look.ground).lerp(new THREE.Color('#8a8a7c'), look.spot ? 0 : 0.35);
    tell('Acendendo o céu', 0.86); await breathe(); warp(Road.pose(showcase)); for (const t of World.moods()) light(t, 0); lens = 0; light(here.s, 0); // os reflexos do céu de todos os climas da pista
    todo.length = 0; for (const k of [[level, false], [level ? 0 : 1, true], [level ? 0 : 1, false]]) todo.push(k); tell('Preparando a imagem', 0.92); await breathe(); Fx.size(64, 36); renderer.setSize(64, 36, false); prepare(level, true); size(); $('load').hidden = true; busy = false; last = performance.now(); bank = 0; openTitle(); light(here.s, 0); return true;
  }
  if (!await openTrack()) { say('Toque para tentar de novo'); $('load').hidden = true; $('start').disabled = false; $('start').onclick = () => location.reload(); return; }
  requestAnimationFrame(loop);
  if (location.hash === '#teste') window.jogo = { me, save, pick, camera, renderer, scene, openTrack, get rides() { return rides; }, get rolling() { return rolling; }, get showcase() { return showcase; }, step, startStage, respawn, warp, setLevel, openTitle, press, drive: f => { Object.assign(press, f); }, steer: v => { wheel = v; }, get run() { return run; }, get here() { return here; }, get lost() { return lost; }, get train() { return train; }, puff, dust, get yeti() { return yeti; }, get level() { return level; }, get turned() { return turned; }, get fuel() { return fuel; } };
})().catch(e => { console.error(e); const s = document.getElementById('start'); s.textContent = 'Algo quebrou. Recarregue a página'; });
