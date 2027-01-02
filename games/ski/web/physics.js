// O esquiador: desliza, vira, freia, salta, gira e cai. Só contas; quem desenha é skier.js.
const Ski = (() => {
  const G = 9.8, V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), clamp = THREE.MathUtils.clamp;
  const n = V(), f = V(), s = V(), t = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const body = (x, y, z, yaw) => ({ p: new THREE.Vector3(x, y, z), v: V(), q: new THREE.Quaternion().setFromAxisAngle(UP, yaw), yaw, n: V().set(0, 1, 0), grounded: true, air: 0, lean: 0, crouch: 0, charge: 0, held: false, skid: 0, brake: 0, tuck: 0, spin: 0, flip: 0, sumSpin: 0, sumFlip: 0, from: V(), rail: null, grind: 0, pivot: 0, pivotWait: 0, down: 0, tumble: V(), speed: 0, events: [], powder: 0, ramp: false });

  // frente do esqui no plano do chão
  const facing = (b, o) => { o.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)); return o.addScaledVector(b.n, -o.dot(b.n)).normalize(); };
  const stance = (b, o) => { facing(b, f); s.crossVectors(b.n, f); m4.makeBasis(s, b.n, f); return o.setFromRotationMatrix(m4); };

  function crash(b, why, hit = 1) {
    if (b.down) return; b.down = 0.001; b.rail = null; b.events.push({ type: 'crash', why, speed: b.v.length() });
    b.tumble.set((Math.random() - 0.3) * 9, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7).addScaledVector(s.set(b.v.z, 0, -b.v.x), 0.28); b.v.multiplyScalar(hit); b.v.y += Math.min(b.v.length() * 0.16, 3.2); b.grounded = false;
  }
  function launch(b, w) { b.grounded = false; b.air = 0; b.spin = b.flip = 0; b.sumSpin = b.sumFlip = 0; b.from.copy(b.p); stance(b, b.q); let T = 0.1; while (T < 1 && b.p.y + b.v.y * T - G / 2 * T * T > w.height(b.p.x + b.v.x * T, b.p.z + b.v.z * T) - 0.05) T += 0.1; b.free = clamp((T - 0.3) / 0.4, 0.1, 1); } // free: pelo tempo de voo previsto, num pulinho quase não se gira; numa rampa, à vontade

  function land(b, w, hard) {
    const up = t.copy(UP).applyQuaternion(b.q).dot(b.n), flat = Math.hypot(b.v.x, b.v.z), nose = f.set(0, 0, 1).applyQuaternion(b.q); b.yaw = Math.atan2(nose.x, nose.z); if (up < 0) b.yaw += Math.PI;
    let off = flat > 5 ? Math.abs(Math.atan2(Math.sin(b.yaw - Math.atan2(b.v.x, b.v.z)), Math.cos(b.yaw - Math.atan2(b.v.x, b.v.z)))) : 0; const behind = off > Math.PI / 2; off = Math.min(off, Math.PI - off);
    const dist = Math.hypot(b.p.x - b.from.x, b.p.z - b.from.z), air = b.air; b.grounded = true; b.air = 0;
    if (air > 0.25 && up < 0.42) return crash(b, up < 0 ? 'cabeça' : 'torto', 0.72); if (hard > 17.5) return crash(b, 'queda alta', 0.6); if (off > 1.12 && flat > 8) { if (air > 0.7) return crash(b, 'de lado', 0.7); b.yaw = Math.atan2(b.v.x, b.v.z); }
    if (air > 0.18) b.events.push({ type: 'land', hard, air, dist, spin: b.sumSpin, flip: b.sumFlip, clean: up > 0.86 && off < 0.5, behind });
    if (behind) { b.yaw += Math.PI; b.pivot = Math.PI; b.pivotWait = 0.55; stance(b, b.q); } // pousou de costas: segue assim um instante e vira de frente
    b.crouch = Math.max(b.crouch, clamp(hard / 9, 0, 1)); b.sumSpin = b.sumFlip = 0;
  }

  // in: steer -1..1 (direita positiva), pitch -1..1 (para trás positivo), tuck, brake 0..1, jump (segurando)
  function step(b, input, dt, w) {
    b.events.length = 0; w.normal(b.p.x, b.p.z, n);
    if (b.down) return fall(b, dt, w);
    b.held = input.jump; if (b.held) b.charge = Math.min(b.charge + dt * 1.9, 1);
    b.crouch += ((b.held ? 0.55 + 0.45 * b.charge : input.tuck * 0.62) - b.crouch) * Math.min(dt * (b.held ? 11 : 6), 1); b.tuck += (input.tuck - b.tuck) * Math.min(dt * 6, 1); b.brake += (input.brake - b.brake) * Math.min(dt * 10, 1);
    if (b.rail) return grind(b, input, dt, w);

    if (b.grounded && b.v.dot(n) > 0.9) { launch(b, w); b.p.y += 0.02; } // o chão sumiu na frente: ponta de rampa ou beira de penhasco
    if (b.grounded) {
      b.n.lerp(n, Math.min(dt * 26, 1)).normalize(); facing(b, f); s.crossVectors(b.n, f); // s aponta para a esquerda
      let vf = b.v.dot(f), vs = b.v.dot(s); const sp = Math.hypot(vf, vs); b.pivot = b.pivotWait > 0 ? (b.pivotWait -= dt, b.pivot) : b.pivot * (1 - Math.min(dt * 7, 1));
      const on = w.onRun(b.p.x, b.p.z); b.powder += (1 - on.groom - b.powder) * Math.min(dt * 5, 1);
      // vira
      const want = -input.steer * (sp < 2 ? 2.5 : 2.55 / (1 + sp / 20)) * (1 + 0.45 * b.brake) * (1 - 0.3 * b.tuck); b.turn = (b.turn || 0) + (want - (b.turn || 0)) * Math.min(dt * 7.5, 1); b.yaw += b.turn * dt; b.lean += (clamp(b.turn * sp * 0.058, -0.95, 0.95) - b.lean) * Math.min(dt * 9, 1);
      facing(b, f); s.crossVectors(b.n, f); vf = b.v.dot(f); vs = b.v.dot(s);
      // a lateral do esqui agarra: parte da velocidade de lado vira velocidade para a frente, como numa curva de borda
      const grip = (17 - 4 * b.powder) * (1 - 0.35 * b.brake), cut = clamp(vs * Math.min(dt * 9, 1), -grip * dt, grip * dt), left = vs - cut, keep = vf < 0 ? Math.min(vf + 7 * dt, 0) : Math.sqrt(Math.max(vf * vf + (vs * vs - left * left) * (0.9 - 0.5 * b.brake), 0)); b.skid = Math.abs(left);
      vf = keep; b.v.copy(f).multiplyScalar(vf).addScaledVector(s, left);
      // gravidade na encosta, atrito, ar e freio
      b.v.addScaledVector(t.set(0, -G, 0).addScaledVector(b.n, G * b.n.y), dt); const now = b.v.length(), drag = 0.0052 - 0.0021 * b.tuck + 0.0016 * b.powder; let slow = 0.3 + 0.28 * b.powder + drag * now * now + b.brake * (7.5 + now * 0.16) + Math.min(b.skid, 8) * 0.26; if (now > 1e-4) b.v.multiplyScalar(Math.max(1 - slow * dt / now, 0));
      if (now < 6.5 && !input.brake) b.v.addScaledVector(f, (2.6 - now * 0.36) * (1 + Math.max(f.y, 0) * 7) * dt), b.push = Math.min((b.push || 0) + dt * 3, 1); else b.push = Math.max((b.push || 0) - dt * 3, 0);
      if (!b.held && b.charge > 0) { const pop = 2.3 + 2.5 * b.charge; b.v.addScaledVector(b.n, pop); b.charge = 0; b.events.push({ type: 'jump' }); launch(b, w); b.p.y += 0.05; }
      stance(b, q); b.q.slerp(q, Math.min(dt * 22, 1));
    } else {
      b.air += dt; b.charge = Math.max(b.charge - dt * 2, 0); b.v.y -= G * dt; b.v.multiplyScalar(1 - 0.0016 * b.v.length() * dt); b.lean *= 1 - Math.min(dt * 5, 1); b.skid = 0; b.push = 0;
      if (b.air > 0.55) b.free = Math.min(b.free + dt * 3, 1); const ws = -input.steer * 5.7 * b.free, wf = input.pitch * 6.3; b.spin += (ws - b.spin) * Math.min(dt * (ws ? 5.5 : 4), 1); b.flip += (wf - b.flip) * Math.min(dt * (wf ? 6.5 : 4.5), 1);
      b.q.multiply(q.setFromAxisAngle(t.set(0, 1, 0), b.spin * dt)).multiply(q.setFromAxisAngle(t.set(1, 0, 0), -b.flip * dt)); b.sumSpin += b.spin * dt; b.sumFlip += b.flip * dt;
      if (!input.pitch && Math.abs(input.steer) < 0.3) { // sem comando, o corpo procura a posição de pousar
        const nose = f.set(0, 0, 1).applyQuaternion(b.q), up = s.copy(UP).applyQuaternion(b.q); let y = Math.atan2(nose.x, nose.z); if (up.y < 0) y += Math.PI; const go = Math.atan2(b.v.x, b.v.z), d = Math.atan2(Math.sin(go - y), Math.cos(go - y)); const aim = Math.abs(d) < 1.1 ? y + d : Math.abs(d) > 2.05 ? y + d - Math.PI * Math.sign(d) : y; const keep = b.yaw; b.yaw = aim; const keepN = t.copy(b.n); b.n.copy(n).lerp(UP, 0.35).normalize(); stance(b, q2); b.n.copy(keepN); b.yaw = keep; const gap = b.q.angleTo(q2); if (gap > 1e-3) b.q.slerp(q2, Math.min((gap < 1.25 ? 3.4 : 1.1) * dt / gap, 1));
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
    const vn = b.v.dot(n);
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
  function stand(b, w) { const go = b.speed > 2 ? Math.atan2(b.v.x, b.v.z) : (w.normal(b.p.x, b.p.z, n), Math.atan2(n.x, n.z)); b.down = 0; b.yaw = go; b.p.y = w.height(b.p.x, b.p.z); w.normal(b.p.x, b.p.z, b.n); b.v.set(0, 0, 0); b.grounded = true; b.rail = null; b.air = b.charge = b.crouch = b.turn = b.lean = b.spin = b.flip = b.sumSpin = b.sumFlip = 0; b.pivot = 0; stance(b, b.q); }
  return { body, step, stand, crash, stance, facing };
})();
if (typeof module !== 'undefined') module.exports = Ski;
