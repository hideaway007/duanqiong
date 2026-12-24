// 巨兽：沉重的弹簧姿态、行走踩踏、部位受击、硬直、狂暴和倒下。攻击招式在 moves.js 里。
import * as THREE from 'three';
import { makeBeast, TONES } from './model.js';
import { MOVES } from './moves.js';
import { MIND, hover } from './minds.js';
import { EXTRA } from './poses.js';
import { TEAL, TLC } from './shots.js';
import { Beam } from '../fx/light.js';
import { Soak } from '../run/rules.js';
import { clamp, damp, lerp, smooth, wrapPi, rand, pick, easeIn, easeOut, TAU, DEG } from '../util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V3(), _b = V3(), _c = V3();
const PAIR = ['sh', 'el', 'ha', 'th', 'kn', 'an', 'a2', 'e2', 'h2'], sym = (p) => { const o = {}; for (const k in p) if (PAIR.includes(k)) { const [x, y, z] = p[k]; o[k + 'L'] = [x, y, z]; o[k + 'R'] = [x, -y, -z]; } else o[k] = p[k]; return o; };
// 左右互换，用来把右手的招换成左手
export const flip = (p) => { const o = {}; for (const k in p) { const [x, y, z] = p[k], e = k.at(-1), n = k.length > 2 && (e === 'L' || e === 'R') ? k.slice(0, -1) + (e === 'L' ? 'R' : 'L') : k; o[n] = [x, -y, -z]; } return o; };
export const POSE = {
  rest: sym({ chest: [3, 0, 0], jaw: [-12, 0, 0], sh: [2, 0, 5], el: [-8, 0, 0], t1: [4, 0, 0], a2: [6, 0, 0] }),
  sleep: sym({ hip: [6, 0, 0], spine: [20, 0, 0], chest: [22, 0, 0], neck: [24, 0, 0], head: [20, 0, 0], jaw: [-14, 0, 0], sh: [-34, 0, 10], el: [-26, 0, 0], th: [-66, 0, 12], kn: [96, 0, 0], an: [-34, 0, 0], t1: [-8, 14, 0], t2: [0, 22, 0], t3: [0, 26, 0], t4: [0, 24, 0] }),
  roar: sym({ spine: [-8, 0, 0], chest: [-16, 0, 0], neck: [-4, 0, 0], head: [2, 0, 0], jaw: [30, 0, 0], sh: [26, 0, 52], el: [-30, 0, 0], ha: [-22, 0, 0], t1: [16, 0, 0], t2: [10, 0, 0], a2: [-30, 0, 30] }),
  spitA: sym({ spine: [-6, 0, 0], chest: [-14, 0, 0], neck: [-18, 0, 0], head: [-6, 0, 0], jaw: [-6, 0, 0], sh: [16, 0, 24], el: [-30, 0, 0] }), spitB: sym({ spine: [6, 0, 0], chest: [10, 0, 0], neck: [10, 0, 0], head: [-6, 0, 0], jaw: [28, 0, 0], sh: [10, 0, 20], el: [-24, 0, 0] }),
  breathA: sym({ spine: [-8, 0, 0], chest: [-16, 0, 0], neck: [-12, 0, 0], head: [-4, 0, 0], jaw: [8, 0, 0], sh: [22, 0, 34], el: [-44, 0, 0], ha: [-20, 0, 0], th: [-8, 0, 8], kn: [16, 0, 0], a2: [10, 0, 24] }), breathB: sym({ spine: [8, 0, 0], chest: [10, 0, 0], neck: [-4, 0, 0], head: [-6, 0, 0], jaw: [30, 0, 0], sh: [34, 0, 40], el: [-46, 0, 0], ha: [-26, 0, 0], th: [-14, 0, 10], kn: [24, 0, 0], an: [-8, 0, 0], a2: [18, 0, 34] }),
  swipeA: { spine: [-2, -14, 0], chest: [-4, -34, 0], neck: [0, 18, 0], jaw: [14, 0, 0], shR: [-62, 14, -66], elR: [-56, 0, 0], haR: [-26, 0, 0], shL: [8, 0, 18], elL: [-30, 0, 0] }, swipeB: { spine: [10, 16, 0], chest: [16, 40, 0], neck: [-4, -16, 0], jaw: [22, 0, 0], shR: [-84, -56, -8], elR: [-10, 0, 0], haR: [10, 0, 0], shL: [26, 0, 26], elL: [-34, 0, 0] },
  slamA: sym({ spine: [-10, 0, 0], chest: [-22, 0, 0], neck: [-6, 0, 0], jaw: [16, 0, 0], sh: [-166, 0, 12], el: [-30, 0, 0], ha: [-20, 0, 0] }), slamB: sym({ spine: [24, 0, 0], chest: [32, 0, 0], neck: [-18, 0, 0], head: [-16, 0, 0], jaw: [24, 0, 0], sh: [-60, 0, 6], el: [-4, 0, 0], th: [-30, 0, 6], kn: [42, 0, 0], an: [-14, 0, 0] }),
  throwA: { hip: [6, 0, 0], spine: [28, -10, 0], chest: [28, -16, 0], neck: [-26, 10, 0], head: [-10, 0, 0], shR: [-28, 0, -14], elR: [-8, 0, 0], shL: [18, 0, 26], elL: [-30, 0, 0], thL: [-34, 0, 6], thR: [-34, 0, -6], knL: [50, 0, 0], knR: [50, 0, 0], anL: [-18, 0, 0], anR: [-18, 0, 0] }, throwB: { spine: [-10, -14, 0], chest: [-16, -30, 0], neck: [0, 20, 0], jaw: [10, 0, 0], shR: [-150, 0, -34], elR: [-58, 0, 0], shL: [-40, 0, 20], elL: [-20, 0, 0] }, throwC: { spine: [14, 14, 0], chest: [20, 32, 0], neck: [-10, -14, 0], jaw: [22, 0, 0], shR: [-84, -20, -4], elR: [-4, 0, 0], shL: [26, 0, 26], elL: [-40, 0, 0] },
  chargeA: sym({ spine: [18, 0, 0], chest: [22, 0, 0], neck: [-10, 0, 0], head: [16, 0, 0], jaw: [-10, 0, 0], sh: [34, 0, 22], el: [-66, 0, 0], th: [-20, 0, 4], kn: [30, 0, 0] }), chargeB: sym({ spine: [26, 0, 0], chest: [24, 0, 0], neck: [-16, 0, 0], head: [10, 0, 0], jaw: [12, 0, 0], sh: [20, 0, 18], el: [-76, 0, 0], t1: [18, 0, 0], t2: [8, 0, 0] }),
  spikes: sym({ spine: [18, 0, 0], chest: [28, 0, 0], neck: [-14, 0, 0], head: [-14, 0, 0], jaw: [16, 0, 0], sh: [-30, 0, 20], el: [-36, 0, 0], th: [-16, 0, 6], kn: [26, 0, 0], t1: [26, 0, 0], t2: [18, 0, 0], t3: [12, 0, 0] }),
  stagger: sym({ spine: [-10, 0, 6], chest: [-14, 16, 8], neck: [22, 0, -14], head: [18, 0, 12], jaw: [20, 0, 0], sh: [10, 0, 26], el: [-12, 0, 0], th: [-18, 0, 4], kn: [32, 0, 0], an: [-12, 0, 0] }),
  die: sym({ hip: [6, 0, 0], spine: [24, 0, 0], chest: [26, 0, 0], neck: [22, 0, 0], head: [20, 0, 0], jaw: [22, 0, 0], sh: [-12, 0, 26], el: [-22, 0, 0], th: [-46, 0, 8], kn: [80, 0, 0], an: [-30, 0, 0] }),
};
Object.assign(POSE, EXTRA);
// 出完一招后可能直接接上的下一招
const COMBO = { charge: ['leap', 'quake'], leap: ['quake', 'gore'], quake: ['charge', 'roll'], roll: ['uproot'], uproot: ['charge'], breach: ['tail', 'discs'], discs: ['spikes'], fence: ['breach'], chase: ['breach'], blink: ['pulse', 'spiral', 'gates'], spiral: ['blink'], lift: ['blink'], gates: ['spiral'], lattice: ['lift'], tide: ['breath', 'sweep'], geyser: ['breath'], tent: ['tide', 'mines'], whirl: ['nova'], mines: ['sweep', 'geyser'], swipe: ['tide'] };
const HOT = [9, 4.4, 1.3], GOLD = [8, 5.2, 1.4], BREAK = [0.68, 0.34], BREAK_BIG = [0.75, 0.5, 0.25];
// 受击部位：[骨骼, 位置, 半径, 倍率, 可锁定数, 是否弱点]
const PARTS = [['chest', [0, 65, 15], 12, 1.6, 14, 1], ['head', [0, 80, 38], 12.5, 1.25, 10, 1], ['chest', [0, 79, -4], 19, 0.9, 6], ['spine', [0, 53, -6], 17, 0.85, 4], ['shL', [25, 73, 6], 12.5, 0.75, 4], ['shR', [-25, 73, 6], 12.5, 0.75, 4], ['elL', [31, 40, 11], 11, 0.65, 2], ['elR', [-31, 40, 11], 11, 0.65, 2], ['haL', [29, 22, 25], 9, 0.55, 1], ['haR', [-29, 22, 25], 9, 0.55, 1], ['thL', [14, 34, -3], 13, 0.65, 2], ['thR', [-14, 34, -3], 13, 0.65, 2], ['knL', [17, 16, 0], 9, 0.55, 0], ['knR', [-17, 16, 0], 9, 0.55, 0], ['t2', [0, 32, -46], 11, 0.6, 1], ['t4', [0, 17, -84], 8, 0.5, 0]];
export const SPEC = {
  horn: { cn: '裂角', en: 'RIFTHORN', S: 1.0, hp: 1700, spd: 50, turn: 0.9, L: 560, mode: 'run', mouth: [0, 73, 48], moves: { charge: 3.4, leap: 3, quake: 3.4, roll: 3.4, uproot: 2.4, gore: 3 } },
  saw: { cn: '锯背', en: 'SAWBACK', S: 1.02, hp: 1700, spd: 24, turn: 0.8, L: 620, mode: 'land', mouth: [0, 73, 60], moves: { breach: 4, fence: 3, chase: 3.6, spikes: 2.6, discs: 3.6, tail: 3 }, parts: [['spine', [0, 86, -25], 15, 1.35, 10, 1], ['chest', [0, 98, -8], 12, 1.35, 6, 1]] },
  crown: { cn: '悬冠', en: 'CROWNED ONE', S: 1.06, hp: 1700, spd: 0, turn: 0.7, L: 560, mode: 'air', mouth: [0, 73, 48], moves: { spiral: 2.8, lattice: 2.6, lift: 2.6, blink: 3.6, gates: 3.4, pulse: 5 } },
  abyss: { cn: '沧溟', en: 'THE ABYSS', S: 1.9, hp: 6500, spd: 26, turn: 0.42, L: 1500, mode: 'sea', mouth: [0, 73, 56], moves: { breath: 2.8, sweep: 2.8, tide: 2.2, geyser: 2.6, whirl: 2.2, mines: 2.2, tent: 3.6, nova: 3, swipe: 3 }, big: true },
};

class Rig { // 每根骨骼三个角度，各自是一个阻尼弹簧
  constructor(bones) { this.n = Object.keys(bones); this.b = bones; this.i = Object.fromEntries(this.n.map((k, i) => [k, i * 3])); const N = this.n.length * 3; this.t = new Float32Array(N); this.x = new Float32Array(N); this.v = new Float32Array(N); }
  begin() { this.t.fill(0); }
  add(p, w) { if (w > 0) for (const k in p) { const i = this.i[k]; if (i === undefined) continue; for (let q = 0; q < 3; q++) this.t[i + q] += p[k][q] * w; } }
  over(p, w) { if (w > 0) for (const k in this.i) { const i = this.i[k], e = p[k]; for (let q = 0; q < 3; q++) this.t[i + q] += ((e ? e[q] : 0) - this.t[i + q]) * w; } }
  nudge(k, x, y = 0, z = 0) { const i = this.i[k]; if (i === undefined) return; this.t[i] += x; this.t[i + 1] += y; this.t[i + 2] += z; }
  kick(k, x, y = 0, z = 0) { const i = this.i[k]; if (i === undefined) return; this.v[i] += x; this.v[i + 1] += y; this.v[i + 2] += z; }
  snap() { this.x.set(this.t); this.v.fill(0); this.write(); }
  step(dt, k, z) { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, c = 2 * z * Math.sqrt(k); for (let s = 0; s < n; s++) for (let i = 0; i < this.x.length; i++) { this.v[i] += ((this.t[i] - this.x[i]) * k - this.v[i] * c) * h; this.x[i] += this.v[i] * h; } this.write(); }
  write() { this.n.forEach((k, j) => { const i = j * 3; this.b[k].rotation.set(this.x[i] * DEG, this.x[i + 1] * DEG, this.x[i + 2] * DEG); }); }
}

export class Beast {
  constructor(g, id) {
    this.g = g; this.id = id; const s = this.spec = SPEC[id]; this.S = s.S; this.B = makeBeast(id, TONES[id]); this.rig = new Rig(this.B.bones); this.on = false; this.state = 'off'; this.pos = V3(); this.home = V3(); this.yaw = 0; this.c = V3(); this.B.root.scale.setScalar(this.S); g.scene.add(this.B.mesh, this.B.root); this.B.mesh.visible = false;
    this.parts = [...PARTS, ...(s.parts || [])].map(([b, p, r, m, cap, weak]) => ({ kind: 'beast', own: this, b, o: p, p: V3(), r: r * this.S, mult: m, cap, weak: !!weak, on: false, fall: -1, hp: 1, max: 1 })); this.beam = new Beam(g.fxScene, [0.7, 5.6, 4.6], [0.3, 1.8, 3.6], [3.4, 7, 6]); this.soak = new Soak(); this.rays = id === 'crown' ? Array.from({ length: 6 }, () => new Beam(g.fxScene, [0.6, 4.6, 5.0], [0.3, 1.6, 3.4], [3, 6.4, 6.8])) : []; this.off();
  }
  get name() { return this.spec.cn; } get awake() { return this.on && !['off', 'sleep', 'rise', 'die', 'leave'].includes(this.state); }
  at(b, p, o = V3()) { const r = this.B.rest[b]; return o.set(p[0] - r[0], p[1] - r[1], p[2] - r[2]).applyMatrix4(this.B.bones[b].matrixWorld); }
  mouth(o = V3()) { return this.at('head', this.spec.mouth, o); }
  off() { this.on = false; this.state = 'off'; this.B.mesh.visible = false; this.beam.hide(); this.rays.forEach((r) => r.hide()); this.act = null; this.warn = null; for (const t of this.parts) t.on = false; }
  // 摆到指定位置；level 是已经打下的巢穴数，越晚打越强
  place(x, z, level = 0, yaw = rand(TAU)) {
    Object.assign(this, { on: true, state: 'sleep', st: 0, level, max: this.spec.hp * (this.spec.big ? 1 : 1 + 0.15 * level), q: 1, yaw, spd: 0, ph: 0, wk: 0, y: 0, pitch: 0, act: null, warn: null, last: '', cool: 1.5, poise: 0, stag: 0, stagCd: 0, rage: 0, raged: false, hurtT: 0, charge: 0, carveT: 0, shield: false, T: rand(9), stiff: 24, held: null, aimK: 0, tickD: 0, fallen: false, ay: 0, ap: 0, mode: this.spec.mode, modeT: rand(3, 6), sgn: Math.random() < 0.5 ? 1 : -1, alt: null, tilt: 0, dig: 0, quad: 0, hov: 0, vy: 0, orb: undefined, br: 0, wound: 0, rageNext: false, dizzy: null, nextUp: null, linked: false, fresh: false, last2: '', ball: 0, fxT: 0, heavyT: 0 }); for (const h of this.B.u.uHit.value) h.w = 0; this.hp = this.max; this.soak = new Soak(); this.pos.set(x, 0, z); this.home.copy(this.pos); this.B.mesh.visible = true; this.B.u.uDis.value = 0; for (const t of this.parts) t.on = true; this.rig.begin(); this.rig.add(POSE.sleep, 1); this.rig.snap(); this.animate(0);
  }
  // 日落时还没打下的巢穴：连同巨兽一起化掉
  leave() { if (!this.on || this.state === 'die') return; this.cancel(); this.state = 'leave'; this.st = 0; for (const t of this.parts) t.on = false; }
  wake() { if (this.state !== 'sleep') return; this.state = 'wake'; this.st = 0; this.g.run.woke(this); }
  rise(x, z, yaw) { this.place(x, z, 0, yaw); this.state = 'rise'; this.st = 0; this.y = -210; for (const t of this.parts) t.on = false; }

  // ---------- 受伤 ----------
  damage(d, by, t, p) {
    if (!this.on || ['die', 'rise', 'leave', 'off'].includes(this.state)) return false; if (this.state === 'sleep') this.wake(); const run = this.g.run, weak = t.weak && !this.shield, q = this.surface(t, p), still = this.g.combat.still, [cr, ck] = run.crit(), v = this.soak.take(by, d * (this.g.combat.hs[by] ?? 1)) * run.power(this) * t.mult * ck * (this.shield ? 0.28 : 1) * (this.stag > 0 ? 1.5 : 1); this.impact(q, v, t, weak, still); if (v <= 0) return false;
    this.hurtT = Math.min(1, this.hurtT + v * 0.05); run.struck(v, weak, by, q, this, cr); this.g.gain(by, v * 0.55);
    if (still) { this.hp = Math.max(1, this.hp - v); return false; } // 时停中只扣血，破甲和倒下等时间恢复再发生
    this.hp -= v; if (this.hp <= 0) { this.die(); return true; }
    const B = this.spec.big ? BREAK_BIG : BREAK; if (this.br < B.length && this.hp < this.max * B[this.br]) this.shatter(q); return false;
  }
  // 命中点落在身体表面，朝向爆点和镜头
  surface(t, p) { const o = V3().subVectors(this.g.rig.cam.position, t.p).normalize(); if (p) { const l = p.distanceTo(t.p); if (l > 1) o.multiplyScalar(0.7).addScaledVector(_a.subVectors(p, t.p), 1 / l).normalize(); } return o.multiplyScalar(t.r * 0.92).add(t.p); }
  // 每次命中：伤口烧亮、火花和荧光血飞溅、身体被打得一晃；重击再加爆闪和掉甲
  impact(q, v, t, weak, still) {
    const g = this.g, f = g.fx, S = this.S, H = this.B.u.uHit.value; let b = H[0]; for (const h of H) if (h.w < b.w) b = h; for (const h of H) if (h.w > 0.1 && Math.hypot(h.x - q.x, h.y - q.y, h.z - q.z) < 12 * S) b = h; b.set(q.x, q.y, q.z, Math.min(1.5, Math.max(b.w, 0.35) + 0.12 + v * 0.05));
    if (!still) { const d = _b.subVectors(t.p, g.player.center(_c)).normalize(), s = Math.sin(this.yaw), c = Math.cos(this.yaw), fw = d.x * s + d.z * c, sd = d.x * c - d.z * s, K = Math.min(420, 12 + v * 20); this.rig.kick(t.b, fw * K, sd * K * 0.6, 0); if (t.b !== 'chest') this.rig.kick('chest', fw * K * 0.5, sd * K * 0.5, 0); }
    if (this.fxT > 0) return; this.fxT = 0.045; const n = Math.min(16, v), out = _a.subVectors(q, t.p).normalize(); f.burst(q, 5 + n, 80 + n * 6, weak ? GOLD : HOT, out, 0.9, 0.13 * S, 0.5); f.burst(q, 3 + n * 0.6, 50 + n * 4, TEAL, out, 1.1, 0.17 * S, 0.8); f.sparks.glow(q, (5 + n * 0.7) * S, weak ? [5, 3.2, 0.9] : [4, 2.2, 1], 0.09); g.audio.play(v > 9 ? 'hitBig' : weak ? 'hitWeak' : 'hit', q, rand(0.92, 1.08) + Math.min(0.25, (g.run.chain?.v || 0) * 0.0012));
    if (v > 9 && this.heavyT <= 0) { this.heavyT = 0.16; f.sparks.star(q, (18 + n) * S, weak ? [5, 3.4, 1] : [4.4, 2.6, 1.3], 0.18); f.warp.shock(q, 4, (50 + n * 4) * S, 0.35, 0.03); f.light(q, [1, 0.62, 0.3], (12 + n) / (1 + f.glare * 0.5), 0.25, 180); for (let i = 0; i < 3 + n * 0.3; i++) f.debris.spawn(q.x, q.y, q.z, out.x * rand(20, 80) + rand(-30, 30), rand(10, 70), out.z * rand(20, 80) + rand(-30, 30), rand(1.2, 3.6) * S, 0x2c2e30, 0.4, 1); }
  }
  // 破甲：打掉一截血量就崩一次甲，大硬直，伤口永久发红
  shatter(q) {
    const g = this.g, f = g.fx, S = this.S; this.br++; this.fresh = true; this.cancel(); this.stag = this.id === 'crown' ? 3.6 : 2.4; if (this.mode === 'swim') { this.mode = 'land'; this.modeT = 7; } this.wound = this.br / (this.spec.big ? 3 : 2); if (!this.raged && this.br === 2) this.rageNext = true;
    g.audio.play('shatterArmor', q); g.audio.play('groan', this.c); g.hitstop(0.045); g.rig.shakeAt(q, 0.7); f.explosion(q, 26 * S, { tint: HOT, air: true }); f.shells.spawn(q, 6, 76 * S, 0.5, [4.2, 2.2, 0.7]); f.warp.shock(q, 8, 200 * S, 0.7, 0.05); f.burst(q, 60, 190, HOT, null, 1, 0.24 * S, 1); for (let i = 0; i < 34; i++) { const a = rand(TAU); f.debris.spawn(q.x + rand(-9, 9) * S, q.y + rand(-9, 9) * S, q.z + rand(-9, 9) * S, Math.cos(a) * rand(20, 110), rand(10, 120), Math.sin(a) * rand(20, 110), rand(2, 7) * S, i % 3 ? 0x2c2e30 : 0x8d8066, 0.5, i % 4 ? 0 : 1); } this.rig.kick('chest', -340, rand(-160, 160)); this.rig.kick('neck', -200, 0); g.run.broke(this, q);
  }
  thaw() { if (!this.awake) return; if (this.hp <= 1) { this.die(); return; } const B = this.spec.big ? BREAK_BIG : BREAK; if (this.br < B.length && this.hp < this.max * B[this.br]) { while (this.br + 1 < B.length && this.hp < this.max * B[this.br + 1]) this.br++; this.shatter(this.surface(this.parts[0], null)); } else if (!this.shield) { this.cancel(); this.rig.kick('chest', -300, 120); } if (this.mode === 'swim') { this.mode = 'land'; this.modeT = 7; } this.stag = Math.max(this.stag, 2.6); }
  stumble(t = 2.6) { this.cancel(); this.stag = t; if (this.mode === 'swim') { this.mode = 'land'; this.modeT = 7; } this.g.audio.play('groan', this.c); this.rig.kick('chest', -300, 120); this.g.rig.shakeAt(this.c, 0.5); this.g.run.staggered(this); }
  cancel() { this.act?.stop?.(); this.act = null; this.warn = null; if (this.id !== 'crown') this.alt = null; this.beam.hide(); this.rays.forEach((r) => r.hide()); this.charge = 0; this.held = null; this.aimK = 0; this.stiff = 24; this.g.run.unhold(this); }
  die() { this.hp = 0; this.cancel(); this.state = 'die'; this.st = 0; this.fallen = false; for (const t of this.parts) t.on = false; this.g.audio.play('dying', this.c, this.spec.big ? 0.7 : 1); this.g.slowmo(0.6, 0.35); this.g.run.dying(this); }

  // ---------- 每帧 ----------
  update(dt) {
    if (!this.on) return; const g = this.g, P = g.player.center(_c), dx = P.x - this.pos.x, dz = P.z - this.pos.z, D = Math.hypot(dx, dz); this.D = D; this.T += dt; this.st += dt; this.soak.tick(dt, 15, g.run.up); this.hurtT = damp(this.hurtT, 0, 7, dt); this.fxT -= dt; this.heavyT -= dt; for (const h of this.B.u.uHit.value) h.w *= Math.exp(-2.6 * dt); this.q = (this.raged ? 1.22 : 1) * (1 + this.level * 0.06); this.rage = damp(this.rage, this.raged && this.state !== 'die' ? 1 : 0, 1.6, dt);
    const near = Math.hypot(g.rig.cam.position.x - this.pos.x, g.rig.cam.position.z - this.pos.z) < 5200; this.B.mesh.visible = near; let want = 0, turn = 0; const face = Math.atan2(dx, dz); let off = wrapPi(face - this.yaw);
    if (this.state === 'sleep') { if (D < 560 + 200 * this.S && g.run.canWake()) this.wake(); }
    else if (this.state === 'wake') { turn = 0.5; const t = this.st; if (t > 0.55 && !this.roared) { this.roared = true; this.roar(); } if (t > (this.short ? 2.0 : 2.7)) { this.state = 'fight'; this.roared = this.short = false; this.cool = 0.5; if (this.id === 'saw') this.modeT = 0; } }
    else if (this.state === 'rise') this.rising(dt);
    else if (this.state === 'die') this.falling(dt);
    else if (this.state === 'leave') { this.B.u.uDis.value = smooth(0, 1.7, this.st); if (this.st > 1.8) { this.off(); return; } }
    else if (this.stag > 0) { this.stag -= dt; if (Math.random() < dt * 5) g.fx.explosion(this.at('chest', [rand(-16, 16), rand(60, 90), rand(-8, 18)], V3()), rand(8, 14), { quiet: true, tint: TEAL, lc: TLC, air: true }); if (this.stag <= 0) { this.cool = 0.4; if (this.rageNext) { this.rageNext = false; this.raged = true; this.state = 'wake'; this.st = 0.45; this.short = true; g.run.enraged(this); } } }
    else if (this.act) { this.act.t += dt * this.q; const over = this.act.run(this, this.act, dt, off); if (over) { this.cancel(); const nx = COMBO[this.last]; if (nx && !this.dizzy && !this.linked && Math.random() < (this.raged ? 0.7 : 0.32 + this.br * 0.18)) { this.nextUp = nx; this.cool = 0.12; this.linked = true; } else { this.linked = false; this.cool = (this.raged ? 0.45 : 0.95) * rand(0.8, 1.25) / (1 + this.level * 0.12); } if (this.dizzy) { const [t, nest] = this.dizzy; this.dizzy = null; this.stag = t; g.run.dizzy(this, nest); } } else { turn = this.act.turn ?? 0; want = this.act.walk ?? 0; } }
    else [want, turn, off] = MIND[this.id](this, dt, D, P, off);
    if (this.id === 'crown') hover(this, dt, P);
    if (turn) this.yaw += clamp(off, -1, 1) * Math.min(1, this.spec.turn * turn * this.q * 1.7 * dt * (this.act?.fast ? 2.4 : 1));
    // 位移：走路不离开自己的地盘；冲撞可以越界一点
    this.spd = damp(this.spd, want, want > this.spd ? 1.4 : 2.6, dt); if (this.spd > 0.3) { const L = this.spec.L, x = this.pos.x + Math.sin(this.yaw) * this.spd * dt, z = this.pos.z + Math.cos(this.yaw) * this.spd * dt; if (Math.hypot(x - this.home.x, z - this.home.z) < L + (this.act ? 160 : 0) || Math.hypot(x - this.home.x, z - this.home.z) < Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z)) { this.pos.x = x; this.pos.z = z; } }
    if (this.state !== 'rise') { const dp = this.spec.big ? g.player.depthAt(this.pos.x, this.pos.z) * 0.95 : g.city.isSea(this.pos.x, this.pos.z) ? 14 : 0; if (this.alt !== null) this.y = this.alt; else this.y = damp(this.y, -dp, !this.spec.big && Math.abs(this.y + dp) > 3 ? 6 : 0.9, dt); } { const fight = this.state === 'fight' && this.stag <= 0; this.dig = damp(this.dig, fight && this.mode === 'swim' ? 1 : 0, 3.4, dt); this.quad = damp(this.quad, this.id === 'horn' && this.state === 'fight' ? 1 : 0, 3, dt); if (!this.act?.go || this.alt === null) this.tilt = damp(this.tilt, 0, 6, dt); } this.animate(dt); this.touch(dt);
  }
  choose(D, y, off) {
    const S = this.S, L = []; for (const k in this.spec.moves) { const m = MOVES[k]; const w = this.spec.moves[k]; if (!w || k === this.last || (k === this.last2 && Math.random() < 0.7) || (m.ph && this.br < m.ph) || (m.rage && !this.raged) || (m.when && m.when !== this.mode) || (m.ok && !m.ok(this)) || D < m.min * S || D > m.max * (m.abs ? 1 : S) || (m.high !== undefined && y > m.high * S) || (m.face && Math.abs(off) > m.face)) continue; L.push([k, m.ph && this.fresh ? w * 4 : w]); }
    if (this.nextUp) { const n = this.nextUp.filter((k) => L.some((q) => q[0] === k)); this.nextUp = null; if (n.length) return this.start(pick(n)); }
    let s = L.reduce((a, b) => a + b[1], 0) * Math.random(); for (const [k, w] of L) if ((s -= w) <= 0) return this.start(k);
  }
  start(k) { const m = MOVES[k]; if (m.ph) this.fresh = false; this.last2 = this.last; this.last = k; this.act = { name: k, t: 0, n: 0, run: m.run, stop: m.stop && (() => m.stop(this)), turn: m.turn ?? 0.4, side: Math.random() < 0.5 ? 1 : -1 }; }
  // 预兆：蓄力程度和界面提示
  tele(k, text, p) { this.warn = { k, text, p: p || this.warnP || (this.warnP = V3()) }; this.charge = k; }
  roar() { const g = this.g, m = this.mouth(), k = this.S; g.audio.play('roar', m, this.spec.big ? 0.62 : 1 / (0.7 + k * 0.4)); g.fx.warp.shock(m, 10, 420 * k, 1.1, 0.055, 0.2); g.fx.warp.shock(m, 6, 200 * k, 0.6, 0.05, 0.3); g.rig.shakeAt(m, 0.95); g.fx.dmg?.stamp(this.pos.x, this.pos.z, 170 * k, 0, 1); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; g.fx.smoke.add(this.pos.x + Math.cos(a) * 24 * k, 3, this.pos.z + Math.sin(a) * 24 * k, Math.cos(a) * 80, rand(4, 16), Math.sin(a) * 80, { life: rand(1.2, 2.2), s0: 8, s1: 26, a: 0.7, c: [0.44, 0.37, 0.31], k: 1, drag: 1.5, rise: 3 }); } const P = g.player, d = P.center(_a).sub(m), l = d.length(); if (l < 420 * k && !P.locked) P.vel.addScaledVector(d.multiplyScalar(1 / (l || 1)), 90 * (1 - l / (420 * k))); }
  rising(dt) { // 从海里站起来：先鼓起水丘，再破水
    const g = this.g, t = this.st, f = g.fx, k = easeOut(clamp((t - 0.9) / 3.6, 0, 1), 2.2); this.y = lerp(-210, -g.player.depthAt(this.pos.x, this.pos.z) * 0.95, k); if ((this.tickD -= dt) < 0 && t < 5.4) { this.tickD = 0.07; const R = 30 + 70 * k; for (let i = 0; i < 3; i++) { const a = rand(TAU), r = R * rand(0.3, 1); f.splash({ x: this.pos.x + Math.cos(a) * r, y: 0, z: this.pos.z + Math.sin(a) * r }, rand(18, 44)); } if (k > 0.05) for (let i = 0; i < 8; i++) { const q = this.at(pick(['chest', 'head', 'shL', 'shR', 'elL', 'elR', 'spine']), [rand(-26, 26), rand(50, 90), rand(-10, 30)], _a); if (q.y > 2) f.smoke.add(q.x, q.y, q.z, rand(-8, 8), rand(-30, -8), rand(-8, 8), { life: rand(0.8, 1.7), s0: 5, s1: rand(14, 30), a: 0.55, c: [0.82, 0.84, 0.86], k: 1, drag: 0.8, rise: -40 }); } g.rig.shakeAt(this.pos, 0.35); }
    if (t > 1 && !this.surf) { this.surf = true; g.audio.play('surge', this.pos); f.warp.shock(V3(this.pos.x, 10, this.pos.z), 20, 420, 1.6, 0.04); g.run.shots.ring(this.pos, { v: 150, max: 900, h: 30, dmg: 0, sea: true, k: 0.35, col: [1.0, 1.4, 1.5] }); } if (t > 4.3 && !this.roared) { this.roared = true; this.roar(); } if (t > 6.6) { this.state = 'fight'; this.roared = this.surf = false; this.cool = 1.2; for (const p of this.parts) p.on = true; }
  }
  falling(dt) { // 连环爆炸，跪倒，向前砸下去，最后化成光点
    const g = this.g, f = g.fx, t = this.st, big = this.spec.big, T1 = big ? 3.0 : 1.5, T2 = T1 + 1.55; if (t < T2 && (this.tickD -= dt) < 0) { this.tickD = big ? 0.09 : 0.13; const p = pick(this.parts); f.explosion(V3().copy(p.p).add(_a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(p.r)), rand(16, 30) * (big ? 1.5 : 1), { quiet: Math.random() < 0.6, tint: Math.random() < 0.6 ? TEAL : undefined, lc: TLC, air: true }); }
    this.pitch = 68 * DEG * easeIn(clamp((t - T1) / 1.55, 0, 1), 2.3);
    if (t > T2 && !this.fallen) { this.fallen = true; const d = _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), S = this.S, sea = g.city.isSea(this.pos.x, this.pos.z), m = V3(this.pos.x, 8, this.pos.z).addScaledVector(d, 55 * S); g.rig.shake(big ? 1 : 0.8); g.hitstop(0.07); f.bigBlast(m, 40 * S + 16, { shell: [0.7, 5, 3.8], nova: big }); f.shells.spawn(m, 12, 190 * S, 0.9, [0.5, 3.4, 2.6]); g.flash([0.75, 1, 0.94], big ? 0.7 : 0.35, 0.35); g.expose(big ? 0.55 : 0.3); if (!sea) { g.city.damageCapsule(V3(this.pos.x, 6, this.pos.z), V3(this.pos.x, 6, this.pos.z).addScaledVector(d, 92 * S), 24 * S, { force: 110 }); f.dmg?.stamp(m.x, m.z, 90 * S, 0.7, 0.8, 1, 0.6); } else for (let i = 0; i < 8; i++) f.after(i * 0.05, () => f.splash({ x: m.x + rand(-60, 60) * S, y: 0, z: m.z + rand(-60, 60) * S }, 60)); g.run.beastDown(this); }
    this.B.u.uDis.value = smooth(T2 + 0.9, T2 + 4.4, t); if (t > T2 + 0.6 && t < T2 + 4.2) for (let i = 0; i < 3; i++) { const p = pick(this.parts); f.sparks.add(p.p.x + rand(-1, 1) * p.r, p.p.y + rand(-1, 1) * p.r, p.p.z + rand(-1, 1) * p.r, rand(-6, 6), rand(12, 44), rand(-6, 6), rand(1.4, 3), rand(0.2, 0.5), 0.05, 0.4, -6, ...TEAL.map((v) => v * 0.7)); } if (t > T2 + 4.6) this.off();
  }

  animate(dt) {
    const R = this.rig, g = this.g, S = this.S, T = this.T, A = this.act; R.begin(); let k = this.stiff, z = 0.82; const dead = this.state === 'die', asleep = this.state === 'sleep';
    if (asleep) { R.add(POSE.sleep, 1); R.nudge('chest', Math.sin(T * 0.9) * 2.5); R.nudge('neck', Math.sin(T * 0.9 - 0.6) * 2); }
    else if (dead) { const T1 = this.spec.big ? 3 : 1.5; R.add(this.st < T1 * 0.6 ? POSE.stagger : POSE.die, 1); R.nudge('chest', Math.sin(this.st * 17) * 4 * (1 - smooth(T1, T1 + 1, this.st)), Math.sin(this.st * 13) * 6 * (1 - smooth(T1, T1 + 1, this.st))); k = 16; }
    else {
      R.add(POSE.rest, 1); R.over(POSE.quad, this.quad); R.over(POSE.swim, this.dig); R.over(POSE.float, this.hov); if (this.dig > 0.02) { R.nudge('hip', 0, 0, Math.sin(T * 5) * 7 * this.dig); R.nudge('spine', 0, 0, Math.sin(T * 5 - 1) * 9 * this.dig); } R.nudge('chest', Math.sin(T * 1.15) * 1.8); R.nudge('shL', 0, 0, Math.sin(T * 1.15) * 2); R.nudge('shR', 0, 0, -Math.sin(T * 1.15) * 2); R.nudge('jaw', Math.sin(T * 0.7) * 3); for (let i = 1; i <= 5; i++) R.nudge('t' + i, Math.sin(T * 0.6 - i * 0.6) * 2, Math.sin(T * 0.75 - i * 0.85) * 7);
      // 行走：步频由位移决定，脚不会打滑；转身时原地踏步
      const v = this.spd, tr = Math.min(1, Math.abs(wrapPi(this.yaw - (this.oy ?? this.yaw))) / Math.max(dt, 1e-3) * 1.6); this.oy = this.yaw; this.wk = damp(this.wk, clamp(Math.max(v / 9, tr * 0.55), 0, 1), 4, dt); const w = this.wk * (1 - this.dig) * (1 - this.hov), qa = this.quad, run = smooth(45, 90, v), p0 = this.ph; if (w > 0.03) { this.ph += (v / (76 * S * (1 + run * 0.7)) + (v < 4 ? tr * 0.22 : 0)) * TAU * dt; const amp = 1 + run * 0.35;
        for (const [e, o] of [['L', 0], ['R', Math.PI]]) { const a = this.ph + o, s = Math.sin(a), c = Math.cos(a), sg = o ? -1 : 1; R.nudge('th' + e, (-27 * s * amp - 5) * w); R.nudge('kn' + e, (9 + 40 * Math.max(0, c) * amp) * w); R.nudge('an' + e, (9 * s - 16 * Math.max(0, c)) * w); R.nudge('sh' + e, s * w * (22 * (1 - run * 0.7) * (1 - qa) + 34 * qa)); R.nudge('el' + e, -8 * w); if (o) continue; R.nudge('hip', 2 * Math.sin(this.ph * 2) * w, 7 * s * w, 4 * c * w); R.nudge('chest', 3 * Math.sin(this.ph * 2 + 1) * w, -9 * s * w, -3 * c * w); R.nudge('neck', 0, 3 * s * w); for (let i = 1; i <= 5; i++) R.nudge('t' + i, 0, Math.sin(this.ph - i * 0.7) * 6 * w); }
        for (const [e, o] of [['L', 0.25], ['R', 0.75]]) { const c0 = Math.floor(p0 / TAU - o), c1 = Math.floor(this.ph / TAU - o); if (c1 > c0 && this.state !== 'rise') this.step(e, v); } }
      if (this.state === 'wake' || this.state === 'rise') { const t = this.state === 'rise' ? this.st - 3.7 : this.st, a = smooth(0, 0.5, t) * (1 - smooth(2.0, 2.6, t)); R.over(POSE.roar, a); if (t > 0.5) { R.nudge('head', 0, Math.sin(T * 9) * 7 * a, Math.sin(T * 7) * 5 * a); R.nudge('jaw', Math.sin(T * 31) * 2.5 * a); } k = 40; }
      if (this.stag > 0) { R.over(POSE.stagger, 1); k = 34; } if (A?.pose) { R.over(A.pose, A.w ?? 1); k = A.k ?? 60; z = A.z ?? 0.8; if (A.extra) A.extra(R); }
      // 视线跟随玩家，分摊到脊柱、颈、头
      const look = this.state === 'fight' && this.stag <= 0 ? A ? A.look ?? 0.6 : 1 : 0; const h = this.at('neck', this.B.rest.neck, _a), P = g.player.center(_b), yw = clamp(wrapPi(Math.atan2(P.x - h.x, P.z - h.z) - this.yaw), -1.2, 1.2) / DEG, pt = clamp(Math.atan2(P.y - h.y, Math.hypot(P.x - h.x, P.z - h.z)), -0.7, 0.85) / DEG; this.ay = damp(this.ay, yw * look, 3.2, dt); this.ap = damp(this.ap, pt * look, 3.2, dt); R.nudge('spine', -this.ap * 0.12, this.ay * 0.14); R.nudge('chest', -this.ap * 0.20, this.ay * 0.22); R.nudge('neck', -this.ap * 0.34, this.ay * 0.34); R.nudge('head', -this.ap * 0.34, this.ay * 0.30);
    }
    dt > 0 ? R.step(dt, k, z) : R.snap(); const root = this.B.root; root.rotation.order = 'YXZ'; const lean = this.tilt + this.dig * 1.36; root.rotation.set(this.pitch + lean, this.yaw, 0); root.position.set(this.pos.x, this.y, this.pos.z); if (this.ball) { const c = 50 * S, q = this.ball % TAU; root.rotation.x += q; root.position.x -= Math.sin(this.yaw) * c * Math.sin(q); root.position.z -= Math.cos(this.yaw) * c * Math.sin(q); root.position.y += c * (1 - Math.cos(q)); } root.updateMatrixWorld(true);
    if (this.pitch < 0.02) { let lo = 1e9; for (const e of ['L', 'R']) { const r = this.B.rest['an' + e]; for (const zz of [14, -10]) lo = Math.min(lo, this.at('an' + e, [r[0], 1, zz], _a).y); } root.position.y += (this.y - lo) * (this.ball ? 0 : 1 - smooth(0.02, 0.4, Math.abs(lean))); this.ry = root.position.y; } else root.position.y = lerp(this.ry ?? this.y, this.y + 8 * S, smooth(0, 1.1, this.pitch)); root.updateMatrixWorld(true); { const live = this.awake; for (const t of this.parts) { this.at(t.b, t.o, t.p); if (live) t.on = t.p.y > -t.r * 0.25 - (this.spec.big ? 99 : 0); } } this.c.copy(this.parts[2].p);
    const u = this.B.u; u.uHurt.value = this.hurtT; u.uRage.value = this.rage; u.uWound.value = damp(u.uWound.value, this.wound, 3, dt); u.uHitR.value = 13 * S; u.uPulse.value = asleep ? 0.35 : dead ? Math.max(0, 1.4 - this.st * 0.35) * (0.6 + 0.4 * Math.sin(this.st * 23)) : 0.85 + this.charge * 1.7 + (this.shield ? 0.5 : 0) + (this.stag > 0 ? 0.8 : 0);
    // 胸口的荧光照亮自己和脚下的水面、街道
    if (dt > 0 && !asleep && this.D < 1800) { const q = this.at('chest', [0, 62, 34], _a), n = 0.35 + 0.15 * g.run.night; g.fx.light(q, TLC, (5 + this.charge * 8 + this.rage * 4) * n * (dead ? 0.6 : 1), 0.12, 130 * S); }
    if (dt > 0 && !dead && !asleep && this.state !== 'rise' && this.dig < 0.5 && (this.carveT -= dt) < 0) { this.carveT = 0.14; const L = Math.hypot(this.pos.x - (this.cx ?? 1e9), this.pos.z - (this.cz ?? 0)); if (L > 1.5) { this.cx = this.pos.x; this.cz = this.pos.z; const n = g.city.damageCapsule(V3(this.pos.x, Math.max(0, this.y), this.pos.z), V3(this.pos.x, Math.max(0, this.y) + 84 * S, this.pos.z), 19 * S, { force: 46, heat: false }); if (n) { g.audio.crunch(this.pos, 1); g.rig.shakeAt(this.pos, 0.25); } } for (const e of ['L', 'R']) g.city.damageSphere(this.at('el' + e, [e === 'L' ? 31 : -31, 34, 15], V3()), 10 * S, { force: 50, heat: false }); g.city.damageSphere(this.at('t3', this.B.rest.t3, V3()), 9 * S, { force: 50, heat: false }); }
  }
  step(e, v) { const g = this.g, S = this.S, p = this.at('an' + e, [this.B.rest['an' + e][0], 0, 4], V3()), sea = g.city.isSea(p.x, p.z); p.y = 1; if (sea) { g.fx.splash({ x: p.x, y: 0, z: p.z }, 24 * S); } else { g.fx.ring(p, 13 * S, 10, 2.2); g.fx.dmg?.stamp(p.x, p.z, 13 * S, 0.3, 0.6, 0.8, 0); g.city.damageSphere(p, 11 * S, { force: 60, heat: false }); for (const c of g.fx.traffic?.blast(p, 24 * S) || []) g.fx.debris.car(c, p, 0.7); } g.rig.shakeAt(p, 0.42 * S + v * 0.002); g.audio.play('stomp', p, S > 1.2 ? 0.7 : 1); }
  // 身体把机体推开，避免钻进肉里；冲撞时会造成伤害
  touch(dt) { if (['die', 'rise', 'leave', 'off'].includes(this.state)) return; const g = this.g, P = g.player, c = P.center(_b); this.touchT = Math.max(0, (this.touchT || 0) - dt); for (const t of this.parts) { if (!t.on) continue; const r = t.r * 0.82 + 7, d = _a.subVectors(c, t.p), l = d.length(); if (l > r || l < 1e-3) continue; d.multiplyScalar(1 / l); P.pos.addScaledVector(d, Math.min(r - l, 4)); const v = P.vel.dot(d); if (v < 0) P.vel.addScaledVector(d, -v); c.copy(P.center(_b)); if (this.act?.ram && this.touchT <= 0) { this.touchT = 0.8; g.run.hurt(this.act.ram, t.p, { knock: 240, lift: 70, kind: 'ram' }); } } }
}
