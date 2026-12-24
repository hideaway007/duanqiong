// 玩家机体：飞行物理 + 姿态选择 + 推进器特效。攻击动作由 combat 通过 action 字段接管。
import * as THREE from 'three';
import { FLY, SEA_Y, EDGE, CEILING } from '../config.js';
import { clamp, damp, lerp, smooth, wrapPi, rand, DEG } from '../util.js';
import { assemble, WINGS } from './kit.js';
import { XUAN } from './xuan.js';
import { LIU } from './liu.js';
import { BAI } from './bai.js';
import { Poser } from './pose.js';
import { forged } from './forge.js';
import { Flames } from '../fx/light.js';
import { G } from '../gfx/core.js';

const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _q2 = new THREE.Quaternion(), ZERO = new THREE.Vector3();

// 喷口：[关节, 局部位置, 喷射方向欧拉角(度), 粗细, 组]
const ZM = new THREE.Matrix4().makeScale(0, 0, 0);
// 可以选择的机体，顺序就是按键 1、2、3
export const MECHS = [XUAN, LIU, BAI];

export class Player {
  constructor(scene, fxScene, fx, city, first = null) {
    this.fx = fx; this.city = city; this.scene = scene; this.mechs = [];
    MECHS.forEach((_, i) => { if (first === null || first === i) this.install(i); });
    this.flames = new Flames(fxScene, Math.max(...MECHS.map((d) => d.noz.length)));
    this.pos = new THREE.Vector3(0, 60, 0); this.vel = new THREE.Vector3(); this.yaw = 0.5; this.grounded = false; this.boostK = 0; this.boosting = false; this.dashT = 0; this.bank = 0; this.lean = 0; this.roll = 0; this.spin = 0;
    this.phase = 0; this.jumpT = 0; this.landT = 0; this.air = 1; this.bob = 0; this.thrust = 0; this.brakeT = 0; this.moveL = new THREE.Vector3(); this.throttle = { main: 0, leg: 0, side: 0, front: 0, back: 0, wing: 0, jet: 0, core: 0 }; this.jetK = 0; this.wk = 0; this.twirl = 0; this.glt = 0; this.lit = 0;
    this.action = null; this.stiff = 90; this.locked = false; this.offs = { gun: 0, rifle: 0 }; this.boostT = 0; this.cruise = FLY.boost; this.hot = 0; this.aimDir = new THREE.Vector3(0, 0, 1); this.smashCool = 0; this.wingHide = 0; this.squash = 0;
    this.tips = WINGS.map((n, i) => ({ n, L: 1, s: i < 3 ? 1 : -1, tr: null })); this.mi = -1; this.setMech(first ?? 0);
    this.onSmash = null; this.audio = null; this.cam = null;
  }
  install(i) {
    const d = MECHS[i], m = assemble(this.scene, d, d.forged ? forged(d.id) : null);
    m.poser = new Poser(m.allBones, d.poses); m.show(false);
    this.mechs[i] = m;
  }
  // 换机体：骨架、姿态、喷口、配色一起换，位置和速度保持不变
  setMech(i) {
    if (i === this.mi) return; this.mech?.show(false); this.mi = i; const m = this.mech = this.mechs[i], d = this.def = m.def; m.show(true); this.poser = m.poser; this.poser.begin(); this.poser.add(d.poses[this.grounded ? 'stand' : 'hover'], 1); this.poser.snap(); this.tips.forEach((t, k) => { t.L = d.wingL[k % 3]; if (t.tr) { this.fx.trails.end(t.tr); t.tr = null; } }); this.jetK = 0; this.wk = 0; this.offs.gun = this.offs.rifle = 0; this.wingHide = 0; this.gunOn = false; this.flames.tint(d.flame); G.engC.value.set(...d.eng); this.fx.barC = d.dash.bars;
  }
  boneWorld(n, x, y, z, o) { return o.set(x, y, z).applyMatrix4(this.mech.bones[n].matrixWorld); }
  center(o = new THREE.Vector3()) { return o.set(this.pos.x, this.pos.y + 11, this.pos.z); }

  update(dt, inp, rig) {
    const a = this.action, free = !a || a.move !== undefined ? 1 : 0, mk = a ? (a.move ?? 0) : 1;
    // ---- 输入 → 期望速度 ----
    const lift = inp?.stick?.lift; // 连续触控量；未接管时保留原本的键鼠与镜头俯仰
    let ix = 0, iz = 0, iy = 0, boost = false;
    if (inp) {
      ix = (inp.held('KeyA') ? 1 : 0) - (inp.held('KeyD') ? 1 : 0); iz = (inp.held('KeyW') ? 1 : 0) - (inp.held('KeyS') ? 1 : 0); if (inp.stick) { ix -= inp.stick.x; iz -= inp.stick.y; }
      iy = lift ?? ((inp.held('Space') ? 1 : 0) - (inp.held('KeyC') ? 1 : 0)); boost = inp.held('ShiftLeft') || inp.held('ShiftRight');
    }
    const cy = rig.yaw; _f.set(Math.sin(cy), 0, Math.cos(cy)); _r.set(Math.cos(cy), 0, -Math.sin(cy)); // _r 指向机体左侧
    const mv = _v.set(0, 0, 0).addScaledVector(_f, iz).addScaledVector(_r, ix); if (mv.lengthSq() > 1) mv.normalize();
    // 水下按开火键：先冲出水面再打
    if (this.sub && inp && ['M0', 'M2', 'KeyQ', 'KeyE', 'KeyG', 'KeyF', 'KeyR'].some((k) => inp.held(k))) this.breach = true; if (!this.dive) this.breach = false; if (this.breach) { iy = 1; boost = false; }
    this.moveL.set(ix, iy, iz);
    const moving = mv.lengthSq() > 0.01;

    if (!this.locked) {
      // ---- 急闪 / 极速 ----
      // 触屏急闪独立于摇杆极速，已经在高速飞行时也能再闪一次。
      const dash = inp?.take('TouchDash', 0.15) && !this.breach && this.dashT <= 0;
      const want = (boost || dash) && free && (!a || a.boost);
      if (want && (!this.boosting || dash)) {
        this.boosting = true; this.dashT = FLY.dashTime;
        const d = this.dashDir = new THREE.Vector3();
        if (moving || iy) { d.copy(mv); if (lift == null && iz > 0 && !this.grounded) d.y = Math.sin(rig.pitch) * iz; d.y += iy * 0.9; d.normalize(); } else rig.forward(d);
        if (this.grounded && d.y < 0.1) d.y = 0;
        this.vel.addScaledVector(d, FLY.dash * 0.55); rig.fovKick += 13; rig.shake(0.22); this.dashFx(d); if (this.def.fold && this.jetK < 0.4) this.twirl = 1; this.glt = 1;
      }
      // 持续推进一段时间后突破音障，进入高速巡航，方便横穿整个东京
      if (want) { this.boostT += dt; if (this.boostT > FLY.sonicAfter) { this.cruise = Math.min(FLY.sonic, this.cruise + FLY.sonicAccel * dt); if (!this.sonic && this.vel.length() > 335) this.boom(rig); } } else { this.boostT = 0; this.cruise = damp(this.cruise, FLY.boost, 4, dt); } if (this.sonic && this.vel.length() < 300) this.sonic = false;
      if (!want) { if (this.boosting && this.vel.length() > 130) { this.brakeT = 0.42; const c = this.center(new THREE.Vector3()); if (this.def.fold) { this.glt = 0.8; this.twirl = -0.5; this.fx.bars(c, 9, 8, 0.24); } this.fx.sparks.glow(c, 15, this.def.dash.b, 0.14); } this.boosting = false; }
      this.dashT = Math.max(0, this.dashT - dt);
      const tgt = _w.set(0, 0, 0); let acc;
      if (this.boosting) {
        if (moving) { tgt.copy(mv); if (lift == null && iz > 0 && (!this.grounded || rig.pitch > 0.12)) { const c = Math.cos(rig.pitch); tgt.multiplyScalar(c); tgt.y = Math.sin(rig.pitch); } }
        else if (!iy) rig.forward(tgt);
        tgt.y += iy * 0.75; if (this.grounded && tgt.y < 0.12) tgt.y = 0; tgt.normalize().multiplyScalar(this.dashT > 0 ? FLY.dash : this.cruise); acc = this.dashT > 0 ? 4200 : FLY.boostAccel;
      } else if (this.grounded) { tgt.copy(mv).multiplyScalar(FLY.walk * mk); acc = FLY.walkAccel; }
      else { tgt.copy(mv).multiplyScalar(FLY.air * mk); tgt.y = iy * (iy > 0 ? FLY.rise : FLY.sink) * mk; acc = moving || iy ? FLY.airAccel : 105 + this.vel.length() * 1.1; }
      if (this.sub) { tgt.multiplyScalar(this.breach ? 1.9 : 0.72); acc *= this.breach ? 2.6 : 0.8; }
      if (a?.drag !== undefined) acc = a.drag;
      if (!(a && a.ownVel)) { _v.subVectors(tgt, this.vel); const l = _v.length(), st = acc * dt; if (l > st) _v.multiplyScalar(st / l); this.vel.add(_v); }
      // ---- 起跳：先下蹲蓄力，再弹起 ----
      if (this.grounded && inp && !a && (inp.take('Space', 0.12) || (lift > 0.1 && !(this.jumpT > 0)))) this.jumpT = 0.11;
      if (this.jumpT > 0) {
        this.jumpT -= dt;
        if (this.jumpT <= 0) { this.grounded = false; this.vel.y = FLY.jump * 1.75; this.airT = 0; this.fx.ring(this.pos, 11, 14, 3.2); this.fx.warp.shock(this.pos, 4, 38, 0.4, 0.02); this.audio?.play('jump', this.pos); rig.shake(0.18); }
      }
      if (this.grounded && this.vel.y > 8) this.grounded = false;
    }
    // ---- 位移与碰撞 ----
    const sp = this.vel.length(), steps = Math.max(1, Math.ceil(sp * dt / 5));
    for (let i = 0; i < steps; i++) { this.pos.addScaledVector(this.vel, dt / steps); this.collide(dt / steps, rig, sp); }
    this.limits(dt); { const s = this.dive && this.pos.y < -9; if (s !== !!this.sub) { this.sub = s; this.crossing(!s, rig); } }
    this.boostK = damp(this.boostK, this.boosting ? 1 : 0, this.boosting ? 9 : 5, dt); this.brakeT = Math.max(0, this.brakeT - dt); this.landT = Math.max(0, this.landT - dt);
    this.animate(dt, rig, moving, a);
  }

  collide(dt, rig, sp) {
    const c = this.city, p = this.pos, R = FLY.radius, smash = this.boosting && sp > 105;
    if (c.extra?.(p.x, p.y + 9, p.z)) this.onTower?.(smash);
    if (smash) {
      _v.set(p.x, p.y + 9, p.z); _w.copy(_v).addScaledVector(this.vel, 0.02); let near = false; for (const [ox, oy, oz] of PROBE) if (c.hit(p.x + ox, p.y + oy, p.z + oz) >= 0) { near = true; break; }
      if (near) { const n = c.damageCapsule(_v, _w, 8.5, { force: 70, heat: false }); if (n) this.onSmash?.(n, _v); }
    } else {
      for (const h of [2.5, 9, 15.5]) for (let k = 0; k < 8; k++) { // 沿所撞墙面的法线推出，斜墙也能顺着滑
        const a = k * Math.PI / 4, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R; if (h < 3 && this.grounded && c.hit(x, p.y + 7.2, z) < 0) continue; const b = c.hit(x, p.y + h, z); if (b < 0) continue; c.pushOut(b, _s); const l = _s.length(); if (l < 1e-4) continue; _s.multiplyScalar(1 / l); p.addScaledVector(_s, Math.min(l, 2)); const d = this.vel.dot(_s); if (d < 0) this.vel.addScaledVector(_s, -d);
      }
      if (this.vel.y > 0 && c.hit(p.x, p.y + 18.5, p.z) >= 0) this.vel.y = 0;
    }
    const fl = c.floorAt(p.x, p.z, p.y + 3.5), sea = fl < 0.1 && c.isSea(p.x, p.z); this.floor = fl; this.overSea = sea;
    if (sea || (this.dive && p.y < -1)) { // 贴着水面继续下压就潜下去；靠岸时水变浅，把机体托上来
      this.grounded = false; const dn = this.moveL.y < 0 || (this.boosting && this.vel.y < -40); if (p.y > 7) this.dive = false; if (!this.dive && sea && dn && !this.action && p.y <= SEA_Y + 2.3) { this.pressT = (this.pressT || 0) + dt; if (this.pressT > 0.28 || this.vel.y < -90) this.dive = this.depthAt(p.x, p.z) > 20; } else if (!dn) this.pressT = 0;
      const want = this.dive ? Math.min(this.depthAt(p.x, p.z), this.depthAt(p.x + this.vel.x * 0.7, p.z + this.vel.z * 0.7)) : 0; this.deep = damp(this.deep || 0, want, want < (this.deep || 0) ? 5 : 12, dt); const lo = SEA_Y + 2.2 - this.deep; if (p.y < lo) { p.y = lo; if (this.vel.y < 0) this.vel.y = 0; } return; }
    this.dive = false; this.deep = 0;
    if (p.y <= fl + 0.01 && this.vel.y <= 0.5) { if (smash && fl > 0.5 && this.vel.y < -30) return; if (!this.grounded) this.land(-this.vel.y, rig); p.y = fl; this.vel.y = 0; this.grounded = true; } else if (this.grounded) { if (p.y - fl > 1.2) this.grounded = false; else p.y = fl; }
  }
  // 可下潜深度：四周越开阔越深，岸边为零
  depthAt(x, z) { const c = this.city, all = (r) => { for (let k = 0; k < 8; k++) if (!c.isSea(x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r)) return false; return true; }; return !c.isSea(x, z) || !all(28) ? 0 : !all(60) ? 24 : !all(110) ? 40 : 62; }
  // 穿过水面：入水是一圈白浪，破水时掀起水柱和满屏水珠
  crossing(up, rig) {
    const v = Math.abs(this.vel.y) + Math.hypot(this.vel.x, this.vel.z) * 0.35, k = clamp(v / 150, 0.35, 1), q = new THREE.Vector3(this.pos.x, 0, this.pos.z), f = this.fx; f.splash(q, 13 + 9 * k); f.ocean?.poke(q.x, q.z, q.x, q.z, 7, up ? 1.3 : -2.6, 1); for (let i = 0; i < 7; i++) { const a = rand(6.283), r = rand(9, 26); f.after(rand(0.05, 0.4), () => f.ocean?.poke(q.x + Math.cos(a) * r, q.z + Math.sin(a) * r, q.x + Math.cos(a) * r, q.z + Math.sin(a) * r, rand(2, 4.5), rand(-1.4, 1.4), rand(0.5, 1))); } f.warp.shock(q.clone().setY(4), 5, 60 + 50 * k, 0.5, 0.028); rig.shake(0.3 + 0.3 * k); this.audio?.play('land', this.pos, 0.6 + k * 0.6);
    if (up) { this.wetK = 1; rig.fovKick += 7; this.glt = Math.max(this.glt, 0.3); const n = 70 + 60 * k | 0; for (let i = 0; i < n; i++) { const a = rand(6.283), r = rand(0, 9), h = rand(0.3, 1); f.sparks.add(q.x + Math.cos(a) * r, rand(0, 14), q.z + Math.sin(a) * r, this.vel.x * 0.5 * h + Math.cos(a) * rand(4, 30), rand(24, 92) * k + 10, this.vel.z * 0.5 * h + Math.sin(a) * rand(4, 30), rand(0.7, 1.7), rand(0.06, 0.2), 0.05, 0.6, 46, 2.6, 2.1, 1.7); } for (let i = 0; i < 12; i++) f.smoke.add(q.x + rand(-6, 6), rand(1, 10), q.z + rand(-6, 6), this.vel.x * 0.4 + rand(-14, 14), rand(16, 58) * k, this.vel.z * 0.4 + rand(-14, 14), { life: rand(0.45, 0.95), s0: 2, s1: rand(5, 11), a: rand(0.2, 0.45), c: [0.88, 0.88, 0.90], k: 1, drag: 1.6, rise: -30, f0: 0.1 }); }
    if (!up) this.onDive?.();
  }
  land(v, rig) {
    if (v < 10) return; const k = clamp((v - 20) / 160, 0, 1); this.landT = 0.32 + k * 0.45; this.landK = 0.55 + k * 0.45; this.fx.ring(this.pos, 8 + k * 16, 10 + k * 12 | 0, 2.8); rig.shake(0.2 + k * 0.5); this.audio?.play('land', this.pos, 0.5 + k);
    if (k > 0.25) { this.fx.dmg?.stamp(this.pos.x, this.pos.z, 9 + k * 16, 0.2, 0, 1, 0); this.fx.dmg?.stamp(this.pos.x, this.pos.z, 30 + k * 40, 0, 1); this.fx.warp.shock(this.pos, 5, 40 + k * 60, 0.55, 0.03); for (const c of this.fx.traffic?.blast(this.pos, 14 + k * 26) || []) this.fx.debris.car(c, this.pos, 0.5 + k); }
    if (this.floor > 1 && k > 0.2) this.city.damageSphere(_v.copy(this.pos).addScaledVector(UP, -3), 2 + k * 8, { force: 20, heat: false });
  }
  limits(dt) {
    const p = this.pos, M = this.city.M, X = M.HX + EDGE, Z = M.HZ + EDGE; for (const [k, L] of [['x', X], ['z', Z]]) if (Math.abs(p[k]) > L) p[k] -= Math.sign(p[k]) * (Math.abs(p[k]) - L) * Math.min(1, 6 * dt); this.edge = Math.abs(p.x) > X - 60 || Math.abs(p.z) > Z - 60;
    if (p.y > CEILING) { p.y = damp(p.y, CEILING, 3, dt); if (this.vel.y > 0) this.vel.y *= 0.9; } if (!Number.isFinite(p.x + p.y + p.z)) { p.set(0, 200, 0); this.vel.set(0, 0, 0); }
  }
  // 变形爆闪：白粉色光爆、横向闪断光条、径向冲击
  dashFx(d) { const c = this.center(new THREE.Vector3()), k = d.clone().negate(), D = this.def.dash, m = (v, q) => v.map((x) => x * q); this.fx.sparks.glow(c, 17, D.a, 0.2); this.fx.sparks.glow(c, 7, D.b, 0.13); this.fx.sparks.star(c, 34, D.c, 0.26); for (let i = 0; i < 5; i++) this.fx.ray(c, k, 0.55, rand(60, 150), rand(1.2, 3.4), m(D.c, 0.85), rand(0.16, 0.34)); this.fx.bars(c, 24, 8, 0.34); this.fx.burst(c, 26, 170, m(D.c, 3.6), k, 0.5, 0.10, 0.5); this.fx.vapor(c, d, 15, 12, 0.3); this.fx.warp.shock(c, 5, 74, 0.42, 0.034); this.fx.light(c, this.def.eng, 4, 0.34, 150); this.audio?.play('dash', this.pos); this.onMorph?.(); const h = this.pos.y - (this.floor ?? 0); if (h < 26) { if (this.overSea) { this.fx.splash(_w.set(this.pos.x, 0, this.pos.z).clone(), 20); this.fx.ocean?.poke(this.pos.x, this.pos.z, this.pos.x, this.pos.z, 13, -3.2, 1); } else if (h < 14) this.fx.ring(_w.set(this.pos.x, this.floor, this.pos.z), 14, 14, 3.2); } }
  // 突破音障：锥形水汽、冲击波，低空飞过时沿途震碎玻璃
  boom(rig) { this.sonic = true; const c = this.center(new THREE.Vector3()), d = this.vel.clone().normalize(); this.fx.vapor(c, d, 34, 30, 0.55); this.fx.vapor(c.clone().addScaledVector(d, -14), d, 24, 22, 0.4); this.fx.warp.shock(c, 8, 170, 0.8, 0.05); rig.shake(0.5); rig.fovKick += 12; this.audio?.play('sonic', this.pos); }

  animate(dt, rig, moving, a) {
    const v = this.vel, P = this.poser, cy = rig.yaw, hs = Math.hypot(v.x, v.z);
    // 朝向：地面自由移动时面向移动方向，其余时候面向镜头方向
    let ty = cy; if (this.grounded && moving && !a && !this.boosting) ty = Math.atan2(v.x, v.z); else if (this.grounded && !moving && !a) ty = this.yaw;
    if (a?.yaw !== undefined) ty = a.yaw;
    const dy = wrapPi(ty - this.yaw), tr = a ? 22 : this.boosting ? 11 : 8; this.yaw += dy * (1 - Math.exp(-tr * dt));
    // 机体坐标系下的速度，用来决定倾斜
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), fw = v.x * s + v.z * c, lf = v.x * c - v.z * s;
    this.fwd = fw; this.air = damp(this.air, this.grounded ? 0 : 1, this.grounded ? 14 : 9, dt);
    const bk = this.boostK, brake = smooth(0, 0.25, this.brakeT), ak = a ? (a.leanK ?? 0.35) : 1;
    let lean = 0, roll = 0;
    if (this.grounded && !this.boosting) lean = clamp(fw / FLY.walk, -1, 1) * 13;
    else { lean = clamp(fw / FLY.air, -1, 1) * 24 * (1 - bk) + clamp(fw / FLY.boost, -1, 1) * (58 + 26 * this.jetK) * bk - brake * 34; roll = clamp(lf / FLY.air, -1, 1) * -20 * (1 - bk) + clamp(lf / FLY.boost, -1, 1) * -48 * bk; if (bk > 0.3) lean -= clamp(v.y / FLY.boost, -1, 1) * 44 * Math.max(0, Math.sign(fw)) * bk; }
    roll += clamp(-dy * 1.0, -0.6, 0.6) * 40 * (0.3 + bk);
    lean = lean * ak + (a?.lean ?? 0); roll = roll * ak + (a?.roll ?? 0);
    this.lean = damp(this.lean, lean, a ? 16 : 7.5, dt); this.roll = damp(this.roll, roll, 7, dt); this.bank = clamp(this.roll / 45, -1, 1);

    // 折叠成飞行形态；一旦要用手臂开火就立刻展开上身
    const wj = this.def.fold && this.boosting && !(a?.pose && (a.w ?? 1) > 0.3) ? 1 : 0; this.jetK = damp(this.jetK, wj, wj ? 11 : 9, dt); const jk = this.jetK; this.twirl *= Math.exp(-dt * 6.5); this.glt = Math.max(0, this.glt - dt * 4.2); this.lit = Math.max(0, this.lit - dt * 9);
    // ---- 基础姿态混合 ----
    const PZ = this.def.poses; P.begin(); this.bob += dt;
    const g = 1 - this.air, up = clamp(v.y / 55, 0, 1), dn = clamp(-v.y / 60, 0, 1), fly = smooth(12, 60, hs);
    if (g > 0.01) {
      const run = smooth(3, 24, hs) * (1 - bk), cr = this.jumpT > 0 ? 0.85 : smooth(0, 0.32, this.landT) * (this.landK || 1), st = g * (1 - cr);
      P.add(PZ.crouch, g * cr); P.add(PZ.stand, st * (1 - bk)); P.add(PZ.boost, st * bk * (1 - jk)); P.add(PZ.jet, st * bk * jk);
      if (run > 0.01) {
        this.phase += dt * (3.2 + hs * 0.115); const ph = this.phase, S = Math.sin(ph), k = run * st;
        for (const [q, sg] of [['L', 1], ['R', -1]]) {
          const w = S * sg, z = Math.cos(ph) * sg; P.nudge('th' + q, (-34 * w - 8) * k, 0, 0); P.nudge('kn' + q, (14 + 46 * Math.max(0, z)) * k, 0, 0); P.nudge('an' + q, (10 * w - 6) * k, 0, 0); P.nudge('sh' + q, 30 * w * k, 0, 4 * k); P.nudge('el' + q, -34 * k, 0, 0); P.nudge('skF' + q, (-22 * Math.max(0, w) - 6) * k, 0, 0);
        }
        P.nudge('chest', 4 * k, -9 * S * k, 0); P.nudge('waist', 0, 7 * S * k, 0); P.nudge('pelvis', 0, 5 * S * k, 0);
        const foot = Math.floor(ph / Math.PI); if (foot !== this.foot && run > 0.4) { this.foot = foot; rig.shake(0.1); this.audio?.play('step', this.pos); this.fx.dust(this.pos, 4, 2); this.fx.dmg?.stamp(this.pos.x + rand(-1.5, 1.5), this.pos.z, 7, 0, 0, 0.6, 0); }
      } else { const b = Math.sin(this.bob * 1.6) * st; P.nudge('chest', b * 1.6, 0, 0); P.nudge('shL', b * 1.4, 0, b); P.nudge('shR', b * 1.4, 0, -b); }
    }
    if (this.air > 0.01) {
      const A = this.air, B = A * bk * (1 - brake), K = A * brake, rest = A - B - K, U = rest * up * (1 - fly * 0.6), D = rest * dn * (1 - fly * 0.4), F = Math.max(0, rest - U - D) * fly, H = Math.max(0, rest - U - D - F);
      P.add(PZ.boost, B * (1 - jk)); P.add(PZ.jet, B * jk); P.add(PZ.brake, K); P.add(PZ.rise, U); P.add(PZ.sink, D); P.add(PZ.fly, F); P.add(PZ.hover, H);
      // 悬停的呼吸感：喷口修正、肢体漂浮
      const t = this.bob, h = H + F * 0.4; P.nudge('thL', Math.sin(t * 1.3) * 5 * h, 0, 0); P.nudge('knL', Math.sin(t * 1.1 + 1) * 7 * h, 0, 0); P.nudge('thR', Math.sin(t * 1.2 + 2) * 4 * h, 0, 0); P.nudge('knR', Math.sin(t * 1.4) * 6 * h, 0, 0); P.nudge('shL', Math.sin(t * 1.5) * 4 * h, 0, Math.sin(t * 0.9) * 3 * h); P.nudge('shR', Math.sin(t * 1.4 + 1) * 4 * h, 0, -Math.sin(t * 0.8) * 3 * h);
      for (const [n, o] of [['w1', 0], ['w2', 0.6], ['w3', 1.2]]) { const w = Math.sin(t * 1.7 + o) * 5 * h + Math.sin(t * 38 + o * 3) * 1.1 * bk; P.nudge(n + 'L', 0, 0, w); P.nudge(n + 'R', 0, 0, -w); }
      const lx = clamp(lf / 60, -1, 1) * 14 * (1 - bk) * A; P.nudge('thL', 0, 0, -lx); P.nudge('thR', 0, 0, -lx); // 侧移时双腿被甩向反方向
    }
    // 头部看向镜头方向
    const hy = clamp(wrapPi(cy - this.yaw) / DEG, -55, 55); P.nudge('head', a ? 0 : -clamp(rig.pitch / DEG, -30, 30) * 0.6, a ? 0 : hy * 0.8, 0);
    if (a?.pose) P.over(a.pose, a.w ?? 1);
    P.step(dt, a?.stiff ?? (this.boosting || this.brakeT > 0 ? 210 : this.stiff), a?.zeta ?? 0.74);

    // ---- 根节点 ----
    const B = this.mech.bones, root = this.mech.root; this.spin = a?.spin ?? damp(this.spin, 0, 12, dt);
    root.position.copy(this.pos); root.rotation.set(0, this.yaw, 0);
    B.body.position.set(0, 10 + (1 - g) * Math.sin(this.bob * 1.25) * 0.8 * (1 - bk), 0); B.body.rotation.set(this.lean * DEG, this.spin + this.twirl * Math.PI * 2, this.roll * DEG);
    const go = this.offs; go.gun = damp(go.gun, a?.gun ? 1 : 0, a?.gun ? 16 : 7, dt); const GR = B.gun.userData.rest, BR = B.gunB.userData.rest;
    const GO = this.def.gun; B.gun.position.set(GR.x + GO[0] * go.gun, GR.y + GO[1] * go.gun, GR.z + GO[2] * go.gun); B.gunB.position.set(BR.x, BR.y, BR.z - GO[3] * (1 - go.gun) - (a?.recoil ?? 0)); if (this.def.gunHide) B.gun.scale.setScalar(go.gun < 0.03 ? 0.001 : smooth(0, 0.35, go.gun)); if (a?.gun && !this.gunOn && this.def.gunHide) { this.gunOn = true; this.glt = Math.max(this.glt, 0.5); this.fx.bars(this.center(_s).clone(), 6, 7, 0.2); } else if (!a?.gun) this.gunOn = false;
    go.rifle = damp(go.rifle, a?.rifle ? 1 : 0, a?.rifle ? 20 : 8, dt); { // wk 表示翼刃完全打开的程度；有的机体平时不显现，出招和变形时才具现
      const want = a?.wings || this.boosting ? 1 : 0; const sum = this.def.wings === 'summon'; if (sum && want && this.wk < 0.05) { this.fx.bars(this.center(_s).clone(), 10, 9, 0.26); this.glt = Math.max(this.glt, 0.35); } this.wk = damp(this.wk, want, want ? 15 : 9, dt); const v = this.wingHide || (sum && this.wk < 0.02) ? 0.001 : sum ? smooth(0, 1, this.wk) : 1; for (const t of this.tips) B[t.n].scale.setScalar(v); }
    root.updateMatrixWorld(true);
    if (go.gun > 0.02) { // 炮口用世界坐标对准瞄准方向，不受身体倾斜影响
      _m.lookAt(this.aimDir, ZERO, UP); _q.setFromRotationMatrix(_m); B.pack.getWorldQuaternion(_q2).invert(); B.gun.quaternion.slerp(_q2.multiply(_q), smooth(0, 1, go.gun)); B.gun.updateMatrixWorld(true);
    }
    if (go.rifle > 0.02) { _m.lookAt(this.aimDir, ZERO, UP); _q.setFromRotationMatrix(_m); B.haR.getWorldQuaternion(_q2).invert(); B.rifle.quaternion.slerp(_q2.multiply(_q), smooth(0, 1, go.rifle)); B.rifle.updateMatrixWorld(true); }
    if (g > 0.02) { // 让最低的脚正好踩在地面
      let lo = 1e9; for (const n of ['anL', 'anR']) for (const z of [2.4, -1.4]) lo = Math.min(lo, this.boneWorld(n, 0, -this.def.sole, z, _v).y);
      root.position.y -= (lo - this.pos.y) * g; root.updateMatrixWorld(true);
    }
    this.thrusters(dt, moving, up, dn, fw, lf, brake, a);
    this.hot = damp(this.hot, a?.hot ?? 0, 8, dt); { const U = this.mech.uniforms; U.uHot.value.set(...this.def.hot).multiplyScalar(this.hot * 0.40); U.uGlow.value = this.def.glow + bk * 3 + this.hot * 6 + this.lit * 5 + Math.sin(this.bob * 3) * 0.4; U.uGlt.value = this.glt; U.uSway.value = clamp(this.vel.length() / 150, 0, 1); U.uLit.value = this.lit * 0.42; this.boneWorld('chest', 0, 2.1, -2.0, _v); U.uCore.value.set(_v.x, _v.y, _v.z, 0.25 + this.hot * 4 + this.lit * 4 + bk * 1.2); G.eng.value.set(_v.x, _v.y, _v.z, (this.air * (1.2 + this.thrust * 1.2) + bk * 4 + this.lit * 5)); }
  }

  thrusters(dt, moving, up, dn, fw, lf, brake, a) {
    const T = this.throttle, A = this.air, bk = this.boostK, x = a?.throttle ?? 0;
    const to = { main: A * (0.42 + up * 0.7 - dn * 0.25) + bk * 1.5 + x, leg: A * (0.36 + up * 0.8 - dn * 0.2) + bk * 0.9 + x, side: A * (0.3 + up * 0.4) + bk * 0.7, front: brake * 1.2 + clamp(-fw / 70, 0, 1) * 0.7 * A, back: clamp(fw / 70, 0, 1) * 0.5 * A + bk * 0.8, wing: bk * 0.9 * (1 - this.jetK * 0.4) + this.offs.gun * 0.4 + x * 0.7, jet: bk * this.jetK * 1.5, core: this.lit * 1.25 + this.hot * 0.8 + x * 0.4 }; { const j = 1 - this.jetK; to.leg *= j; to.side *= j; to.back *= j; to.main *= 1 - this.jetK * 0.35; }
    for (const k in T) T[k] = damp(T[k], Math.max(0, to[k]), k === 'core' ? 26 : 14, dt);
    this.thrust = T.main;
    const NOZ = this.def.noz; NOZ.forEach(([j, p, r, s, g], i) => {
      let k = T[g] * (0.88 + 0.2 * Math.sin(this.bob * 57 + i * 2.1)); if (g === 'wing') k *= this.wingHide ? 0 : this.wk;
      const len = s * (1.6 + k * (g === 'wing' ? 7 : g === 'core' ? 13 : 10.5)), wd = s * (0.50 + 0.22 * Math.min(1.4, k));
      _m.compose(_v.set(...p), _q.setFromEuler(_e.set(r[0] * DEG, r[1] * DEG, r[2] * DEG)), _s.set(wd, k < 0.03 ? 0.001 : len, wd)).premultiply(this.mech.bones[j].matrixWorld);
      this.flames.set(i, _m, Math.min(1.25, k * (g === 'wing' ? 0.55 : 0.95)));
    });
    for (let i = NOZ.length; i < this.flames.n; i++) this.flames.set(i, ZM, 0); this.flames.flush();
    // 翼尖光带
    const on = bk > 0.35 && (this.sonic || Math.abs(this.bank) > 0.16) && !this.wingHide;
    for (const t of this.tips) {
      if (on && !t.tr) t.tr = this.fx.trails.create({ width: 0.15, color: this.def.trail, life: 0.26, minDist: 2 });
      if (t.tr) { if (on) { this.boneWorld(t.n, t.s * -0.35, -t.L, 0, _v); this.fx.trails.push(t.tr, _v.x, _v.y, _v.z); } else { this.fx.trails.end(t.tr); t.tr = null; } }
    }
    this.boneWorld('pack', 0, -4, -3, _v); this.fx.warp.heat(_v, 9 + bk * 9, 0.004 + 0.012 * bk + 0.004 * T.main);
    // 贴地、贴海飞行时吹起的尘和水幕；超音速低空掠过会震碎两侧窗户
    const h = this.pos.y - (this.floor ?? 0); if (this.sonic && h < 160 && (this.gl = (this.gl || 0) - dt) < 0) { this.gl = 0.06; this.fx.dmg?.stamp(this.pos.x, this.pos.z, 62, 0, 1); }
    if (this.sub) { const d = -this.pos.y - 9, k = clamp(1 - d / 34, 0, 1), l = this.vel.length(); if (k > 0) this.fx.ocean?.poke(this.lx ?? this.pos.x, this.lz ?? this.pos.z, this.pos.x, this.pos.z, 9, (0.035 + clamp(Math.hypot(this.vel.x, this.vel.z) / 200, 0, 1) * 0.22) * k, 0.4 * k * clamp(l / 120, 0, 1)); // 气泡
      if (Math.random() < dt * (26 + l * 0.6)) { const c = this.center(_s), v = this.vel; this.fx.sparks.add(c.x + rand(-6, 6) - v.x * 0.05, c.y + rand(-9, 7), c.z + rand(-6, 6) - v.z * 0.05, v.x * 0.15 + rand(-5, 5), rand(6, 18), v.z * 0.15 + rand(-5, 5), rand(0.7, 1.8), rand(0.10, 0.34), 0.2, 1.2, -8, 0.30, 0.62, 0.70, 1); } }
    else if (this.overSea && h < 34) { // 悬停时气流把水面压出凹坑，高速时犁出双道水墙
      const o = this.fx.ocean, k = (1 - h / 34) ** 1.5, px = this.lx ?? this.pos.x, pz = this.lz ?? this.pos.z, l = Math.hypot(this.vel.x, this.vel.z), fx = l > 1 ? this.vel.x / l : 0, fz = l > 1 ? this.vel.z / l : 1; if (Math.hypot(this.pos.x - px, this.pos.z - pz) < 40) { if (l < 60) { o?.poke(px, pz, this.pos.x, this.pos.z, 6.5, -0.30 * k * (1 + Math.sin(this.bob * 5) * 0.4), h < 9 ? 0.34 * k : 0); } else { o?.poke(px, pz, this.pos.x, this.pos.z, 5.5, -0.42 * k, 0.5 * k); for (const s of [-1, 1]) o?.poke(px + fz * s * 8, pz - fx * s * 8, this.pos.x + fz * s * 8, this.pos.z - fx * s * 8, 3.6, 0.36 * k * rand(0.5, 1.5), (k > 0.35 ? 0.78 : 0.35) * rand(0.7, 1.1)); } }
      if (l > 120 && h < 24) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const b = rand(12, 60), q = rand(0.4, 1.3); for (let j = 0; j < 3; j++) { const e = rand(10, 60), w = rand(3, 12); this.fx.sparks.add(this.pos.x - fx * e + fz * s * w, 1, this.pos.z - fz * e - fx * s * w, this.vel.x * 0.4 + fz * s * rand(6, 40), rand(14, 50) * k, this.vel.z * 0.4 - fx * s * rand(6, 40), rand(0.4, 0.9), rand(0.05, 0.16), 0.05, 0.8, 60, 1.5, 1.35, 1.25); } this.fx.smoke.add(this.pos.x - fx * b + fz * s * rand(6, 11), 1, this.pos.z - fz * b - fx * s * rand(6, 11), this.vel.x * 0.35 + fz * s * rand(8, 26), rand(10, 44) * k * q, this.vel.z * 0.35 - fx * s * rand(4, 34), { life: rand(0.5, 1.1), s0: rand(1, 3), s1: rand(6, 19), a: rand(0.12, 0.42), c: [0.88, 0.88, 0.90], k: 1, drag: 1.5, rise: -26, f0: rand(0.05, 0.45) }); if (i && Math.random() < 0.5) this.fx.burst({ x: this.pos.x - fx * b + fz * s * 8, y: 2, z: this.pos.z - fz * b - fx * s * 8 }, 3, 46, [5, 2.6, 1.3], { x: 0, y: 1, z: 0 }, 0.7, 0.09, 0.9); }
    } this.lx = this.pos.x; this.lz = this.pos.z; this.nearSea = this.overSea && !this.sub && h < 26 ? 1 - h / 26 : 0;
    if (h < 34 && A > 0.5 && !this.overSea && Math.random() < dt * (10 + bk * 60)) { const k = 1 - h / 34, an = rand(6.283), sp = 18 + bk * 34, sea = this.overSea; if (sea && bk > 0.5) { const l = Math.hypot(this.vel.x, this.vel.z) || 1, fx = this.vel.x / l, fz = this.vel.z / l; for (const s of [-1, 1]) this.fx.smoke.add(this.pos.x + fx * rand(20, 70) + fz * s * 13, 1, this.pos.z + fz * rand(20, 70) - fx * s * 13, fz * s * rand(14, 34), rand(16, 40) * k, -fx * s * rand(14, 34), { life: rand(0.9, 1.6), s0: 3, s1: rand(9, 17), a: 0.62, c: [0.62, 0.66, 0.72], k: 1, drag: 1.3, rise: -14 }); } this.fx.smoke.add(this.pos.x + rand(-5, 5), (this.floor || 0) + 1, this.pos.z + rand(-5, 5), Math.cos(an) * sp, sea ? rand(8, 30) * k * (0.5 + bk) : rand(1, 6), Math.sin(an) * sp, { life: rand(0.9, 1.9), s0: 2, s1: (7 + 9 * bk) * (0.5 + k * 0.5), a: 0.6, c: sea ? [0.62, 0.66, 0.72] : [0.42, 0.375, 0.33], k: 1, drag: 2, rise: sea ? -7 : 1.5 }); }
  }
}
const PROBE = [[0, 3, 0], [0, 9, 0], [0, 15, 0], [5, 9, 0], [-5, 9, 0], [0, 9, 5], [0, 9, -5]];
