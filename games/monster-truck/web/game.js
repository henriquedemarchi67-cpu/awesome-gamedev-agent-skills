// Monster Truck Maluco, versão de navegador. Mapa, caminhões e regras vêm de world.json,
// trucks.json e config.json, gerados por tools/build_assets.luau.
(async () => {
  const $ = id => document.getElementById(id), P = Physics, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const { clamp, lerp } = THREE.MathUtils, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const fail = m => { $('start').textContent = m; };
  let cfg, worldData, truckData;
  try {
    [cfg, worldData, truckData] = await Promise.all(['config', 'world', 'trucks'].map(f => fetch(f + '.json').then(r => { if (!r.ok) throw Error(f); return r.json(); })));
  } catch (e) { return fail('Não carregou. Recarregue a página'); }
  const track = P.course(cfg);

  // ---------------------------------------------------------------- progresso neste navegador
  const KEY = 'monster-truck-maluco';
  const save = { coins: 0, owned: ['Trovao'], truck: 'Trovao', best: {}, medals: {}, tune: {}, mute: false };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* sem armazenamento */ }
  if (!cfg.trucks[save.truck]) save.truck = 'Trovao';
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* segue sem salvar */ } $('coins').textContent = save.coins; };
  const KNOBS = [
    ['speed', 'Velocidade', 0.6, 1.6, 1], ['accel', 'Arrancada', 0.5, 2, 1], ['turn', 'Força da curva', 0.5, 1.8, 1],
    ['grip', 'Aderência', 0.4, 1.6, 1], ['gravity', 'Gravidade', 0.5, 1.8, 1], ['camera', 'Distância da câmera', 0.6, 1.6, 1],
  ];
  const tune = {};
  for (const [k, , lo, hi, d] of KNOBS) tune[k] = clamp(+save.tune[k] || d, lo, hi);

  // ---------------------------------------------------------------- cena
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return fail('Este aparelho não abre jogos 3D'); }
  let ratio = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, 1, 1600);
  scene.background = new THREE.Color('#bfe0f2'); scene.fog = new THREE.Fog('#cfe6ee', 330, 1250);
  scene.add(new THREE.HemisphereLight('#ffffff', '#cbb8a4', 2));
  const sun = new THREE.DirectionalLight('#fff0d8', 2.1), S = 95;
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.25;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 420 });
  scene.add(sun, sun.target);

  const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 18); cylinder.rotateZ(Math.PI / 2);
  const wedge = new THREE.BufferGeometry();
  {
    const c = [[-1, -1, -1], [1, -1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]].map(a => a.map(x => x / 2));
    const f = [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 0, 4, 5, 0, 5, 1, 0, 2, 4, 1, 5, 3];
    wedge.setAttribute('position', new THREE.Float32BufferAttribute(f.flatMap(i => c[i]), 3)); wedge.computeVertexNormals();
  }
  const GEO = { Block: new THREE.BoxGeometry(1, 1, 1), Ball: new THREE.IcosahedronGeometry(0.5, 2), Cylinder: cylinder, Wedge: wedge };
  const lambert = o => new THREE.MeshLambertMaterial(o);
  const matrixOf = r => new THREE.Matrix4().set(r.m[3], r.m[4], r.m[5], r.m[0], r.m[6], r.m[7], r.m[8], r.m[1], r.m[9], r.m[10], r.m[11], r.m[2], 0, 0, 0, 1);
  const scaleOf = r => new THREE.Matrix4().makeScale(...r.s);

  // Junta várias peças em uma malha só, com cor por vértice.
  function merge(records, origin = new THREE.Matrix4()) {
    const pos = [], nor = [], col = [], c = new THREE.Color();
    for (const r of records) {
      const g = (GEO[r.k].index ? GEO[r.k].toNonIndexed() : GEO[r.k].clone()).applyMatrix4(origin.clone().multiply(matrixOf(r)).multiply(scaleOf(r)));
      c.set('#' + r.c);
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
      for (let i = 0; i < p.length / 3; i++) col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }

  // Cenário em malhas instanciadas; carros e torcida guardam o índice para se mexerem.
  const solids = [], cars = {}, fans = {};
  {
    const buckets = {};
    for (const r of worldData) {
      if (r.h) { const s = P.solid(r); solids.push(s); if (r.n === 'Lataria') (cars[r.g] ||= { parts: [] }).solid = s; }
      if (r.a === 0) continue;
      const flat = r.n === 'Grama' || r.n === 'Terra' || r.n === 'Piso' || r.n === 'Mancha' || r.n === 'Morro';
      const key = r.k + (r.n === 'Lampada' ? 'glow' : flat ? 'flat' : '');
      (buckets[key] ||= []).push(r);
    }
    for (const key in buckets) {
      const list = buckets[key], geo = GEO[key.replace(/glow|flat/, '')];
      const mesh = new THREE.InstancedMesh(geo, key.endsWith('glow') ? new THREE.MeshBasicMaterial() : lambert(), list.length);
      const c = new THREE.Color();
      list.forEach((r, i) => {
        const m = matrixOf(r).multiply(scaleOf(r));
        mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set('#' + r.c));
        if (r.g) (r.g[0] === 'c' ? (cars[r.g] ||= { parts: [] }).parts : (fans[r.g] ||= [])).push({ mesh, i, m });
      });
      mesh.castShadow = !key.endsWith('flat') && !key.endsWith('glow'); mesh.receiveShadow = true; mesh.frustumCulled = false;
      scene.add(mesh);
    }
    for (const r of worldData) if (r.t) { // letreiros
      const c = document.createElement('canvas'); c.width = 512; c.height = r.t.length > 5 ? 64 : 256;
      const x = c.getContext('2d'); x.font = `400 ${r.t.length > 5 ? 60 : 190}px "Lilita One",Impact,sans-serif`; x.fillStyle = '#f8c858'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(r.t, 256, c.height / 2);
      const board = r.n === 'Placa', tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(board ? 10 : 48, board ? 6 : 6), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      sign.applyMatrix4(matrixOf(r).multiply(new THREE.Matrix4().makeTranslation(board ? -0.6 : 0, 0, board ? 0 : 1.1)).multiply(new THREE.Matrix4().makeRotationY(board ? -Math.PI / 2 : 0)));
      scene.add(sign);
    }
  }
  const carList = Object.values(cars).map(c => ({ ...c, h: c.solid.h[1], y: c.solid.y, factor: 1, shown: 1, flatFor: 0, down: false }));

  // ---------------------------------------------------------------- caminhões
  const models = {};
  const box = (s, p, c, k = 'Block') => ({ k, s, c, m: [...p, 1, 0, 0, 0, 1, 0, 0, 0, 1] });
  const DRIVER = [box([1.9, 2, 1.3], [0, 3.4, 1.4], '5c96c8'), box([1.7, 1.7, 1.7], [0, 5.2, 1.3], 'f4ceac', 'Ball'), box([1.9, 1, 1.9], [0, 5.8, 1.35], 'f8c858', 'Ball'),
    box([0.6, 0.6, 0.6], [-0.35, 5.3, 0.6], 'ffffff', 'Ball'), box([0.6, 0.6, 0.6], [0.35, 5.3, 0.6], 'ffffff', 'Ball'), box([0.28, 0.28, 0.28], [-0.35, 5.3, 0.33], '3e3a46', 'Ball'), box([0.28, 0.28, 0.28], [0.35, 5.3, 0.33], '3e3a46', 'Ball')];
  for (const id of cfg.order) {
    const own = truckData.filter(r => r.g.split(':')[0] === id && r.a !== 0), body = own.filter(r => !r.g.includes(':'));
    const hub = P.HUBS[0], back = new THREE.Matrix4().makeTranslation(-hub.x, -(hub.y - 1.4), -hub.z);
    models[id] = {
      body: merge([...body.filter(r => r.n !== 'Pupila' && !r.a), ...DRIVER]), glass: merge(body.filter(r => r.a)),
      pupils: merge(body.filter(r => r.n === 'Pupila')), wheel: merge(own.filter(r => r.g === id + ':1'), back),
    };
  }
  const paint = lambert({ vertexColors: true }), glass = lambert({ vertexColors: true, transparent: true, opacity: 0.55 });
  function truckMesh(id) {
    const m = models[id], g = new THREE.Group(), mesh = (geo, mat = paint) => { const x = new THREE.Mesh(geo, mat); x.castShadow = mat === paint; x.receiveShadow = true; return x; };
    const wheels = P.HUBS.map(h => { const w = mesh(m.wheel); w.position.set(h.x, h.y - 1.4, h.z); w.rotation.order = 'YXZ'; g.add(w); return w; });
    const pupils = mesh(m.pupils);
    g.add(mesh(m.body), mesh(m.glass, glass), pupils);
    return { g, wheels, pupils };
  }
  function makeTruck(id, pose, extra = {}) {
    const b = P.body(pose.p, pose.yaw), look = truckMesh(id);
    scene.add(look.g);
    return { id, b, ...look, roll: 0, steer: 0, wobble: V(), oldV: V(), p0: b.p.clone(), q0: b.q.clone(), locked: false, ...extra };
  }
  const discard = t => scene.remove(t.g);
  function warp(t, pose) {
    const b = P.body(pose.p, pose.yaw);
    Object.assign(t.b, b); t.p0.copy(b.p); t.q0.copy(b.q); t.oldV.set(0, 0, 0); t.steer = 0; t.warps = (t.warps || 0) + 1;
    if (t === me) camReady = false;
  }

  // Fotos da garagem
  const photos = {};
  {
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(36, 4 / 3, 1, 200), l = new THREE.DirectionalLight('#fff0d8', 2.2);
    l.position.set(3, 6, -4); s.add(new THREE.HemisphereLight('#fff', '#cbb8a4', 2.2), l); c.position.set(20, 11, -29); c.lookAt(0, 1.3, 0);
    renderer.setPixelRatio(1); renderer.setSize(360, 270, false); renderer.setClearColor(0, 0);
    for (const id of cfg.order) { const t = truckMesh(id); s.add(t.g); renderer.render(s, c); photos[id] = $('view').toDataURL('image/png'); s.remove(t.g); }
    renderer.setPixelRatio(ratio);
  }

  // ---------------------------------------------------------------- som, todo sintetizado
  let audio = null;
  function wake() {
    if (audio) { audio.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = new AC(), out = ctx.createGain(); out.gain.value = save.mute ? 0 : 0.5; out.connect(ctx.destination);
    const filter = ctx.createBiquadFilter(), engine = ctx.createGain(); filter.type = 'lowpass'; filter.frequency.value = 300; engine.gain.value = 0;
    filter.connect(engine).connect(out);
    const osc = ['sawtooth', 'square'].map((type, i) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = 40 * (i ? 0.5 : 1); o.connect(filter); o.start(); return o; });
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource(), wf = ctx.createBiquadFilter(), wg = ctx.createGain(); wind.buffer = noise; wind.loop = true; wf.type = 'bandpass'; wf.frequency.value = 900; wg.gain.value = 0;
    wind.connect(wf).connect(wg).connect(out); wind.start();
    audio = { ctx, out, engine, filter, osc, noise, wind: wg };
  }
  function burst(freq, time, volume) { // pancada: ruído grave que some
    if (!audio) return; const { ctx, out, noise } = audio, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(60, t + time);
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + time); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5, time);
  }
  function tone(freq, time, delay = 0, type = 'triangle') {
    if (!audio) return; const { ctx, out } = audio, o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + time); o.connect(g).connect(out); o.start(t); o.stop(t + time);
  }

  // ---------------------------------------------------------------- poeira e confete
  const PUFFS = 220, puffs = [], puffMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), lambert(), PUFFS), tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  puffMesh.frustumCulled = false; scene.add(puffMesh);
  for (let i = 0; i < PUFFS; i++) { puffs.push({ life: 0, max: 1, p: V(), v: V(), size: 1, fall: 0 }); puffMesh.setColorAt(i, tmpC.set('#dcbc90')); }
  let nextPuff = 0;
  function puff(p, v, size, life, color, fall = 0) {
    const i = nextPuff++ % PUFFS, o = puffs[i]; o.p.copy(p); o.v.copy(v); o.size = size; o.life = o.max = life; o.fall = fall;
    puffMesh.setColorAt(i, tmpC.set(color)); puffMesh.instanceColor.needsUpdate = true;
  }
  function movePuffs(dt) {
    puffs.forEach((o, i) => {
      o.life = Math.max(o.life - dt, 0); o.v.y -= o.fall * dt; o.p.addScaledVector(o.v, dt);
      const k = o.life / o.max, s = o.fall ? o.size * k : o.size * Math.sin(Math.PI * Math.sqrt(k));
      puffMesh.setMatrixAt(i, tmpM.makeScale(s, s, s).setPosition(o.p));
    });
    puffMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- controles
  const keys = {}, pad = { x: 0, y: 0, on: false, turbo: false };
  const NAMES = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'turbo', ShiftLeft: 'turbo', ShiftRight: 'turbo' };
  const typing = e => e.target instanceof HTMLInputElement, open = () => !$('garage').hidden || !$('tune').hidden || !$('result').hidden;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    if (e.code === 'Escape') { $('garage').hidden = $('tune').hidden = true; return; }
    if (!me || open()) return;
    const n = NAMES[e.code];
    if (n) { keys[n] = true; e.preventDefault(); if (document.activeElement !== document.body) document.activeElement.blur(); }
    if (e.code === 'KeyR' && !e.repeat) rescue();
  });
  addEventListener('keyup', e => { const n = NAMES[e.code]; if (n) keys[n] = false; });
  const release = () => { for (const k in keys) keys[k] = false; pad.x = pad.y = 0; pad.turbo = false; };
  addEventListener('blur', release);
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); }, true);
  if (matchMedia('(pointer:coarse)').matches) { document.body.classList.add('touch'); $('how').textContent = 'Arraste o círculo para dirigir e segure o turbo nas rampas'; }
  const stick = e => {
    const r = $('pad').getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
    const l = Math.max(Math.hypot(x, y), 1); x /= l; y /= l; const dead = v => Math.abs(v) < 0.18 ? 0 : v;
    pad.x = clamp(dead(x) * 1.25, -1, 1); pad.y = clamp(dead(-y) * 1.6, -1, 1); $('pad').firstChild.style.transform = `translate(${x * 42}px,${y * 42}px)`;
  };
  $('pad').addEventListener('pointerdown', e => { $('pad').setPointerCapture(e.pointerId); stick(e); });
  $('pad').addEventListener('pointermove', e => { if ($('pad').hasPointerCapture(e.pointerId)) stick(e); });
  for (const n of ['pointerup', 'pointercancel']) $('pad').addEventListener(n, () => { pad.x = pad.y = 0; $('pad').firstChild.style.transform = ''; });
  $('turbo').addEventListener('pointerdown', e => { $('turbo').setPointerCapture(e.pointerId); pad.turbo = true; });
  for (const n of ['pointerup', 'pointercancel']) $('turbo').addEventListener(n, () => { pad.turbo = false; });
  addEventListener('contextmenu', e => e.preventDefault());
  let padFlip = false;
  function readInput() {
    let throttle = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) + pad.y, steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + pad.x, turbo = keys.turbo || pad.turbo;
    let gp = null; try { gp = [...(navigator.getGamepads?.() || [])].find(Boolean); } catch (e) { /* controle bloqueado */ }
    if (gp) {
      const dead = v => Math.abs(v) < 0.15 ? 0 : v;
      steer += dead(gp.axes[0] || 0); throttle += (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0); turbo ||= gp.buttons[0]?.pressed;
      if (gp.buttons[3]?.pressed && !padFlip) rescue(); padFlip = !!gp.buttons[3]?.pressed;
    }
    return { throttle: clamp(throttle, -1, 1), steer: clamp(steer, -1, 1), turbo: !!turbo };
  }

  // ---------------------------------------------------------------- estado do jogo
  let me = null, mode = 'title', run = null, camReady = false, fuel = 100, spent = false, turboOn = false, upside = 0, shake = 0, rescued = -9, time = 0;
  const others = [], home = { p: V(0, 7, 95), yaw: 0 };
  const show = cfg.order.map((id, i) => makeTruck(id, { p: V(-27 + i * 18, 5.6, 95 - Math.abs(i - 1.5) * 4), yaw: (1.5 - i) * -0.22 }));
  const timers = {};
  function say(id, text, seconds) { const e = $(id); e.textContent = text; e.hidden = false; clearTimeout(timers[id]); timers[id] = setTimeout(() => { e.textContent = ''; if (id === 'toast') e.hidden = true; }, seconds * 1000); }
  const medalFor = (goals, score) => goals.filter(g => score >= g).length;

  function setMode(m) {
    mode = m;
    const playing = m !== 'free' && m !== 'title';
    $('menu').hidden = playing; $('board').hidden = !playing; $('map').hidden = m !== 'race'; $('arrow').hidden = m !== 'race';
    $('openTune').hidden = playing; document.body.classList.toggle('playing', playing);
  }
  const hush = () => { $('toast').hidden = true; };
  function clearRun() { others.splice(0).forEach(discard); if (me) me.locked = false; run = null; setMode('free'); }

  function rescue() {
    if (!me || me.locked || time - rescued < 1) return;
    rescued = time; upside = 0;
    if (run?.key === 'race') { const last = (run.me.gate + track.gates.length - 1) % track.gates.length; return warp(me, track.pose(track.gates[last] + 4, 0, 7)); }
    if (run?.key === 'jump') return warp(me, START.jump);
    const f = V(0, 0, -1).applyQuaternion(me.b.q), p = me.b.p.clone();
    if (Math.abs(p.x) > 485 || p.z < -445 || p.z > 487 || p.y < -5) return warp(me, home);
    p.y += 6; warp(me, { p, yaw: Math.atan2(-f.x, -f.z) });
  }

  const START = {
    crush: home, jump: { p: V(cfg.jumpStart, 7, cfg.laneZ), yaw: -Math.PI / 2 }, stunt: { p: V(-190, 7, cfg.stuntZ - 28), yaw: -Math.PI / 2 },
  };
  function play(key) {
    wake(); release(); $('result').hidden = $('garage').hidden = $('tune').hidden = true;
    clearRun(); fuel = 100; spent = false;
    run = { key, score: 0, wait: 3.6, clock: 0, said: 4 };
    if (key === 'race') {
      const slot = i => track.pose(-16 - Math.floor(i / 2) * 24, i % 2 ? 9 : -9, 6.5);
      const racer = (t, name, extra) => ({ t, name, gate: 1, lap: 1, progress: 0, finish: null, still: 0, at: V(), ...extra });
      // O jogador larga atrás: ultrapassar é metade da graça.
      for (let i = 0; i < cfg.race.grid - 1; i++) {
        const id = cfg.order[Math.floor(Math.random() * cfg.order.length)];
        const skill = (0.98 - i * 0.05) * cfg.trucks.Trovao.speed / cfg.trucks[id].speed;
        others.push(makeTruck(id, slot(i), { locked: true, skill, side: (i - 1) * 9 }));
      }
      warp(me, slot(3));
      run.me = racer(me, 'Você'); run.all = [...others.map((t, i) => racer(t, cfg.race.botNames[i])), run.me];
      say('toast', '2 voltas. Passe pelos portões na ordem da seta.', 4);
    } else { warp(me, START[key]); say('toast', cfg.challenges[key].hint, 4.5); }
    me.locked = true; setMode(key);
  }

  function finish(title, detail, medal, coins, best) {
    const key = run.key; save.coins += coins; store(); clearRun(); release();
    const h = $('result').querySelector('h2'); h.textContent = title; h.dataset.m = medal;
    $('detail').textContent = detail + (best ? ' Recorde!' : ''); $('prize').textContent = `+${coins} moedas`;
    $('again').onclick = () => play(key); $('result').hidden = false; hush();
    if (medal) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, i * 0.11));
  }
  function endChallenge() {
    const c = cfg.challenges[run.key], score = run.score, medal = medalFor(c.goals, score), had = save.medals[run.key] || 0;
    let coins = score > 0 ? 15 : 0;
    for (let l = 1; l <= medal; l++) if (l > had) coins += cfg.medalRewards[l - 1];
    if (medal && medal <= had) coins += Math.floor(cfg.medalRewards[medal - 1] / 4);
    const best = score > (save.best[run.key] || 0); if (best) save.best[run.key] = score;
    save.medals[run.key] = Math.max(had, medal);
    finish(medal ? `Medalha de ${cfg.medals[medal - 1].toLowerCase()}` : c.label, `${String(score).replace('.', ',')} ${c.unit}.` + (medal < 3 ? ` Próxima meta: ${c.goals[medal]}.` : ''), medal, coins, best);
  }

  // ---------------------------------------------------------------- corrida
  function raceStep(dt) {
    const L = track.length, n = track.gates.length;
    for (const r of run.all) {
      if (r.finish !== null) continue;
      const p = r.t.b.p, g = track.pose(track.gates[r.gate], 0, 0), dx = p.x - g.p.x, dz = p.z - g.p.z;
      const past = dx * -Math.sin(g.yaw) + dz * -Math.cos(g.yaw);
      if (past >= 0 && Math.hypot(dx, dz) < 48) {
        if (r.gate === 0 && ++r.lap > cfg.race.laps) { r.finish = run.clock; continue; }
        r.gate = (r.gate + 1) % n; if (r === run.me) tone(880, 0.12);
        if (r === run.me && r.gate === 1) say('count', 'Última volta', 1.4);
      }
      const t = track.pose(track.gates[r.gate], 0, 0).p;
      r.progress = (r.lap - 1) * L + (r.gate ? track.gates[r.gate] : L) - Math.hypot(p.x - t.x, p.z - t.z);
      if (r !== run.me) { // robô preso volta ao último portão
        if (p.distanceTo(r.at) > 6) { r.at.copy(p); r.still = 0; } else if ((r.still += dt) > 3) { r.still = 0; warp(r.t, track.pose(track.gates[(r.gate + n - 1) % n] + 4, r.t.side, 7)); }
      }
    }
    const order = [...run.all].sort((a, b) => a.finish !== null || b.finish !== null ? (a.finish ?? 1e9) - (b.finish ?? 1e9) : b.progress - a.progress);
    run.place = order.indexOf(run.me) + 1;
    if (run.me.finish !== null) {
      const place = run.place, medal = Math.max(4 - place, 0), t = Math.round(run.me.finish * 100) / 100, best = !save.best.race || t < save.best.race;
      if (best) save.best.race = t; save.medals.race = Math.max(save.medals.race || 0, medal);
      finish(`${place}º lugar`, `Tempo: ${t.toFixed(2).replace('.', ',')} s.`, medal, cfg.race.rewards[place - 1], best);
    } else if (run.clock > cfg.race.timeout) finish('Tempo esgotado', 'Tente de novo.', 0, 0, false);
  }

  // ---------------------------------------------------------------- manobras (as contas de Tricks.luau)
  const trick = { air: 0, pitch: 0, yaw: 0, warps: 0 };
  function trickStep(dt) {
    const b = me.b;
    if (trick.warps !== me.warps) Object.assign(trick, { air: 0, pitch: 0, yaw: 0, warps: me.warps });
    if (!b.grounded && !b.scrape) { const w = b.w.clone().applyQuaternion(b.q.clone().conjugate()); trick.air += dt; trick.pitch += w.x * dt; trick.yaw += w.y * dt; return; }
    const { air, pitch, yaw } = trick; trick.air = trick.pitch = trick.yaw = 0;
    if (air < 0.6) return;
    if (V(0, 1, 0).applyQuaternion(b.q).y < 0.4) return say('trick', 'Capotou!', 1.5);
    const turns = a => Math.floor(Math.abs(a) / (Math.PI * 2) + 0.25), flips = turns(pitch), spins = turns(yaw);
    const points = Math.floor(air * 100 + flips * 700 * Math.max(flips, 1) + spins * 400 * Math.max(spins, 1));
    if (run?.key !== 'stunt' && !flips && !spins) return;
    const name = flips && spins ? 'Mortal com giro' : flips ? (flips > 1 ? `Mortal x${flips}` : 'Mortal') : spins ? `Giro ${spins * 360}` : 'Salto';
    if (run?.key === 'stunt') run.score += points;
    say('trick', `${name}  +${points}`, 1.7); if (flips || spins) { tone(660, 0.2); tone(990, 0.3, 0.1); }
  }

  // ---------------------------------------------------------------- carros esmagados
  function crushStep(dt, list) {
    for (const c of carList) {
      if (c.down && (c.flatFor -= dt) > 0) continue;
      const s = c.solid; let hit = null;
      for (const t of list) {
        const q = t.b.p; if (Math.hypot(q.x - s.x, q.z - s.z) > 20 || q.y > 14) continue;
        for (const h of P.HUBS) {
          const w = V(h.x, h.y - t.b.lengths[0], h.z).applyQuaternion(t.b.q).add(q), dx = w.x - s.x, dz = w.z - s.z;
          if (Math.abs(s.r[0] * dx + s.r[6] * dz) < 5 && Math.abs(s.r[2] * dx + s.r[8] * dz) < 9.2 && w.y < 7.8) hit = t;
        }
      }
      if (c.down) { if (!hit) c.down = false, c.factor = 1; }
      else if (hit) {
        c.down = true; c.flatFor = 6; c.factor = 0.36;
        if (hit === me) { save.coins += cfg.crushCoins; $('coins').textContent = save.coins; shake = Math.max(shake, 0.7); burst(1500, 0.4, 0.9); tone(150, 0.2, 0, 'square'); if (run?.key === 'crush' && !me.locked) run.score++; }
        const color = ['#e45c4e', '#5c96c8', '#f8c858', '#faf0dc'];
        for (let i = 0; i < 14; i++) puff(V(s.x, 3, s.z), V((Math.random() - 0.5) * 44, 14 + Math.random() * 20, (Math.random() - 0.5) * 44), 1.7, 0.9, color[i % 4], 50);
      }
      s.h[1] = c.h * c.factor; s.y = c.y * c.factor;
    }
  }
  function drawCars(dt) {
    for (const c of carList) {
      if (Math.abs(c.shown - c.factor) < 0.004) continue;
      c.shown += (c.factor - c.shown) * Math.min(dt * (c.factor < 1 ? 24 : 8), 1); if (Math.abs(c.shown - c.factor) < 0.004) c.shown = c.factor;
      for (const p of c.parts) { p.mesh.setMatrixAt(p.i, tmpM.makeScale(1, c.shown, 1).multiply(p.m)); p.mesh.instanceMatrix.needsUpdate = true; }
    }
  }

  // ---------------------------------------------------------------- passo fixo de 1/60 s
  const DT = 1 / 60, gravity = () => cfg.gravity * tune.gravity;
  const myStats = () => { const s = cfg.trucks[me.id]; return { speed: s.speed * tune.speed, accel: s.accel * tune.accel, grip: s.grip * tune.grip, turn: tune.turn }; };
  function step() {
    time += DT;
    if (run) {
      if (run.wait > 0) {
        run.wait -= DT; const n = Math.ceil(run.wait);
        if (n < run.said && n <= 3) { run.said = n; if (n > 0) { say('count', n, 0.8); tone(440, 0.2); } else { say('count', 'Vai!', 0.9); tone(880, 0.5); me.locked = false; others.forEach(o => { o.locked = false; }); } }
      } else run.clock += DT;
    }
    const raw = open() ? { throttle: 0, steer: 0, turbo: false } : readInput();
    if (!raw.turbo) spent = false;
    turboOn = raw.turbo && !spent && fuel > 0 && !me.locked && raw.throttle > 0.05;
    fuel = clamp(fuel + (turboOn ? -38 : 14) * DT, 0, 100); if (fuel <= 0) spent = true;
    me.steer += (raw.steer - me.steer) * Math.min(DT * 9, 1);
    for (const t of [me, ...others]) { t.p0.copy(t.b.p); t.q0.copy(t.b.q); }
    P.step(me.b, { throttle: raw.throttle, steer: me.steer, turbo: turboOn, locked: me.locked }, myStats(), gravity(), DT, solids);
    for (const t of others) {
      const i = t.locked ? { throttle: 0, steer: 0, locked: true } : P.bot(t.b, track, t.skill, t.side); t.steer = i.steer;
      P.step(t.b, i, cfg.trucks[t.id], gravity(), DT, solids);
    }
    const all = [me, ...others];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const hard = P.bump(all[i].b, all[j].b); if (i === 0 && hard > 12) { shake = Math.max(shake, 0.4); burst(700, 0.25, 0.6); } }
    crushStep(DT, all); trickStep(DT);

    const b = me.b;
    if (b.impact > 14) {
      shake = Math.max(shake, clamp(b.impact / 60, 0, 1.3)); burst(320, 0.35, clamp(b.impact / 50, 0.2, 1));
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; puff(V(b.p.x + Math.cos(a) * 6, b.p.y - 5, b.p.z + Math.sin(a) * 6), V(Math.cos(a) * 14, 3, Math.sin(a) * 14), 4.5, 0.7, '#e4c79c'); }
    }
    upside = V(0, 1, 0).applyQuaternion(b.q).y < 0.3 && b.v.length() < 25 ? upside + DT : 0;
    if (upside > 1.3 || b.p.y < -10) rescue();

    if (!run || run.wait > 0) return;
    if (run.key === 'race') return raceStep(DT);
    if (run.key === 'jump') {
      const p = b.p, was = me.p0.x;
      if (!run.fly && was <= cfg.jumpLip && p.x > cfg.jumpLip) { if (p.y > cfg.jumpHeight && Math.abs(p.z - cfg.laneZ) < 24) run.fly = true; else say('toast', 'Suba pela rampa! R volta ao começo.', 3); }
      if (run.fly) { run.score = clamp(Math.floor((p.x - cfg.jumpLip) / 3 * 10) / 10, 0, 200); if (p.x > cfg.jumpLip + 12 && (b.grounded || b.scrape) && !run.done) run.done = 1.2; }
      if (run.done) { run.score = run.landed ??= run.score; run.done -= DT; if (run.done <= 0) return endChallenge(); return; }
    }
    if (run.clock >= cfg.challenges[run.key].seconds && !run.fly) endChallenge();
  }

  // ---------------------------------------------------------------- desenho
  function draw(t, alpha, dt) {
    const b = t.b;
    t.g.position.lerpVectors(t.p0, b.p, alpha); t.g.quaternion.slerpQuaternions(t.q0, b.q, alpha);
    const speed = b.speed || 0, a = b.angle || 0;
    t.roll = (t.roll - speed / P.R * dt) % (Math.PI * 2);
    t.wheels.forEach((w, i) => { const h = P.HUBS[i]; w.position.y += (h.y - b.lengths[i] - w.position.y) * Math.min(dt * 25, 1); w.rotation.set(t.roll, i < 2 ? -a : a * 0.6, 0); });
    const jolt = b.v.clone().sub(t.oldV).applyQuaternion(b.q.clone().conjugate()); t.oldV.copy(b.v);
    t.wobble.x -= jolt.x * 0.03; t.wobble.y -= jolt.y * 0.03; t.wobble.multiplyScalar(Math.max(1 - dt * 7, 0)).clampLength(0, 0.45);
    t.pupils.position.copy(t.wobble);
    if (b.grounded && Math.abs(speed) > 18 && Math.random() < dt * Math.abs(speed) * 0.22) {
      const side = Math.random() < 0.5 ? -5 : 5, p = V(side, -4.6, 7).applyQuaternion(b.q).add(b.p);
      puff(p, V((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6), 2.6 + Math.random() * 2.4, 0.75, '#dcbc90');
    }
  }
  const camLook = V(0, 0, -1), camPos = V(), focus = V();
  function follow(dt) {
    const v = me.b.v, speed = v.length(), dir = !me.b.grounded && speed > 15 ? v.clone() : V(0, 0, -1).applyQuaternion(me.b.q);
    dir.y = 0; if (dir.lengthSq() < 0.05) dir.copy(camLook); dir.normalize();
    if (!camReady) camLook.copy(dir); else camLook.lerp(dir, 1 - Math.exp(-5 * dt)).normalize();
    focus.copy(me.g.position); focus.y += 5;
    const far = (27 + speed * 0.05) * tune.camera, y = focus.y + 9 * tune.camera;
    camPos.set(focus.x - camLook.x * far, camReady ? camPos.y + (y - camPos.y) * (1 - Math.exp(-9 * dt)) : y, focus.z - camLook.z * far); camReady = true;
    const ray = camPos.clone().sub(focus), hit = P.raycast(focus, ray, solids);
    camera.position.copy(hit ? hit.p.add(hit.n) : camPos);
    shake = Math.max(shake - dt * 3.5, 0);
    camera.lookAt(focus.clone().addScaledVector(camLook, 10));
    if (!calm) { const t = performance.now() * 0.038; camera.translateX(Math.sin(t) * shake * 0.7); camera.translateY(Math.cos(t * 1.3) * shake * 0.7); }
    const narrow = camera.aspect < 1 ? 12 : 0, fov = 66 + narrow + (calm ? 0 : clamp(speed / 150, 0, 1) * 13 + (turboOn ? 6 : 0));
    camera.fov += (fov - camera.fov) * Math.min(dt * 6, 1); camera.updateProjectionMatrix();
  }

  const mapCtx = $('map').getContext('2d'), mx = x => 120 + x * 0.27, mz = z => 104 + z * 0.3;
  function hud() {
    $('menu').hidden = !!run || open();
    $('speed').textContent = Math.round(me.b.v.length() * 1.1) + ' km/h'; $('fuel').firstChild.style.transform = `scaleX(${fuel / 100})`;
    if (!run) return;
    const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    if (run.key === 'race') {
      $('score').textContent = `${run.place || 4}º de ${cfg.race.grid}, volta ${Math.min(run.me.lap, cfg.race.laps)}/${cfg.race.laps}`; $('clock').textContent = mmss(run.clock);
      const c = mapCtx; c.clearRect(0, 0, 240, 208); c.beginPath(); cfg.samples.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](mx(x), mz(z))); c.closePath(); c.lineWidth = 9; c.strokeStyle = '#c4986a'; c.stroke();
      for (const r of run.all) { c.beginPath(); c.arc(mx(r.t.b.p.x), mz(r.t.b.p.z), r === run.me ? 10 : 7, 0, 7); c.fillStyle = r === run.me ? '#f8c858' : cfg.trucks[r.t.id].color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#faf0dc'; c.stroke(); }
      const g = track.pose(track.gates[run.me.gate], 0, 0).p, s = V(g.x, 20, g.z).project(camera), behind = s.z > 1;
      const x = clamp((behind ? -s.x : s.x) * 0.5 + 0.5, 0.08, 0.92) * innerWidth, y = behind ? innerHeight * 0.6 : clamp(-s.y * 0.5 + 0.5, 0.24, 0.7) * innerHeight;
      $('arrow').style.transform = `translate(${x}px,${y}px)`; $('arrow').textContent = `${Math.round(Math.hypot(g.x - me.b.p.x, g.z - me.b.p.z) / 3)} m ${behind ? '↓' : '▼'}`;
    } else {
      const c = cfg.challenges[run.key]; $('score').textContent = `${String(run.score).replace('.', ',')} ${c.unit}`; $('clock').textContent = mmss(Math.max(Math.ceil(c.seconds - run.clock), 0));
    }
  }

  const fanList = Object.values(fans);
  function cheer() {
    if (calm || camera.position.length() > 300) return;
    const t = performance.now() * 0.006, touched = new Set();
    fanList.forEach((f, i) => { const y = Math.abs(Math.sin(t + i * 1.7)) * 1.1; for (const p of f) { tmpM.copy(p.m); tmpM.elements[13] += y; p.mesh.setMatrixAt(p.i, tmpM); touched.add(p.mesh); } });
    touched.forEach(m => { m.instanceMatrix.needsUpdate = true; });
  }

  function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', size); size();
  let last = performance.now(), bank = 0, frame = 0, slow = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const real = (now - last) / 1000, dt = Math.min(real, 0.1); last = now; frame++;
    // Aparelho lento: baixa a resolução e depois desliga as sombras.
    if (real < 0.5 && document.hasFocus()) { slow = lerp(slow, real, 0.03); if (frame > 120 && slow > 0.027) { slow = 0.016; frame = 0; if (ratio > 1) { ratio = Math.max(ratio * 0.75, 1); renderer.setPixelRatio(ratio); size(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sun.castShadow = false; } } }
    if (mode === 'title') {
      const a = calm ? 0 : Math.sin(now * 0.0003) * 0.5, wide = clamp(1.5 / camera.aspect, 1, 2.6);
      camera.fov = 52; camera.updateProjectionMatrix(); camera.position.set(Math.sin(a) * 58 * wide, 12 + wide * 3, 95 - Math.cos(a) * 58 * wide); camera.lookAt(0, 8, 95); focus.set(0, 5, 97);
      show.forEach((t, i) => { t.b.lengths = t.b.lengths.map(() => 1.4 + Math.sin(now * 0.02 + i) * 0.02); draw(t, 1, dt); t.pupils.position.set(Math.sin(now * 0.002 + i) * 0.3, Math.cos(now * 0.003 + i) * 0.2, 0); });
    } else {
      bank += dt; let n = 0;
      while (bank >= DT && n++ < 6) { step(); bank -= DT; } if (n >= 6) bank = 0;
      for (const t of [me, ...others]) draw(t, bank / DT, dt);
      if (turboOn) for (const s of [-2.4, 2.4]) puff(V(s, 6.4, 7).applyQuaternion(me.b.q).add(me.g.position), V(0, 7, 13).applyQuaternion(me.b.q).add(me.b.v.clone().multiplyScalar(0.8)), 2.2, 0.28, Math.random() < 0.5 ? '#f8c858' : '#ee6a44');
      follow(dt); hud(); drawCars(dt);
      if (audio) {
        const t = audio.ctx.currentTime, v = Math.abs(me.b.speed || 0), gear = v % 38 / 38, f = 38 + v * 0.25 + gear * 34 + (me.b.grounded ? 0 : 26) + (turboOn ? 18 : 0);
        audio.osc[0].frequency.setTargetAtTime(f, t, 0.05); audio.osc[1].frequency.setTargetAtTime(f / 2, t, 0.05); audio.filter.frequency.setTargetAtTime(220 + v * 5, t, 0.08);
        audio.engine.gain.setTargetAtTime(0.16 + v / 1100, t, 0.1); audio.wind.gain.setTargetAtTime(turboOn ? 0.22 : v > 80 ? 0.04 : 0, t, 0.08);
      }
    }
    movePuffs(dt); if (frame % 3 === 0) cheer();
    sun.target.position.copy(focus); sun.position.set(focus.x + 80, focus.y + 150, focus.z + 70);
    renderer.render(scene, camera);
  }

  // ---------------------------------------------------------------- telas
  function garage() {
    $('trucks').innerHTML = cfg.order.map(id => {
      const t = cfg.trucks[id], bar = (n, v, lo, hi) => `<dt>${n}</dt><dd><i style="width:${(v - lo) / (hi - lo) * 100}%"></i></dd>`;
      const own = save.owned.includes(id), use = save.truck === id;
      return `<section style="background:${t.color}70"><img alt="${t.label}" src="${photos[id]}"><h3>${t.label}</h3><dl>${bar('Velocidade', t.speed, 90, 130)}${bar('Arrancada', t.accel, 45, 85)}${bar('Aderência', t.grip, 1.1, 1.8)}</dl>
        <button data-truck="${id}" ${use || (!own && save.coins < t.price) ? 'disabled' : ''}>${use ? 'Em uso' : own ? 'Usar' : t.price + ' moedas'}</button></section>`;
    }).join('');
  }
  $('trucks').addEventListener('click', e => {
    const id = e.target.dataset.truck; if (!id) return; const t = cfg.trucks[id];
    if (!save.owned.includes(id)) { if (save.coins < t.price) return; save.coins -= t.price; save.owned.push(id); [523, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.1)); }
    save.truck = id; store(); const b = me.b, look = truckMesh(id); discard(me); Object.assign(me, look, { id, b }); scene.add(me.g); garage(); say('toast', `${t.label} na pista!`, 2.5);
  });
  function sliders() {
    $('sliders').innerHTML = KNOBS.map(([k, n, lo, hi]) => `<label for="k-${k}">${n}<output id="o-${k}">${Math.round(tune[k] * 100)}%</output><input id="k-${k}" type="range" min="${lo}" max="${hi}" step="0.05" value="${tune[k]}"></label>`).join('');
  }
  $('sliders').addEventListener('input', e => { const k = e.target.id.slice(2); tune[k] = +e.target.value; $('o-' + k).textContent = Math.round(tune[k] * 100) + '%'; save.tune = { ...tune }; store(); });
  $('reset').onclick = () => { for (const [k, , , , d] of KNOBS) tune[k] = d; save.tune = {}; store(); sliders(); };
  $('copy').onclick = async () => {
    const text = `Ajustes (${cfg.trucks[me.id].label}): ` + KNOBS.map(([k, n]) => `${n} ${Math.round(tune[k] * 100)}%`).join(', ');
    try { await navigator.clipboard.writeText(text); say('toast', 'Copiado! Cole no chat.', 2.5); } catch (e) { say('toast', text, 12); }
  };
  document.querySelectorAll('[data-play]').forEach(b => { b.onclick = () => play(b.dataset.play); });
  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { b.closest('.modal').hidden = true; }; });
  $('openGarage').onclick = () => { release(); $('tune').hidden = true; garage(); hush(); $('garage').hidden = false; };
  $('openTune').onclick = () => { release(); $('garage').hidden = true; sliders(); hush(); $('tune').hidden = false; };
  $('close').onclick = () => { $('result').hidden = true; };
  $('quit').onclick = () => { clearRun(); store(); };
  $('flip').onclick = rescue;
  const muteLook = () => { $('mute').textContent = save.mute ? 'Mudo' : 'Som'; $('mute').setAttribute('aria-pressed', save.mute); };
  $('mute').onclick = () => { save.mute = !save.mute; if (audio) audio.out.gain.value = save.mute ? 0 : 0.5; store(); muteLook(); };
  document.addEventListener('visibilitychange', () => { release(); store(); if (audio) document.hidden ? audio.ctx.suspend() : audio.ctx.resume(); });
  $('start').onclick = () => {
    wake(); show.forEach(discard); $('title').hidden = true; $('hud').hidden = false; me = makeTruck(save.truck, home); setMode('free'); $('start').blur();
    say('toast', 'Passeie à vontade ou escolha um desafio.', 4);
  };
  store(); muteLook(); $('start').textContent = 'Jogar'; $('start').disabled = false;
  requestAnimationFrame(loop);
  if (location.hash === '#teste') window.jogo = { get me() { return me; }, get run() { return run; }, others, track, play, step, save, warp, carList };
})().catch(e => { console.error(e); const s = document.getElementById('start'); s.textContent = 'Algo quebrou. Recarregue'; });
