// Quem corre com você: quatro robôs, cada um no seu veículo e com a mesma física que você, e o fantasma da sua melhor volta.
const Rivals = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils, UP = V(0, 1, 0);
  const CREW = [
    // style: turbo gasta o tanque nas retas e freia cedo; ram vai para cima de você; line corta a curva por dentro e quase não freia
    { name: 'Faísca', ride: 'moto', color: '#f0a800', alt: '#17191c', art: 4, style: 'turbo', edge: 0.01, bend: 0.97, off: 0.35 },
    { name: 'Jamanta', ride: 'truck', color: '#1a58b0', alt: '#eceae2', art: 1, style: 'ram', edge: 0.015, bend: 1, off: -0.4 },
    { name: 'Gavião', ride: 'kart', color: '#2c8a3c', alt: '#f6c21c', art: 1, style: 'line', edge: -0.015, bend: 1.045, off: 0.05 },
    { name: 'Tatu', ride: 'quad', color: '#c4201a', alt: '#eceae2', art: 4, style: 'turbo', edge: 0, bend: 1, off: 0.1 },
  ];
  // Ritmo por dificuldade: base do robô, quanto ele espera por você, quanto corre atrás, o ritmo com você colado nele, de quantos em quantos segundos erra (0: nunca) e quanto arrisca nas curvas
  const PACE = [{ base: 1, wait: 0.24, chase: 0.12, near: 1.01, slip: 0, bold: 1.03 }, { base: 1.06, wait: 0.14, chase: 0.1, near: 1.06, slip: 0, bold: 1.07 }, { base: 1.12, wait: 0.04, chase: 0.1, near: 1.12, slip: 0, bold: 1.07 }], ROOM = 30; // ROOM: largura em que dois caminhões passam lado a lado

  // ---- robôs: só a corrida, sem desenho. G: { road, physics, cfg, boost(): ajustes do caminhão, tier(): quanto da sua garagem está cheia, 0 a 1, rides, rolling, train, solids(s), hit(força, robô) }
  function crew(G) {
    const Road = G.road, P = G.physics, cfg = G.cfg, M = Road.M, venue = Road.physics, pace = PACE[Road.diff], { LENGTH, gaps, locate, level } = Road; let bots = [], end = 0, shield = 0, gain = 1;
    const APEX = 1, wide = s => Road.left(s) + Road.right(s), mid = s => (Road.right(s) - Road.left(s)) / 2;
    const place = (r, s, v) => { const o = Road.pose(s, r.u); Object.assign(r.b, P.body(o.p, o.yaw, P.RIGS[r.ride])); r.b.v.set(-Math.sin(o.yaw), 0, -Math.cos(o.yaw)).multiplyScalar(v); r.s = s; r.p0.copy(r.b.p); r.q0.copy(r.b.q); r.jam = r.back = r.tip = r.out = 0; r.jumped = true; };
    function start(s0, to) { gain = 1 + (cfg.garage?.botGain || 0) * (G.tier ? G.tier() : 0); // na pista larga, em grade; na estreita, em fila
      end = to; shield = 0; const roomy = wide(s0 + 11 * M) >= ROOM;
      bots = CREW.map((c, i) => { const r = { ...c, i, b: {}, p0: V(), q0: new THREE.Quaternion(), mode: 'drive', wait: 0.03 + 0.05 * i, t: 0, falls: 0, time: 0, thru: 0, held: 0, oops: 0, calm: pace.slip * (0.45 + 0.55 * ((i * 0.37 + Math.random()) % 1)), side: 0, v: 0, u: 0 }, s = s0 + (roomy ? [11, 11, 22, 22][i] : 11 * (i + 1)) * M; r.u = mid(s) + (roomy ? [8, -8, 8, -8][i] : 0); place(r, s, 0); return r; });
    }
    // O limite das curvas: a mesma conta do piloto de testes
    const limit = (s, far) => { let t = 160; for (let d = 0; d < far; d += 10) t = Math.min(t, Math.sqrt(105 / Math.max(Math.abs(Road.bend(Math.min(s + d, LENGTH))), 0.0006) + 70 * d)); return t; };
    function rhythm(r, me) { // perto de você ele acelera para não atrapalhar; longe na frente, espera
      const gap = (me.s - r.s) / M; if (gap < 0 && gap > -28 && wide(r.s) < ROOM) return Math.max(pace.near + r.edge, 0.8) * gain; const k = clamp(gap / 120, -1, 1); return (pace.base + r.edge + k * (k < 0 ? pace.wait : pace.chase)) * gain;
    }
    function think(r, me) {
      const b = r.b, s = r.s, skill = rhythm(r, me), look = Math.min(s + Math.min(26 + Math.max(b.speed, 0) * 0.34, 0.9 / Math.max(Math.abs(Road.bend(s + 20)), 0.004)), LENGTH), L = Road.left(look), R = Road.right(look), spare = Math.max((L + R) / 2 - 8.2, 0);
      const bold = pace.bold * r.bend, turn = Road.bend(look) * M; let u = mid(look) + (r.style === 'line' ? clamp(turn * APEX * 26, -0.85, 0.85) : r.off) * spare, want = limit(s, 190) * Math.min(skill, bold), top = cfg.truck.speed * skill; want = Math.min(want, top);
      const gap = gaps.find(g => s < g.b && s > g.a - 75 * M); let turbo = !!(gap && gap.w > 15 * M && s > gap.a - 60 * M && b.speed < 125) || (!gap && (r.style === 'turbo' ? want > 112 : skill > 1.03 && want > 108) && (r.fuel > (r.style === 'turbo' ? 45 : 30) || (r.was && r.fuel > 0)));
      const ride = G.rides().find(o => o.s > s - 15 * M && o.s - s < 60 * M), pile = Road.rocks.find(o => look > o.s - 4 * M && s < o.s + 16 * M), stone = G.rolling().find(o => o.state === 'roll' && o.site > s - 3 * M && o.site < s + 60 * M), t = G.train();
      if (ride) { u = Road.side(s) > 0 ? -L + 6.8 : R - 6.8; want = Math.min(want, 45); } else if (pile) { const g = Road.sd(look); u = -g * (Road.half(look, -g) - 6.6 - 0.45 * Road.hard.free * M); }
      // Jamanta: perto de você, larga o traçado e vem para cima; depois da batida, sossega uns segundos
      r.calmT = Math.max((r.calmT || 0) - 1 / 60, 0); const near = (me.s - s) / M, hunt = r.style === 'ram' && !me.gone && !gap && !ride && !pile && !stone && !r.calmT && !r.thru && !shield && near > -5 && near < 16 && Math.max(me.b.speed || 0, 0) > 18;
      if (hunt) { if (wide(s) >= ROOM) u = clamp(me.u, -L + 7, R - 7); want = Math.min(want, Math.max(me.b.speed, 0) + (near < 7 ? 16 : 30)); if (near < 0) want = Math.min(want, me.b.speed - 6); }
      // Quem está na frente: passa pelo lado com mais espaço, ou segue atrás
      let held = false; for (const o of [me, ...bots]) {
        if (o === r || o.gone || o.mode === 'down' || o.mode === 'rail') continue; const d = o.s - s; if (d <= 0 || d > 42 * M) continue; const v = Math.max(o.b.speed || 0, 0); if (d > 14 * M && v > b.speed - 4) continue;
        if (o === me && hunt) continue;
        if (!ride && !pile && !gap && Math.min(wide(s), wide(o.s), wide(look)) >= ROOM) { const a = o.u + Road.left(o.s), c = Road.right(o.s) - o.u; if (!r.side || Math.max(r.side > 0 ? c : a) < 15) r.side = c > a ? 1 : -1; u = clamp(o.u + r.side * 15.5, -L + 7, R - 7); if (d < 9 * M && Math.abs(o.u - r.now) < 12) want = Math.min(want, v + 14); }
        else if (Math.abs(o.u - r.now) < 13 && !(r.thru > 0 && o === me)) { want = Math.min(want, Math.max(v + (d / M - 8) * 3, 0)); held = d < 14 * M && v < 20; }
      }
      if (!held && r.side && ![me, ...bots].some(o => o !== r && Math.abs(o.s - s) < 16 * M)) r.side = 0;
      // Erra como gente: escapa para a beira do abismo; no campo aberto, perde o embalo
      if (pace.slip && !gap && !ride && !pile && !r.time) { if (r.oops > 0) { r.oops -= 1 / 60; const g = -Road.sd(look); if (Road.open) want = Math.min(want, 48); else if (Road.climb(look, g) < -4 * M) u = g * (Road.half(look, g) + 5 * M); } else if ((r.calm -= 1 / 60) < 0) { r.oops = Road.open ? 2.6 : 1.5; r.calm = pace.slip * (0.7 + 0.6 * Math.random()); } } else r.oops = 0;
      if (gap && !held) want = Math.max(want, (gap.need || 62) + 8); else if (pile) want = Math.min(want, 40);
      if (stone && !gap) want = Math.min(want, Math.max(0, (stone.site - s) / M - 22) * 2.2);
      let halt = held || !!stone; if (t && t.busy && t.site - s > 6 * M && t.site - s < 220 * M) { want = Math.min(want, Math.max(0, (t.site - s) / M - 24) * 1.5); halt = true; }
      r.held = held ? r.held + 1 : 0; if (r.held > 100) { r.thru = 4; r.held = 0; } // você parou no meio da estrada estreita: ele atravessa
      if (r.mode === 'done') { want = s > end + 22 * M ? 0 : 40; halt = true; turbo = false; }
      const o = Road.point(look, u).setY(b.p.y).sub(b.p).applyQuaternion(b.q.clone().conjugate());
      r.jam = Math.abs(b.speed) < 3 && !halt ? r.jam + 1 : r.back > 0 ? r.jam : 0; if (r.jam > 60) { r.back = 70; r.jam = 0; r.stuck = (r.stuck || 0) + 1; } if (r.back > 0) { r.back--; return { throttle: -1, steer: -Math.sign(o.x), turbo: false }; } if (b.speed > 30) r.stuck = 0;
      return { throttle: b.speed > want + 8 ? -0.6 : b.speed > want ? 0 : 1, steer: clamp(Math.atan2(o.x, -o.z) * 2.4, -1, 1), turbo, top: turbo ? 1 : Math.max(Math.min(skill, 1.06), gap ? 1 : 0.4) };
    }
    const safe = s => { let q = s - 6 * M; const low = Math.max(s - 260 * M, 14 * M); while (q > low && !Road.clear(q)) q -= 3 * M; return Math.max(q, low); };
    function down(r) { r.mode = 'down'; r.t = 2.4; r.falls++; }
    function rail(r, me, dt) { // longe de você ele só anda pelo traçado; a física volta antes de chegar perto
      const g = gaps.find(g => r.s > g.a - 2 * M && r.s < g.b + 2 * M), v = Math.min(limit(r.s, 60), cfg.truck.speed * Math.min(rhythm(r, me), 1.05)) * 0.93; r.v = lerp(r.v || v, v, Math.min(dt * 2, 1)); r.s = Math.min(r.s + r.v * dt, LENGTH - 20 * M); r.u = lerp(r.u, mid(r.s) + r.off * Math.max(wide(r.s) / 2 - 8.2, 0), Math.min(dt, 1)); const o = Road.pose(r.s, r.u); P.settle(r.b.rig, o.p); if (g) o.p.y = lerp(level(g.a), level(g.b), clamp((r.s - g.a) / g.w, 0, 1)) + 8;
      const n = venue.normal(o.p.x, o.p.z), q = new THREE.Quaternion().setFromUnitVectors(UP, g ? UP : n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, o.yaw)); r.b.p.copy(o.p); r.b.q.slerp(q, Math.min(dt * 8, 1)); r.b.speed = r.v; r.b.v.set(-Math.sin(o.yaw), 0, -Math.cos(o.yaw)).multiplyScalar(r.v); r.b.grounded = 4; r.b.w.set(0, 0, 0); r.b.angle = 0; r.now = r.u;
    }
    function step(dt, me, clock, go) { // me: { b, s, u, gone }
      const solids = venue.solids, knobs = G.boost(); shield = Math.max(shield - dt, 0);
      for (const r of bots) {
        r.p0.copy(r.b.p); r.q0.copy(r.b.q); r.thru = Math.max(r.thru - dt, 0); const d = Math.abs(r.s - me.s) / M;
        if (r.mode === 'rail' && ((d < 190 && Road.clear(r.s)) || d < 70)) { const v = r.v; place(r, r.s, v); r.jumped = false; r.mode = r.time ? 'done' : 'drive'; }
        else if (r.mode === 'drive' && go && d > 230 && r.b.grounded > 2) { r.mode = 'rail'; r.v = Math.max(r.b.speed, 20); r.u = r.now ?? r.u; }
        if (r.mode === 'rail') rail(r, me, dt);
        else {
          if (r.mode === 'down' && (r.t -= dt) <= 0) { const s = safe(r.s); r.u = mid(s); place(r, s, 25); r.mode = 'drive'; r.thru = 2.5; }
          r.wait = go ? Math.max(r.wait - dt, 0) : r.wait; const locked = !go || r.wait > 0, act = r.mode === 'down' ? { throttle: 0, steer: 0 } : think(r, me), T = cfg.truck, k = cfg.rides[r.ride], top = act.top ?? 1;
          r.was = !!act.turbo; r.fuel = clamp((r.fuel ?? 100) + (act.turbo ? -30 : 17) * dt, 0, 100); // o mesmo tanque de turbo que você tem
          r.steer = lerp(r.steer || 0, act.steer, Math.min(dt * 9, 1)); venue.solids = G.solids(r.s);
          const v0 = r.b.v.clone(); P.step(r.b, { throttle: act.throttle, steer: r.steer, turbo: act.turbo, hand: false, locked }, { speed: T.speed * k.speed * top, accel: T.accel * k.accel * (1 + 0.06 * (top > 0.95)), grip: T.grip * k.grip, turn: k.turn }, cfg.gravity * knobs, dt, venue); r.acc = (r.acc || V()).lerp(r.b.v.clone().sub(v0).divideScalar(dt).applyQuaternion(r.b.q.clone().conjugate()), 0.16);
          for (const o of G.rolling()) if (o.state === 'roll' && Math.abs(o.p.y - r.b.p.y) < o.r + 5) { const c = P.circle(P.flat(r.b), o.p.x, o.p.z, o.r); if (c) { r.b.p.x += c.x * c.depth; r.b.p.z += c.z * c.depth; r.b.v.x += c.x * 14; r.b.v.z += c.z * 14; } }
          const h = locate(r.b.p.x, r.b.p.z), leap = Math.abs(h.s - r.s) > 25 * M;
          if (r.mode !== 'down') {
            const y = level(leap ? r.s : h.s), g = h.u < 0 ? -1 : 1, out = Math.abs(h.u) - Road.half(h.s, g) - (Road.rocky(h.s, g) ? 3 * M : 0); r.tip = V(0, 1, 0).applyQuaternion(r.b.q).y < 0.25 && r.b.v.length() < 22 ? r.tip + dt : 0; r.out = out > (Road.open ? 6 : 1.5) * M ? r.out + dt : 0;
            if (!leap) { r.s = h.s; r.now = h.u; }
            if (leap || (Road.open ? r.out > 4 : r.b.p.y < y - 6.5 * M || (r.out > 0.6 && Road.climb(h.s, g) < -4 * M) || r.out > 3) || r.tip > 1.4 || r.stuck > 2 || !isFinite(r.b.p.x)) { r.stuck = 0; down(r); }
          }
        }
        if (!r.time && r.mode !== 'down' && r.s >= end) { r.time = clock; if (r.mode === 'drive') r.mode = 'done'; r.thru = 1e9; }
      }
      venue.solids = solids;
      // Batidas. O empurrão vale para os dois
      if (go) for (const r of bots) {
        if (r.mode === 'rail') continue;
        // Depois de atravessar, a batida só volta quando os dois se separam: nada de empurrão de repente
        if (me.gone || shield || r.thru) r.mixed = true; else if (r.mixed && r.b.p.distanceToSquared(me.b.p) > 400) r.mixed = false;
        if (!r.mixed && Math.abs(r.b.p.x - me.b.p.x) + Math.abs(r.b.p.z - me.b.p.z) < 34) { const b = me.b, p = b.p.clone(), v = b.v.clone(), w = b.w.clone(), hard = P.bump(b, r.b), dp = b.p.clone().sub(p); dp.y = 0; b.p.addScaledVector(dp, -0.15); r.b.p.addScaledVector(dp, -0.15); b.v.lerp(v, 0.12); b.w.lerp(w, 0.2);
          if (wide(me.s) < ROOM) { const yaw = Road.pose(me.s, 0).yaw, x = Math.cos(yaw), z = -Math.sin(yaw), calm = (to, from) => { const k = ((to.x - from.x) * x + (to.z - from.z) * z) * 0.55; to.x -= x * k; to.z -= z * k; }; calm(b.p, p); calm(b.v, v); } // estrada estreita: metade do empurrão para o lado
          if (r.style === 'ram' && hard > 5) { r.calmT = 3.5; b.v.addScaledVector(v.clone().negate().add(b.v).setY(0), 0.3); } if (hard > 3) G.hit(hard, r);
          r.glue = hard >= 0 && b.v.length() < 9 && r.b.v.length() < 9 ? (r.glue || 0) + dt : 0; if (r.glue > 1.2) { r.glue = 0; r.thru = 4; } } // engancharam um no outro: depois de um segundo, atravessam
        for (const o of bots) if (o.i > r.i && o.mode !== 'rail' && !(r.thru || o.thru)) P.bump(r.b, o.b);
      }
    }
    const rank = (s, over) => 1 + bots.filter(r => r.time || (!over && r.s > s)).length;
    return { start, step, rank, guard: t => { shield = t; }, clear: () => { bots = []; }, get bots() { return bots; } };
  }

  // ---- fantasma: 10 poses por segundo, guardadas em números de 16 bits
  const HZ = 10, Q = 32, KEY = 'monster-truck-maluco/fantasma/', memory = {}, P2 = ['truck', 'quad', 'moto', 'kart'];
  const tape = () => ({ d: [], at: [0, 0, 0], n: 0 });
  function record(t, b, s) { // posição em diferenças, para caber; o que passar do limite entra na pose seguinte
    const p = [b.p.x, b.p.y, b.p.z]; p.forEach((v, i) => { const k = Math.round(v * Q) - t.at[i]; const c = t.n ? clamp(k, -32767, 32767) : 0; if (!t.n) { t.first = t.first || []; t.first[i] = Math.round(v * Q); t.at[i] = t.first[i]; } else t.at[i] += c; t.d.push(c); });
    const q = b.q, g = q.w < 0 ? -32767 : 32767; t.d.push(Math.round(q.x * g), Math.round(q.y * g), Math.round(q.z * g), Math.round(s / 4)); t.n++;
  }
  const pack = a => { const b = new Uint8Array(Int16Array.from(a).buffer); let o = ''; for (let i = 0; i < b.length; i += 4096) o += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(o); }, unpack = t => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Int16Array(b.buffer); };
  const keep = (id, len, time, t, ride = 'truck') => { const o = { len, time, ride, first: t.first, d: pack(t.d) }; memory[id] = o; try { localStorage.setItem(KEY + id, JSON.stringify(o)); return true; } catch { return false; } };
  function recall(id, len) {
    let o = memory[id]; if (!o) try { o = JSON.parse(localStorage.getItem(KEY + id) || 'null'); } catch { o = null; } if (!o || !(o.time > 0) || o.len !== len || !Array.isArray(o.first)) return null; // pista refeita: o fantasma antigo não serve
    let raw; try { raw = unpack(o.d); } catch { return null; } const n = Math.floor(raw.length / 7), p = [], q = [], far = []; if (n < 2) return null; const at = [...o.first];
    for (let i = 0; i < n; i++) { const k = i * 7; for (let j = 0; j < 3; j++) at[j] += raw[k + j]; p.push(V(at[0] / Q, at[1] / Q, at[2] / Q)); const x = raw[k + 3] / 32767, y = raw[k + 4] / 32767, z = raw[k + 5] / 32767; q.push(new THREE.Quaternion(x, y, z, Math.sqrt(Math.max(1 - x * x - y * y - z * z, 0)))); far.push(Math.max(raw[k + 6] * 4, i ? far[i - 1] : -1e9)); }
    let mark = 0; return {
      time: o.time, n, ride: P2.includes(o.ride) ? o.ride : 'truck',
      pose(t, P, O) { const f = t * HZ, i = Math.floor(f); if (i >= n - 1 || i < 0) return false; const a = p[i], b = p[i + 1]; if (a.distanceTo(b) > 30) { P.copy(b); O.copy(q[i + 1]); } else { P.lerpVectors(a, b, f - i); O.slerpQuaternions(q[i], q[i + 1], f - i); } return true; },
      when(s) { while (mark < n - 1 && far[mark] < s) mark++; while (mark > 0 && far[mark - 1] >= s) mark--; if (!mark) return 0; const a = far[mark - 1], b = far[mark]; return (mark - 1 + (b > a ? clamp((s - a) / (b - a), 0, 1) : 0)) / HZ; }, // em que segundo ele passou aqui
    };
  }
  return { CREW, HZ, crew, tape, record, keep, recall };
})();
if (typeof module !== 'undefined') module.exports = Rivals;
