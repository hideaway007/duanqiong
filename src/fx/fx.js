// 特效总管：把体积火球、浓烟、尘环、火花、碎块、折射冲击波、动态光、碎窗和声音组合成一次完整的爆炸。
import * as THREE from 'three';
import { G, NL, NC } from '../gfx/core.js';
import { Smoke } from './smoke.js';
import { Sparks, Bolts, Trails, Warp, Shells } from './light.js';
import { Debris } from './debris.js';
import { rand, clamp, TAU } from '../util.js';

const DUST = [0.44, 0.36, 0.30], SOOT = [0.045, 0.042, 0.040], FIRE = [0.085, 0.072, 0.062], SPRAY = [0.84, 0.82, 0.84], VAPOR = [0.92, 0.82, 0.84];
const _v = new THREE.Vector3(), ORANGE = [1, 0.50, 0.19], BARC = [[2.9, 0.46, 0.16], [3.4, 1.9, 0.6]];

export class FX {
  constructor(scene, fxScene, books) {
    this.smoke = new Smoke(books); this.warp = new Warp(); this.sparks = new Sparks(fxScene); this.bolts = new Bolts(fxScene); this.shells = new Shells(fxScene); this.trails = new Trails(fxScene); this.smokeTrails = new Trails(this.smoke.scene, this.smoke); this.debris = new Debris(scene, this);
    this.L = Array.from({ length: NL }, () => ({ t: 1, life: 0, k: 0 })); this.C = Array.from({ length: NC }, () => ({ k: 0 })); this.queue = []; this.fires = []; this.glare = 0; this.city = this.dmg = this.traffic = this.ocean = this.cam = this.audio = null;
  }
  // 延迟触发，跟随游戏时间
  after(t, fn) { this.queue.push({ t, fn }); }
  // 声音按距离延迟到达，远处的爆炸先看见后听见
  sound(p, fn) { if (!this.audio) return; const d = this.cam ? this.cam.cam.position.distanceTo(p) : 0; d < 130 ? fn() : this.after(Math.min(1.1, d / 620), fn); }
  light(p, c, power, life, R) { let b = this.L[0]; for (const l of this.L) if (l.k < b.k) b = l; if (b.k > power) return; Object.assign(b, { x: p.x, y: p.y, z: p.z, c, p: power, k: power, life, t: 0, R }); }
  cap(i, a, b, R, c) { const q = this.C[i]; q.k = 1; q.c = c; G.capA.value[i].set(a.x, a.y, a.z, R); G.capB.value[i].copy(b); }
  sea(p) { return this.city?.isSea(p.x, p.z); }

  explosion(p, s, o = {}) {
    const real = s; if (this.cam) s *= 1 + 1.25 * clamp((this.cam.cam.position.distanceTo(p) - 160) / 1100, 0, 1); // 远处爆炸适当放大，保证看得清
    const S = this.smoke, q = clamp(1.25 - S.live / 1700, 0.28, 1), low = !o.air && p.y < s * 1.3, sea = low && this.sea(p), dim = 1 / (1 + this.glare * 0.55), tint = o.tint ? o.tint.map((v) => v * dim) : null, D = (c) => c.map((v) => v * dim); this.glare += real / 22; // 爆炸越密集，每一次越不刺眼，免得叠成一片白
    this.sparks.glow(p, s * 2.4, tint || D([3.6, 1.7, 0.62]), 0.12 + s * 0.002); this.sparks.glow(p, s * 0.9, D([10, 7, 4]), 0.07); if (s > 13) this.sparks.star(p, s * 5.5, tint || D([4.5, 2.7, 1.5]), 0.17); this.light(p, o.lc || ORANGE, (9 + s * 1.25) * dim, 0.32 + s * 0.016, 40 + s * 8);
    const n = Math.max(2, Math.round(clamp(2 + s * 0.24, 3, 13) * q)); for (let i = 0; i < n; i++) { const a = rand(TAU), e = Math.asin(rand(low ? -0.15 : -0.8, 1)), c = Math.cos(e), v = s * rand(0.5, 2.0), x = Math.cos(a) * c, y = Math.sin(e), z = Math.sin(a) * c; S.add(p.x + x * s * 0.14, p.y + y * s * 0.14, p.z + z * s * 0.14, x * v, y * v, z * v, { life: rand(0.75, 1.25) * (0.75 + s * 0.028), s0: s * 0.22, s1: s * rand(0.62, 1.0), heat: rand(0.95, 1.2), c: FIRE, drag: 3.1, rise: 2 + s * 0.14, f1: 0.94 }); }
    for (let i = 0; i < n * 0.55; i++) { const a = rand(TAU), v = s * rand(0.25, 0.8); S.add(p.x + rand(-s, s) * 0.3, p.y + rand(0, s) * 0.35, p.z + rand(-s, s) * 0.3, Math.cos(a) * v, rand(0.3, 1.1) * s, Math.sin(a) * v, { life: rand(1.8, 3.4) * (0.75 + s * 0.016), s0: s * 0.32, s1: s * rand(0.85, 1.35), heat: 0.62, a: 0.92, c: SOOT, drag: 1.9, rise: 4 + s * 0.11, f0: 0.22, f1: 0.86, delay: 0.05 }); }
    const m = Math.round(clamp(8 + s * 0.9, 8, 54) * q); for (let i = 0; i < m; i++) { const a = rand(TAU), e = Math.asin(rand(-0.3, 1)), c = Math.cos(e), v = s * rand(1.6, 7) + 16; this.sparks.add(p.x, p.y, p.z, Math.cos(a) * c * v, Math.sin(e) * v, Math.sin(a) * c * v, rand(0.35, 1.25), rand(0.07, 0.20) * (1 + s * 0.012), 0.035, 1.5, 26, 11, 4.6, 1.2); }
    if (s > 9 && !o.quiet) this.warp.shock(p, s * 0.5, s * 5, 0.30 + s * 0.011, 0.007 + s * 0.00018, 0.20);
    if (s > 11 && !o.quiet) for (let i = 0; i < 2 + s * 0.12; i++) { const a = rand(TAU), v = s * rand(1.2, 3.2) + 12; this.debris.spawn(p.x, p.y + 1, p.z, Math.cos(a) * v, rand(0.5, 1.5) * v, Math.sin(a) * v, rand(0.5, 1.5) + s * 0.02, 0x2b2927, 1, Math.random() < 0.5 ? 1 : 0); }
    if (low) { if (sea) this.splash(p, s * 1.1); else { this.dmg?.stamp(p.x, p.z, real * 1.25, 0.95, 0, s > 12 ? 0.8 : 0.3, 0.9); this.ring(p, s * 0.9, Math.round(clamp(s * 0.55, 4, 20) * q), 2.6); } } if (s > 7) this.dmg?.stamp(p.x, p.z, real * 2.4, 0, 1);
    if (!o.quiet && s > 7 && p.y < 60) for (const c of this.traffic?.blast(p, real * 1.7) || []) this.debris.car(c, p, clamp(s / 22, 0.5, 2.2));
    if (!sea && p.y < 170 && s > 9 && Math.random() < (o.fire ?? (real > 18 ? 0.30 : 0.12))) this.fire(p, s * rand(0.35, 0.6), rand(7, 16)); this.cam?.shakeAt(p, real * (o.quiet ? 0.007 : 0.013)); this.sound(p, () => this.audio.explosion(p, s));
  }
  // 重型爆轰：火球、马赫环、贴地尘墙、蘑菇云
  bigBlast(p, R, o = {}) {
    if (this.cam) R *= 1 + 0.35 * clamp((this.cam.cam.position.distanceTo(p) - 500) / 1200, 0, 1);
    const S = this.smoke, g = Math.max(2, p.y), sea = this.sea(p); const near = this.cam ? clamp((this.cam.cam.position.distanceTo(p) - 120) / 480, 0, 1) : 1, H = (0.42 + 0.58 * near) / (1 + this.glare * 0.12); this.glare += 1.5; this.sparks.glow(p, R * 4, [7 * H, 4 * H, 2 * H], 0.42, 0.2); this.sparks.star(p, R * 14, [4 * H, 3 * H, 2.6 * H], 0.5); this.light(p, [1, 0.62, 0.32], 95 * H, 2.4, R * 13); _v.set(p.x, p.y + R * 0.8, p.z); this.light(_v, [1, 0.42, 0.14], 60 * H, 3.6, R * 9);
    this.warp.shock(p, R * 0.3, R * 7.5, 1.6, 0.040, 0.14); this.warp.shock(p, R * 0.2, R * 4, 1.0, 0.02, 0.22, 0.09); if (o.shell) this.shells.spawn(p, R * 0.2, R * 1.9, 0.75, o.shell);
    for (let i = 0; i < 34; i++) { const a = rand(TAU), e = Math.asin(rand(-0.1, 1)), c = Math.cos(e), v = R * rand(0.6, 2.6); S.add(p.x, g, p.z, Math.cos(a) * c * v, Math.sin(e) * v, Math.sin(a) * c * v, { pri: 1, life: rand(1.6, 2.9), s0: R * 0.20, s1: R * rand(0.55, 0.95), heat: rand(1.05, 1.3), c: FIRE, drag: 2.7, rise: R * 0.16, f1: 0.92 }); }
    // 低空冷凝环与一圈圈向外滚动的尘墙
    for (let i = 0; i < 44; i++) { const a = i / 44 * TAU + rand(0.1), v = R * 4.4; S.add(p.x + Math.cos(a) * R, g + R * 0.75, p.z + Math.sin(a) * R, Math.cos(a) * v, 0, Math.sin(a) * v, { pri: 1, life: rand(0.55, 0.85), s0: R * 0.10, s1: R * 0.62, a: 0.20, c: VAPOR, k: 1, drag: 1.5, rise: 0, f0: 0.1 }); }
    for (let w = 0; w < 4; w++) this.after(w * 0.17, () => { const n = 20 + w * 5; for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(0.2), r = R * (0.6 + w * 0.7), v = R * (2.7 - w * 0.4) * rand(0.85, 1.1); S.add(p.x + Math.cos(a) * r, R * 0.14, p.z + Math.sin(a) * r, Math.cos(a) * v, rand(1, 6), Math.sin(a) * v, { pri: 1, life: rand(4.5, 7.5), s0: R * 0.22, s1: R * rand(0.75, 1.15), a: 0.92, c: sea ? SPRAY : DUST, k: 1, drag: 1.3, rise: rand(1, 4), f1: 0.72 }); } });
    // 烟柱持续供给，顶盖由同一股气流翻卷而成，二者始终连在一起
    const top = R * 2.5, T = 3.6; for (let i = 0; i < 64; i++) this.after(0.12 + i / 64 * T, () => { const h = i / 64, a = rand(TAU), r = R * 0.20 * rand(0, 1); S.add(p.x + Math.cos(a) * r, g + R * rand(0.05, 0.35), p.z + Math.sin(a) * r, Math.cos(a) * 2, top * rand(0.62, 0.86) * 0.78, Math.sin(a) * 2, { pri: 1, life: rand(5.5, 8), s0: R * 0.26, s1: R * rand(0.46, 0.66), heat: Math.max(0.35, 1.0 - h * 0.8), c: SOOT, drag: 0.78, rise: R * 0.035, f0: 0.10, f1: 0.66 }); });
    for (let i = 0; i < 74; i++) this.after(0.45 + i * 0.021, () => { const h = i / 74, a = rand(TAU), r = R * rand(0.05, 0.55), y = g + R * 0.9 + top * 0.42 * h, v = R * rand(0.30, 0.62); S.add(p.x + Math.cos(a) * r, y + rand(-0.12, 0.2) * R, p.z + Math.sin(a) * r, Math.cos(a) * v, top * (0.50 - h * 0.22), Math.sin(a) * v, { pri: 1, life: rand(7, 11), s0: R * 0.34, s1: R * rand(0.72, 1.12), heat: rand(0.62, 1.05) - h * 0.15, c: SOOT, drag: 0.85, rise: R * 0.045, f0: 0.06, f1: 0.64 }); });
    for (let i = 0; i < 150; i++) { const a = rand(TAU), e = Math.asin(rand(0, 1)), c = Math.cos(e), v = R * rand(1.4, 6); this.sparks.add(p.x, g, p.z, Math.cos(a) * c * v, Math.sin(e) * v, Math.sin(a) * c * v, rand(0.8, 2.4), rand(0.16, 0.42), 0.04, 1.0, 26, 13, 5.2, 1.3); }
    for (let i = 0; i < 80; i++) { const a = rand(TAU), v = R * rand(0.5, 2.4); this.debris.spawn(p.x + Math.cos(a) * R * 0.3, g + 2, p.z + Math.sin(a) * R * 0.3, Math.cos(a) * v, rand(0.7, 1.7) * v, Math.sin(a) * v, rand(1.2, 6), 0x4b4743, rand(0.5, 1), Math.random() < 0.22 ? 1 : 0); }
    if (sea) for (let i = 0; i < 6; i++) this.after(i * 0.07, () => this.splash(_v.set(p.x + rand(-R, R) * 0.4, 0, p.z + rand(-R, R) * 0.4).clone(), R * 0.7)); else this.dmg?.stamp(p.x, p.z, R * 1.7, 1, 0, 1, 1);
    for (const c of this.traffic?.blast(p, R * 3.2) || []) this.debris.car(c, p, 2.4); if (!sea) for (let i = 0; i < 4; i++) { const a = rand(TAU), r = R * rand(0.5, 1.8); this.fire({ x: p.x + Math.cos(a) * r, y: 3, z: p.z + Math.sin(a) * r }, R * rand(0.14, 0.24), rand(14, 26)); }
    this.cam?.shakeAt(p, 1.6); this.sound(p, () => this.audio.play(o.nova ? 'nova' : 'meteor', p));
  }
  // 持续燃烧的火点，向上冒黑烟
  fire(p, s, life) { if (this.fires.length > 15) this.fires.shift(); this.fires.push({ x: p.x, y: Math.max(1, p.y), z: p.z, s: clamp(s, 3, 15), life, t: 0, n: 0 }); }
  dust(p, r, n = 3, c = DUST) { for (let i = 0; i < n; i++) { const a = rand(TAU), v = r * rand(0.4, 1.4); this.smoke.add(p.x + Math.cos(a) * r * 0.3, p.y + rand(0, r * 0.3), p.z + Math.sin(a) * r * 0.3, Math.cos(a) * v, rand(0.1, 0.6) * r, Math.sin(a) * v, { life: rand(1.3, 2.8), s0: r * 0.35, s1: r * rand(0.8, 1.35), a: 0.78, c, k: 1, drag: 2.4, rise: 1.5 }); } }
  ring(p, r, n, sp = 3, c = DUST, a0 = 0.85) { const o = rand(TAU), y = c === VAPOR ? p.y : Math.max(0.5, Math.min(p.y, 6)); for (let i = 0; i < n; i++) { const a = o + i / n * TAU, v = r * sp * rand(0.8, 1.2), s = r * rand(0.35, 0.6); this.smoke.add(p.x + Math.cos(a) * r * 0.4, y + s * 0.25, p.z + Math.sin(a) * r * 0.4, Math.cos(a) * v, rand(0, 4), Math.sin(a) * v, { life: rand(1.4, 2.9), s0: s * 0.5, s1: s * 1.7, a: a0, c, k: 1, drag: 2.3, rise: rand(0.5, 2.5) }); } }
  // 垂直于 d 的蒸汽环：突破音障和急闪
  vapor(p, d, r, n = 20, a0 = 0.4) { a0 *= 0.42; n = Math.round(n * 1.4); const u = new THREE.Vector3(d.z, 0, -d.x); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const w = new THREE.Vector3().crossVectors(d, u); for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), x = u.x * c + w.x * s, y = u.y * c + w.y * s, z = u.z * c + w.z * s, v = r * 3; this.smoke.add(p.x + x * r * 0.4, p.y + y * r * 0.4, p.z + z * r * 0.4, x * v, y * v, z * v, { life: rand(0.35, 0.6), s0: r * 0.10, s1: r * 0.5, a: a0, c: VAPOR, k: 1, drag: 2.4, rise: 0, f0: 0.12 }); } }
  splash(p, s) { this.ocean?.poke(p.x, p.z, p.x, p.z, Math.max(3, s * 0.42), Math.min(2.8, s * 0.13), 1); this.burst({ x: p.x, y: 1.5, z: p.z }, Math.min(26, s | 0), 20 + s * 1.7, [4.4, 2.5, 1.5], { x: 0, y: 1, z: 0 }, 0.8, 0.10, 1.1); for (let i = 0; i < clamp(s * 0.6, 4, 22); i++) { const a = rand(TAU), v = s * rand(0.15, 0.8); this.smoke.add(p.x, 0.6, p.z, Math.cos(a) * v, s * rand(1, 3.6), Math.sin(a) * v, { life: rand(0.9, 1.9), s0: s * 0.12, s1: s * rand(0.32, 0.62), a: 0.72, c: SPRAY, k: 1, drag: 1.4, rise: -s * 0.55 - 5 }); } this.ring({ x: p.x, y: 0.5, z: p.z }, s * 0.8, Math.round(clamp(s * 0.35, 4, 14)), 2.4, SPRAY, 0.5); }
  burst(p, n, speed, c, dir = null, spread = 1, w = 0.14, life = 0.7) { for (let i = 0; i < n; i++) { _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(spread); if (dir) _v.add(dir).normalize(); const v = speed * rand(0.3, 1.1); this.sparks.add(p.x, p.y, p.z, _v.x * v, _v.y * v, _v.z * v, rand(0.4, 1) * life, w * rand(0.5, 1.2), 0.04, 1.8, 22, c[0], c[1], c[2]); } }

  // 横向闪断光条：变形和瞬移时像信号错位
  bars(p, n, w, life) { for (let i = 0; i < n; i++) { const g = Math.random() < 0.4; this.sparks.add(p.x + rand(-1, 1) * w * 0.35, p.y + rand(-9, 9), p.z + rand(-1, 1) * w * 0.35, 0, 0, 0, life * rand(0.4, 1.1), rand(0.03, 0.13), w * rand(0.5, 1.3), 1, 0, ...(this.barC || BARC)[g ? 1 : 0], 3); } }
  // 放射光线
  ray(p, dir, spread, len, w, c, life) { _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(spread).add(dir).normalize(); const v = len / 0.05; this.sparks.add(p.x + _v.x * len * 0.5, p.y + _v.y * len * 0.5, p.z + _v.z * len * 0.5, _v.x * v * 0.02, _v.y * v * 0.02, _v.z * v * 0.02, life, w, 50 * len / v, 0.001, 0, c[0], c[1], c[2]); }

  // ---- 城市回调 ----
  cellPuff(x, y, z, vx, vy, vz, heat) { const k = 0.28; this.smoke.add(x + rand(-4, 4), y + rand(-3, 3), z + rand(-4, 4), vx * k + rand(-7, 7), vy * k + rand(0, 6), vz * k + rand(-7, 7), { life: rand(1.6, 3.4), s0: rand(3, 5), s1: rand(9, 17), heat: heat && Math.random() < 0.5 ? 0.9 : 0, a: 0.85, c: heat ? [0.20, 0.18, 0.165] : DUST, k: heat ? 0 : 1, drag: 2.2, rise: rand(1, 4), f1: 0.9 }); }
  collapseHit(p, size, n) {
    if (n < 6) return; const k = clamp(n / 200, 0.2, 1.7), r = size * 0.6 + 12 * k; p.y = 1; this.ring(p, r, 9 + k * 12 | 0, 2.2); this.after(0.25, () => this.ring(p, r * 1.5, 7 + k * 12 | 0, 1.8)); for (let i = 0; i < 3 + k * 6; i++) this.after(i * 0.07, () => this.smoke.add(p.x + rand(-r, r) * 0.5, rand(2, 10), p.z + rand(-r, r) * 0.5, rand(-7, 7), rand(8, 26) * (0.6 + k * 0.5), rand(-7, 7), { life: rand(3, 6), s0: r * 0.3, s1: r * rand(0.8, 1.25), a: 0.9, c: DUST, k: 1, drag: 1.1, rise: 2.5 }));
    if (k > 0.35) this.warp.shock(p, r * 0.5, r * 4, 0.7, 0.014 * k, 0.3); this.cam?.shakeAt(p, 0.5 * k); this.sound(p, () => this.audio.collapse(p, k)); this.dmg?.stamp(p.x, p.z, size * 0.9, 0.35, 0, 0.7, 0); this.dmg?.stamp(p.x, p.z, size * 1.8, 0, 1); for (const c of this.traffic?.blast(p, r * 1.2) || []) this.debris.car(c, p, 0.8);
  }
  rumble(p, k, size = 20) { this.cam?.shakeAt(p, 0.12 * k); this.dust(p, 9 + size * 0.35, 2 + k * 3 | 0); this.sound(p, () => this.audio.crunch(p, k)); }
  groundHit(p, r) { this.ring(p, r * 0.7, 10, 2.2); this.dust(p, r * 0.5, 3); this.cam?.shakeAt(p, 0.35); this.dmg?.stamp(p.x, p.z, r, 0.4, 0.6, 0.8, 0); this.sound(p, () => this.audio.crunch(p, 1)); }

  update(dt, cam) {
    this.glare *= Math.exp(-2.6 * dt);
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if ((q.t -= dt) <= 0) { this.queue.splice(i, 1); q.fn(); } }
    this.L.forEach((l, i) => { if (l.k > 0) { l.t += dt; const u = 1 - l.t / l.life; l.k = u > 0 ? l.p * u * u : 0; } if (l.k > 0) { G.fxP.value[i].set(l.x, l.y, l.z, l.R); G.fxC.value[i].set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k); } else { G.fxP.value[i].w = 0; G.fxC.value[i].set(0, 0, 0); } });
    this.C.forEach((c, i) => { if (c.k > 0.01) { G.capC.value[i].set(c.c[0] * c.k, c.c[1] * c.k, c.c[2] * c.k); c.k *= Math.exp(-dt * 11); } else { c.k = 0; G.capA.value[i].w = 0; } });
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; f.t += dt; if (f.t > f.life) { this.fires.splice(i, 1); continue; } if ((f.n -= dt) < 0) { f.n = rand(0.16, 0.30); const k = Math.min(1, (f.life - f.t) / 3), s = f.s * k; this.smoke.add(f.x + rand(-1, 1) * s * 0.4, f.y, f.z + rand(-1, 1) * s * 0.4, 0, s * 0.7, 0, { life: rand(0.8, 1.3), s0: s * 0.35, s1: s * 0.8, heat: 1.05, c: FIRE, drag: 0.6, rise: s * 0.7, f0: 0.05, f1: 0.75 }); if (Math.random() < 0.8) this.smoke.add(f.x, f.y + s * 0.7, f.z, rand(-1, 1), s * 0.6, rand(-1, 1), { life: rand(4.5, 7.5), s0: s * 0.5, s1: s * rand(2.2, 3.4), heat: 0, a: 0.62, c: SOOT, drag: 0.3, rise: 6 + s * 0.35, f0: 0.25, f1: 0.8 }); } }
    this.debris.update(dt); this.shells.update(dt); this.trails.update(); this.smokeTrails.update(); this.warp.update(dt); this.smoke.update(dt, cam); this.sparks.flush();
  }
  clear() { this.smoke.clear(); this.debris.clear(); this.fires.length = 0; }
}
