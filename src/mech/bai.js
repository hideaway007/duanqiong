// 「白鸢」：第二版的六翼重炮机。灰白、深蓝、暗红涂装，所有装甲由凸多面体拼成。
import * as THREE from 'three';
import { pbr } from '../gfx/core.js';
import { DEG } from '../util.js';
import { sym } from './pose.js';
import { rig, Builder, V, block, hull, off, prism } from './kit.js';

const C = { W: 0xd3d4d6, N: 0x1d2a44, D: 0x34363b, R: 0xa32a1c, G: 0xb5893c, S: 0x8f959d, C: 0x46c8ff };
// 每种涂装的 [金属度, 粗糙度]
const MR = { W: [0.08, 0.40], N: [0.30, 0.36], D: [0.92, 0.42], R: [0.12, 0.38], G: [1, 0.30], S: [1, 0.34], C: [0, 0.3] };

// [名称, 父骨骼, 绝对位置]
const J = [
  ['root', null, [0, 0, 0]], ['body', 'root', [0, 10, 0]], ['pelvis', 'body', [0, 9.4, 0]], ['waist', 'pelvis', [0, 10.3, 0]], ['chest', 'waist', [0, 11.5, 0]],
  ['head', 'chest', [0, 15.75, 0.15]], ['skB', 'pelvis', [0, 9.7, -0.95]], ['pack', 'chest', [0, 13.6, -1.6]],
  ['gun', 'pack', [-2.0, 15.0, -2.5]], ['gunB', 'gun', [-2.0, 15.0, 0.6]],
];
const PAIR = [
  ['pad', 'chest', [2.6, 15.0, 0]], ['sh', 'chest', [2.75, 14.5, 0]], ['el', 'sh', [3.05, 11.5, 0]], ['ha', 'el', [3.12, 8.2, 0.05]],
  ['skF', 'pelvis', [0.95, 9.75, 0.95]], ['skS', 'pelvis', [1.95, 9.7, 0]], ['th', 'pelvis', [1.3, 9.0, 0]], ['kn', 'th', [1.45, 5.2, 0.15]], ['an', 'kn', [1.55, 1.3, -0.1]],
  ['w1', 'pack', [1.35, 14.9, -2.5]], ['w2', 'pack', [1.55, 13.9, -2.7]], ['w3', 'pack', [1.35, 12.9, -2.5]],
];
const RIG = rig(J, PAIR, [-3.07, 7.25, 0.4]);

const cyl = (rt, rb, h, ax = 'y', n = 12) => { const g = new THREE.CylinderGeometry(rt, rb, h, n); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return g; };

const bell = (B, fn, joint, p, r, s, col = 'D') => {
  B[fn](joint, cyl(0.5 * s, 0.85 * s, 1.1 * s, 'y', 10), { p, r, col });
  B[fn](joint, cyl(0.62 * s, 0.70 * s, 0.12 * s, 'y', 10), { p: off(p, r, -0.55 * s), r, col: 'C', glow: 1.0 });
};
function wing(B, name, L) {
  const pts = (o, z0) => [[-0.75, -1.0, 0.2], [0.62, -1.2, 0.22], [-1.05, -3.6, 0.16], [0.95, -3.2, 0.2], [0.55, -L * 0.72, 0.13], [-0.75, -L * 0.8, 0.1], [-0.35, -L, 0.03]].flatMap(([x, y, t]) => [V(x * o, y, z0 + t), V(x * o, y, z0 - t)]);
  B.pair(name, block(1.0, 1.7, 0.9, { tx: 0.7, c: 0.15 }), { p: [0, -0.4, 0], col: 'N' });
  B.pair(name, hull(pts(1, 0)), { col: 'W' });
  B.pair(name, block(0.7, L * 0.34, 0.5, { tx: 1.25, c: 0.08 }), { p: [-0.05, -L * 0.34, 0], col: 'N' });
  B.pair(name, block(0.42, 0.7, 0.56, { c: 0.06 }), { p: [-0.05, -L * 0.56, 0], col: 'R' });
  B.pair(name, block(0.13, L * 0.52, 0.24, { c: 0.03 }), { p: [0.86, -L * 0.42, 0], r: [0, 0, -2.6], col: 'C', glow: 1.0 });
}

function buildParts() {
  const B = new Builder(RIG, C, MR);
  // 骨盆与裙甲
  B.add('pelvis', block(2.4, 1.5, 1.9, { c: 0.2 }), { col: 'N' });
  B.add('pelvis', block(0.72, 2.2, 1.0, { tx: 1.7, tz: 0.9 }), { p: [0, -0.4, 0.72], col: 'W' });
  B.add('pelvis', block(0.5, 0.7, 0.8), { p: [0, -1.55, 0.72], col: 'R' });
  B.add('pelvis', block(0.62, 0.42, 0.3), { p: [0, 0.32, 1.25], col: 'G' });
  B.both('pelvis', cyl(0.78, 0.78, 1.0, 'x'), { p: [1.15, -0.4, 0], col: 'D' });
  B.pair('skF', block(1.65, 2.9, 0.42, { tx: 0.72, c: 0.12 }), { p: [0.15, -1.25, 0.34], r: [-8, 0, 4], col: 'W' });
  B.pair('skF', block(1.3, 2.3, 0.35), { p: [0.12, -1.15, 0.06], r: [-8, 0, 4], col: 'N' });
  B.pair('skF', block(1.0, 0.34, 0.2, { c: 0.05 }), { p: [0.24, -2.1, 0.68], r: [-8, 0, 4], col: 'R' });
  B.pair('skF', block(0.5, 0.8, 0.16, { c: 0.05 }), { p: [0.1, -0.75, 0.52], r: [-8, 0, 4], col: 'N' });
  B.pair('skS', block(0.6, 3.6, 2.3, { tz: 0.62, c: 0.16 }), { p: [0.55, -1.35, 0], r: [0, 0, 9], col: 'W' });
  B.pair('skS', block(0.72, 1.0, 1.7, { c: 0.12 }), { p: [0.86, -3.2, -0.05], r: [0, 0, 9], col: 'N' });
  B.pair('skS', block(0.2, 1.5, 0.24, { c: 0.04 }), { p: [0.9, -1.3, 0.3], r: [0, 0, 9], col: 'C', glow: 1 });
  bell(B, 'pair', 'skS', [0.95, -3.75, -0.1], [14, 0, 9], 0.62);
  B.add('skB', block(2.3, 2.9, 0.5, { tx: 0.78, c: 0.14 }), { p: [0, -1.3, -0.35], r: [10, 0, 0], col: 'W' });
  B.add('skB', block(0.8, 2.2, 0.4), { p: [0, -1.3, -0.62], r: [10, 0, 0], col: 'N' });
  bell(B, 'both', 'skB', [0.72, -2.2, -0.85], [38, 0, 0], 0.5);
  // 腰
  B.add('waist', block(1.65, 1.7, 1.4, { c: 0.2 }), { p: [0, 0.45, 0], col: 'D' });
  B.add('waist', block(1.05, 1.1, 0.5, { tx: 1.2 }), { p: [0, 0.55, 0.66], col: 'N' });
  B.both('waist', cyl(0.2, 0.2, 1.5, 'y', 8), { p: [0.85, 0.5, 0.35], r: [0, 0, -10], col: 'S' });
  // 胸
  B.add('chest', block(2.3, 1.5, 2.0, { tx: 1.3, c: 0.2 }), { p: [0, 0.65, 0.1], col: 'N' });
  B.add('chest', block(3.3, 2.4, 2.7, { tx: 1.28, tz: 0.9, c: 0.3 }), { p: [0, 2.3, 0.1], col: 'W' });
  B.add('chest', block(4.1, 0.95, 2.45, { tx: 0.62, tz: 0.72, c: 0.18 }), { p: [0, 3.75, 0], col: 'W' });
  B.both('chest', block(1.7, 1.55, 1.05, { tz: 0.55, c: 0.18 }), { p: [1.12, 2.75, 1.4], r: [-10, 15, 4], col: 'N' });
  B.both('chest', block(1.15, 0.78, 0.36, { c: 0.08 }), { p: [1.2, 2.62, 1.98], r: [-10, 15, 4], col: 'G' });
  for (const y of [2.42, 2.62, 2.82]) B.both('chest', block(1.0, 0.08, 0.2, { c: 0.02 }), { p: [1.22, y, 2.14], r: [-10, 15, 4], col: 'D' });
  B.add('chest', block(1.0, 2.3, 0.9, { tx: 0.7, c: 0.16 }), { p: [0, 1.75, 1.55], r: [-9, 0, 0], col: 'N' });
  B.both('chest', block(0.26, 1.5, 0.3, { c: 0.05 }), { p: [0.52, 1.7, 1.98], r: [-9, 0, 16], col: 'R' });
  B.add('chest', block(0.62, 0.5, 0.5, { c: 0.1 }), { p: [0, 0.55, 1.42], col: 'G' });
  B.add('chest', new THREE.OctahedronGeometry(0.5, 0).scale(0.85, 1.15, 0.7), { p: [0, 2.85, 1.96], col: 'C', glow: 1.5 });
  B.both('chest', block(1.0, 0.8, 1.9, { tz: 0.75, c: 0.12 }), { p: [1.05, 4.25, 0.05], r: [0, 0, -20], col: 'W' });
  B.add('chest', block(1.5, 0.6, 1.5), { p: [0, 4.05, 0], col: 'D' });
  B.both('chest', block(0.7, 1.7, 1.9, { c: 0.12 }), { p: [1.98, 1.9, 0], r: [0, 0, -8], col: 'N' });
  B.both('chest', cyl(0.72, 0.72, 1.2, 'x'), { p: [2.3, 3.0, 0], col: 'D' });
  // 头
  B.add('head', cyl(0.42, 0.5, 0.9), { p: [0, 0, 0], col: 'D' });
  B.add('head', block(1.28, 1.2, 1.6, { tx: 0.68, tz: 0.72, sz: -0.05, c: 0.18 }), { p: [0, 1.0, -0.05], col: 'W' });
  B.add('head', block(1.14, 0.46, 0.5, { c: 0.08 }), { p: [0, 0.86, 0.55], col: 'D' });
  B.add('head', block(1.04, 0.2, 0.5, { tx: 0.9, c: 0.05 }), { p: [0, 0.88, 0.62], col: 'C', glow: 2.6 });
  B.add('head', block(1.2, 0.3, 0.62, { tx: 0.6, tz: 0.6, sz: -0.12, c: 0.06 }), { p: [0, 1.2, 0.58], r: [10, 0, 0], col: 'W' });
  B.both('head', block(0.36, 0.95, 1.05, { tz: 0.8, c: 0.08 }), { p: [0.52, 0.5, 0.28], r: [0, -9, 4], col: 'W' });
  B.add('head', block(0.52, 0.62, 0.42, { tx: 1.25, c: 0.08 }), { p: [0, 0.42, 0.68], col: 'S' });
  B.add('head', block(0.34, 0.34, 0.4, { c: 0.06 }), { p: [0, 0.08, 0.78], col: 'R' });
  B.add('head', prism([[1.35, 0.86], [1.75, 0.55], [3.5, -1.95], [3.0, -1.9], [1.4, -0.5]], 0.26), { col: 'W' });
  B.add('head', prism([[1.42, 0.92], [1.85, 0.62], [2.25, 0.02], [1.5, 0.3]], 0.36), { col: 'R' });
  B.both('head', block(0.36, 0.85, 0.85, { c: 0.1 }), { p: [0.74, 0.9, -0.12], col: 'N' });
  B.both('head', hull([V(0.8, 0.9, 0.1), V(0.98, 0.95, 0.05), V(0.82, 1.3, -0.35), V(0.98, 1.3, -0.3), V(1.55, 3.0, -1.7), V(0.9, 0.7, -0.4)]), { col: 'W' });
  B.add('head', block(0.8, 0.8, 0.5), { p: [0, 0.72, -0.86], col: 'N' });
  // 肩甲
  B.pair('pad', block(2.7, 2.3, 3.2, { tx: 0.66, tz: 0.78, sx: -0.2, c: 0.28 }), { p: [1.2, 0.5, 0], col: 'W' });
  B.pair('pad', block(2.2, 0.8, 2.7, { c: 0.14 }), { p: [1.25, -0.9, 0], col: 'N' });
  B.pair('pad', block(0.55, 3.0, 2.2, { tz: 0.55, c: 0.14 }), { p: [2.55, 0.05, 0], r: [0, 0, 10], col: 'W' });
  B.pair('pad', block(0.26, 1.5, 0.95, { tz: 0.6, c: 0.06 }), { p: [2.9, 0.15, 0], r: [0, 0, 10], col: 'R' });
  B.pair('pad', prism([[1.45, 1.3], [1.9, 0.6], [2.7, -2.3], [1.3, -1.6]], 0.3), { p: [1.0, 0, 0], col: 'N' });
  for (const z of [1, -1]) { B.pair('pad', block(1.5, 1.1, 0.4, { c: 0.1 }), { p: [1.2, 0.35, z * 1.42], r: [z * -9, 0, 0], col: 'N' }); for (const x of [0.85, 1.55]) B.pair('pad', cyl(0.24, 0.24, 0.3, 'z', 8), { p: [x, 0.35, z * 1.6], col: z > 0 ? 'R' : 'D' }); }
  // 手臂
  B.pair('sh', cyl(0.7, 0.7, 1.1, 'x'), { p: [0.1, 0, 0], col: 'D' });
  B.pair('sh', block(1.2, 2.5, 1.4, { tx: 0.86, c: 0.16 }), { p: [0.2, -1.55, 0], col: 'W' });
  B.pair('sh', block(1.34, 0.8, 1.1, { c: 0.1 }), { p: [0.22, -2.0, 0], col: 'N' });
  B.pair('el', cyl(0.66, 0.66, 1.35, 'x'), { col: 'D' });
  B.pair('el', block(1.85, 3.0, 2.05, { tx: 0.7, tz: 0.7, c: 0.2 }), { p: [0.05, -1.7, 0], col: 'W' });
  B.pair('el', block(1.45, 0.55, 1.55, { c: 0.1 }), { p: [0.05, -3.25, 0], col: 'N' });
  B.pair('el', block(0.9, 1.5, 0.35, { c: 0.08 }), { p: [0.05, -1.9, 0.92], r: [-7, 0, 0], col: 'N' });
  B.pair('el', block(0.45, 4.6, 1.7, { tz: 0.42, c: 0.12 }), { p: [1.12, -1.55, -0.1], r: [0, 0, 5], col: 'W' });
  B.pair('el', block(0.24, 1.8, 0.8, { tz: 0.6, c: 0.05 }), { p: [1.4, -1.9, -0.1], r: [0, 0, 5], col: 'R' });
  B.pair('el', block(0.2, 2.8, 0.18, { c: 0.04 }), { p: [1.32, -1.6, 0.5], r: [0, 0, 5], col: 'C', glow: 1 });
  B.pair('ha', block(0.8, 0.95, 1.1, { c: 0.12 }), { p: [0, -0.4, 0], col: 'D' });
  B.pair('ha', block(0.74, 0.62, 1.0, { c: 0.12 }), { p: [-0.06, -1.0, 0.12], col: 'S' });
  B.pair('ha', block(0.3, 0.6, 0.4, { c: 0.08 }), { p: [-0.42, -0.8, 0.45], col: 'S' });
  // 光束步枪，枪口朝 +Z
  B.add('rifle', block(0.86, 1.35, 4.4, { tx: 0.8, c: 0.14 }), { p: [0, 0.55, 1.0], col: 'N' }); B.add('rifle', block(0.62, 0.55, 3.8, { tx: 0.7, tz: 0.8, c: 0.1 }), { p: [0, 1.4, 0.9], col: 'W' });
  B.add('rifle', block(0.42, 0.50, 6.4, { c: 0.08 }), { p: [0, 0.92, 6.0], col: 'D' }); B.add('rifle', cyl(0.20, 0.20, 5.8, 'z', 14), { p: [0, 0.38, 5.9], col: 'S' }); for (const z of [3.6, 4.6, 5.6, 6.6]) B.add('rifle', block(0.62, 0.86, 0.22, { c: 0.05 }), { p: [0, 0.66, z], col: 'D' });
  B.add('rifle', block(0.74, 1.05, 1.1, { c: 0.12 }), { p: [0, 0.66, 9.3], col: 'D' }); B.add('rifle', cyl(0.24, 0.24, 0.14, 'z', 14), { p: [0, 0.66, 9.9], col: 'C', glow: 1.6 }); B.add('rifle', block(0.6, 1.15, 2.4, { tz: 0.7, c: 0.12 }), { p: [0, 0.35, -2.1], col: 'N' });
  B.add('rifle', block(0.44, 1.5, 0.66, { c: 0.08 }), { p: [0, -0.5, -0.05], r: [14, 0, 0], col: 'D' }); B.add('rifle', block(0.6, 1.5, 1.0, { c: 0.1 }), { p: [0, -0.55, 2.0], r: [-8, 0, 0], col: 'R' }); B.add('rifle', block(0.36, 0.42, 1.5, { c: 0.06 }), { p: [0, 1.95, 0.5], col: 'D' }); B.add('rifle', cyl(0.13, 0.13, 0.1, 'z', 10), { p: [0, 1.95, 1.28], col: 'C', glow: 1.4 });
  // 腿
  B.pair('th', cyl(0.82, 0.82, 1.2, 'x'), { p: [0.05, 0, 0], col: 'D' });
  B.pair('th', block(1.65, 3.3, 2.0, { tx: 1.1, tz: 1.08, c: 0.22 }), { p: [0.1, -1.7, 0.05], col: 'W' });
  B.pair('th', block(0.85, 2.0, 0.3, { tx: 1.15, c: 0.08 }), { p: [0.1, -1.6, 1.08], col: 'N' });
  B.pair('th', block(0.34, 2.1, 1.3, { c: 0.1 }), { p: [0.98, -1.6, 0], col: 'N' });
  B.pair('kn', cyl(0.8, 0.8, 1.8, 'x'), { col: 'D' });
  B.pair('kn', block(1.5, 2.2, 0.9, { tx: 0.5, tz: 0.6, sz: -0.1, c: 0.14 }), { p: [0, 0.35, 0.98], r: [-6, 0, 0], col: 'R' });
  B.pair('kn', block(0.5, 0.9, 0.4, { tx: 0.6, c: 0.06 }), { p: [0, 0.3, 1.42], r: [-6, 0, 0], col: 'G' });
  B.pair('kn', block(1.7, 2.6, 2.0, { tx: 0.95, c: 0.2 }), { p: [0.03, -1.35, 0.05], col: 'W' });
  B.pair('kn', block(2.45, 2.5, 2.9, { tx: 0.7, tz: 0.72, c: 0.24 }), { p: [0.05, -2.75, -0.1], col: 'W' });
  B.pair('kn', block(0.62, 3.5, 0.8, { tx: 0.7, tz: 0.8, c: 0.12 }), { p: [0.03, -2.0, 1.22], r: [-6, 0, 0], col: 'W' });
  B.pair('kn', block(0.3, 1.4, 0.3, { c: 0.05 }), { p: [0.03, -1.7, 1.62], r: [-6, 0, 0], col: 'C', glow: 0.9 });
  B.pair('kn', block(1.6, 2.6, 1.2, { tz: 0.65, c: 0.16 }), { p: [0.05, -1.65, -1.3], col: 'N' });
  bell(B, 'pair', 'kn', [0.5, -3.1, -1.55], [30, 0, 0], 0.62); bell(B, 'pair', 'kn', [-0.4, -3.1, -1.55], [30, 0, 0], 0.62);
  B.pair('kn', prism([[0.4, -1.0], [-0.6, -0.2], [-3.9, -0.5], [-2.2, -2.7]], 0.28), { p: [1.18, 0, -0.1], r: [0, -8, -5], col: 'N' });
  B.pair('an', cyl(0.6, 0.6, 1.3, 'x'), { col: 'D' });
  B.pair('an', block(1.7, 1.0, 2.8, { tx: 0.72, tz: 0.55, sz: -0.4, c: 0.16 }), { p: [0.05, -0.8, 0.75], col: 'W' });
  B.pair('an', block(1.5, 0.62, 1.3, { tx: 0.78, tz: 0.5, sz: -0.25, c: 0.1 }), { p: [0.05, -0.98, 2.15], col: 'R' });
  B.pair('an', block(1.3, 1.0, 1.4, { tz: 0.6, sz: 0.2, c: 0.14 }), { p: [0.05, -0.8, -1.1], col: 'N' });
  B.pair('an', block(1.9, 1.4, 0.55, { tx: 0.8, c: 0.12 }), { p: [0.05, 0.25, 1.15], r: [-24, 0, 0], col: 'W' });
  // 背包、主推进器、翼刃
  B.add('pack', block(2.9, 3.2, 1.6, { tx: 0.8, c: 0.2 }), { p: [0, 0.2, -0.45], col: 'N' });
  B.add('pack', block(1.0, 3.7, 0.8, { tz: 0.7, c: 0.14 }), { p: [0, 0.45, -1.25], col: 'W' });
  B.add('pack', block(0.4, 1.6, 0.3, { c: 0.05 }), { p: [0, 0.6, -1.72], col: 'C', glow: 1 });
  B.both('pack', block(1.2, 1.5, 1.4, { c: 0.16 }), { p: [1.0, -1.15, -0.9], r: [18, 0, 0], col: 'W' });
  bell(B, 'both', 'pack', [1.0, -2.2, -1.35], [28, 0, 5], 1.05);
  wing(B, 'w1', 10.4); wing(B, 'w2', 12.2); wing(B, 'w3', 9.2);
  // 肩炮，炮管朝 +Z
  B.add('gun', block(1.4, 1.7, 4.6, { tx: 0.8, c: 0.2 }), { p: [0, 0, 0.6], col: 'N' });
  B.add('gun', block(1.05, 0.7, 3.6, { tx: 0.75, tz: 0.85, c: 0.12 }), { p: [0, 1.0, 0.5], col: 'W' });
  B.add('gun', block(1.55, 0.5, 1.2, { c: 0.08 }), { p: [0, 0.1, 1.6], col: 'R' });
  B.add('gun', block(1.5, 1.2, 0.9, { c: 0.12 }), { p: [0, 0, -1.9], col: 'D' });
  B.add('gun', cyl(0.3, 0.3, 0.1, 'x', 10), { p: [0.76, 0.1, 0.2], col: 'C', glow: 1 }); B.add('gun', cyl(0.3, 0.3, 0.1, 'x', 10), { p: [-0.76, 0.1, 0.2], col: 'C', glow: 1 });
  for (const s of [1, -1]) {
    B.add('gunB', block(0.62, 0.56, 8.6, { c: 0.1 }), { p: [0, s * 0.5, 3.6], col: 'W' });
    B.add('gunB', block(0.8, 0.5, 1.6, { c: 0.1 }), { p: [0, s * 0.62, 6.8], col: 'N' });
    B.add('gunB', block(0.7, 0.4, 0.5, { c: 0.06 }), { p: [0, s * 0.72, 4.4], col: 'R' });
  }
  B.add('gunB', block(0.26, 0.3, 7.6, { c: 0.05 }), { p: [0, 0, 3.4], col: 'C', glow: 1.1 });
  return B;
}

const MECH_F = /* glsl */`{
  { float band = floor(gl_FragCoord.y/3.0), tk = floor(uTime*36.0); float hb = h21(vec2(band*0.37, tk)); if(uGlt > 0.01 && hb < uGlt*0.62) discard; if(uGlt > 0.01 && hb < uGlt*0.62 + 0.10) mE += vec3(1.4,3.2,7.0)*uGlt; }
  vec3 mc = diffuseColor.rgb; mM = vMR.x; mR = vMR.y; if(vGl > 0.01){ diffuseColor.rgb = mc*0.1; mE += mc*vGl*uGlow; mR = 0.2; } else {
  vec3 an = abs(normalize(vBN)); vec2 q = an.x > max(an.y, an.z) ? vBP.zy : an.y > an.z ? vBP.xz : vBP.xy; float px = clamp(max(fwidth(q.x), fwidth(q.y)), 0.0005, 1.0), vis = 1.0 - smoothstep(0.03, 0.14, px);
  float g1 = texture2D(uNoise, q*0.09 + vBP.x*0.03).r, g2 = texture2D(uNoise, q*0.43).g, g3 = texture2D(uNoise, q*1.7).r;
  // 蒙皮分块：随机省掉一部分接缝，避免整齐的网格
  vec2 cs = vec2(0.94, 1.18), id = floor(q/cs), f = fract(q/cs)*cs; float d = 9.0; if(h21(id*1.7) > 0.42) d = min(d, f.x); if(h21((id + vec2(1.0,0.0))*1.7) > 0.42) d = min(d, cs.x - f.x); if(h21(id*2.3 + 41.0) > 0.42) d = min(d, f.y); if(h21((id + vec2(0.0,1.0))*2.3 + 41.0) > 0.42) d = min(d, cs.y - f.y);
  float seam = (1.0 - smoothstep(0.004, 0.012 + px*0.8, d))*vis; float tone = h21(id + 7.0); mc *= 0.90 + 0.16*tone; mR += (tone - 0.5)*0.10; float riv = (1.0 - smoothstep(0.018, 0.030 + px, length(abs(f - cs*0.5) - cs*0.5 + 0.10)))*step(0.55, tone)*vis;
  float ed = min(vEd.x, min(vEd.y, vEd.z)); float paint = step(vMR.x, 0.5); float chip = smoothstep(0.030, 0.0, ed + (g3 - 0.30)*0.13 + (g2 - 0.42)*0.10)*paint; float scr = smoothstep(0.86, 0.94, g3*0.55 + g2*0.45)*paint*0.3;
  mc = mix(mc, vec3(0.30,0.31,0.33), max(chip, scr)*0.85); mM = mix(mM, 0.95, max(chip, scr)); mR = mix(mR, 0.36, max(chip, scr)); float grime = smoothstep(0.48, 0.86, g1*0.62 + g2*0.38); mc *= 1.0 - 0.26*grime; mR += grime*0.20; mc *= 1.0 - 0.55*seam - 0.22*riv; mAO = 1.0 - 0.6*seam; float bev = smoothstep(0.055, 0.02, ed)*(1.0 - smoothstep(0.03, 0.10, px)); mc += bev*0.05; mR -= bev*0.08; diffuseColor.rgb = mc; } }`;
const mechMaterial = (u) => pbr({ key: 'mech-bai', vertexColors: true, uniforms: u, vertPars: 'attribute float aGlow; attribute vec3 aE; attribute vec2 aMR; varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR;', vertMain: 'vGl = aGlow; vBP = position; vBN = normal; vEd = aE; vMR = aMR;', fragPars: 'varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR; uniform float uGlow, uGlt, uLit; uniform vec3 uHot;', fragColor: MECH_F,
  fragEnd: '{ float fr = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0); outgoingLight += diffuseColor.rgb*vec3(0.10,0.11,0.15)*(0.7 + 0.5*normal.y) + uHot*(0.10 + fr*fr); }' });

// ================= 姿态 =================
const W_FOLD = { w1: [16, 0, 20], w2: [22, 0, 33], w3: [12, 0, 9] };
const W_HALF = { w1: [20, 0, 102], w2: [22, 0, 68], w3: [18, 0, 36] };
const W_OPEN = { w1: [16, 0, 136], w2: [16, 0, 104], w3: [16, 0, 70] };
const W_SWEEP = { w1: [48, 0, 116], w2: [44, 0, 88], w3: [40, 0, 58] };
const GUN0 = { gun: [-112, 0, 16], rifle: [46, 0, 0] };

const mk = (sy, ex = {}) => ({ ...sym({ pad: [0, 0, 0], ...GUN0, ...sy }), ...ex });
export const POSES = {
  stand: mk({ ...W_FOLD, sh: [8, 0, 11], el: [-26, 0, 0], ha: [0, 0, 0], th: [-10, -8, 7], kn: [16, 0, 0], an: [-7, 0, -6], chest: [2, 0, 0], head: [-2, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 4], skB: [4, 0, 0] }),
  hover: mk({ ...W_HALF, sh: [14, 0, 24], el: [-40, 0, 0], chest: [5, 0, 0], waist: [4, 0, 0], head: [-8, 0, 0], skF: [-24, 0, 4], skS: [0, 0, 20], skB: [22, 0, 0], pad: [0, 0, 8] },
    { thL: [-34, -8, 9], knL: [62, 0, 0], anL: [30, 0, 0], thR: [2, 8, -7], knR: [36, 0, 0], anR: [36, 0, 0] }),
  fly: mk({ gun: [-140, 0, 10], ...W_OPEN, sh: [34, 0, 26], el: [-26, 0, 0], chest: [-6, 0, 0], head: [-26, 0, 0], skF: [-14, 0, 0], skS: [10, 0, 18], skB: [16, 0, 0], pad: [6, 0, 6] },
    { thL: [-14, -4, 6], knL: [38, 0, 0], anL: [42, 0, 0], thR: [10, 4, -6], knR: [22, 0, 0], anR: [44, 0, 0] }),
  boost: mk({ rifle: [72, 0, 0], gun: [-158, 0, 6], ...W_SWEEP, sh: [52, 0, 24], el: [-14, 0, 0], chest: [-10, 0, 0], waist: [-6, 0, 0], head: [-44, 0, 0], skF: [-4, 0, 0], skS: [18, 0, 14], skB: [8, 0, 0], pad: [14, 0, 10], th: [12, 0, 5], kn: [12, 0, 0], an: [48, 0, 0] }),
  brake: mk({ ...W_OPEN, sh: [-34, 0, 48], el: [-34, 0, 0], chest: [10, 0, 0], head: [6, 0, 0], skF: [-46, 0, 0], skS: [-10, 0, 30], skB: [34, 0, 0], pad: [-10, 0, 16] },
    { thL: [-66, -6, 8], knL: [54, 0, 0], anL: [4, 0, 0], thR: [-36, 6, -8], knR: [62, 0, 0], anR: [14, 0, 0] }),
  rise: mk({ ...W_SWEEP, sh: [12, 0, 16], el: [-18, 0, 0], head: [-14, 0, 0], chest: [-4, 0, 0], th: [3, 0, 4], kn: [10, 0, 0], an: [46, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 10], skB: [6, 0, 0] }),
  sink: mk({ w1: [10, 0, 150], w2: [10, 0, 128], w3: [10, 0, 98], sh: [-8, 0, 54], el: [-46, 0, 0], chest: [6, 0, 0], head: [10, 0, 0], skF: [-34, 0, 0], skS: [0, 0, 28], skB: [28, 0, 0] },
    { thL: [-52, -8, 10], knL: [70, 0, 0], anL: [12, 0, 0], thR: [-26, 8, -10], knR: [58, 0, 0], anR: [18, 0, 0] }),
  crouch: mk({ ...W_HALF, sh: [-14, 0, 38], el: [-52, 0, 0], chest: [30, 0, 0], waist: [14, 0, 0], head: [-26, 0, 0], skF: [-58, 0, 0], skS: [0, 0, 26], skB: [20, 0, 0] },
    { thL: [-92, -14, 12], knL: [112, 0, 0], anL: [-20, 0, 0], thR: [-46, 14, -14], knR: [110, 0, 0], anR: [-8, 0, 0], shR: [-62, 0, -12], elR: [-14, 0, 0] }),
};

// 动作姿态：只覆盖列出的关节
export const ACT = {
  // 步枪速射：只动上身和翼刃，腿保持飞行姿态
  rifle: { shR: [-82, 8, -10], elR: [-10, 0, 0], haR: [0, 0, 0], shL: [-34, 0, 34], elL: [-58, 0, 0], chest: [2, 12, 0], waist: [0, 5, 0], head: [-2, -14, 0], ...sym(W_OPEN) },
  // 光波：双臂与六翼后引蓄势，再整体前甩
  waveA: { ...sym({ sh: [38, 0, 74], el: [-46, 0, 0], w1: [-34, 0, 128], w2: [-38, 0, 100], w3: [-34, 0, 70], skS: [0, 0, 26] }), rifle: [80, 0, 0], chest: [-22, 0, 0], waist: [-10, 0, 0], head: [10, 0, 0] },
  waveB: { ...sym({ sh: [-74, -34, 10], el: [-10, 0, 0], w1: [66, 0, 118], w2: [62, 0, 92], w3: [58, 0, 64], skF: [-30, 0, 0] }), rifle: [10, 0, 0], chest: [26, 0, 0], waist: [12, 0, 0], head: [-26, 0, 0] },
  missile: { ...sym({ sh: [-16, 0, 66], el: [-34, 0, 0], pad: [-16, 0, 34], skS: [0, 0, 34], skF: [-40, 0, 6], ...W_OPEN }), chest: [16, 0, 0], waist: [8, 0, 0], head: [-16, 0, 0] },
  cannon: { gun: [0, 0, 0], shR: [-104, 6, -8], elR: [-52, 0, 0], shL: [-26, 0, 52], elL: [-46, 0, 0], chest: [4, 10, 0], waist: [2, 4, 0], head: [-2, -10, 0], padR: [0, 0, -36], ...sym(W_OPEN) },
  ultA: { ...sym({ sh: [-10, 0, 96], el: [-20, 0, 0], ha: [0, 0, 0], ...W_OPEN }), chest: [-18, 0, 0], waist: [-6, 0, 0], head: [-10, 0, 0] },
  ultB: { ...sym({ sh: [-92, -22, 4], el: [-18, 0, 0] }), gun: [0, 0, 0], chest: [12, 0, 0], waist: [6, 0, 0], head: [-8, 0, 0], padR: [0, 0, -36] },
};
// ================= 喷口 =================
// [骨骼, 位置, 角度, 大小, 分组]
const NOZ = [];
for (const s of [1, -1]) {
  NOZ.push(['pack', [s * 1.0, -2.7, -1.6], [28, 0, 5 * s], 0.95, 'main']);
  for (const x of [0.5, -0.4]) NOZ.push([s > 0 ? 'knL' : 'knR', [s * x, -3.45, -1.75], [30, 0, 0], 0.5, 'leg']);
  NOZ.push([s > 0 ? 'skSL' : 'skSR', [s * 1.02, -4.15, -0.2], [14, 0, 9 * s], 0.5, 'side']);
  NOZ.push(['skB', [s * 0.72, -2.5, -1.1], [38, 0, 0], 0.42, 'side']);
  NOZ.push([s > 0 ? 'padL' : 'padR', [s * 1.2, 0.35, 1.7], [-90, 0, 0], 0.6, 'front']);
  NOZ.push([s > 0 ? 'padL' : 'padR', [s * 1.2, 0.35, -1.7], [90, 0, 0], 0.6, 'back']);
  for (const [w, L] of [['w1', 10.4], ['w2', 12.2], ['w3', 9.2]]) NOZ.push([w + (s > 0 ? 'L' : 'R'), [s * 0.5, -L * 0.5, -0.1], [70, 0, 0], 0.42, 'wing']);
}

export const BAI = {
  id: 'bai', name: '白鸢', en: 'WHITE KITE', role: '重炮', line: '六翼、长枪、肩炮，火力最全的一台。',
  rig: RIG, build: buildParts, material: mechMaterial, poses: { ...POSES, jet: POSES.boost }, act: ACT, noz: NOZ, wingL: [10.4, 12.2, 9.2], fold: false, wings: 'always', gunHide: false, gun: [-0.3, 1.9, 1.6, 6.2], dist: 38, sole: 1.3,
  hot: [0.25, 0.8, 1.9], glow: 4.2, trail: [0.12, 0.38, 1.0], flame: [[0.12, 0.42, 2.6], [0.9, 2.2, 5.6], [5.2, 7.4, 10.5]], dash: { a: [0.34, 0.8, 2.0], b: [4.2, 5.0, 6.4], c: [1.1, 2.2, 4.4], bars: [[1.1, 2.4, 5.2], [3.4, 3.8, 4.6]] }, eng: [0.42, 0.62, 1.0], ui: { ion: '#9fd0ff', hot: '#6db8ff' },
};
