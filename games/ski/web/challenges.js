// Desafios: slalom, argolas, salto longo e manobras. Aqui ficam as regras (sem desenho) e, embaixo, o que aparece na neve.
// Os traçados e os alvos de bronze, prata e ouro vêm de maps/alva-challenges.js, disputados por um piloto automático.
const KINDS = { descida: ['Descida', 'Chegue à base'], slalom: ['Slalom', 'Passe entre as bandeiras'], argolas: ['Argolas', 'Passe por dentro das argolas'], salto: ['Salto longo', 'Voe o mais longe que puder'], manobras: ['Manobras', 'Some pontos até a chegada'] };

// pontos de uma manobra, iguais no jogo livre e nos desafios
const scoreTrick = e => {
  const flips = Math.floor((Math.abs(e.flip) + 0.95) / 6.2832), half = Math.floor((Math.abs(e.spin) + 0.75) / Math.PI), names = [], far = Math.round(e.dist); let p = 0;
  if (flips) { names.push((['', 'Mortal', 'Duplo mortal', 'Triplo mortal', 'Quádruplo mortal'][flips] || `${flips} mortais`) + (e.flip > 0 ? ' para trás' : ' para a frente')); p += [0, 150, 420, 1000, 1800][flips] || 500 * flips; }
  if (half) { names.push(String(half * 180)); p += half * 60 + (half > 2 ? (half - 2) * 40 : 0); } if (e.grab > 0.25) { names.push('Esqui na mão'); p += Math.round(60 + e.grab * 90); }
  if (e.air > 1.1) { p += Math.round(e.dist * 1.5); if (far >= 18) names.push(`${far} m`); } if (flips && half) p *= 1.3; if (e.clean) p *= 1.2; return { p: Math.round(p), names, flips, half };
};
const scoreGrind = e => e.len > 4 ? Math.round(40 + e.len * 8) : 0;

const Trial = (() => {
  const LATE = 3, side = (g, b) => (b.p.x - g.x) * Math.sin(g.yaw) + (b.p.z - g.z) * Math.cos(g.yaw), timed = c => c.type === 'slalom' || c.type === 'argolas' || c.type === 'descida';
  const begin = (c, b) => ({ c, t: 0, next: 0, miss: 0, pts: 0, side: side(c.gates[0], b), over: false });
  // devolve o que aconteceu neste passo: { gate, ok, delta } | { done, value } | { fail }
  function step(o, b, dt, events) {
    const c = o.c, out = []; if (o.over) return out; o.t += dt; const end = m => { o.over = true; out.push(m); };
    for (const e of events) {
      if (c.type === 'salto' && (e.type === 'land' && e.air > 0.5 || e.type === 'crash')) { const d = Math.hypot(b.from.x - c.lip.x, b.from.z - c.lip.z); if (d < 14) return e.type === 'crash' ? end({ fail: 'Caiu no pouso' }) || out : end({ done: true, value: Math.round(Math.hypot(b.p.x - b.from.x, b.p.z - b.from.z) * 10) / 10 }) || out; }
      if (c.type === 'manobras') { const p = e.type === 'land' && e.air > 0.45 ? scoreTrick(e).p : e.type === 'grind' ? scoreGrind(e) : 0; if (p) o.pts += p; }
    }
    const g = c.gates[o.next], t = side(g, b), u = (b.p.x - g.x) * Math.cos(g.yaw) - (b.p.z - g.z) * Math.sin(g.yaw), was = o.side; o.side = t; if (!(was < 0 && t >= 0 && Math.abs(u) < 60)) return out;
    if (c.type === 'salto') return end({ fail: 'Passou do salto' }) || out; if (c.type === 'manobras') return end({ done: true, value: o.pts }) || out;
    const ok = c.type === 'argolas' ? Math.hypot(u, b.p.y + 0.9 - g.y) < 2.9 : Math.abs(u) < g.w / 2 + 0.4; if (!ok) { o.miss++; o.t += LATE; } const i = o.next++;
    if (o.next >= c.gates.length) return end({ done: true, value: o.t }) || out; o.side = side(c.gates[o.next], b); out.push({ gate: i, ok, delta: c.splits ? o.t - c.splits[i] : 0 }); return out;
  }
  // 0 nada, 1 bronze, 2 prata, 3 ouro. Nos de tempo, menos é melhor; nos outros, mais.
  const medal = (c, v) => v == null ? 0 : c.target.reduce((n, k) => n + ((timed(c) ? v <= k : v >= k) ? 1 : 0), 0), better = (c, a, b) => b == null || (timed(c) ? a < b : a > b);
  return { begin, step, medal, better, timed, LATE };
})();

// O que aparece na neve: um farol de luz em cada largada, as bandeiras e argolas do desafio em curso e os passes escondidos.
const makeMarks = (world, L, scene, data) => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = V(0, 1, 0), c3 = new THREE.Color(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const HUE = { slalom: '#e4572e', argolas: '#e8a91c', salto: '#2f7fe0', manobras: '#9a4fd0' };
  const beam = () => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color() }, a: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 c; uniform float a; varying vec2 u; void main(){ gl_FragColor = vec4(c, a * pow(1.0 - u.y, 1.6) * 0.85); }' }), tubeG = new THREE.CylinderGeometry(0.45, 0.45, 26, 14, 1, true).translate(0, 13, 0);
  const sign = type => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = HUE[type]; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.lineWidth = 7; x.strokeStyle = '#fff'; x.stroke(); x.lineWidth = 9; x.lineCap = x.lineJoin = 'round'; x.beginPath(); if (type === 'slalom') { x.moveTo(42, 92); x.lineTo(42, 36); x.lineTo(62, 46); x.lineTo(42, 56); x.moveTo(78, 92); x.lineTo(78, 36); x.lineTo(98, 46); x.lineTo(78, 56); } else if (type === 'argolas') x.ellipse(64, 64, 20, 29, 0, 0, 7); else if (type === 'salto') { x.moveTo(30, 84); x.quadraticCurveTo(50, 84, 58, 66); x.moveTo(66, 52); x.quadraticCurveTo(84, 36, 98, 60); x.moveTo(98, 42); x.lineTo(98, 60); x.lineTo(82, 58); } else { x.arc(64, 64, 25, -0.4, 4.4); x.moveTo(40, 30); x.lineTo(56, 40); x.lineTo(44, 54); } x.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t; };
  const maps = Object.fromEntries(Object.keys(HUE).map(k => [k, sign(k)])), starts = data.trials.map(c => { const g = new THREE.Group(), b = new THREE.Mesh(tubeG, beam()), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: maps[c.type], depthWrite: false, toneMapped: false })); b.material.uniforms.c.value.set(HUE[c.type]).convertLinearToSRGB(); s.position.y = 4.2; s.scale.setScalar(2.3); s.renderOrder = 1; g.add(b, s); g.renderOrder = 4; scene.add(g); return { c, g, b, s }; });

  const std = o => L.lit(new THREE.MeshLambertMaterial(o)), N = 40, flagG = L.merge([[L.rod(0.045, 2.2, 6), '#ffffff', L.M(0, 0.9, 0)], [L.box(0.03, 0.62, 0.95), '#ffffff', L.M(0, 1.55, 0.5)]]), flags = new THREE.InstancedMesh(flagG, std({ vertexColors: true }), N * 2), ringG = new THREE.TorusGeometry(2.6, 0.13, 8, 36), rings = new THREE.InstancedMesh(ringG, std({ color: '#ffffff', emissive: '#553300', emissiveIntensity: 0.5 }), N);
  for (const m of [flags, rings]) { m.frustumCulled = false; m.castShadow = true; for (let i = 0; i < m.count; i++) { m.setMatrixAt(i, zero); m.setColorAt(i, c3.set('#ffffff')); } scene.add(m); }
  const guide = new THREE.Mesh(tubeG, beam()); guide.material.uniforms.c.value.set('#ffd257').convertLinearToSRGB(); guide.visible = false; guide.renderOrder = 4; scene.add(guide); let shown = null, lit = -1;
  function course(c) { shown = c; lit = -1; for (let i = 0; i < N; i++) { flags.setMatrixAt(i * 2, zero); flags.setMatrixAt(i * 2 + 1, zero); rings.setMatrixAt(i, zero); } if (c) c.gates.forEach((g, i) => { q.setFromAxisAngle(UP, g.yaw); const last = i === c.gates.length - 1; if (c.type === 'argolas') { rings.setMatrixAt(i, m4.compose(V(g.x, g.y, g.z), q, V(1, 1, 1))); return; } for (const s of [-1, 1]) { const x = g.x + Math.cos(g.yaw) * s * g.w / 2, z = g.z - Math.sin(g.yaw) * s * g.w / 2, k = last ? 1.5 : 1; flags.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m4.compose(V(x, world.height(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, g.yaw + s * Math.PI / 2), V(k, k, k))); } }); flags.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true; if (!c) guide.visible = false; }
  function paint(next) { if (lit === next || !shown) return; lit = next; shown.gates.forEach((g, i) => { const last = i === shown.gates.length - 1, col = i < next ? '#8fa0b4' : shown.type === 'argolas' ? (i === next ? '#ffb000' : '#e4572e') : last ? '#f2b21d' : i % 2 ? '#2f62d8' : '#e4372e'; c3.set(col); rings.setColorAt(i, c3); flags.setColorAt(i * 2, c3); flags.setColorAt(i * 2 + 1, c3); }); flags.instanceColor.needsUpdate = rings.instanceColor.needsUpdate = true; const g = shown.gates[next]; if (g) { guide.visible = true; guide.position.set(g.x, world.height(g.x, g.z), g.z); } }

  // passes escondidos
  const card = L.merge([[L.box(0.62, 0.86, 0.06), '#e4572e', null], [L.box(0.44, 0.3, 0.075), '#fff3d6', L.M(0, 0.16, 0)], [L.box(0.44, 0.07, 0.075), '#fff3d6', L.M(0, -0.16, 0)]]), cm = std({ vertexColors: true, emissive: '#3a1405' }), passes = data.passes.map((p, i) => { const g = new THREE.Group(), m = new THREE.Mesh(card, cm), b = new THREE.Mesh(tubeG, beam()); m.castShadow = true; m.position.y = 1.3; b.scale.set(0.5, 0.3, 0.5); b.material.uniforms.c.value.set('#ffd9a0').convertLinearToSRGB(); g.add(m, b); g.position.set(p[0], world.height(p[0], p[1]), p[1]); scene.add(g); return { i, g, m, x: p[0], z: p[1] }; });

  // free: a montanha livre mostra as largadas; num desafio, só o traçado dele; no modo Zen, nada
  function update(time, eye, { free, active, found, medal }) {
    for (const s of starts) { const d = Math.hypot(s.g.position.x - eye.x, s.g.position.z - eye.z); s.g.visible = free && d < 650; if (!s.g.visible) continue; s.s.position.y = 4.2 + Math.sin(time * 1.6 + s.g.position.x) * 0.15; s.s.scale.setScalar(2.3 * Math.max(1, d / 75)); s.s.position.y += Math.max(0, d / 75 - 1) * 1.2; s.s.material.opacity = medal(s.c) === 3 ? 0.55 : 1; s.b.scale.x = s.b.scale.z = Math.max(1, d / 130); s.b.material.uniforms.a.value = medal(s.c) === 3 ? 0.35 : 1; }
    for (const p of passes) { p.g.visible = free && !found.includes(p.i) && Math.hypot(p.x - eye.x, p.z - eye.z) < 320; if (p.g.visible) { p.m.rotation.y = time * 1.7 + p.i; p.m.position.y = 1.3 + Math.sin(time * 2 + p.i) * 0.1; } }
    if (active) guide.material.uniforms.a.value = 0.75 + 0.25 * Math.sin(time * 5);
  }
  const place = () => starts.forEach(s => s.g.position.set(s.c.post.x, world.height(s.c.post.x, s.c.post.z), s.c.post.z));
  return { place, course, paint, update, starts, passes, HUE };
};
if (typeof module !== 'undefined') module.exports = { Trial, scoreTrick, scoreGrind, KINDS };
