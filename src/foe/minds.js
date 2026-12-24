// 各头巨兽平时怎么移动、什么时候出招。返回 [想要的速度, 转身快慢, 相对目标朝向的偏角]。
import * as THREE from 'three';
import { TEAL, TLC } from './shots.js';
import { clamp, damp, rand, smooth, wrapPi, TAU } from '../util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 绕着玩家兜圈的航向；越界时先往自己的地盘拐
const circle = (b, P, R) => { const a = Math.atan2(b.pos.x - P.x, b.pos.z - P.z) + b.sgn * 0.75; let x = P.x + Math.sin(a) * R, z = P.z + Math.cos(a) * R; const d = Math.hypot(x - b.home.x, z - b.home.z), L = b.spec.L * 0.85; if (d > L) { x = b.home.x + (x - b.home.x) * L / d; z = b.home.z + (z - b.home.z) * L / d; } if (Math.hypot(x - b.pos.x, z - b.pos.z) < 26) b.sgn = -b.sgn; return wrapPi(Math.atan2(x - b.pos.x, z - b.pos.z) - b.yaw); };

export const MIND = {
  // 公牛：四足奔跑，不停兜圈找角度
  horn(b, dt, D, P) { b.cool -= dt; if ((b.modeT -= dt) < 0) { b.modeT = rand(3, 6); b.sgn = -b.sgn; } if (b.cool <= 0 && D < 950) b.choose(D, P.y); return [b.spec.spd * (b.raged ? 1.35 : 1), 1.5, circle(b, P, 230)]; },
  // 鲨鱼：钻在地下只露背鳍；跃出地面后会在地上待几秒，那是反击的机会
  saw(b, dt, D, P, off) {
    b.cool -= dt; b.modeT -= dt; const g = b.g;
    if (b.mode === 'swim') {
      b.alt = -34 * b.S * b.dig; if ((b.tickD -= dt) < 0) { b.tickD = 0.09; const x = b.pos.x, z = b.pos.z, sea = g.city.isSea(x, z); g.city.damageSphere(V3(x, 12, z), 24 * b.S, { force: 70, heat: false }); if (sea) g.fx.splash({ x, y: 0, z }, 22); else { g.fx.dust({ x: x + rand(-12, 12), y: 2, z: z + rand(-12, 12) }, 15, 2); g.fx.dmg?.stamp(x, z, 22 * b.S, 0.7, 0.6, 1, 0); for (let i = 0; i < 2; i++) g.fx.debris.spawn(x + rand(-9, 9), 3, z + rand(-9, 9), rand(-26, 26), rand(14, 48), rand(-26, 26), rand(1, 3), 0x5b544c, 0, 0); } g.audio.play('drill', b.pos); }
      if (b.cool <= 0 && D < 900) b.choose(D, P.y); return [b.raged ? 108 : 88, 1.7, circle(b, P, 210)];
    }
    b.alt = null; if (b.modeT <= 0) { b.start('dive'); return [0, 0, off]; } if (b.cool <= 0) b.choose(D, P.y); return [D > 150 ? b.spec.spd : 0, 1, off];
  },
  // 法师：飘在空中绕圈，保持距离
  crown(b, dt, D, P, off) { b.cool -= dt; if (b.cool <= 0 && D < 950) b.choose(D, P.y); return [0, 1.3, off]; },
  abyss(b, dt, D, P, off) { b.cool -= dt; if (D > 1100) b.cool = Math.max(b.cool, 0.6); if (b.cool <= 0 && D < 1100) b.choose(D, P.y, off); return [D > 330 && Math.abs(off) < 1 ? b.spec.spd * (b.raged ? 1.25 : 1) * smooth(330, 410, D) : 0, 1, off]; },
};

// 悬冠的飞行：升空、盘旋；失去平衡时直接摔到地上
export function hover(b, dt, P) {
  const g = b.g, up = b.stag <= 0 && (b.state === 'fight' || (b.state === 'wake' && b.raged)); b.hov = damp(b.hov, up ? 1 : 0, up ? 1.8 : 6, dt); if (b.state === 'sleep' || b.state === 'leave') return;
  if (up) {
    b.vy = 0; b.alt = damp(b.alt ?? 0, clamp(P.y - 48, 62, 190) + Math.sin(b.T * 0.8) * 7, b.act ? 0.7 : 1.1, dt); b.orb = (b.orb ?? rand(TAU)) + dt * (b.act ? 0.10 : 0.30) * (b.raged ? 1.4 : 1); let x = b.home.x + Math.sin(b.orb) * 150, z = b.home.z + Math.cos(b.orb) * 150; const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1; if (d < 190) { x += dx / d * (190 - d); z += dz / d * (190 - d); } b.pos.x = damp(b.pos.x, x, 0.7, dt); b.pos.z = damp(b.pos.z, z, 0.7, dt);
    if (Math.random() < dt * 40) { const a = rand(TAU), r = rand(8, 30) * b.S; g.fx.sparks.add(b.pos.x + Math.cos(a) * r, b.alt + rand(-6, 10), b.pos.z + Math.sin(a) * r, 0, rand(-46, -14), 0, rand(0.6, 1.3), rand(0.12, 0.3), 0.06, 0.5, 0, ...TEAL.map((v) => v * 0.55)); }
  } else if ((b.alt ?? 0) > 0) {
    b.vy += 150 * dt; b.alt -= b.vy * dt; if (b.alt <= 0) { b.alt = 0; const p = V3(b.pos.x, 3, b.pos.z), S = b.S; g.fx.groundHit(p.clone(), 44 * S); g.fx.ring(p, 34 * S, 24, 3); g.fx.warp.shock(p, 10, 240, 0.9, 0.05, 0.16); g.city.damageSphere(p, 34 * S, { force: 90, heat: false }); g.audio.play('slam', p); g.rig.shakeAt(p, 0.7); b.rig.kick('chest', 260); b.rig.kick('hip', 120); for (let i = 0; i < 14; i++) g.fx.debris.spawn(p.x, 4, p.z, rand(-70, 70), rand(20, 80), rand(-70, 70), rand(1.5, 5), 0x5b544c, 0, 0); g.fx.light(p, TLC, 40, 0.6, 380); }
  }
}
