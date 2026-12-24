// 巢柱：长在城里的肉柱。活着时给同一处的巨兽提供护体；远处用一道光柱指路。
import * as THREE from 'three';
import { beastData, beastMat, TONES } from './model.js';
import { ADD, U } from '../fx/light.js';
import { TEAL, TLC } from './shots.js';
import { clamp, damp, rand, smooth, TAU } from '../util.js';
import { Soak } from '../run/rules.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const NEST_HP = 130;
export class Nest {
  constructor(g, i) {
    this.g = g; this.i = i; this.on = false; this.hp = NEST_HP; this.soak = new Soak(); this.u = { uGlowC: { value: V3(...TONES.nest.glow) }, uPulse: { value: 1 }, uHurt: { value: 0 }, uRage: { value: 0 }, uDis: { value: 0 }, uWound: { value: 0 }, uHitR: { value: 13 }, uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uCoreP: { value: V3(0, 57, 0) }, uEye: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) } };
    this.m = new THREE.Mesh(beastData('nest').g, beastMat(this.u, TONES.nest, 'nest')); this.m.castShadow = this.m.receiveShadow = true; this.m.visible = false; g.scene.add(this.m); const t = (y, r) => ({ kind: 'nest', own: this, p: V3(), y, r, on: false, fall: -1, cap: 7, mult: 1, hp: 1, max: 1 }); this.parts = [t(30, 24), t(66, 20)];
  }
  place(x, z) { this.on = true; this.dead = 0; this.hp = NEST_HP; this.soak = new Soak(); this.S = rand(0.92, 1.12); this.m.position.set(x, -2, z); this.m.scale.setScalar(this.S); this.m.rotation.y = rand(TAU); this.m.visible = true; this.u.uDis.value = 0; for (const t of this.parts) { t.on = true; t.p.set(x, t.y * this.S, z); t.r = (t.y > 50 ? 20 : 24) * this.S; } }
  off() { this.on = false; this.m.visible = false; for (const t of this.parts) t.on = false; }
  leave() { if (!this.on || this.dead) return; this.dead = 0.001; for (const t of this.parts) t.on = false; }
  // 被裂角一头撞碎
  smash() { if (!this.on || this.dead) return; this.hp = 0.01; this.damage(1, 'chain', this.parts[0], this.parts[0].p); }
  damage(d, by, t, p) {
    if (!this.on || this.dead) return false; const run = this.g.run; const [cr, ck] = run.crit(); d = by === 'chain' && d <= 26 ? d : this.soak.take(by, d * (this.g.combat.hs[by] ?? 1)); d *= run.power(this) * ck; if (d <= 0) return false; this.hp -= d; this.u.uHurt.value = 1; const q = V3().subVectors(this.g.rig.cam.position, t.p).normalize().multiplyScalar(t.r * 0.7).add(t.p); this.u.uWound.value = 1 - Math.max(0, this.hp) / NEST_HP; { const H = this.u.uHit.value; let h = H[0]; for (const e of H) if (e.w < h.w) h = e; h.set(q.x, q.y, q.z, 0.7 + d * 0.04); } run.struck(d, false, by, q, this, cr); if ((this.fxT ?? 0) <= 0) { this.fxT = 0.05; this.g.fx.burst(q, 8 + d * 0.5, 90, TEAL, null, 1, 0.15, 0.6); this.g.fx.sparks.glow(q, 9 + d * 0.5, [3.4, 2.2, 1.1], 0.09); this.g.audio.play(d > 14 ? 'hitBig' : 'hit', q, rand(1.0, 1.15)); } if (this.hp > 0) return false;
    this.dead = 0.001; for (const q of this.parts) q.on = false; const f = this.g.fx, c = V3(this.m.position.x, 50, this.m.position.z); f.explosion(c, 44, { tint: TEAL, lc: TLC, air: true }); f.shells.spawn(c, 8, 90, 0.6, [0.6, 4, 3]); f.burst(c, 70, 170, TEAL, null, 1, 0.2, 1.1); f.warp.shock(c, 10, 160, 0.8, 0.04); f.light(c, TLC, 60, 0.9, 420); this.g.rig.shakeAt(c, 0.7); this.g.audio.play('burst', c); for (let i = 0; i < 5; i++) f.after(0.12 + i * 0.13, () => f.explosion(V3(c.x + rand(-14, 14), rand(8, 84), c.z + rand(-14, 14)), rand(16, 28), { quiet: true, tint: TEAL, lc: TLC, air: true })); run.nestDown(this); return true;
  }
  update(dt) {
    if (!this.on) return; this.soak.tick(dt, 22, this.g.run.up); const c = this.g.rig.cam.position, P = this.m.position; this.m.visible = Math.hypot(c.x - P.x, c.z - P.z) < 3400; this.u.uHurt.value = damp(this.u.uHurt.value, 0, 9, dt); this.fxT = (this.fxT ?? 0) - dt; for (const h of this.u.uHit.value) h.w *= Math.exp(-2.6 * dt); this.u.uPulse.value = 1 + 0.35 * (1 - this.hp / NEST_HP) * Math.sin(this.g.real * 14); if (this.dead) { this.dead += dt; this.u.uDis.value = smooth(0.1, 1.9, this.dead); P.y = -2 - 26 * smooth(0.2, 1.9, this.dead); if (this.dead > 2) this.off(); } else if (this.m.visible && Math.random() < dt * 5) { const a = rand(TAU); this.g.fx.sparks.add(P.x + Math.cos(a) * 12, rand(20, 80), P.z + Math.sin(a) * 12, rand(-3, 3), rand(6, 20), rand(-3, 3), rand(1.5, 3), 0.22, 0.05, 0.4, -4, ...TEAL.map((v) => v * 0.6)); }
  }
}
// 指路的光柱
export class Beacon {
  constructor(scene) { this.u = { ...U(), k: { value: 0 }, col: { value: V3(0.10, 0.85, 0.62) } }; this.m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 p = modelViewMatrix*vec4(position, 1.0); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }', fragmentShader: 'varying vec2 vU; varying vec3 vN, vV; uniform float uTime, k; uniform vec3 col; uniform sampler2D uNoise; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float n = texture2D(uNoise, vec2(vU.x*0.5, vU.y*2.0 - uTime*0.05)).r; gl_FragColor = vec4(col*e*(0.45 + 0.8*n)*exp(-vU.y*2.6)*smoothstep(0.0, 0.03, vU.y)*k, 1.0); }' })); this.m.frustumCulled = false; this.m.visible = false; scene.add(this.m); }
  set(x, z, r, k) { this.m.visible = k > 0.004; this.m.position.set(x, 0, z); this.m.scale.set(r, 1500, r); this.u.k.value = k; }
  hide() { this.m.visible = false; }
}
