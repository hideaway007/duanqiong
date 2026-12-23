// 全远程武器：光弹速射、导弹齐射、光波「断空」、巨炮「贯星」、重爆弹「陨星」、大招「天穿」。
// 每个招式是一段小状态机，通过 player.action 接管机体姿态。
import * as THREE from 'three';
import { Beam, Wave } from '../fx/light.js';
import { pbr, G } from '../gfx/core.js';
import { ACT } from '../mech/pose.js';
import { WING_L } from '../mech/model.js';
import { LIMITS } from '../config.js';
import { clamp, damp, lerp, smooth, rand, pick, easeOut, easeIn, TAU } from '../util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0), Z = V3(0, 0, 1), XA = V3(1, 0, 0);
const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V3();
const ION = [1, 0.54, 0.42], BOLT = [12, 5.0, 1.5], ROUND = [12, 3.4, 4.6];
// 光弹发射口：步枪与六片翼刃的尖端轮流开火，弹道在准星处汇聚
const PORTS = [['rifle', 0, 0.05, 3.0], ['w1L', -0.2, -WING_L[0], 0], ['w2R', 0.2, -WING_L[1], 0], ['w3L', -0.2, -WING_L[2], 0], ['rifle', 0, 0.05, 3.0], ['w1R', 0.2, -WING_L[0], 0], ['w2L', -0.2, -WING_L[1], 0], ['w3R', 0.2, -WING_L[2], 0]];
const PODS = [['padL', 1.2, 0.4, 1.5], ['padR', -1.2, 0.4, 1.5], ['skSL', 0.9, -1.5, 0.5], ['skSR', -0.9, -1.5, 0.5], ['pack', 1, 1.8, -1], ['pack', -1, 1.8, -1], ['knL', 1, -1.5, -1], ['knR', -1, -1.5, -1]];
export const COOL = { wave: 0.55, meteor: 5 };

export class Combat {
  constructor(game) {
    Object.assign(this, { g: game, p: game.player, fx: game.fx, city: game.city, lm: game.landmarks, tg: game.targets, rig: game.rig, au: game.audio, st: game.style });
    this.act = null; this.shots = []; this.missiles = []; this.waves = []; this.rounds = []; this.locks = []; this.locking = false; this.lockT = 0; this.cd = { wave: 0, meteor: 0 }; this.aim = V3(); this.aimT = null; this.aimDist = 600; this.bi = 0; this.bt = 0; this.ch = 0; this.ultK = 0;
    this.beam = new Beam(game.fxScene); this.ultBeam = new Beam(game.fxScene, [6.6, 2.4, 2.9], [3.4, 0.6, 4.6]); this.wavePool = Array.from({ length: 6 }, () => new Wave(game.fxScene));
    const mg = new THREE.ConeGeometry(0.42, 1.1, 8).translate(0, 1.5, 0), bg = new THREE.CylinderGeometry(0.42, 0.42, 2.4, 8); const n = [mg, bg].map((g) => g.toNonIndexed()), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const a = new Float32Array(n[0].attributes[k].array.length + n[1].attributes[k].array.length); a.set(n[0].attributes[k].array); a.set(n[1].attributes[k].array, n[0].attributes[k].array.length); g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } g.rotateX(Math.PI / 2);
    this.mm = new THREE.InstancedMesh(g, pbr({ key: 'missile', color: 0xb8b8b4, rough: 0.4, metal: 0.4 }), LIMITS.missiles + 8); this.mm.frustumCulled = false; this.mm.count = 0; game.scene.add(this.mm);
  }
  begin(name, o) { this.act = { name, t: 0, ...o }; this.p.action = this.act; return this.act; }
  end() { this.act = null; const p = this.p; p.action = null; p.camPull = p.camFov = p.camUp = 0; p.camSide = undefined; this.chSnd?.stop(); this.chSnd = null; }

  // 准星所指的世界坐标；准星附近有空中目标时自动吸附
  aimAt() {
    const r = this.rig, d = r.dir; _b.copy(r.pos).addScaledVector(d, r.dist * 0.9); let L = this.city.raycast(_b, d, 3200), best = null; for (const t of this.tg.list) { if (!t.on || t.fall >= 0) continue; const k = _c.subVectors(t.p, _b).dot(d); if (k < 20 || k > L + t.r) continue; const off = _c.addScaledVector(d, -k).length(); if (off < t.r * 1.2 + k * 0.014) { best = t; L = k; } }
    this.aimT = best; this.aimDist = L; best ? this.aim.copy(best.p) : this.aim.copy(_b).addScaledVector(d, L); return this.aim;
  }
  // 球形命中：楼、塔、空中目标一起结算
  hit(p, r, kind, { dmg = 1, force = 70, tr = r } = {}) { const n = this.city.damageSphere(p, r, { force }), k = this.tg.blast(p, tr, dmg, kind), l = this.lm.hurt((x, y, z) => Math.hypot(x - p.x, y - p.y, z - p.z) - r, dmg * 0.5); if (n || k || l) this.g.gain(kind, n + k * 6 + l * 2); return n + k + l; }

  update(dt, inp) {
    if (this.p.sub) inp = null; this.aimAt(); for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt); const A = this.act, soft = !A || A.soft || (A.st === 'cool' && A.s > 0.12);
    if (inp && soft) {
      if (this.st.energy >= 100 && inp.take('KeyF', 0.6)) this.swap(() => this.startUlt()); else if (inp.held('KeyE')) this.swap(() => this.startCannon()); else if (inp.held('KeyQ') && this.cd.wave <= 0) this.swap(() => this.startWave()); else if (this.cd.meteor <= 0 && inp.take('KeyG', 0.6)) this.swap(() => this.startMeteor()); else if (inp.held('M0') && A?.name !== 'bolt') this.swap(() => this.startBolt());
    }
    if (this.act) { this.act.t += dt; this[this.act.name](this.act, dt, inp); }
    if (inp && !(this.act && ['ult', 'cannon'].includes(this.act.name))) this.lockOn(dt, inp); else if (this.locking) { this.locking = false; this.locks.length = 0; }
    this.fx.bolts.begin(); this.updateShots(dt); this.updateRounds(dt); this.fx.bolts.flush(); this.updateMissiles(dt); this.updateWaves(dt);
    const p = this.p; if (p.boosting) for (const t of this.tg.list) if (t.on && t.kind !== 'ship' && t.p.distanceTo(_a.set(p.pos.x, p.pos.y + 9, p.pos.z)) < t.r + 9) { this.tg.hurt(t, 9, 'smash'); this.rig.shake(0.25); }
  }
  swap(fn) { if (this.act) this.end(); fn(); }

  // ================= 光弹速射 =================
  startBolt() { this.begin('bolt', { soft: true, move: 1, boost: true, leanK: 1, pose: ACT.rifle, stiff: 240, zeta: 0.8, rifle: true, w: 0, idle: 0, yaw: this.rig.yaw }); this.bt = 0.05; this.st.move('bolt'); }
  bolt(A, dt, inp) {
    A.yaw = this.rig.yaw; this.p.aimDir.subVectors(this.aim, this.p.boneWorld('rifle', 0, 0, 0, _a)).normalize();
    if (inp?.held('M0')) { A.w = Math.min(1, A.w + dt * 12); A.idle = 0; this.bt -= dt; while (this.bt <= 0) { this.bt += 0.062; this.shoot(); } } else { A.idle += dt; A.w = 1 - smooth(0.12, 0.4, A.idle); if (A.idle > 0.4) this.end(); }
  }
  shoot() {
    const i = this.bi++, P = this.p.wk > 0.5 ? PORTS[i % 8] : i % 3 === 2 ? ['padL', 0.9, 0.5, 0.9] : PORTS[0], o = this.p.boneWorld(...P, V3()), d = V3().subVectors(this.aim, o); d.addScaledVector(_a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), d.length() * 0.0045).normalize(); const big = P[0] === 'rifle'; this.shots.push({ p: o, d, t: 0, big }); if (i % 14 === 13) this.st.move('bolt');
    this.fx.sparks.glow(o, big ? 4.5 : 2.6, [5.225, 2.208, 1.98], 0.05); if (big) { this.p.lit = 1; this.fx.sparks.star(o, 8.5, [5, 3.2, 1.5], 0.09); this.fx.light(o, ION, 5, 0.08, 70); this.p.poser.kick('shR', 90, 0, 0); this.p.poser.kick('chest', 0, -40, 0); } this.au.play(big ? 'bolt' : 'bolt2', null, rand(0.94, 1.07)); this.rig.shake(big ? 0.055 : 0.03); this.rig.kick += 0.35;
  }
  updateShots(dt) {
    const L = this.shots; for (let i = L.length - 1; i >= 0; i--) {
      const s = L[i]; s.t += dt; const step = 900 * dt, n = Math.max(1, Math.ceil(step / 6)); let hit = false; for (let k = 0; k < n; k++) { s.p.addScaledVector(s.d, step / n); if (s.p.y < 0 || (s.p.y < 640 && (this.city.hit(s.p.x, s.p.y, s.p.z) >= 0 || this.lm.inside(s.p.x, s.p.y, s.p.z)))) { hit = true; break; } for (const t of this.tg.list) if (t.on && t.fall < 0 && t.p.distanceToSquared(s.p) < (t.r + 3) ** 2) { hit = true; break; } if (hit) break; }
      if (hit) { L.splice(i, 1); this.fx.explosion(s.p, s.big ? 21 : 15, { tint: [9.5, 4.784, 4.5], lc: [1, 0.58, 0.26], fire: 0.05 }); this.hit(s.p, s.big ? 10.5 : 7.5, 'bolt', { tr: 11, force: 80 }); continue; }
      if (s.t > 3.4) { L.splice(i, 1); continue; } this.fx.bolts.put(s.p, s.d, Math.min(s.big ? 48 : 34, s.t * 880 + 2), s.big ? 1.5 : 1.05, BOLT);
    }
  }

  // ================= 导弹 =================
  lockOn(dt, inp) {
    if (inp.held('M2') || inp.held('KeyR')) {
      if (!this.locking) { this.locking = true; this.locks.length = 0; this.lockT = 0; this.lockHeld = 0; this.au.play('lockStart'); } this.lockHeld += dt; this.lockT -= dt; let n = 0;
      while (this.lockT <= 0 && this.locks.length < 60 && n++ < 3) { this.lockT += Math.max(0.018, 0.07 - this.lockHeld * 0.03); const l = this.pickLock(); if (l) { this.locks.push(l); this.au.play('lock', null, 1 + this.locks.length * 0.010); } }
    } else if (this.locking) { this.locking = false; this.fire(); }
  }
  pickLock() {
    const o = this.rig.pos, f = this.rig.dir, cnt = new Map(); for (const l of this.locks) if (l.t) cnt.set(l.t, (cnt.get(l.t) || 0) + 1); let best = null, bs = 1e9; for (const t of this.tg.list) { if (!t.on || t.fall >= 0) continue; const n = cnt.get(t) || 0; if (n >= t.cap) continue; const l = _b.subVectors(t.p, o).length(), k = _b.dot(f) / l; if (l > 1700 || k < 0.80) continue; const s = (1 - k) * 1200 + l * 0.12 + n * 60; if (s < bs) { bs = s; best = t; } }
    if (best && Math.random() < 0.7) return { t: best, o: V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(best.r * 0.6) };
    for (let k = 0; k < 6; k++) { _b.copy(f); _b.x += rand(-0.36, 0.36); _b.y += rand(-0.24, 0.10); _b.z += rand(-0.36, 0.36); _b.normalize(); _c.copy(o).addScaledVector(_b, this.rig.dist); const d = this.city.raycast(_c, _b, 1500); if (d < 1490) { const q = _c.clone().addScaledVector(_b, d); if (!this.city.isSea(q.x, q.z)) return { q }; } } return best ? { t: best, o: V3() } : null;
  }
  fire() {
    const L = this.locks.splice(0); while (L.length < 12) L.push(this.pickLock() || { q: this.aim.clone().add(_a.set(rand(-30, 30), rand(-8, 20), rand(-30, 30))) }); this.g.caption(L.length > 36 ? '万羽' : '羽群', L.length > 36 ? 'FULL BURST' : 'SWARM'); this.st.move('missile'); if (!this.act || this.act.soft) this.swap(() => this.begin('salvo', { soft: true, wings: true, pose: ACT.missile, move: 0.8, boost: true, stiff: 260, w: 1, dur: 0.35 + L.length * 0.013, leanK: 0.7 }));
    L.forEach((l, i) => this.fx.after(i * 0.014, () => this.launch(l, PODS[i % 8], i))); this.p.lit = 1.6; this.p.glt = 0.4; this.rig.kick += 6; this.rig.fovKick += 8; this.rig.shake(0.35); this.fx.after(0.05, () => { const c = this.p.center(V3()); this.fx.light(c, [1, 0.6, 0.3], 16, 0.8, 130); });
  }
  salvo(A) { if (A.t > A.dur) A.w = 1 - (A.t - A.dur) / 0.25; if (A.t > A.dur + 0.25) this.end(); }
  launch(l, port, i) {
    if (this.missiles.length >= LIMITS.missiles) return; const p = this.p, o = p.boneWorld(...port, V3()), c = p.center(_a), f = this.rig.dir, v = V3().subVectors(o, c).normalize().multiplyScalar(58).addScaledVector(UP, rand(20, 76)).addScaledVector(f, rand(-34, 46)); v.x += rand(-36, 36); v.z += rand(-36, 36); v.addScaledVector(p.vel, 0.8);
    this.missiles.push({ p: o, v, l, t: 0, ig: rand(0.14, 0.32), ph: rand(TAU), sw: rand(0.5, 1.2) * (Math.random() < 0.5 ? -1 : 1), sp: 110, d: V3(), tr: this.fx.smokeTrails.create({ width: 0.55, grow: 2.7, color: [0.72, 0.71, 0.70], life: 2.1, minDist: 6 }) }); this.fx.sparks.glow(o, 6, [9, 4.4, 1.6], 0.09); this.fx.smoke.add(o.x, o.y, o.z, v.x * 0.3, v.y * 0.3, v.z * 0.3, { life: 0.8, s0: 1, s1: 5, a: 0.6, c: [0.5, 0.49, 0.48], k: 1, drag: 3, rise: 1 }); if (i % 2 === 0) this.au.play('launch', o, rand(0.9, 1.2)); this.rig.shake(0.035);
  }
  updateMissiles(dt) {
    const L = this.missiles; for (let i = L.length - 1; i >= 0; i--) {
      const m = L[i]; m.t += dt; const tp = m.l.t ? _a.copy(m.l.t.p).add(m.l.o) : _a.copy(m.l.q); if (m.l.t && !m.l.t.on) m.l = { q: tp.clone().add(_b.set(rand(-30, 30), rand(-120, -20), rand(-30, 30))) };
      if (m.t < m.ig) { m.v.multiplyScalar(Math.exp(-2.4 * dt)); m.v.y -= 22 * dt; if (m.v.lengthSq() > 1) m.d.copy(m.v).normalize(); }
      else {
        if (!m.lit) { m.lit = true; m.d.copy(m.v).normalize(); this.fx.sparks.glow(m.p, 9, [10, 5, 2], 0.12); } const to = _b.subVectors(tp, m.p), d = to.length(); to.multiplyScalar(1 / (d || 1)); const age = m.t - m.ig; m.sp = Math.min(480, m.sp + 520 * dt);
        // 绕飞：在垂直于目标方向的平面里画螺旋，越接近目标越收敛
        _c.crossVectors(to, UP).normalize(); _d.crossVectors(_c, to); const a = m.ph + age * 6.5 * m.sw, k = clamp((d - 40) / 220, 0, 1) * 1.0; to.addScaledVector(_c, Math.cos(a) * k).addScaledVector(_d, Math.sin(a) * k).normalize(); m.d.lerp(to, 1 - Math.exp(-(3.0 + age * 4.2) * dt)).normalize(); m.v.copy(m.d).multiplyScalar(m.sp);
        if (d < Math.max(8, m.sp * dt * 1.3) || m.t > 6.5 || (age > 0.35 && this.city.hit(m.p.x, m.p.y, m.p.z) >= 0) || (m.p.y < 0.5 && age > 0.2)) { this.fx.smokeTrails.end(m.tr); L.splice(i, 1); this.fx.explosion(m.p, rand(22, 34)); this.hit(m.p, rand(13, 17.5), 'missile', { force: 100, tr: 20 }); this.rig.shakeAt(m.p, 0.2); continue; } this.fx.sparks.glow(_c.copy(m.p).addScaledVector(m.d, -1.8), rand(2.2, 3.8), [9, 4, 1.3], 0.045);
      }
      m.p.addScaledVector(m.v, dt); this.fx.smokeTrails.push(m.tr, m.p.x, m.p.y, m.p.z);
    }
    let n = 0; for (const m of L) this.mm.setMatrixAt(n++, _m.compose(m.p, _q.setFromUnitVectors(Z, m.d.lengthSq() ? m.d : Z), _s.setScalar(1))); for (const r of this.rounds) this.mm.setMatrixAt(n++, _m.compose(r.p, _q.setFromUnitVectors(Z, r.d), _s.setScalar(2.4))); this.mm.count = n; if (n) this.mm.instanceMatrix.needsUpdate = true;
  }

  // ================= 光波「断空」 =================
  startWave() { this.ch = 0; this.begin('wave', { wings: true, st: 'charge', s: 0, pose: ACT.waveA, move: 0.7, boost: true, stiff: 260, zeta: 0.8, leanK: 0.5, w: 1, yaw: this.rig.yaw, hot: 0 }); this.chSnd = this.au.loop('charge'); }
  wave(A, dt, inp) {
    A.s += dt; A.yaw = this.rig.yaw; const p = this.p;
    if (A.st === 'charge') {
      this.ch = Math.min(1, this.ch + dt / 0.95); const k = this.ch; A.hot = k; this.chSnd?.set(k * 0.8); p.camPull = k * 10; this.rig.shake(dt * k * 0.7); for (const n of ['w1L', 'w2L', 'w3L', 'w1R', 'w2R', 'w3R']) { p.boneWorld(n, 0, -10, 0, _a); this.fx.sparks.glow(_a, 1.6 + k * 3 + rand(0.6), [2.565, 0.92, 0.972], 0.04); if (Math.random() < 0.5) { _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const r = rand(6, 16), l = 0.2; this.fx.sparks.add(_a.x + _b.x * r, _a.y + _b.y * r, _a.z + _b.z * r, -_b.x * r / l, -_b.y * r / l, -_b.z * r / l, l, 0.09, 0.05, 0.01, 0, 12, 5.2, 4.2); } }
      if (k >= 1 && !A.full) { A.full = true; this.au.play('ready'); this.fx.sparks.star(p.center(_a), 40, [3.61, 1.564, 1.368], 0.26); }
      if ((!inp || !inp.held('KeyQ')) && A.s > 0.16) { A.st = 'cool'; A.s = -0.34; A.pose = ACT.waveB; A.stiff = 760; A.hot = 0; A.k = k; this.chSnd?.stop(); this.chSnd = null; this.st.move('wave'); this.cd.wave = COOL.wave; this.g.caption('断空', 'SKY SEVER'); const n = k >= 1 ? 3 : 1, dir = V3().subVectors(this.aim, p.center(_a)).normalize(); for (let i = 0; i < n; i++) this.fx.after(0.05 + i * 0.13, () => this.sendWave(dir, n === 1 ? 0 : (i - 1) * 0.52, k)); this.rig.fovKick += 10 + k * 12; this.rig.kick += 8; }
    } else { p.camPull = damp(p.camPull || 0, 0, 5, dt); A.w = 1 - smooth(0.0, 0.34, A.s); if (A.s > 0.34) this.end(); }
  }
  sendWave(f, tilt, k) {
    const w = this.wavePool.find((x) => !x.on); if (!w) return; const p = this.p, c = p.center(V3()).addScaledVector(f, 16); w.on = true; w.g.visible = true; Object.assign(w, { p: c, f: f.clone(), r: V3(f.z, 0, -f.x).normalize(), t: 0, tilt, tan: Math.tan(tilt), R0: 18, R1: lerp(78, 150, k), cut: new Set(), life: 2.1 }); w.g.quaternion.setFromRotationMatrix(_m.lookAt(f, _a.set(0, 0, 0), UP)).multiply(_q.setFromAxisAngle(Z, tilt)).multiply(_q.setFromAxisAngle(XA, -0.42)); this.au.play('wave', null, 1 - k * 0.2); this.fx.warp.shock(c, 6, 90, 0.5, 0.045); this.fx.light(c.clone().addScaledVector(f, 40), ION, 14, 0.35, 260); this.fx.vapor(c, f, 30, 20, 0.35); this.rig.shake(0.35 + k * 0.25); p.vel.addScaledVector(f, -26);
  }
  updateWaves(dt) {
    let li = 1; for (const w of this.wavePool) {
      if (!w.on) continue; w.t += dt; const st = 760 * dt; w.p.addScaledVector(w.f, st); const R = lerp(w.R0, w.R1, easeOut(w.t / 0.45)), k = smooth(0, 0.05, w.t) * (1 - smooth(w.life - 0.35, w.life, w.t)); w.g.position.copy(w.p); w.g.scale.setScalar(R); w.u.k.value = k;
      if (li < 3) { const lx = w.r.x * Math.cos(w.tilt), lz = w.r.z * Math.cos(w.tilt), ly = Math.sin(w.tilt); this.fx.cap(li++, _a.set(w.p.x - lx * R * 0.8, w.p.y - ly * R * 0.8, w.p.z - lz * R * 0.8).clone(), _b.set(w.p.x + lx * R * 0.8, w.p.y + ly * R * 0.8, w.p.z + lz * R * 0.8), 150, [ION[0] * 15 * k, ION[1] * 15 * k, ION[2] * 15 * k]); }
      let n = 0; const hf = Math.hypot(w.f.x, w.f.z) || 1, fx = w.f.x / hf, fz = w.f.z / hf, W = R * 0.94 * Math.cos(w.tilt), o = this.city.o; for (const b of this.city.near(w.p.x, w.p.z, W + 6, this._n ??= []).slice()) {
        if (w.cut.has(b)) continue; const dx = o.x[b] - w.p.x, dz = o.z[b] - w.p.z, lat = dx * w.r.x + dz * w.r.z, al = dx * fx + dz * fz; if (Math.abs(lat) > W) continue; const zf = R * (Math.sqrt(Math.max(0, 1 - (lat / W) ** 2)) - 1) * 0.7; if (al > zf + 4 || al < zf - Math.max(46, st * 2)) continue; w.cut.add(b); const y = w.p.y + lat * w.tan, H = o.y[b] + o.h[b]; if (y > H + 3) continue; const q = V3(o.x[b], clamp(y, 3, H), o.z[b]);
        if (!this.city.sever(b, y, _d.set(fx, 0, fz))) { if (y < H) this.city.damageSphere(q, 9, { force: 80 }); } n++; if (n < 6) { this.fx.burst(q, 14, 150, [10.45, 7.36, 10.5], w.f, 0.8, 0.16, 0.9); this.fx.dust(q, 11, 2); this.fx.after(rand(0.08, 0.5), () => this.fx.explosion(q, rand(18, 32))); }
      }
      if (n) { this.g.gain('wave', n * 3); this.au.play('cut', w.p); this.rig.shakeAt(w.p, 0.10 * Math.min(4, n)); } if (this.tg.blast(w.p, R * 0.75, 8, 'wave')) this.g.gain('wave', 8); const c = w.p; if (!w.tw && this.lm.hurt((x, y, z) => Math.hypot(x - c.x, y - c.y, z - c.z) - R * 0.6, 3)) { w.tw = true; this.fx.explosion(c, 20); }
      if (c.y < 34 && Math.random() < 0.8) { if (this.city.isSea(c.x, c.z)) this.fx.splash(_a.set(c.x, 0, c.z), 14); else { this.fx.dmg?.stamp(c.x, c.z, 12, 0.8, 0, 1, 1); this.fx.dust(_a.set(c.x, 1, c.z), 12, 2); } } this.fx.dmg?.stamp(c.x, c.z, R * 1.1, 0, 1);
      if (w.t > w.life || c.y < 2) { if (c.y < 2) for (let i = -3; i <= 3; i++) { const q = V3(c.x + w.r.x * i * R * 0.24, 3, c.z + w.r.z * i * R * 0.24); this.fx.after(Math.abs(i) * 0.04, () => { this.fx.explosion(q, rand(30, 44)); this.hit(q, 24, 'wave', { dmg: 3, force: 100 }); }); } w.on = false; w.tw = false; w.g.visible = false; }
    }
  }

  // ================= 巨炮「贯星」 =================
  startCannon() { this.ch = 0; this.begin('cannon', { wings: true, st: 'charge', s: 0, pose: ACT.cannon, gun: true, move: 0.5, drag: 150, stiff: 240, zeta: 0.8, leanK: 0.3 }); this.au.play('gunUp'); this.chSnd = this.au.loop('charge'); this.st.move('cannon'); }
  muzzle(o) { return this.p.boneWorld('gunB', 0, 0, 8.4, o); }
  cannon(A, dt, inp) {
    const p = this.p; A.s += dt; A.yaw = this.rig.yaw; p.camSide = A.st === 'fire' ? 27 : 13; p.camUp = A.st === 'fire' ? 13 : 0;
    if (A.st === 'charge') {
      this.ch = Math.min(1, this.ch + dt / 1.35); const k = this.ch, m = this.muzzle(V3()); p.aimDir.copy(_a.subVectors(this.aim, m).normalize()); p.camPull = -8 * k; p.camFov = -9 * k; A.hot = k * 0.7; this.rig.shake(dt * k * 0.9); this.chSnd?.set(k);
      if (A.s > 0.16) { for (let i = 0; i < 2 + k * 5; i++) { _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const r = rand(12, 30), t = 0.26; this.fx.sparks.add(m.x + _b.x * r, m.y + _b.y * r, m.z + _b.z * r, -_b.x * r / t, -_b.y * r / t, -_b.z * r / t, t, 0.10, 0.05, 0.01, 0, 12, 5.2, 4.2); } this.fx.sparks.glow(m, 3 + k * 8 + rand(1.5), [1.3, 0.55 + k * 0.2, 0.42 + k * 0.2], 0.05); if (k > 0.3) this.fx.sparks.glow(m, 1.2 + k * 2.4, [4.56, 3.404, 4.5], 0.04); this.fx.light(_c.copy(m).addScaledVector(p.aimDir, 9), ION, 1.2 + k * 3, 0.1, 110); this.fx.warp.heat(m, 6 + k * 14, 0.02 * k); }
      if (k >= 1 && !A.full) { A.full = true; this.fx.sparks.star(m, 60, [4.18, 1.84, 1.584], 0.3); this.au.play('ready'); this.rig.shake(0.3); } if ((!inp || !inp.held('KeyE')) && A.s > 0.26) this.fireCannon(A, k);
    } else if (A.st === 'fire') {
      const t = A.s / A.dur, m = this.muzzle(A.m); _a.subVectors(this.aim, m).normalize(); A.dir.lerp(_a, 1 - Math.exp(-3.6 * dt)).normalize(); p.aimDir.copy(A.dir); const len = A.dir.y < -0.004 ? Math.min(3400, m.y / -A.dir.y) : 3400, k = smooth(0, 0.05, t) * (1 - smooth(0.82, 1, t)), r = A.r * (0.72 + 0.28 * k) * (t > 0.82 ? 1 - smooth(0.82, 1, t) * 0.8 : 1); this.beam.set(m, A.dir, len, r, k * 1.05); A.recoil = 2.2 * k; A.hot = k * 0.7;
      this.fx.cap(0, _c.copy(m).addScaledVector(A.dir, 42), _b.copy(m).addScaledVector(A.dir, Math.min(len, 1500)), 80 + A.r * 18, [ION[0] * 15 * k, ION[1] * 15 * k, ION[2] * 15 * k]); this.fx.sparks.glow(m, r * 2.4, [0.997, 0.46, 0.378], 0.05); this.rig.shake(dt * (1.6 + A.k * 2.8)); p.vel.addScaledVector(A.dir, -(p.grounded ? 30 : 70 + 75 * A.k) * dt); A.tick -= dt; if (A.tick <= 0) { A.tick = 0.05; this.beamHit(A, m, A.dir, len, r, 'cannon', 19 + A.k * 15); }
      if (t >= 1) { this.beam.hide(); A.st = 'cool'; A.s = 0; A.recoil = 0; this.au.play('vent'); for (let i = 0; i < 10; i++) this.fx.smoke.add(m.x, m.y, m.z, rand(-14, 14), rand(2, 16), rand(-14, 14), { life: rand(0.8, 1.6), s0: 1, s1: 6, a: 0.5, c: [0.7, 0.72, 0.75], k: 1, drag: 2.6, rise: 4 }); this.aftermath(A.trail, 'cannon'); p.camFov = 0; }
    } else { A.w = 1 - smooth(0.15, 0.4, A.s); A.hot = 0; if (A.s > 0.22) A.gun = false; if (A.s > 0.4 || (inp && inp.held('ShiftLeft'))) this.end(); }
  }
  fireCannon(A, k) {
    A.st = 'fire'; A.s = 0; A.k = k; A.dur = 0.45 + k * 1.5; A.r = 2.4 + k * 5.6; A.m = V3(); A.dir = this.p.aimDir.clone(); A.tick = 0; A.trail = []; A.move = 0.12; A.drag = 60; const m = this.muzzle(A.m); this.chSnd?.stop(); this.chSnd = null; this.p.camPull = 14 * k; this.au.play(k > 0.6 ? 'beamBig' : 'beam', null, 1, A.dur); if (k > 0.6) { this.g.caption('贯星', 'STAR PIERCER'); this.g.hitstop(0.05); this.g.flash([1, 0.86, 0.84], 0.45 * k, 0.16); this.g.expose(0.45 * k); }
    this.rig.fovKick += 10 + 16 * k; this.rig.kick += 12 * k; this.rig.shake(0.4 + k * 0.5); this.fx.warp.shock(m, 5, 60 + k * 90, 0.6, 0.04 + k * 0.03); this.fx.shells.spawn(m, 3, 16 + k * 26, 0.3, [4.75, 2.024, 1.8]); for (let i = 0; i < 1 + k * 3; i++) this.fx.after(i * 0.03, () => this.fx.vapor(_a.copy(m).addScaledVector(A.dir, 12 + i * 34).clone(), A.dir, (16 + k * 26) * (1 - i * 0.15), 18, 0.4)); if (this.p.pos.y - this.p.floor < 40) this.fx.ring({ x: this.p.pos.x, y: this.p.floor + 1, z: this.p.pos.z }, 24, 18, 3.2);
  }
  beamHit(A, m, dir, len, r, kind, s) {
    const e = _d.copy(m).addScaledVector(dir, len).clone(), a = _c.copy(m).addScaledVector(dir, 14).clone(), hits = [], n = this.city.damageCapsule(a, e, r + 1.5, { force: 120, hits }), k = this.tg.line(m, dir, len, r, 2.4, kind), l = this.lm.hurt((x, y, z) => { const t = clamp(_a.set(x, y, z).sub(m).dot(dir), 0, len); return Math.hypot(x - m.x - dir.x * t, y - m.y - dir.y * t, z - m.z - dir.z * t) - r; }, 0.8); if (n || k || l) this.g.gain(kind, n * 0.8 + k * 8 + l);
    for (let i = 0; i < Math.min(3, hits.length); i++) this.fx.explosion(pick(hits), rand(0.7, 1.25) * s, { quiet: true }); for (const h of hits) if (A.trail.length < 90 && Math.random() < 0.4) A.trail.push(h); if (n) this.au.play('crumble', hits[0]);
    if (dir.y < 0 && len < 3390) { if (this.city.isSea(e.x, e.z)) this.fx.splash(e, s * 1.8); else { this.fx.dmg?.stamp(e.x, e.z, r * 2.6, 1, 0, 1, 1); this.fx.explosion(_a.copy(e).setY(2).clone(), s * 1.3, { quiet: true, fire: 0.3 }); A.trail.push(e.clone().setY(3)); } }
    for (let d = 0; d < Math.min(len, 1600); d += r * 3) { _a.copy(m).addScaledVector(dir, d); if (_a.y < 90) this.fx.dmg?.stamp(_a.x, _a.z, r * 5, _a.y < r * 2.6 ? 0.9 : 0, 1, 0, _a.y < r * 2.6 ? 1 : 0); if (_a.y < r * 2 && Math.random() < 0.2) this.fx.dust({ x: _a.x, y: 1, z: _a.z }, r * 1.8, 1); }
  }
  // 光束扫过的轨迹稍后依次殉爆
  aftermath(T, kind) { const o = this.p.pos; T.sort((a, b) => a.distanceToSquared(o) - b.distanceToSquared(o)); T.slice(0, 40).forEach((q, i) => this.fx.after(0.14 + i * 0.026, () => { this.fx.explosion(q, rand(24, 42)); if (i % 3 === 0) this.hit(q, 15, kind, { force: 90 }); })); }

  // ================= 重爆弹「陨星」 =================
  startMeteor() { this.st.move('meteor'); this.cd.meteor = COOL.meteor; this.begin('meteor', { wings: true, st: 'wind', s: 0, pose: ACT.cannon, gun: true, move: 0.5, stiff: 320, zeta: 0.8, leanK: 0.3, w: 1 }); this.au.play('gunUp'); }
  meteor(A, dt) {
    const p = this.p; A.s += dt; A.yaw = this.rig.yaw; p.aimDir.subVectors(this.aim, this.muzzle(_a)).normalize(); p.camSide = 14;
    if (A.st === 'wind') { this.fx.sparks.glow(this.muzzle(_b), 3 + A.s * 16, [7, 3, 1], 0.05); if (A.s > 0.34) { A.st = 'cool'; A.s = 0; const m = this.muzzle(V3()), d = p.aimDir.clone(); this.rounds.push({ p: m, d, v: 430, t: 0, tr: this.fx.smokeTrails.create({ width: 1.5, grow: 7, color: [0.4, 0.38, 0.36], life: 2.6, minDist: 8 }) }); A.recoil = 5; this.fx.explosion(m, 9, { quiet: true, air: true, fire: 0 }); this.fx.vapor(m, d, 22, 18, 0.4); this.fx.warp.shock(m, 4, 70, 0.45, 0.05); this.au.play('shell'); this.rig.shake(0.6); this.rig.kick += 14; this.rig.fovKick += 8; p.vel.addScaledVector(d, -60); this.g.caption('陨星', 'METEOR'); } }
    else { A.recoil = damp(A.recoil, 0, 9, dt); A.w = 1 - smooth(0.25, 0.5, A.s); if (A.s > 0.3) A.gun = false; if (A.s > 0.5) this.end(); }
  }
  updateRounds(dt) {
    for (let i = this.rounds.length - 1; i >= 0; i--) { const r = this.rounds[i]; r.t += dt; r.v = Math.min(760, r.v + 260 * dt); r.d.y -= 0.02 * dt; r.d.normalize(); const step = r.v * dt, n = Math.ceil(step / 6); let hit = r.t > 5.5; for (let k = 0; k < n && !hit; k++) { r.p.addScaledVector(r.d, step / n); hit = r.p.y < 1 || (r.p.y < 640 && (this.city.hit(r.p.x, r.p.y, r.p.z) >= 0 || this.lm.inside(r.p.x, r.p.y, r.p.z))) || this.tg.list.some((t) => t.on && t.fall < 0 && t.p.distanceToSquared(r.p) < (t.r + 6) ** 2); }
      this.fx.smokeTrails.push(r.tr, r.p.x, r.p.y, r.p.z); this.fx.bolts.put(r.p, r.d, 26, 1.7, ROUND); this.fx.light(r.p, [1, 0.5, 0.2], 14, 0.1, 160); if (hit) { this.rounds.splice(i, 1); this.fx.smokeTrails.end(r.tr); this.detonate(r.p.clone(), 92, 380, 'meteor'); } }
  }
  // 大范围爆轰：先抹掉爆心，再由近及远掏空周边楼基
  detonate(p, R, reach, kind, o = {}) {
    p.y = Math.max(3, p.y); const near = 1 - smooth(300, 1500, p.distanceTo(this.p.pos)); this.fx.bigBlast(p, R, o); this.g.flash([1, 0.93, 0.82], 0.35 + near * 0.45, 0.28); this.g.expose(0.35 + near * 0.35); this.g.hitstop(0.06); this.g.slowmo(0.7, 0.45); this.rig.fovKick += 10 + near * 10; this.hit(p, R * 0.74, kind, { dmg: 14, force: 150, tr: R * 1.7 });
    const N = 12, Rt = R * 0.74; for (let i = 1; i <= N; i++) this.fx.after(i * reach / N / 400, () => { const a = Rt + (reach - Rt) * (i - 1) / N, b = Rt + (reach - Rt) * i / N, k = 1 - i / (N + 1), C = this.city, O = C.o; this.fx.dmg?.stamp(p.x, p.z, b * 1.5, 0, 1); let n = 0, m = 0; for (const h of C.near(p.x, p.z, b, []).slice()) { const dx = O.x[h] - p.x, dz = O.z[h] - p.z, d = Math.hypot(dx, dz); if (d < a - 6 || d > b || Math.random() > k * 1.25 + 0.05 || m > 30) continue; m++; const t = Math.min(0.45, 14 / (d + 1)), q = V3(O.x[h] - dx * t, clamp(p.y * 0.3, 5, 26), O.z[h] - dz * t); n += C.damageSphere(q, 7 + 13 * k, { force: 70, heat: i < 4 }); if (m % 5 === 0) this.fx.dust(q, 13, 2); } if (n) this.g.gain(kind, n * 0.2); });
  }

  // ================= 大招「天穿」 =================
  startUlt() {
    const p = this.p, f = this.rig.dir.clone(); this.st.energy = 0; this.st.move('ult'); this.locks.length = 0; if (p.pos.y - (p.floor ?? 0) < 60) p.vel.y = 90; this.begin('ult', { wings: true, ownVel: true, st: 0, pose: ACT.ultA, stiff: 150, zeta: 0.8, leanK: 0, yaw: Math.atan2(f.x, f.z), dir: f, move: 0, tick: 0, trail: [], c: V3(), rot: 0, bit0: p.mech.bits.map(() => ({ p: V3(), q: new THREE.Quaternion() })) }); p.grounded = false; this.g.ultStart(); this.au.play('ultStart'); this.g.caption('天穿', 'HEAVEN PIERCER', 'big'); this.g.flash([1, 1, 1], 0.5, 0.3);
  }
  ult(A, dt) {
    const p = this.p, t = A.t, fx = this.fx, c = p.center(A.c), f = A.dir; p.vel.multiplyScalar(Math.exp(-3.5 * dt)); if (t < 0.9 && p.pos.y - p.floor < 90) p.vel.y = 60; const fh = V3(Math.sin(A.yaw), 0, Math.cos(A.yaw)), rt = V3(-fh.z, 0, fh.x); this.ultK = smooth(0, 0.6, t) * (1 - smooth(6.4, 7.4, t));
    const T1 = 1.25, T2 = 2.75, T3 = 3.1, T4 = 6.0, T5 = 9.2; if (t < T3) { f.lerp(this.rig.dir, 1 - Math.exp(-5 * dt)).normalize(); A.yaw = Math.atan2(f.x, f.z); if (Math.random() < 0.8) for (let i = 0; i < 3; i++) { const a = rand(TAU), r = rand(8, 80); fx.sparks.add(c.x + Math.cos(a) * r, c.y - rand(10, 40), c.z + Math.sin(a) * r, 0, rand(24, 80), 0, rand(0.5, 1.1), 0.08, 0.09, 0.2, 0, 12, 5.2, 4.2); } }
    A.throttle = t < T4 ? 0.9 : 0; A.hot = smooth(0.2, 1, t) * (1 - smooth(T4, T4 + 0.6, t));
    // ---- 翼刃脱离，在前方组成六瓣炮膛 ----
    const bits = p.mech.bits, det = T1 * 0.72, gather = easeOut((t - det) / 0.75, 3), back = smooth(T4 + 2.0, T4 + 2.8, t), R = 13 + 9 * smooth(T3, T3 + 0.3, t) + Math.sin(t * 30) * 0.4 * smooth(T2, T3, t); A.rot += dt * lerp(1.5, t > T2 ? 13 : 6, smooth(det, T2, t)); const C = V3().copy(c).addScaledVector(f, 34 + 10 * smooth(T3, T3 + 0.2, t));
    if (t > det && !A.det && !A.done) { A.det = true; p.wingHide = 1; this.au.play('bits'); this.rig.shake(0.3); bits.forEach((b, i) => { const M = p.mech.bones[p.tips[i].n].matrixWorld; A.bit0[i].p.setFromMatrixPosition(M); M.decompose(_a, A.bit0[i].q, _s); b.visible = true; fx.sparks.glow(A.bit0[i].p, 6, [8.55, 3.68, 3.24], 0.16); }); }
    if (A.det) {
      const rr = V3().crossVectors(f, UP).normalize(), uu = V3().crossVectors(rr, f); bits.forEach((b, i) => { const a = A.rot + i / 6 * TAU, ra = V3().copy(rr).multiplyScalar(Math.cos(a)).addScaledVector(uu, Math.sin(a)), tn = V3().crossVectors(f, ra), nf = V3().copy(f).negate(); _m.makeBasis(tn, nf, V3().crossVectors(tn, nf)); const q = _q.setFromRotationMatrix(_m).clone(), pos = C.clone().addScaledVector(ra, R).addScaledVector(f, -8); b.position.lerpVectors(A.bit0[i].p, pos, gather); b.quaternion.slerpQuaternions(A.bit0[i].q, q, gather); if (back > 0) { b.position.lerp(_b.setFromMatrixPosition(p.mech.bones[p.tips[i].n].matrixWorld), back); p.mech.bones.pack.getWorldQuaternion(_q2); b.quaternion.slerp(_q2, back); } b.scale.setScalar(1.35); if (t > T1 && t < T4) { fx.sparks.glow(_b.copy(b.position).addScaledVector(f, 13), 4.5, [7.6, 2.76, 2.88], 0.05); if (t < T3 && Math.random() < 0.4) fx.bolts.put(_b, f, 0, 0, BOLT, 0); } });
      if (back >= 1) { bits.forEach((b) => { b.visible = false; }); p.wingHide = 0; A.det = false; A.done = true; }
    }
    // ---- 分镜 ----
    if (t < T1) { const k = t / T1; A.pose = ACT.ultA; this.rig.cine = { snap: t < 0.05, pos: c.clone().addScaledVector(fh, lerp(34, 25, k)).addScaledVector(rt, lerp(-15, 2, k)).addScaledVector(UP, lerp(-10, 2, k)), look: c.clone().addScaledVector(UP, 3).addScaledVector(rt, 6), fov: 44, roll: lerp(0.16, -0.05, k) }; if (t > 0.5 && !A.eye) { A.eye = true; p.boneWorld('head', 0, 0.9, 1.1, _b); fx.sparks.star(_b, 15, [8.55, 4.232, 3.24], 0.45); this.au.play('ready'); } }
    else if (t < T2) {
      const k = (t - T1) / (T2 - T1), e = easeIn(k, 1.5); A.pose = ACT.ultB; A.stiff = 120; this.rig.cine = { snap: t - T1 < 0.05, pos: c.clone().addScaledVector(fh, lerp(-38, -66, k)).addScaledVector(rt, lerp(34, 48, k)).addScaledVector(UP, lerp(-12, -4, k)), look: c.clone().addScaledVector(f, 30), fov: lerp(54, 66, k), roll: -0.08 }; fx.sparks.glow(C, 6 + e * 26 + rand(3), [1.2, 0.46, 0.75 + e * 0.3], 0.05); fx.sparks.glow(C, 2 + e * 6, [3.4, 3.8, 4.8], 0.04); fx.light(C, [0.6, 0.7, 1], 3 + e * 10, 0.12, 420); fx.warp.heat(C, 14 + e * 44, 0.04 * e); this.rig.shake(dt * (0.6 + e * 1.8));
      for (let i = 0; i < 6; i++) { _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); const r = rand(30, 100), l = 0.32; fx.sparks.add(C.x + _b.x * r, C.y + _b.y * r, C.z + _b.z * r, -_b.x * r / l, -_b.y * r / l, -_b.z * r / l, l, 0.15, 0.06, 0.01, 0, i % 3 ? 13 : 7, i % 3 ? 5.4 : 2.4, i % 3 ? 3.4 : 11); } if ((A.rg = (A.rg || 0) - dt) < 0) { A.rg = lerp(0.3, 0.09, k); fx.warp.shock(C, 80, 6, 0.4, 0.03, 0.3); }
    } else if (t < T3) { const k = (t - T2) / (T3 - T2); if (!A.hush) { A.hush = true; this.au.hush(T3 - T2 + 0.05); this.g.hush(T3 - T2); } fx.sparks.glow(C, lerp(12, 2.5, k), [3.4, 3.8, 4.8], 0.04); this.rig.cine = { snap: k < 0.15, pos: c.clone().addScaledVector(rt, 150).addScaledVector(fh, 46).addScaledVector(UP, 6), look: c.clone().addScaledVector(fh, 46), fov: 48, roll: 0 }; }
    else if (t < T4 + 0.25) {
      if (!A.fired) { A.fired = true; this.au.play('ultBeam', null, 1, T4 - T3); this.g.flash([1, 0.93, 0.93], 0.9, 0.3); this.g.expose(0.6); this.g.hitstop(0.10); this.rig.shake(1); this.rig.fovKick += 30; fx.warp.shock(C, 10, 340, 1.1, 0.09); fx.shells.spawn(C, 8, 90, 0.5, [5.7, 2.576, 2.4]); for (let i = 0; i < 5; i++) fx.after(i * 0.045, () => fx.vapor(C.clone().addScaledVector(f, i * 70), f, 74 - i * 9, 26, 0.5)); }
      const k = (t - T3) / (T4 - T3), on = smooth(0, 0.04, k) * (1 - smooth(0.93, 1.08, k)), r = lerp(9, 24, smooth(0, 0.22, k)) * (k > 0.9 ? 1 - smooth(0.9, 1.08, k) : 1) + Math.sin(t * 60) * 0.4; p.camPull = 48; p.camSide = 38; p.camUp = 22; p.camFov = 12;
      if (t < T3 + 1.0) { const q = t - T3; this.rig.cine = { snap: q < 0.05, pos: c.clone().addScaledVector(rt, 260 - q * 20).addScaledVector(fh, 130 + q * 60).addScaledVector(UP, 84), look: c.clone().addScaledVector(f, 200), fov: 62, roll: -0.05 }; } else if (!A.back) { A.back = true; this.rig.cine = null; this.rig.cineW = 0; this.rig.shake(0.5); } f.lerp(this.rig.dir, 1 - Math.exp(-1.5 * dt)).normalize(); A.yaw = Math.atan2(f.x, f.z);
      const len = f.y < -0.004 ? Math.min(3800, C.y / -f.y) : 3800; A.end = C.clone().addScaledVector(f, Math.min(len, 1100)); this.ultBeam.set(C, f, len, Math.max(0.1, r), on * 1.05); fx.cap(0, _c.copy(C).addScaledVector(f, 70), _b.copy(C).addScaledVector(f, Math.min(len, 2200)), 420, [27 * on, 14 * on, 15 * on]); fx.sparks.glow(C, r * 2, [1.045, 0.506, 0.525], 0.05); this.rig.shake(dt * 3.4); A.tick -= dt; if (A.tick <= 0 && on > 0.3) { A.tick = 0.06; this.beamHit(A, C, f, len, r, 'ult', 44); }
    } else {
      this.ultBeam.hide(); p.camSide = undefined; p.camUp = 0; p.camPull = 50 * (1 - smooth(T5 - 1, T5, t)); p.camFov = 10; A.w = 1 - smooth(T4 + 0.6, T4 + 1.2, t); if (!A.final) { A.final = true; const e = A.end; e.y = clamp(e.y, 6, 60); this.detonate(e, 175, 720, 'ult', { shell: [2.4, 1.6, 4.6], nova: true }); this.aftermath(A.trail, 'ult'); }
      const q = t - T4 - 0.25, e = A.end; if (t < T5 - 0.4) this.rig.cine = { snap: q < 0.05, pos: V3(e.x, 0, e.z).addScaledVector(fh, -860 - q * 40).addScaledVector(rt, 560 + q * 24).addScaledVector(UP, 430 + q * 14), look: V3(e.x, 130 + q * 46, e.z), fov: 54, roll: 0.02 }; else if (this.rig.cine) { this.rig.cine = null; this.rig.cineW = 0; } if (t >= T5) { bits.forEach((b) => { b.visible = false; }); p.wingHide = 0; this.ultK = 0; this.rig.cine = null; this.end(); this.g.ultEnd(); }
    }
  }
}
