// O esquiador: desliza, vira, freia, salta, gira e cai. Só contas; quem desenha é skier.js.
const Ski = (() => {
  const G = 9.8, V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), clamp = THREE.MathUtils.clamp;
  const n = V(), f = V(), s = V(), t = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const body = (x, y, z, yaw) => ({ p: new THREE.Vector3(x, y, z), v: V(), q: new THREE.Quaternion().setFromAxisAngle(UP, yaw), yaw, n: V().set(0, 1, 0), grounded: true, air: 0, lean: 0, crouch: 0, charge: 0, held: false, skid: 0, brake: 0, tuck: 0, spin: 0, flip: 0, sumSpin: 0, sumFlip: 0, from: V(), rail: null, grind: 0, pivot: 0, pivotWait: 0, down: 0, ball: 0, wrap: 0, Lf: 0, Ls: 0, power: 1, T: 0, stride: 0, push: 0, turn: 0, roll: 0, load: 0, hold: 0, wob: 0, grab: 0, free: 1, boost: 0, kicker: 0, wild: false, keep: 0, press: 0, tumble: V(), speed: 0, events: [], powder: 0, ramp: false });

  // frente do esqui no plano do chão
  const facing = (b, o) => { o.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)); return o.addScaledVector(b.n, -o.dot(b.n)).normalize(); };
  const stance = (b, o) => { facing(b, f); s.crossVectors(b.n, f); m4.makeBasis(s, b.n, f); return o.setFromRotationMatrix(m4); };

  function crash(b, why, hit = 1) {
    if (b.down) return; b.down = 0.001; b.rail = null; b.events.push({ type: 'crash', why, speed: b.v.length() });
    b.tumble.set((Math.random() - 0.3) * 9, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7).addScaledVector(s.set(b.v.z, 0, -b.v.x), 0.28); b.v.multiplyScalar(hit); b.v.y += Math.min(b.v.length() * 0.16, 3.2); b.grounded = false;
  }
  // quanto falta para tocar o chão
  function airtime(b, w) { let T = 0.06; while (T < 4.5 && b.p.y + b.v.y * T - G / 2 * T * T > w.height(b.p.x + b.v.x * T, b.p.z + b.v.z * T) - 0.03) T += T < 0.5 ? 0.05 : 0.1; return T; }
  // power: o impulso guardado no agachamento vira giro. free: num pulinho quase não se gira; numa rampa, à vontade
  function launch(b, w, power = 1) { b.grounded = false; b.float = 0; b.air = 0; b.spin = b.flip = b.Lf = b.Ls = 0; b.sumSpin = b.sumFlip = 0; b.ball = b.wrap = b.grab = 0; b.power = b.boost > 0 ? Math.max(power, b.power) : power; b.boost = power > 1 ? 0.3 : 0; b.from.copy(b.p); stance(b, b.q); b.T = airtime(b, w); b.wild = b.power === 1 && !(b.kicker > 0); b.free = b.wild ? clamp((b.T - 0.9) / 0.5, 0.08, 1) : clamp((b.T - 0.3) / 0.4, 0.1, 1); b.keep = b.wild ? b.press : 0; } // keep: quem só estava fazendo a curva quando o morro acabou não sai girando; é preciso soltar e apertar

  // Giro no ar. O impulso (L) quase não muda depois da decolagem: encolhido o corpo gira rápido, aberto gira devagar.
  // Ao soltar o comando, o esquiador abre ou fecha o corpo na medida para chegar ao chão de pé.
  const OPEN = 1, TIGHT = 0.40, mix = (a, k, r, dt) => a + (k - a) * Math.min(r * dt, 1);
  function rotate(b, L, sum, shape, drive, full, step, dt) { // full: impulso com o comando; step: a volta que termina de pé (2π no mortal, π no giro)
    if (drive) { L = mix(L, drive * full, 7.5, dt); shape = mix(shape, 1, 6, dt); return [L, shape, true]; }
    const s = Math.sign(L || sum), done = sum * s, T = Math.max(b.T - 0.1, 0.05), top = Math.abs(L) / TIGHT; let goal = Math.ceil((done - 0.5) / step) * step; if (goal > 0 && (goal - done) / T > top * 1.15 && done - (goal - step) < 1.5) goal -= step;
    const rem = goal - done; if (Math.abs(L) < 0.25 || rem < 0.45) return [mix(L, 0, 9, dt), mix(shape, 0, 6, dt), false];
    const need = rem / T, open = Math.abs(L) / OPEN; if (need < open) return [mix(L, s * need, 7, dt), mix(shape, 0, 7, dt), true]; return [L * (1 - 0.06 * dt), mix(shape, clamp((1 - Math.abs(L) / need) / (1 - TIGHT), 0, 1), 9, dt), true];
  }

  function land(b, w, hard) {
    const up = t.copy(UP).applyQuaternion(b.q).dot(b.n), flat = Math.hypot(b.v.x, b.v.z), nose = f.set(0, 0, 1).applyQuaternion(b.q); b.yaw = Math.atan2(nose.x, nose.z); if (up < 0) b.yaw += Math.PI;
    let off = flat > 5 ? Math.abs(Math.atan2(Math.sin(b.yaw - Math.atan2(b.v.x, b.v.z)), Math.cos(b.yaw - Math.atan2(b.v.x, b.v.z)))) : 0; const behind = off > Math.PI / 2; off = Math.min(off, Math.PI - off);
    const dist = Math.hypot(b.p.x - b.from.x, b.p.z - b.from.z), air = b.air; b.grounded = true; b.air = 0;
    if (air > 0.25 && up < 0.42) return crash(b, up < 0 ? 'cabeça' : 'torto', 0.72); if (hard > 17.5 + 4.5 * (1 - w.onRun(b.p.x, b.p.z).groom)) return crash(b, 'queda alta', 0.6); if (off > 1.12 && flat > 8) { if (air > 0.7) return crash(b, 'de lado', 0.7); b.yaw = Math.atan2(b.v.x, b.v.z); }
    if (air > 0.18) b.events.push({ type: 'land', hard, air, dist, spin: b.sumSpin, flip: b.sumFlip, clean: up > 0.86 && off < 0.5, behind, grab: b.held2 || 0 }); b.held2 = 0;
    if (behind) { b.yaw += Math.PI; b.pivot = Math.PI; b.pivotWait = 0.55; stance(b, b.q); } // pousou de costas: segue assim um instante e vira de frente
    b.crouch = Math.max(b.crouch, clamp(hard / 9, 0, 1)); if (air > 0.3) b.wob = clamp((1 - up) * 1.5 + off * 0.5 + Math.max(hard - 8, 0) * 0.07, 0, 1); b.ball = b.wrap = b.grab = 0; b.sumSpin = b.sumFlip = 0;
  }

  // in: steer -1..1 (direita positiva), pitch -1..1 (para trás positivo), tuck, brake 0..1, jump (segurando)
  function step(b, input, dt, w) {
    b.events.length = 0; w.normal(b.p.x, b.p.z, n);
    if (b.down) return fall(b, dt, w);
    b.boost -= dt; b.kicker = w.featsAt(b.p.x, b.p.z).some(f => Math.hypot(b.p.x - f.x, b.p.z - f.z) < (f.run || f.len) + 6) ? 0.5 : b.kicker - dt; // saiu de rampa ou corrimão agora há pouco
    b.wob = Math.max(b.wob - dt * 0.9, 0); const fast = clamp((b.speed - 8) / 3, 0, 1); // devagar, acelerar é patinar; rápido, é fechar o corpo contra o vento
    b.held = input.jump; if (b.held && (b.grounded || b.rail)) b.charge = Math.min(b.charge + dt * 1.9, 1);
    b.crouch += ((b.held ? 0.55 + 0.45 * b.charge : input.tuck * fast * 0.62) - b.crouch) * Math.min(dt * (b.held ? 11 : 6), 1); b.tuck += (input.tuck * fast - b.tuck) * Math.min(dt * 5, 1); b.brake += (input.brake - b.brake) * Math.min(dt * 10, 1);
    if (b.rail) return grind(b, input, dt, w);

    b.press = Math.abs(input.steer) > 0.3 ? Math.sign(input.steer) : 0; if (b.grounded && b.v.dot(n) > 0.9) { launch(b, w); b.p.y += 0.02; } // o chão sumiu na frente: ponta de rampa ou beira de penhasco
    if (b.grounded) {
      b.n.lerp(n, Math.min(dt * 26, 1)).normalize(); facing(b, f); s.crossVectors(b.n, f); // s aponta para a esquerda
      let vf = b.v.dot(f), vs = b.v.dot(s); const sp = Math.hypot(vf, vs); b.pivot = b.pivotWait > 0 ? (b.pivotWait -= dt, b.pivot) : b.pivot * (1 - Math.min(dt * 7, 1));
      const on = w.onRun(b.p.x, b.p.z); b.powder += (1 - on.groom - b.powder) * Math.min(dt * 5, 1);
      // vira
      // Vira inclinando. O esqui deitado na borda corta a neve sem derrapar, e o raio sai da força que a borda aguenta (v²/r = a):
      // devagar vira curto, rápido faz curva longa. Segurar fecha a curva aos poucos; frear junto solta a traseira e derrapa.
      const side = Math.abs(input.steer) > 0.3 ? Math.sign(input.steer) : 0; b.hold = side && side * b.turn <= 0.05 ? Math.min(b.hold + dt, 2) : 0; const bite = G * (1.62 - 0.34 * b.powder) * (1 + 0.16 * clamp((b.hold - 0.5) / 0.9, 0, 1));
      const want = -input.steer * Math.min(2.15, bite / Math.max(sp, 1)) * (1 + 0.6 * b.brake) * (1 - 0.3 * b.tuck), w0 = 13 - 3 * clamp(sp / 30, 0, 1); b.roll += ((want - b.turn) * w0 * w0 - 1.9 * w0 * b.roll) * dt; b.turn += b.roll * dt; b.yaw += b.turn * dt;
      const was = b.lean; b.lean += (clamp((b.turn + b.roll * 0.05) * sp * 0.058, -1, 1) - b.lean) * Math.min(dt * 16, 1); // o corpo cai para dentro um instante antes de o esqui virar
      if (was * b.lean < 0 && b.load > 0.7 && b.skid < 2.5 && !input.brake) { const k = Math.min(b.load, 1.7) * Math.max(1 - sp / 34, 0); b.v.addScaledVector(f, 0.75 * k); b.events.push({ type: 'snap', k: b.load }); b.load *= 0.4; } // trocou de borda limpo: o esqui dobrado devolve a força
      b.load += (Math.abs(b.turn) * sp / G - b.load) * Math.min(dt * 5, 1);
      facing(b, f); s.crossVectors(b.n, f); vf = b.v.dot(f); vs = b.v.dot(s);
      // a lateral do esqui agarra: parte da velocidade de lado vira velocidade para a frente, como numa curva de borda
      const grip = (19.5 - 4 * b.powder) * (1 - 0.4 * b.brake), cut = clamp(vs * Math.min(dt * (18 - 9 * b.brake - 6 * b.powder), 1), -grip * dt, grip * dt), left = vs - cut, keep = vf < 0 ? Math.min(vf + 7 * dt, 0) : Math.sqrt(Math.max(vf * vf + (vs * vs - left * left) * (0.9 - 0.5 * b.brake), 0)); b.skid = Math.abs(left);
      vf = keep; b.v.copy(f).multiplyScalar(vf).addScaledVector(s, left);
      // gravidade na encosta, atrito, ar e freio
      b.v.addScaledVector(t.set(0, -G, 0).addScaledVector(b.n, G * b.n.y), dt); const now = b.v.length(), drag = 0.0052 - 0.0021 * b.tuck + 0.0016 * b.powder; let slow = 0.3 + b.powder * (0.55 - 0.35 * clamp(now / 16, 0, 1)) + 0.16 * b.load + drag * now * now + b.brake * (7.5 + now * 0.16) + Math.min(b.skid, 8) * 0.26; if (now > 1e-4) b.v.multiplyScalar(Math.max(1 - slow * dt / now, 0));
      // patinada: um empurrão por perna; segurando acelerar ela vai mais longe e mais forte
      const top = input.tuck ? 11.5 : 8.5, kick = 0.55 + 0.9 * Math.abs(Math.sin(b.stride)); if (now < top && !input.brake && !b.held) { b.v.addScaledVector(f, (input.tuck ? 5.4 * (1 - now / 13) : 4.3 - now * 0.44) * (1 + Math.max(f.y, 0) * 7) * kick * dt); b.push = Math.min(b.push + dt * 3, 1); } else b.push = Math.max(b.push - dt * 3, 0);
      b.stride = b.push > 0 ? b.stride + dt * (3.6 + now * 0.16) : 0; if (input.tuck && now >= 9) b.v.addScaledVector(f, 1.5 * input.tuck * Math.max(1 - now / 36, 0) * (1 - Math.min(b.skid * 0.3, 1)) * dt);
      if (!b.held && b.charge > 0) { const pop = 2.3 + 2.5 * b.charge; b.v.addScaledVector(b.n, pop); const c = b.charge; b.charge = 0; b.events.push({ type: 'jump' }); launch(b, w, 1 + 0.38 * c); b.p.y += 0.05; }
      stance(b, q); b.q.slerp(q, Math.min(dt * 22, 1));
    } else {
      b.air += dt; b.charge = Math.max(b.charge - dt * 2, 0); b.v.y -= G * dt; b.v.multiplyScalar(1 - 0.0016 * b.v.length() * dt); b.lean *= 1 - Math.min(dt * 5, 1); b.skid = 0; b.push = 0; b.turn = b.roll = b.load = b.hold = 0;
      if (b.air > 0.55 && !b.wild) b.free = Math.min(b.free + dt * 3, 1); b.T -= dt; if ((b.beat = (b.beat || 0) + 1) % 5 === 0) b.T = airtime(b, w); let busyF, busyS; if (b.keep && b.press !== b.keep) b.keep = 0; const turn = Math.abs(input.steer) > 0.3 && !b.keep && !(b.wild && b.T < 0.35) ? -input.steer : 0; // num morrinho, perto do chão ele para de girar e acerta os esquis
      const pitch = b.wild && Math.abs(b.Lf) < 0.2 && Math.abs(b.sumFlip) < 0.3 && b.T < 1 ? 0 : input.pitch; // no relevo natural só se começa um mortal com 1 s de voo pela frente; senão o comando espera o pouso
      [b.Lf, b.ball, busyF] = rotate(b, b.Lf, b.sumFlip, b.ball, pitch, 3.7 * b.power, 2 * Math.PI, dt); [b.Ls, b.wrap, busyS] = rotate(b, b.Ls, b.sumSpin, b.wrap, turn, 2.7 * b.power * b.free, Math.PI, dt);
      b.flip = b.Lf / (OPEN + (TIGHT - OPEN) * b.ball); b.spin = b.Ls / (OPEN + (TIGHT - OPEN) * b.wrap); const hold = input.jump && b.air > 0.16 && b.T > 0.3; b.grab = mix(b.grab, hold ? 1 : 0, 7, dt); if (hold && b.grab > 0.7) b.held2 = (b.held2 || 0) + dt;
      b.q.multiply(q.setFromAxisAngle(t.set(0, 1, 0), b.spin * dt)).multiply(q.setFromAxisAngle(t.set(1, 0, 0), -b.flip * dt)); b.sumSpin += b.spin * dt; b.sumFlip += b.flip * dt;
      if (!pitch && !turn && !(busyF && Math.abs(b.Lf) > 0.5)) { // sem comando, o corpo procura a posição de pousar
        const nose = f.set(0, 0, 1).applyQuaternion(b.q), up = s.copy(UP).applyQuaternion(b.q); let y = Math.atan2(nose.x, nose.z); if (up.y < 0) y += Math.PI; const go = Math.atan2(b.v.x, b.v.z), d = Math.atan2(Math.sin(go - y), Math.cos(go - y)); const near = Math.abs(b.sumSpin) > 1.8 ? 1.57 : 1.1, aim = busyS ? y : Math.abs(d) < near ? y + d : Math.abs(d) > Math.PI - near - 0.01 ? y + d - Math.PI * Math.sign(d) : y; const keep = b.yaw; b.yaw = aim; const keepN = t.copy(b.n); b.n.copy(n).lerp(UP, 0.35).normalize(); stance(b, q2); b.n.copy(keepN); b.yaw = keep; const gap = b.q.angleTo(q2); if (gap > 1e-3) b.q.slerp(q2, Math.min((gap < 1.25 ? 3.4 : 1.1) * dt / gap, 1));
      }
      const nose = f.set(0, 0, 1).applyQuaternion(b.q); if (Math.hypot(nose.x, nose.z) > 0.3) b.yaw = Math.atan2(nose.x, nose.z);
    }
    b.p.addScaledVector(b.v, dt); contact(b, dt, w); bump(b, w);
    const e = w.size; if (b.p.x < 30 || b.p.z < 30 || b.p.x > e - 30 || b.p.z > e - 30) b.events.push({ type: 'edge' });
    b.speed = b.v.length();
  }

  function contact(b, dt, w) {
    const y = w.height(b.p.x, b.p.z), gap = b.p.y - y; w.normal(b.p.x, b.p.z, n);
    if (!b.down && !b.rail && b.v.y < 2.5) for (const r of w.featsAt(b.p.x, b.p.z)) { // corrimãos e caixas
      if (r.kind === 'jump') continue; const X = b.p.x - r.x, Z = b.p.z - r.z, a = X * r.dx + Z * r.dz, u = X * r.dz - Z * r.dx, top = r.y0 + (r.y1 - r.y0) * a / r.len, go = b.v.x * r.dx + b.v.z * r.dz;
      if (a > -0.4 && a < r.len - 0.5 && Math.abs(u) < (r.kind === 'box' ? 0.85 : 0.65) && go > 2.5 && b.p.y > top - 0.35 && b.p.y < top + 0.3) { if (b.grounded) launch(b, w); b.rail = r; b.grind = 0; b.events.push({ type: 'rail' }); return; }
    }
    const vn = b.v.dot(n); if (b.grounded && !b.down) { b.float = Math.max((b.float || 0) + vn - G * n.y * dt, 0); b.rise = b.float > 0 ? (b.rise || 0) + b.float * dt : 0; if (b.rise > 0.32 + 0.25 * b.crouch + 0.6 * b.brake + 7 * clamp(0.94 - n.y, 0, 0.1) && !w.featsAt(b.p.x, b.p.z).length) { b.v.addScaledVector(n, 0.5 - vn); b.p.y = y + 0.06; b.float = 0; return launch(b, w); } } // na crista o chão foge mais rápido que a queda: as pernas absorvem até um ponto (agachado, freando ou na parede, mais) e depois o esqui solta
    if (gap <= 0.02) { b.p.y = y; if (vn < 0) b.v.addScaledVector(n, -vn); if (!b.grounded && !b.down && vn < 0.2) { b.n.copy(n); land(b, w, -vn); } }
    else if (b.grounded && !b.down) { if (gap < 0.06 + 0.003 * b.v.length() && vn < 0.55) { b.p.y = y; if (vn > 0) b.v.addScaledVector(n, -vn); } else if (gap > 0.05) launch(b, w); }
  }

  function bump(b, w) {
    const o = w.near(b.p.x, b.p.z, o => { const d = Math.hypot(b.p.x - o.x, b.p.z - o.z); return d < o.r + 0.3 && b.p.y < o.y + o.h && b.p.y > o.y - 3; }); if (!o) return;
    t.set(b.p.x - o.x, 0, b.p.z - o.z); const d = t.length() || 1; t.multiplyScalar(1 / d); const into = -b.v.dot(t); b.p.x = o.x + t.x * (o.r + 0.31); b.p.z = o.z + t.z * (o.r + 0.31); if (into <= 0) return;
    b.v.addScaledVector(t, into * 1.25); b.events.push({ type: 'hit', kind: o.kind, speed: into }); if (into > 6.5 && !b.down) crash(b, o.kind, 0.55);
  }

  function grind(b, input, dt, w) {
    const r = b.rail, X = b.p.x - r.x, Z = b.p.z - r.z; let a = X * r.dx + Z * r.dz, u = X * r.dz - Z * r.dx, go = b.v.x * r.dx + b.v.z * r.dz; b.grind += dt; u *= Math.exp(-dt * 12);
    const slope = (r.y1 - r.y0) / r.len; go += (-G * slope - 0.5) * dt; a += go * dt; b.yaw += -input.steer * 4.5 * dt; b.n.set(-slope * r.dx, 1, -slope * r.dz).normalize(); b.p.set(r.x + r.dx * a + r.dz * u, r.y0 + slope * a, r.z + r.dz * a - r.dx * u); b.v.set(r.dx * go, slope * go, r.dz * go); stance(b, q); b.q.slerp(q, Math.min(dt * 16, 1)); b.grounded = false; b.air = 0; b.speed = go;
    const pop = !b.held && b.charge > 0; if (a > r.len || pop || go < 0.8) { b.events.push({ type: 'grind', time: b.grind, len: a }); b.v.y += pop ? 2.4 + 2 * b.charge : 0.9; b.charge = 0; b.rail = null; const y = b.yaw; launch(b, w); b.yaw = y; }
  }

  function fall(b, dt, w) { // rola e escorrega até parar
    b.down += dt; b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); const y = w.height(b.p.x, b.p.z) + 0.25; w.normal(b.p.x, b.p.z, n); if (b.p.y < y) { b.p.y = y; const vn = b.v.dot(n); if (vn < 0) b.v.addScaledVector(n, -vn * (b.down < 0.9 ? 1.28 : 1)); const now = b.v.length(); b.v.multiplyScalar(Math.max(1 - (5.2 + now * 0.16) * dt / Math.max(now, 0.01), 0)); b.tumble.multiplyScalar(1 - Math.min(dt * 1.5, 1)); b.skid = now; b.touch = true; } else b.touch = false;
    const l = b.tumble.length(); if (l > 0.01) b.q.premultiply(q.setFromAxisAngle(t.copy(b.tumble).multiplyScalar(1 / l), l * dt)); bump(b, w); b.speed = b.v.length(); if (b.down > 1.3 && b.speed < 2.5 || b.down > 3.2) b.events.push({ type: 'rest' });
  }
  function stand(b, w) { const go = b.speed > 2 ? Math.atan2(b.v.x, b.v.z) : (w.normal(b.p.x, b.p.z, n), Math.atan2(n.x, n.z)); b.down = 0; b.ball = b.wrap = b.Lf = b.Ls = b.wob = b.grab = b.push = b.stride = 0; b.yaw = go; b.p.y = w.height(b.p.x, b.p.z); w.normal(b.p.x, b.p.z, b.n); b.v.set(Math.sin(go), 0, Math.cos(go)).multiplyScalar(Math.min(b.speed, 6)); b.v.addScaledVector(b.n, -b.v.dot(b.n)); b.float = b.rise = 0; b.grounded = true; b.rail = null; b.air = b.charge = b.crouch = b.roll = b.load = b.hold = b.turn = b.lean = b.spin = b.flip = b.sumSpin = b.sumFlip = 0; b.pivot = 0; stance(b, b.q); }
  return { body, step, stand, crash, stance, facing };
})();
if (typeof module !== 'undefined') module.exports = Ski;
