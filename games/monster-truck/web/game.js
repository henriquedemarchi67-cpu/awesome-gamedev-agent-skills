// Monster Truck Maluco, versão de navegador: modos, carros, efeitos, câmera e telas.
// Números em settings.js, relevo em terrain.js, física em physics.js, visual em models.js e scenery.js.
(async () => {
  const $ = id => document.getElementById(id), P = Physics, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cfg = Settings;
  const { clamp, lerp } = THREE.MathUtils, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, rand = (a, b) => a + Math.random() * (b - a);
  const fail = m => { $('start').textContent = m; };
  if (document.fonts) await Promise.race([document.fonts.load('40px "Lilita One"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});

  // ---------------------------------------------------------------- progresso neste navegador
  const KEY = 'monster-truck-maluco';
  const save = { coins: 0, owned: ['Trovao'], truck: 'Trovao', best: {}, medals: {}, tune: {}, mute: false };
  try { const old = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.assign(save, old); if (old.version !== 2) { save.best = {}; save.medals = {}; } } catch (e) { /* sem armazenamento */ }
  save.version = 2; // pistas novas: recordes antigos não valem, moedas e caminhões sim
  if (!cfg.trucks[save.truck]) save.truck = 'Trovao';
  const NIVEL = ['auto', 0, 1, 2]; if (!NIVEL.includes(save.quality)) save.quality = 'auto';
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
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; // com raio, dá borda macia
  renderer.info.autoReset = false; Fx.init(renderer); const autoLevel = matchMedia('(pointer:coarse)').matches ? 1 : 2; let level = save.quality === 'auto' ? autoLevel : save.quality; Fx.setLevel(level);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, 1, 3200);
  scene.fog = new THREE.Fog('#fff', 350, 1500);
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), S = 105, sunFrom = V();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.35; sun.shadow.radius = 3.2;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 620 });
  scene.add(hemi, sun, sun.target);
  const props = [], propGeo = {}, marks = new Map();
  let place = null, venue = null;
  function go(name) {
    if (place?.name === name) return;
    if (place) scene.remove(place.group);
    place = Scenery.get(name); venue = place.v; scene.add(place.group);
    const m = place.mood; scene.fog.color.set(m.fog); hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2]; sun.color.set(m.sun); sun.intensity = m.power; sunFrom.set(...m.from).normalize().multiplyScalar(300);
    scene.environment = Fx.environment(place); Fx.enter(place); buildProps(); marks.clear();
  }

  // ---------------------------------------------------------------- caminhões
  const paint = Fx.paint, glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.42, roughness: 0.08, envMapIntensity: 1.6 }), models = {};
  for (const id of cfg.order) models[id] = Models.truck(id);
  function truckMesh(id, lights = true) {
    const m = models[id], g = new THREE.Group(), mesh = (geo, mat = paint) => { const x = new THREE.Mesh(geo, mat); x.castShadow = mat === paint; x.receiveShadow = true; return x; };
    const wheels = P.HUBS.map(h => { const w = mesh(m.wheel); w.position.set(h.x, h.y - 1.4, h.z); w.rotation.order = 'YXZ'; g.add(w); return w; });
    const axles = [-5.2, 5.2].map(z => { const a = mesh(m.axle); a.position.set(0, -2.4, z); g.add(a); return a; }), pupils = mesh(m.pupils);
    g.add(mesh(m.body), mesh(m.glass, glass), pupils);
    if (lights) g.add(Fx.headlights());
    return { g, wheels, axles, pupils };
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
  // Pose na pista, na altura do chão
  const onTrack = (d, side) => { const o = venue.track.pose(d, side, 0); o.p.y = venue.height(o.p.x, o.p.z) + 6.4; return o; };

  // Fotos da garagem
  const photos = {};
  {
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(36, 4 / 3, 1, 200), l = new THREE.DirectionalLight('#fff0d8', 2.9);
    l.position.set(3, 6, -4); s.add(new THREE.HemisphereLight('#f2fbff', '#7a68b0', 2.1), l); c.position.set(20, 11, -29); c.lookAt(0, 1.3, 0);
    renderer.setPixelRatio(1); renderer.setSize(480, 360, false); renderer.setClearColor(0, 0);
    for (const id of cfg.order) { const t = truckMesh(id, false); s.add(t.g); renderer.render(s, c); photos[id] = $('view').toDataURL('image/png'); s.remove(t.g); }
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

  // ---------------------------------------------------------------- poeira, fogo e destroços
  const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color(), tmpQ = new THREE.Quaternion(), tmpS = V();
  function pool(count, geo, mat, shadow) {
    const mesh = new THREE.InstancedMesh(geo, mat, count), list = Array.from({ length: count }, () => ({ life: 0, max: 1, p: V(), v: V(), size: 1, fall: 0, spin: V(), q: new THREE.Quaternion(), shape: V(1, 1, 1), drawn: true }));
    mesh.frustumCulled = false; mesh.castShadow = !!shadow; for (let i = 0; i < count; i++) mesh.setColorAt(i, tmpC.set('#fff')); scene.add(mesh); let next = 0;
    return {
      list, add(p, v, size, life, color, fall = 0) { const i = next++ % count, o = list[i]; o.p.copy(p); o.v.copy(v); o.size = size; o.life = o.max = life; o.fall = fall; o.drawn = true; mesh.setColorAt(i, tmpC.set(color)); mesh.instanceColor.needsUpdate = true; return o; },
      move(dt, solid) {
        list.forEach((o, i) => {
          if (o.life <= 0 && !o.drawn) return;
          o.life = Math.max(o.life - dt, 0); o.drawn = o.life > 0; o.v.y -= o.fall * dt; o.p.addScaledVector(o.v, dt);
          const k = o.life / o.max; let s = o.size * (solid ? Math.min(k * 4, 1) : o.fall ? k : Math.sin(Math.PI * Math.sqrt(k)));
          if (solid && o.drawn) { const g = venue.height(o.p.x, o.p.z) + 0.5; if (o.p.y < g) { o.p.y = g; o.v.y = Math.abs(o.v.y) * 0.45; o.v.x *= 0.7; o.v.z *= 0.7; o.spin.multiplyScalar(0.6); } const m = venue.wall(o.p.x, o.p.z), into = o.v.x * m.x + o.v.z * m.z; if (m.d < 1.5 && into < 0 && o.p.y < 24) { o.v.x -= 1.5 * into * m.x; o.v.z -= 1.5 * into * m.z; } const w = o.spin.length(); if (w > 0.1) o.q.premultiply(tmpQ.setFromAxisAngle(o.spin.clone().divideScalar(w), w * dt)); }
          mesh.setMatrixAt(i, tmpM.compose(o.p, o.q, tmpS.copy(o.shape).multiplyScalar(s)));
        });
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }
  const fireMat = new THREE.MeshBasicMaterial({ fog: false, vertexColors: true });
  const facet = new THREE.IcosahedronGeometry(0.5, 1), dust = pool(260, facet, new THREE.MeshLambertMaterial({ flatShading: true })), fire = pool(420, new Models.Kit().add(facet, '#ffffff', undefined, undefined, undefined, 0.45).done(), fireMat);
  const scrap = pool(90, Models.box(1, 1, 1), new THREE.MeshLambertMaterial(), true), tires = pool(28, new Models.Kit().add(Models.tube(1.35, 1, 12), '#3b3747', undefined, [0, 0, Math.PI / 2]).add(Models.tube(0.7, 1.1, 8), '#a9aebb', undefined, [0, 0, Math.PI / 2]).done(), paint, true);
  const puff = dust.add;
  const HOT = ['#fff6c9', '#ffe15a', '#ffb02e', '#ff7a2a', '#ef4b35'];
  function explode(p, color, power = 1) {
    const at = p.clone(); at.y += 3;
    fire.add(at, V(), 17 * power, 0.2, '#fffbe6');
    for (let i = 0; i < 34; i++) { const a = rand(0, 6.28), r = rand(4, 26) * power; fire.add(at.clone().add(V(rand(-3, 3), rand(-1, 3), rand(-3, 3))), V(Math.cos(a) * r, rand(6, 34), Math.sin(a) * r), rand(3, 7) * power, rand(0.35, 0.8), HOT[i % 5]); }
    for (let i = 0; i < 14; i++) puff(at.clone().add(V(rand(-4, 4), rand(0, 5), rand(-4, 4))), V(rand(-9, 9), rand(12, 26), rand(-9, 9)), rand(3, 6.5), rand(0.8, 1.5), i % 2 ? '#7d7090' : '#a89cb4');
    for (let i = 0; i < 12; i++) { const o = scrap.add(at, V(rand(-34, 34), rand(20, 52), rand(-34, 34)), 1, rand(2, 3.2), i % 3 ? color : '#a9aebb', 85); o.shape.set(rand(1, 3.6), rand(0.3, 0.7), rand(1, 4)); o.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)); }
    for (let i = 0; i < 4; i++) { const o = tires.add(at, V(rand(-30, 30), rand(24, 48), rand(-30, 30)), 1, 3.2, '#ffffff', 85); o.spin.set(rand(-12, 12), rand(-4, 4), rand(-4, 4)); }
  }
  let blaze = 0; // jatos de fogo do estádio
  function jets(dt, now) {
    blaze = Math.max(blaze - dt, 0); if (calm) return;
    place.jets.forEach((j, i) => { if ((!blaze && (now / 1000 + i * 1.3) % 7 > 0.8) || j.distanceToSquared(camera.position) > 270 ** 2) return; for (let n = Math.floor(dt * 34 + Math.random()); n > 0; n--) fire.add(j.clone().add(V(0, rand(0, 6), 0)), V(rand(-2, 2), rand(36, 52), rand(-2, 2)), rand(3, 5.5), rand(0.4, 0.62), HOT[Math.floor(rand(0, 5))]); });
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
  const others = [], up = b => V(0, 1, 0).applyQuaternion(b.q).y;
  go('show');
  const show = cfg.order.map((id, i) => makeTruck(id, { p: V(-27 + i * 18, 5.6, 108 - Math.abs(i - 1.5) * 4), yaw: (1.5 - i) * -0.22 }));
  const timers = {};
  function say(id, text, seconds) { const e = $(id); e.textContent = text; e.hidden = false; clearTimeout(timers[id]); timers[id] = setTimeout(() => { e.textContent = ''; if (id === 'toast') e.hidden = true; }, seconds * 1000); }
  const medalFor = (goals, score) => goals.filter(g => score >= g).length, num = x => String(x).replace('.', ',');

  function setMode(m) {
    mode = m;
    const playing = m !== 'free' && m !== 'title';
    $('menu').hidden = playing; $('board').hidden = !playing; $('map').hidden = m !== 'race'; $('arrow').hidden = m !== 'race';
    $('openTune').hidden = playing && m !== 'stunt'; document.body.classList.toggle('playing', playing);
  }
  const hush = () => { $('toast').hidden = true; };
  function clearRun() { others.splice(0).forEach(discard); clearCars(); if (me) me.locked = false; run = null; setMode('free'); }
  function lobby() { clearRun(); go('show'); warp(me, venue.home); }

  function rescue() {
    if (!me || me.locked || time - rescued < 1) return;
    rescued = time; upside = 0;
    if (run?.key === 'race') { const n = venue.gates.length; return warp(me, onTrack(venue.gates[(run.me.gate + n - 1) % n] + 4, 0)); }
    if (run?.key === 'jump') return warp(me, venue.home);
    const f = V(0, 0, -1).applyQuaternion(me.b.q), p = me.b.p.clone();
    if (venue.wall(p.x, p.z).d < 0) return warp(me, venue.home);
    p.y = venue.height(p.x, p.z) + 7; warp(me, { p, yaw: Math.atan2(-f.x, -f.z) });
  }

  const PLACE = { race: 'race', crush: 'show', jump: 'jump', stunt: 'stunt' };
  function play(key) {
    wake(); release(); $('result').hidden = $('garage').hidden = $('tune').hidden = true;
    clearRun(); go(PLACE[key]); fuel = 100; spent = false;
    run = { key, score: 0, wait: 3.6, clock: 0, said: 4, spawn: 0, chain: 0, chainFor: 0 };
    if (key === 'race') {
      const slot = i => onTrack(-16 - Math.floor(i / 2) * 26, i % 2 ? 13 : -13);
      const racer = (t, name, extra) => ({ t, name, gate: 1, lap: 1, progress: 0, finish: null, still: 0, at: V(), ...extra });
      // O jogador larga atrás: ultrapassar é metade da graça.
      for (let i = 0; i < cfg.race.grid - 1; i++) {
        const id = cfg.order[Math.floor(Math.random() * cfg.order.length)];
        const skill = (0.91 - i * 0.07) * cfg.trucks.Trovao.speed / cfg.trucks[id].speed;
        others.push(makeTruck(id, slot(i), { locked: true, skill, side: (i - 1) * 13 }));
      }
      warp(me, slot(3));
      run.me = racer(me, 'Você'); run.all = [...others.map((t, i) => racer(t, cfg.race.names[i])), run.me];
      say('toast', '2 voltas. O atalho corta caminho, mas é apertado!', 4);
    } else { warp(me, venue.home); say('toast', cfg.challenges[key].hint, 4.5); }
    me.locked = true; setMode(key); blaze = 3;
  }

  function finish(title, detail, medal, coins, best) {
    const key = run.key; save.coins += coins; store(); clearRun(); release(); blaze = medal ? 4 : 0;
    const h = $('result').querySelector('h2'); h.textContent = title; h.dataset.m = medal;
    $('detail').textContent = detail + (best ? ' Recorde!' : ''); $('prize').textContent = `+${coins} moedas`;
    $('again').onclick = () => load(() => play(key)); $('result').hidden = false; hush();
    if (medal) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, i * 0.11));
  }
  function endChallenge() {
    const c = cfg.challenges[run.key], score = run.score, medal = medalFor(c.goals, score), had = save.medals[run.key] || 0;
    let coins = score > 0 ? 15 : 0;
    for (let l = 1; l <= medal; l++) if (l > had) coins += cfg.medalRewards[l - 1];
    if (medal && medal <= had) coins += Math.floor(cfg.medalRewards[medal - 1] / 4);
    const best = score > (save.best[run.key] || 0); if (best) save.best[run.key] = score;
    save.medals[run.key] = Math.max(had, medal);
    finish(medal ? `Medalha de ${cfg.medals[medal - 1]}` : c.label, `${num(score)} ${c.unit}.` + (medal < 3 ? ` Próxima meta: ${c.goals[medal]}.` : ''), medal, coins, best);
  }

  // ---------------------------------------------------------------- corrida
  function raceStep(dt) {
    const track = venue.track, L = track.length, gates = venue.gates, n = gates.length;
    for (const r of run.all) {
      if (r.finish !== null) continue;
      const p = r.t.b.p, g = track.pose(gates[r.gate], 0, 0), dx = p.x - g.p.x, dz = p.z - g.p.z;
      const past = dx * -Math.sin(g.yaw) + dz * -Math.cos(g.yaw);
      if (past >= 0 && Math.hypot(dx, dz) < 52) {
        if (r.gate === 0 && ++r.lap > cfg.race.laps) { r.finish = run.clock; continue; }
        r.gate = (r.gate + 1) % n; if (r === run.me) tone(880, 0.12);
        if (r === run.me && r.gate === 1) say('trick', 'Última volta!', 1.6);
      }
      const t = track.pose(gates[r.gate], 0, 0).p;
      r.progress = (r.lap - 1) * L + (r.gate ? gates[r.gate] : L) - Math.hypot(p.x - t.x, p.z - t.z);
      if (r !== run.me) { // robô preso volta ao último portão
        if (p.distanceTo(r.at) > 6) { r.at.copy(p); r.still = 0; } else if ((r.still += dt) > 3) { r.still = 0; warp(r.t, onTrack(gates[(r.gate + n - 1) % n] + 4, r.t.side)); }
      }
    }
    const order = [...run.all].sort((a, b) => a.finish !== null || b.finish !== null ? (a.finish ?? 1e9) - (b.finish ?? 1e9) : b.progress - a.progress);
    run.place = order.indexOf(run.me) + 1;
    if (run.me.finish !== null) {
      const place = run.place, medal = Math.max(4 - place, 0), t = Math.round(run.me.finish * 100) / 100, best = !save.best.race || t < save.best.race;
      if (best) save.best.race = t; save.medals.race = Math.max(save.medals.race || 0, medal);
      finish(`${place}º lugar`, `Tempo: ${num(t.toFixed(2))} s.`, medal, cfg.race.rewards[place - 1], best);
    } else if (run.clock > cfg.race.timeout) finish('Tempo esgotado', 'Tente de novo.', 0, 0, false);
  }

  // ---------------------------------------------------------------- manobras
  const trick = { air: 0, pitch: 0, yaw: 0, warps: 0 };
  function trickStep(dt) {
    const b = me.b;
    if (trick.warps !== me.warps) Object.assign(trick, { air: 0, pitch: 0, yaw: 0, warps: me.warps });
    if (!b.grounded && !b.scrape) { const w = b.w.clone().applyQuaternion(b.q.clone().conjugate()); trick.air += dt; trick.pitch += w.x * dt; trick.yaw += w.y * dt; return; }
    const { air, pitch, yaw } = trick; trick.air = trick.pitch = trick.yaw = 0;
    if (air < 0.6) return;
    if (up(b) < 0.4) return say('trick', 'Capotou!', 1.5);
    const turns = a => Math.floor(Math.abs(a) / (Math.PI * 2) + 0.25), flips = turns(pitch), spins = turns(yaw);
    const points = Math.floor(air * 100 + flips * 700 * Math.max(flips, 1) + spins * 400 * Math.max(spins, 1));
    if (run?.key !== 'stunt' && !flips && !spins) return;
    const name = flips && spins ? 'Mortal com giro' : flips ? (flips > 1 ? `Mortal x${flips}` : pitch < 0 ? 'Mortal para a frente' : 'Mortal') : spins ? `Giro ${spins * 360}` : 'Salto';
    if (run?.key === 'stunt') { run.score = Math.max(run.score, points); run.last = points; save.best.stunt = Math.max(save.best.stunt || 0, points); save.coins += Math.floor(points / 200); store(); }
    say('trick', `${name}  +${points}`, 1.7); if (flips || spins) { blaze = 2; tone(660, 0.2); tone(990, 0.3, 0.1); }
  }

  // ---------------------------------------------------------------- carros que vêm até você
  const cars = [], carGeo = {}, LABEL = { comum: 'Bum!', medroso: 'Pegou o medroso!', valentao: 'Tchau, valentão!', dourado: 'DOURADO!' };
  function clearCars() { cars.splice(0).forEach(discard); }
  function spawnCar(type) {
    if (!type) { let n = Math.random() * Object.values(cfg.cars).reduce((s, c) => s + c.chance, 0); for (type in cfg.cars) if ((n -= cfg.cars[type].chance) < 0) break; }
    if (type === 'dourado' && cars.some(c => c.type === type)) type = 'comum';
    // Sai por um dos túneis longe de você
    const doors = venue.doors.filter(d => Math.hypot(d[0] - me.b.p.x, d[1] - me.b.p.z) > 90), [x, z] = doors[Math.floor(Math.random() * doors.length)], colors = cfg.cars[type].colors, color = colors[Math.floor(Math.random() * colors.length)];
    const g = new THREE.Mesh(carGeo[type + color] ||= Models.car(type, color), paint); g.castShadow = g.receiveShadow = true; scene.add(g);
    cars.push({ g, type, color, x, z, yaw: Math.atan2(x, z), v: 26, state: 'come', t: 0.9, age: 0, n: V(0, 1, 0), aim: rand(-0.6, 0.6), pace: rand(0.9, 1.15) });
  }
  const CAR = { w: 3.3, l: 7.2 }, shape = o => ({ x: o.x, z: o.z, fx: -Math.sin(o.yaw), fz: -Math.cos(o.yaw), ...CAR });
  // Ninguém entra em ninguém: algumas passadas até carros, carcaças e muros se acertarem
  function separate(dt) {
    for (let pass = 0; pass < 6; pass++) {
      let settled = true;
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        for (let j = i + 1; j < cars.length; j++) {
          const o = cars[j]; if ((o.x - c.x) ** 2 + (o.z - c.z) ** 2 > 260) continue;
          const e = P.boxes(shape(o), shape(c)); if (!e) continue;
          c.x += e.x * e.depth / 2; c.z += e.z * e.depth / 2; o.x -= e.x * e.depth / 2; o.z -= e.z * e.depth / 2; settled = false;
          if (!pass) { if (Math.abs(c.v) > 10) c.v *= 0.92; if (Math.abs(o.v) > 10) o.v *= 0.92; }
        }
        for (const o of props) if (o.kind === 'wreck' && !(o.gone > 0)) { const e = P.boxes(shape(o), shape(c)); if (e) { c.x += e.x * e.depth; c.z += e.z * e.depth; settled = false; if (!pass) { c.v *= 0.9; c.yaw += 1.4 * dt; } } }
        for (const o of venue.solids) { const e = P.circle(shape(c), o.x, o.z, o.r); if (e) { c.x += e.x * e.depth; c.z += e.z * e.depth; settled = false; if (!pass) { c.v *= 0.9; c.yaw += 1.4 * dt; } } }
        const q = venue.wall(c.x, c.z); if (q.d < 7) { c.x += q.x * (7 - q.d); c.z += q.z * (7 - q.d); }
      }
      if (settled) break;
    }
  }
  function carsStep(dt) {
    const crush = run?.key === 'crush', b = me.b, L = P.HUBS;
    if (place.name !== 'show') return;
    if (!run || !me.locked) {
      timers.spawn = (timers.spawn || 0) - dt;
      if (timers.spawn <= 0 && cars.length < (crush ? 11 : 5)) { spawnCar(crush ? null : Math.random() < 0.8 ? 'comum' : 'medroso'); timers.spawn = crush ? 0.75 : 2; }
    }
    const fast = Math.hypot(b.v.x, b.v.z);
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i], info = cfg.cars[c.type], dx = b.p.x - c.x, dz = b.p.z - c.z, d = Math.hypot(dx, dz) || 1, toMe = Math.atan2(-dx, -dz);
      c.t -= dt; c.age += dt;
      let want = info.speed * c.pace, dir = toMe + (d > 80 ? c.aim : 0);
      if (c.state === 'come') {
        if (c.t > 0) dir = Math.atan2(c.x, c.z); // sai reto do túnel
        else if (c.type === 'dourado') { if (d < 120) { c.state = 'flee'; c.t = 2; } else dir = c.aim * 4 + c.age * 0.5; }
        else if (c.type !== 'valentao' && d < (c.type === 'medroso' ? 62 : 50)) { c.state = 'stop'; c.t = c.type === 'medroso' ? 1.1 : 5; if (d < 60 && Math.random() < 0.5) tone(c.type === 'medroso' ? 620 : 380, 0.16, 0, 'square'); }
      } else if (c.state === 'stop') { want = 0; if (c.t < 0) { if (c.type === 'medroso' && d < 75) { c.state = 'flee'; c.t = 3; } else if (d > 90) { c.state = 'come'; c.t = 0; } } }
      else if (c.state === 'flee') { dir = toMe + Math.PI + Math.sin(c.age * 2.2 + c.aim * 9) * 0.7; want *= 1.15; if (c.t < 0) { c.state = 'come'; c.t = 0; } }
      else { want = c.t > 0.7 ? -30 : 0; dir = c.yaw; if (c.t < 0) { c.state = 'come'; c.t = 0; } } // tonto depois de bater
      const w = venue.wall(c.x, c.z);
      if (w.d < 34 && c.state !== 'dizzy' && Math.sin(c.yaw) * w.x + Math.cos(c.yaw) * w.z > 0.1) dir = Math.atan2(c.x, c.z); // foge da parede
      let turn = ((dir - c.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      c.yaw += clamp(turn, -2.6 * dt, 2.6 * dt) * Math.min(Math.abs(c.v) / 14, 1); c.v += clamp(want - c.v, -70 * dt, 42 * dt);
      c.x -= Math.sin(c.yaw) * c.v * dt; c.z -= Math.cos(c.yaw) * c.v * dt;
      const q = venue.wall(c.x, c.z); if (q.d < 7) { c.x += q.x * (7 - q.d); c.z += q.z * (7 - q.d); }
      c.y = venue.height(c.x, c.z); c.n.lerp(venue.normal(c.x, c.z), Math.min(dt * 12, 1)).normalize();
      if (c.type === 'dourado' && c.age > 18) { for (let k = 0; k < 8; k++) puff(V(c.x, c.y + 3, c.z), V(rand(-12, 12), rand(4, 14), rand(-12, 12)), 5, 0.7, '#ffe98a'); discard(c); cars.splice(i, 1); continue; }

      // Encostou?
      if (d > 22 || me.locked) continue;
      const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw); let hit = false, above = false;
      for (let k = 0; k < 4; k++) {
        const h = L[k], p = V(h.x, h.y - b.lengths[k], h.z).applyQuaternion(b.q).add(b.p), rx = p.x - c.x, rz = p.z - c.z, foot = p.y - P.R - c.y;
        if (Math.abs(rx * cs - rz * sn) < 4.7 && Math.abs(rx * sn + rz * cs) < 9.4 && foot < 4.6) { hit = true; above ||= foot > 1; }
      }
      if (!hit) continue;
      if (fast < 9 && b.v.y > -9 && c.type !== 'valentao') { const e = P.boxes(P.flat(b, P.BOX), shape(c)); if (e) { c.x += e.x * e.depth; c.z += e.z * e.depth; const k = b.v.x * e.x + b.v.z * e.z; if (k > 0) { b.v.x -= e.x * k * 0.25; b.v.z -= e.z * k * 0.25; } } continue; } // devagar, só empurra
      if (c.type === 'valentao' && !above && fast < 26 && c.state !== 'dizzy') {
        const nx = dx / d, nz = dz / d; b.v.x += nx * 30; b.v.z += nz * 30; b.v.y += 9; b.w.y += rand(-1.5, 1.5); c.state = 'dizzy'; c.t = 1.9; c.v = -30;
        shake = 1; burst(900, 0.35, 0.9); say('trick', 'Levou uma!', 1); for (let k = 0; k < 8; k++) puff(V(c.x + dx * 0.4, c.y + 3, c.z + dz * 0.4), V(rand(-18, 18), rand(6, 18), rand(-18, 18)), 3, 0.5, '#fff1d0'); continue;
      }
      if (c.type === 'valentao' && c.state === 'dizzy' && c.t > 1.5) continue;
      discard(c); cars.splice(i, 1); explode(V(c.x, c.y, c.z), c.color, c.type === 'dourado' ? 1.5 : 1);
      b.v.y += b.grounded ? 11 : 6; shake = Math.max(shake, 1.1); fuel = Math.min(fuel + 25, 100); blaze = Math.max(blaze, 0.8);
      burst(1400, 0.75, 1.4); burst(240, 0.9, 1.3); tone(90, 0.4, 0, 'square');
      if (crush) {
        run.score += info.points; run.chain = run.chainFor > 0 ? run.chain + 1 : 1; run.chainFor = 1.6;
        say('trick', `${LABEL[c.type]} +${info.points}${run.chain > 1 ? `  ${run.chain} seguidos` : ''}`, 1.2); if (c.type === 'dourado') [784, 988, 1319].forEach((f, k) => tone(f, 0.3, k * 0.08));
      } else { save.coins += info.points; store(); }
    }
    separate(dt);
    if (run) run.chainFor -= dt;
  }
  const carUp = V(), carF = V(), carR = V();
  function drawCars(now) {
    for (const c of cars) {
      carUp.copy(c.n); carF.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)); carR.crossVectors(carUp, carF).normalize(); carF.crossVectors(carR, carUp);
      const shiver = c.state === 'stop' ? (c.type === 'medroso' ? 0.12 : 0.04) : 0.03;
      c.g.position.set(c.x + (calm ? 0 : Math.sin(now * 0.06 + c.aim * 50) * shiver), c.y + Math.abs(Math.sin(now * 0.012 + c.aim * 9)) * Math.min(Math.abs(c.v) / 60, 0.5), c.z);
      c.g.quaternion.setFromRotationMatrix(tmpM.makeBasis(carR, carUp, carF)); if (c.state === 'dizzy') c.g.rotateZ(Math.sin(now * 0.02) * 0.1);
      const s = Math.min(c.age * 3, 1); c.g.scale.setScalar(s);
    }
  }

  // ---------------------------------------------------------------- placas soltas, marcas e contato
  function buildProps() {
    props.splice(0).forEach(o => scene.remove(o.g));
    for (const p of venue.props) { const g = new THREE.Mesh(propGeo[p.kind] ||= Models.prop(p.kind), paint), y = venue.height(p.x, p.z); g.castShadow = g.receiveShadow = true; g.position.set(p.x, y, p.z); g.rotation.y = p.yaw; scene.add(g); props.push({ ...p, y, g, v: V(), spin: V(), gone: 0 }); }
  }
  function propsStep(dt, all) {
    for (const o of props) {
      if (o.gone > 0) {
        if ((o.gone -= dt) <= 0) { if (all.some(t => Math.hypot(t.b.p.x - o.x, t.b.p.z - o.z) < 22)) { o.gone = 1; continue; } o.g.position.set(o.x, o.y, o.z); o.g.rotation.set(0, o.yaw, 0); o.v.set(0, 0, 0); continue; }
        if (o.kind === 'wreck') continue;
        o.v.y -= 80 * dt; o.g.position.addScaledVector(o.v, dt); const p = o.g.position, h = venue.height(p.x, p.z) + 0.6, w = venue.wall(p.x, p.z), l = o.spin.length();
        if (p.y < h) { p.y = h; o.v.y = Math.abs(o.v.y) * 0.35; o.v.x *= 0.75; o.v.z *= 0.75; o.spin.multiplyScalar(0.7); }
        if (w.d < 1.5) { p.x += w.x * (1.5 - w.d); p.z += w.z * (1.5 - w.d); const d = o.v.x * w.x + o.v.z * w.z; if (d < 0) { o.v.x -= 1.5 * d * w.x; o.v.z -= 1.5 * d * w.z; } }
        if (l > 0.2) o.g.quaternion.premultiply(tmpQ.setFromAxisAngle(tmpS.copy(o.spin).divideScalar(l), l * dt)); continue;
      }
      for (const t of all) {
        const b = t.b; if (Math.abs(b.p.x - o.x) > 13 || Math.abs(b.p.z - o.z) > 13 || b.p.y - 5 > o.y + 9 || !P.circle(P.flat(b, P.BOX), o.x, o.z, o.kind === 'wreck' ? 4 : 0.8)) continue;
        if (o.kind === 'wreck') { if (b.v.length() < 6) continue; o.gone = 14; o.g.position.y = -40; o.v.set(0, 0, 0); explode(V(o.x, o.y, o.z), '#b5735a'); b.v.y += 8; if (t === me) { shake = Math.max(shake, 1); burst(1400, 0.75, 1.3); fuel = Math.min(fuel + 25, 100); } break; }
        o.gone = 7; o.v.set(b.v.x * 1.1 + rand(-8, 8), rand(22, 36), b.v.z * 1.1 + rand(-8, 8)); o.spin.set(rand(-7, 7), rand(-4, 4), rand(-7, 7)); b.v.multiplyScalar(0.96);
        if (t === me) { shake = Math.max(shake, 0.4); burst(1800, 0.18, 0.7); } break;
      }
    }
  }
  // Pneu no barro: carimba o caminho de cada roda e respinga nas poças
  function print(key, x, z, on, half) {
    const m = marks.get(key); if (!on) { marks.delete(key); return; } if (!m) { marks.set(key, { x, z, d: 0 }); return; }
    const l = Math.hypot(x - m.x, z - m.z); if (l < 0.9) return; Fx.tracks.stamp(m.x, m.z, x, z, half, m.d); m.x = x; m.z = z; m.d = (m.d + l) % 1000;
  }
  function trails(all) {
    for (const t of all) { t.key ??= Math.random(); const b = t.b, ok = up(b) > 0.4; P.HUBS.forEach((h, i) => { const p = tmpS.set(h.x, h.y - b.lengths[i] - P.R, h.z).applyQuaternion(b.q).add(b.p), on = ok && b.grounded && b.lengths[i] < P.TRAVEL - 0.05; print(t.key * 8 + i, p.x, p.z, on, 2);
      if (on && Math.abs(b.speed) > 12 && venue.wet(p.x, p.z) > 0.1 && Math.random() < 0.55) { const w = p.clone(); for (let k = 0; k < 2; k++) puff(w, V(rand(-13, 13) + b.v.x * 0.25, rand(12, 26), rand(-13, 13) + b.v.z * 0.25), rand(1.2, 2.8), 0.7, k ? '#e9d6c4' : '#8d6a58', 60); if (t === me && Math.random() < 0.12) burst(2600, 0.22, 0.35); } }); }
    for (const c of cars) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); for (const x of [-2.9, 2.9]) print(c.aim * 1e4 + x, c.x + k * x + s * 4.2, c.z - s * x + k * 4.2, true, 0.9); }
  }
  function contact(all) {
    const list = all.map(t => { const f = P.flat(t.b, P.BOX), h = t.b.p.y - 5.6 - venue.height(t.b.p.x, t.b.p.z); return { x: f.x, z: f.z, fx: f.fx, fz: f.fz, w: 4.6, l: 6.6, k: 0.62 * clamp(1 - h / 9, 0, 1) }; });
    for (const c of [...cars].sort((a, b) => (a.x - camera.position.x) ** 2 + (a.z - camera.position.z) ** 2 - (b.x - camera.position.x) ** 2 - (b.z - camera.position.z) ** 2)) list.push({ x: c.x, z: c.z, fx: -Math.sin(c.yaw), fz: -Math.cos(c.yaw), w: 2.2, l: 5.6, k: 0.68 });
    Fx.contact(list.filter(o => o.k > 0.02));
  }

  // ---------------------------------------------------------------- passo fixo de 1/60 s
  const DT = 1 / 60, gravity = () => cfg.gravity * tune.gravity;
  const myStats = () => { const s = cfg.trucks[me.id]; return { speed: s.speed * tune.speed, accel: s.accel * tune.accel, grip: s.grip * tune.grip, turn: tune.turn }; };
  function step() {
    time += DT;
    if (run) {
      if (run.wait > 0) {
        run.wait -= DT; const n = Math.ceil(run.wait);
        if (n < run.said && n <= 3) { run.said = n; if (n > 0) { say('count', n, 0.8); tone(440, 0.2); } else { say('count', 'Vai!', 0.9); tone(880, 0.5); blaze = 1.5; me.locked = false; others.forEach(o => { o.locked = false; }); } }
      } else run.clock += DT;
    }
    const raw = open() ? { throttle: 0, steer: 0, turbo: false } : readInput();
    if (!raw.turbo) spent = false;
    turboOn = raw.turbo && !spent && fuel > 0 && !me.locked && raw.throttle > 0.05;
    fuel = clamp(fuel + (turboOn ? -38 : 14) * DT, 0, 100); if (fuel <= 0) spent = true;
    me.steer += (raw.steer - me.steer) * Math.min(DT * 9, 1);
    for (const t of [me, ...others]) { t.p0.copy(t.b.p); t.q0.copy(t.b.q); }
    P.step(me.b, { throttle: raw.throttle, steer: me.steer, turbo: turboOn, locked: me.locked }, myStats(), gravity(), DT, venue);
    for (const t of others) {
      const i = t.locked ? { throttle: 0, steer: 0, locked: true } : P.bot(t.b, venue.track, t.skill, t.side); t.steer = i.steer;
      P.step(t.b, i, cfg.trucks[t.id], gravity(), DT, venue);
      if (up(t.b) < 0.2 && t.b.v.length() < 25) { t.over = (t.over || 0) + DT; if (t.over > 1.5) { t.over = 0; warp(t, onTrack(venue.track.project(t.b.p.x, t.b.p.z).t, t.side)); } } else t.over = 0;
    }
    const all = [me, ...others];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const hard = P.bump(all[i].b, all[j].b); if (i === 0 && hard > 12) { shake = Math.max(shake, 0.4); burst(700, 0.25, 0.6); } }
    carsStep(DT); propsStep(DT, all); trails(all); trickStep(DT);

    const b = me.b;
    if (b.hit > 16) { shake = Math.max(shake, clamp(b.hit / 70, 0, 1)); burst(600, 0.3, clamp(b.hit / 60, 0.2, 0.9)); }
    if (b.impact > 14) {
      shake = Math.max(shake, clamp(b.impact / 60, 0, 1.3)); burst(320, 0.35, clamp(b.impact / 50, 0.2, 1));
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; puff(V(b.p.x + Math.cos(a) * 6, b.p.y - 5, b.p.z + Math.sin(a) * 6), V(Math.cos(a) * 18, 4, Math.sin(a) * 18), 5.5, 0.8, place.mood.dirt[1]); }
    }
    upside = up(b) < 0.3 && b.v.length() < 25 ? upside + DT : 0;
    if (upside > 1.3 || venue.wall(b.p.x, b.p.z).d < -4) rescue();

    if (!run || run.wait > 0) return;
    if (run.key === 'race') return raceStep(DT);
    if (run.key === 'stunt') return;
    if (run.key === 'jump') {
      const p = b.p, was = me.p0.x, lip = venue.lip;
      if (!run.fly && was <= lip && p.x > lip) { if (p.y > 34) { run.fly = true; blaze = 3; } else say('toast', 'Suba pela rampa! R volta ao começo.', 3); }
      if (run.fly) { run.score = clamp(Math.floor((p.x - lip) / 3 * 10) / 10, 0, 200); if (p.x > lip + 14 && (b.grounded || b.scrape) && !run.done) run.done = 1.4; }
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
    // Subir é na hora, para a roda nunca aparecer dentro da terra; descer é macio
    t.wheels.forEach((w, i) => { const h = P.HUBS[i], y = h.y - b.lengths[i]; w.position.y = y > w.position.y ? y : lerp(w.position.y, y, Math.min(dt * 25, 1)); w.rotation.set(t.roll, i < 2 ? -a : a * 0.6, 0); });
    t.axles.forEach((x, i) => { const l = t.wheels[i * 2].position.y, r = t.wheels[i * 2 + 1].position.y; x.position.y = (l + r) / 2; x.rotation.z = Math.atan2(r - l, 10); });
    const jolt = b.v.clone().sub(t.oldV).applyQuaternion(b.q.clone().conjugate()); t.oldV.copy(b.v);
    t.wobble.x -= jolt.x * 0.03; t.wobble.y -= jolt.y * 0.03; t.wobble.z = 0; t.wobble.multiplyScalar(Math.max(1 - dt * 7, 0)).clampLength(0, 0.45);
    t.pupils.position.copy(t.wobble);
    if (b.grounded && Math.abs(speed) > 14 && Math.random() < dt * Math.abs(speed) * 0.3) {
      const p = V(Math.random() < 0.5 ? -5 : 5, -4.6, 7).applyQuaternion(b.q).add(b.p);
      puff(p, V(rand(-4, 4), rand(4, 9), rand(-4, 4)), rand(3, 6), 0.8, place.mood.dirt[Math.random() < 0.5 ? 0 : 1]);
    }
  }
  const camLook = V(0, 0, -1), camPos = V(), focus = V();
  function follow(dt) {
    const v = me.b.v, speed = v.length(), dir = !me.b.grounded && speed > 15 ? v.clone() : V(0, 0, -1).applyQuaternion(me.b.q);
    dir.y = 0; if (dir.lengthSq() < 0.05) dir.copy(camLook); dir.normalize();
    if (!camReady) { camLook.copy(dir); Fx.cut = true; } else camLook.lerp(dir, 1 - Math.exp(-5 * dt)).normalize();
    focus.copy(me.g.position); focus.y += 5;
    const far = (28 + speed * 0.05) * tune.camera, y = focus.y + 9.5 * tune.camera;
    camPos.set(focus.x - camLook.x * far, camReady ? camPos.y + (y - camPos.y) * (1 - Math.exp(-9 * dt)) : y, focus.z - camLook.z * far); camReady = true;
    // Não entra no muro, na árvore nem na terra
    for (const o of venue.solids) if (o.kind === 'tree') { const dx = camPos.x - o.x, dz = camPos.z - o.z, d = Math.hypot(dx, dz); if (d < 8 && d > 0.01) { camPos.x += dx / d * (8 - d); camPos.z += dz / d * (8 - d); } }
    const w = venue.wall(camPos.x, camPos.z); if (w.d < 3) { camPos.x += w.x * (3 - w.d); camPos.z += w.z * (3 - w.d); }
    camPos.y = Math.max(camPos.y, venue.height(camPos.x, camPos.z) + 5, venue.height((camPos.x + focus.x) / 2, (camPos.z + focus.z) / 2) + 4);
    camera.position.copy(camPos);
    shake = Math.max(shake - dt * 3.5, 0);
    camera.lookAt(focus.clone().addScaledVector(camLook, 10));
    if (!calm) { const t = performance.now() * 0.038; camera.translateX(Math.sin(t) * shake * 0.7); camera.translateY(Math.cos(t * 1.3) * shake * 0.7); }
    const narrow = camera.aspect < 1 ? 12 : 0, fov = 66 + narrow + (calm ? 0 : clamp(speed / 150, 0, 1) * 13 + (turboOn ? 6 : 0));
    camera.fov += (fov - camera.fov) * Math.min(dt * 6, 1); camera.updateProjectionMatrix();
  }

  const mapCtx = $('map').getContext('2d'), mx = x => 120 + x * 0.32, mz = z => 104 + z * 0.42;
  function hud() {
    $('menu').hidden = !!run || open();
    $('speed').textContent = Math.round(me.b.v.length() * 1.1) + ' km/h'; $('fuel').firstChild.style.transform = `scaleX(${fuel / 100})`;
    if (!run) return;
    const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    if (run.key === 'race') {
      $('score').textContent = `${run.place || 4}º de ${cfg.race.grid}, volta ${Math.min(run.me.lap, cfg.race.laps)}/${cfg.race.laps}`; $('clock').textContent = mmss(run.clock);
      const c = mapCtx; c.clearRect(0, 0, 240, 208); c.beginPath(); venue.track.points.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](mx(x), mz(z))); c.closePath(); c.lineWidth = 13; c.strokeStyle = '#e08c4e'; c.stroke();
      c.beginPath(); c.moveTo(mx(0), mz(50)); c.lineTo(mx(0), mz(-50)); c.lineWidth = 6; c.strokeStyle = '#c9a06a'; c.stroke();
      for (const r of run.all) { c.beginPath(); c.arc(mx(r.t.b.p.x), mz(r.t.b.p.z), r === run.me ? 10 : 7, 0, 7); c.fillStyle = r === run.me ? '#ffc83d' : cfg.trucks[r.t.id].color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#f3ead6'; c.stroke(); }
      const g = venue.track.pose(venue.gates[run.me.gate], 0, 0).p, s = V(g.x, 20, g.z).project(camera), behind = s.z > 1;
      const x = clamp((behind ? -s.x : s.x) * 0.5 + 0.5, 0.08, 0.92) * innerWidth, y = behind ? innerHeight * 0.6 : clamp(-s.y * 0.5 + 0.5, 0.24, 0.7) * innerHeight;
      $('arrow').style.transform = `translate(${x}px,${y}px)`; $('arrow').textContent = `${Math.round(Math.hypot(g.x - me.b.p.x, g.z - me.b.p.z) / 3)} m ${behind ? '↓' : '▼'}`;
    } else if (run.key === 'stunt') { $('score').textContent = `${run.last || 0} pontos`; $('clock').textContent = `Recorde ${save.best.stunt || 0}`; }
    else { const c = cfg.challenges[run.key]; $('score').textContent = `${num(run.score)} ${run.score === 1 && c.unit === 'pontos' ? 'ponto' : c.unit}`; $('clock').textContent = mmss(Math.max(Math.ceil(c.seconds - run.clock), 0)); }
  }

  function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); Fx.size(w * ratio, h * ratio); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', size); size();
  let last = performance.now(), bank = 0, frame = 0, slow = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const real = (now - last) / 1000, dt = clamp(real, 0, 0.1); last = now; frame++;
    // Aparelho lento: baixa o nível, depois a resolução, depois as sombras.
    if (real < 0.5 && document.hasFocus()) { slow = lerp(slow, real, 0.03); if (frame > 120 && slow > 0.027) { slow = 0.016; frame = 0; if (save.quality === 'auto' && level > 0) setLevel(level - 1); else if (ratio > 1) { ratio = Math.max(ratio * 0.75, 1); renderer.setPixelRatio(ratio); size(); } else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; sun.castShadow = false; } } }
    Scenery.clock.value = calm ? 0 : now / 1000; Scenery.party.value = calm ? 0 : lerp(Scenery.party.value, blaze ? 2 : 0.7, dt * 4);
    if (mode === 'title') {
      const a = calm ? 0 : Math.sin(now * 0.0003) * 0.5, wide = clamp(1.5 / camera.aspect, 1, 2.6);
      camera.fov = 52; camera.updateProjectionMatrix(); camera.position.set(Math.sin(a) * 58 * wide, 13 + wide * 3, 108 - Math.cos(a) * 58 * wide); camera.lookAt(0, 9, 108); focus.set(0, 5, 108);
      show.forEach((t, i) => { t.b.lengths = t.b.lengths.map(() => 1.4 + Math.sin(now * 0.02 + i) * 0.02); draw(t, 1, dt); t.pupils.position.set(Math.sin(now * 0.002 + i) * 0.3, Math.cos(now * 0.003 + i) * 0.2, 0); });
    } else {
      bank += dt; let n = 0;
      while (bank >= DT && n++ < 6) { step(); bank -= DT; } if (n >= 6) bank = 0;
      for (const t of [me, ...others]) draw(t, bank / DT, dt);
      if (turboOn) for (const s of [-3, 3]) fire.add(V(s, 6.8, 4).applyQuaternion(me.b.q).add(me.g.position), V(0, 9, 13).applyQuaternion(me.b.q).add(me.b.v.clone().multiplyScalar(0.8)), 2.6, 0.28, HOT[Math.floor(rand(1, 5))]);
      follow(dt); hud(); drawCars(now);
      if (audio) {
        const t = audio.ctx.currentTime, v = Math.abs(me.b.speed || 0), gear = v % 38 / 38, f = 38 + v * 0.25 + gear * 34 + (me.b.grounded ? 0 : 26) + (turboOn ? 18 : 0);
        audio.osc[0].frequency.setTargetAtTime(f, t, 0.05); audio.osc[1].frequency.setTargetAtTime(f / 2, t, 0.05); audio.filter.frequency.setTargetAtTime(220 + v * 5, t, 0.08);
        audio.engine.gain.setTargetAtTime(0.16 + v / 1100, t, 0.1); audio.wind.gain.setTargetAtTime(turboOn ? 0.22 : v > 80 ? 0.04 : 0, t, 0.08);
      }
    }
    jets(dt, now); dust.move(dt); fire.move(dt); scrap.move(dt, true); tires.move(dt, true);
    place.sky.position.set(camera.position.x, 0, camera.position.z);
    sun.target.position.copy(focus); sun.position.copy(focus).add(sunFrom);
    contact(me ? [me, ...others] : show); Scenery.glow.color.setScalar(level ? 3 : 1); fireMat.color.setScalar(level ? 1.9 : 1);
    renderer.info.reset(); Fx.render(scene, camera, place, dt, now, calm);
  }
  function setLevel(l) { level = l; Fx.setLevel(l, place); scene.traverse(o => { if (o.userData.beam) o.visible = l > 0; }); }
  // Montar um lugar novo leva um instante: avisa antes.
  function load(then) { if (load.busy) return; load.busy = true; hush(); $('result').hidden = true; say('count', 'Carregando', 5); requestAnimationFrame(() => setTimeout(() => { load.busy = false; say('count', '', 0); then(); last = performance.now(); }, 30)); }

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
    $('quality').value = save.quality;
    $('sliders').innerHTML = KNOBS.map(([k, n, lo, hi]) => `<label for="k-${k}">${n}<output id="o-${k}">${Math.round(tune[k] * 100)}%</output><input id="k-${k}" type="range" min="${lo}" max="${hi}" step="0.05" value="${tune[k]}"></label>`).join('');
  }
  $('sliders').addEventListener('input', e => { const k = e.target.id.slice(2); tune[k] = +e.target.value; $('o-' + k).textContent = Math.round(tune[k] * 100) + '%'; save.tune = { ...tune }; store(); });
  $('quality').onchange = e => { const v = e.target.value; save.quality = v === 'auto' ? v : +v; store(); frame = 0; setLevel(v === 'auto' ? autoLevel : +v); };
  $('reset').onclick = () => { for (const [k, , , , d] of KNOBS) tune[k] = d; save.tune = {}; store(); sliders(); };
  $('copy').onclick = async () => {
    const text = `Ajustes (${cfg.trucks[me.id].label}): ` + KNOBS.map(([k, n]) => `${n} ${Math.round(tune[k] * 100)}%`).join(', ');
    try { await navigator.clipboard.writeText(text); say('toast', 'Copiado! Cole no chat.', 2.5); } catch (e) { say('toast', text, 12); }
  };
  document.querySelectorAll('[data-play]').forEach(b => { b.onclick = () => load(() => play(b.dataset.play)); });
  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { b.closest('.modal').hidden = true; }; });
  $('openGarage').onclick = () => { release(); $('tune').hidden = true; garage(); hush(); $('garage').hidden = false; };
  $('openTune').onclick = () => { release(); $('garage').hidden = true; sliders(); hush(); $('tune').hidden = false; };
  $('close').onclick = () => { $('result').hidden = true; load(lobby); };
  $('quit').onclick = () => { store(); load(lobby); };
  $('flip').onclick = rescue;
  const muteLook = () => { $('mute').textContent = save.mute ? 'Mudo' : 'Som'; $('mute').setAttribute('aria-pressed', save.mute); };
  $('mute').onclick = () => { save.mute = !save.mute; if (audio) audio.out.gain.value = save.mute ? 0 : 0.5; store(); muteLook(); };
  document.addEventListener('visibilitychange', () => { release(); store(); if (audio) document.hidden ? audio.ctx.suspend() : audio.ctx.resume(); });
  $('start').onclick = () => {
    wake(); show.forEach(discard); $('title').hidden = true; $('hud').hidden = false; me = makeTruck(save.truck, venue.home); setMode('free'); $('start').blur();
    say('toast', 'Passeie à vontade ou escolha um desafio.', 4);
  };
  store(); muteLook(); $('start').textContent = 'Jogar'; $('start').disabled = false;
  requestAnimationFrame(loop);
  if (location.hash === '#teste') window.jogo = { get me() { return me; }, get run() { return run; }, get venue() { return venue; }, others, cars, play, step, save, warp, explode, go, lobby, camera, renderer, props, setLevel, get level() { return level; } };
})().catch(e => { console.error(e); const s = document.getElementById('start'); s.textContent = 'Algo quebrou. Recarregue'; });
