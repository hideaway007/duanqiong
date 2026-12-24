// 第三人称镜头：弹簧跟随、速度视野、震屏、演出镜头。
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from './util.js';
import { settings } from './config.js';

const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3();
export class CameraRig {
  constructor(aspect) {
    this.cam = new THREE.PerspectiveCamera(60, aspect, 1.5, 26000);
    this.yaw = 0.5; this.pitch = 0.05; this.focus = new THREE.Vector3(0, 40, 0); this.dist = 48; this.fov = 60; this.roll = 0; this.trauma = 0; this.rum = 0; this.fat = 0; this.amp = 0; this.side = 7; this.t = 0;
    this.kick = 0; this.fovKick = 0; this.cine = null; this.cineW = 0; this.pos = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 0, 1); this.lag = new THREE.Vector3();
  }
  // 震动分两路：重击取最大值、不累加；细碎震动汇成很轻的一层。一直在震时会逐渐钝化，只有新的重击才明显
  shake(a) { if (a >= 0.28) this.trauma = Math.max(this.trauma, Math.min(0.85, a * 0.85)); else this.rum = Math.min(0.28, this.rum + a * 0.09); }
  shakeAt(p, a) { const d = p.distanceTo(this.cam.position); this.shake(Math.min(0.9, a * clamp(1.25 - d / (420 + a * 700), 0, 1))); }
  look(dx, dy, k = 1) { this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k, -1.35, 1.35); }
  forward(o) { const c = Math.cos(this.pitch); return o.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); }

  // cine: { pos, look, fov, roll } 每帧由演出脚本给出
  update(dt, pl, city) {
    this.t += dt;
    const boost = pl.boostK, sp = pl.vel.length();
    _t.copy(pl.pos); _t.y += 12.5;
    this.lag.lerp(_d.copy(pl.vel).multiplyScalar(0.045), 1 - Math.exp(-7 * dt)); // 高速时机体会稍微冲到前面
    const fk = 18 + boost * 26 + smooth(80, 300, sp) * 20;
    this.focus.x = damp(this.focus.x, _t.x, fk, dt); this.focus.y = damp(this.focus.y, _t.y, fk, dt); this.focus.z = damp(this.focus.z, _t.z, fk, dt);
    if (this.focus.distanceTo(_t) > 60) this.focus.copy(_t);
    this.fight = damp(this.fight || 0, pl.facing ? 1 : 0, 2.2, dt); const fg = this.fight * (1 - boost); // 打巨兽时镜头往侧后方让开，翅膀不挡目标
    const wantD = lerp(pl.def.dist ?? 30, 46, boost) + fg * 7 + (pl.wk || 0) * (1 - boost) * 7 + (pl.camPull || 0);
    this.dist = damp(this.dist, wantD, 4, dt); this.side = damp(this.side, pl.camSide ?? 7.6 - boost * 2.6 + fg * 7.5, 5, dt);
    this.fovKick = damp(this.fovKick, 0, 5, dt); this.kick = damp(this.kick, 0, 9, dt);
    this.fov = damp(this.fov, 60 + boost * 13 + smooth(60, 460, sp) * 14 + (pl.camFov || 0), 6, dt);
    this.roll = damp(this.roll, -pl.bank * 0.16, 5, dt);

    this.forward(this.dir); _r.crossVectors(this.dir, _u).normalize();
    const c = this.pos.copy(this.focus).addScaledVector(this.dir, -(this.dist + this.kick)).addScaledVector(_r, this.side).addScaledVector(_u, 2.4 + boost * 3 + fg * 4.5 + (this.up = damp(this.up || 0, pl.camUp || 0, 5, dt)));
    // 镜头陷进楼里时，沿视线拉近到楼外最近的空位
    let pull = 0; const back = this.dist + this.kick; while (pull < back - 15 && (city.solid(c.x + this.dir.x * pull, c.y + this.dir.y * pull, c.z + this.dir.z * pull) || city.solid(c.x + this.dir.x * (pull + 3), c.y + this.dir.y * (pull + 3), c.z + this.dir.z * (pull + 3)))) pull += 1.5;
    this.pull = pull > (this.pull || 0) ? damp(this.pull || 0, pull, 30, dt) : damp(this.pull || 0, pull, 5, dt); c.addScaledVector(this.dir, this.pull);
    { const sea = city.isSea(c.x, c.z), f = sea ? 4.6 : 2.2, u = pl.sub && sea; const o = (u ? Math.min(c.y, -5) : Math.max(c.y, f)) - c.y; if (u !== this.uw) { this.uw = u; this.wy = this.lastY !== undefined ? this.lastY - (c.y + o) : 0; } this.wy = damp(this.wy || 0, 0, 13, dt); c.y += o + this.wy; this.lastY = c.y; }

    const cam = this.cam; let fov = this.fov + this.fovKick, roll = this.roll;
    cam.position.copy(c); _t.copy(c).addScaledVector(this.dir, 100);
    this.cineW = this.cine ? Math.min(1, this.cineW + dt * (this.cine.snap ? 60 : 3)) : Math.max(0, this.cineW - dt * 2.2);
    if (this.cine) { this.lastCine = this.cine; }
    if (this.cineW > 0 && this.lastCine) {
      const w = smooth(0, 1, this.cineW), q = this.lastCine;
      cam.position.lerp(q.pos, w); _t.lerp(q.look, w); fov = lerp(fov, q.fov ?? fov, w); roll = lerp(roll, q.roll ?? 0, w);
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.9); this.rum *= Math.exp(-3.2 * dt); const raw = this.trauma ** 2 + this.rum ** 2 * 0.5; this.fat = damp(this.fat, raw, raw > this.fat ? 1.1 : 0.45, dt); this.amp = raw / (1 + this.fat * 8);
    const s = this.amp * settings.shake, n = (a) => Math.sin(this.t * 41 + a * 9.1) * 0.65 + Math.sin(this.t * 63 + a * 4.7) * 0.35;
    cam.position.x += n(1) * s * 1.7; cam.position.y += n(2) * s * 1.7; cam.position.z += n(3) * s * 1.1;
    cam.up.set(0, 1, 0); cam.lookAt(_t); cam.rotateZ(roll + n(4) * s * 0.02); cam.rotateX(n(5) * s * 0.006); cam.rotateY(n(6) * s * 0.006); // 俯仰和偏航几乎不动，准星才不会跟着抖
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = clamp(fov, 12, 118); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}
