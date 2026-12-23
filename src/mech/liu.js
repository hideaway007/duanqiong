// 「流霞」：第三版的淡紫珠光机。曲面放样的修长人形，极速时折叠成飞行形态，六翼只在变形和出招时具现。
import * as THREE from 'three';
import { pbr } from '../gfx/core.js';
import { DEG } from '../util.js';
import { sym } from './pose.js';
import { rig, Builder, SHIELD, BAND, V, blade, cyl, ell, loft, nozzle, off, plate, sweep, tor } from './kit.js';

const C = { P: 0x8d84c4, B: 0x8a7a70, D: 0x2b282c, K: 0x121116, G: 0xc98f3c, C: 0xffb458 };
// 每种材质的 [金属度, 粗糙度]；珠光甲片用 0.42 作为标记
const MR = { P: [0.42, 0.20], B: [0.93, 0.24], D: [0.97, 0.33], K: [0.88, 0.14], G: [1, 0.20], C: [0, 0.3] };
const WING_L = [8.4, 9.8, 7.2];

// [名称, 父骨骼, 绝对位置]
const J = [
  ['root', null, [0, 0, 0]], ['body', 'root', [0, 10, 0]], ['pelvis', 'body', [0, 9.5, 0]], ['waist', 'pelvis', [0, 10.35, 0]], ['chest', 'waist', [0, 11.5, 0]],
  ['head', 'chest', [0, 15.45, 0.12]], ['skB', 'pelvis', [0, 9.75, -0.8]], ['pack', 'chest', [0, 13.7, -0.95]],
  ['gun', 'pack', [-1.75, 14.7, -2.0]], ['gunB', 'gun', [-1.75, 14.7, 1.1]],
];
const PAIR = [
  ['pad', 'chest', [2.0, 14.7, -0.05]], ['sh', 'chest', [2.12, 14.3, 0]], ['el', 'sh', [2.42, 11.4, -0.05]], ['ha', 'el', [2.52, 8.5, 0.05]],
  ['skF', 'pelvis', [0.72, 9.75, 0.72]], ['skS', 'pelvis', [1.32, 9.7, 0]], ['th', 'pelvis', [0.95, 9.0, 0]], ['kn', 'th', [1.08, 5.1, 0.12]], ['an', 'kn', [1.14, 1.3, -0.12]],
  ['w1', 'pack', [0.62, 14.6, -1.45]], ['w2', 'pack', [0.74, 13.9, -1.55]], ['w3', 'pack', [0.62, 13.1, -1.45]],
];
const RIG = rig(J, PAIR, [-2.52, 7.75, 0.3]);

function buildParts() {
  const B = new Builder(RIG, C, MR), X = V(1, 0, 0), Zv = V(0, 0, 1), Yv = V(0, 1, 0);
  // ---- 骨盆、腰、胸：倒三角躯干 ----
  const PEL = [[-1.25, 0, 0.05, 0.30, 0.42], [-0.75, 0, 0, 0.86, 0.70], [-0.15, 0, -0.03, 1.24, 0.84], [0.45, 0, -0.02, 1.16, 0.78], [1.05, 0, 0, 0.88, 0.64]]; B.add('pelvis', loft(PEL), { col: 'D' }); B.add('pelvis', plate(PEL, 90, 44, { prof: (t) => 0.25 + 0.75 * t, t0: 0.05, t1: 0.86, off: 0.05 }), { col: 'B' }); B.add('pelvis', plate(PEL, 90, 13, { prof: (t) => 0.3 + 0.7 * t, t0: 0.22, t1: 0.80, off: 0.16 }), { col: 'P' }); B.add('pelvis', plate(PEL, 270, 40, { prof: SHIELD, t0: 0.92, t1: 0.16 }), { col: 'B' }); B.both('pelvis', plate(PEL, 8, 36, { t0: 0.30, t1: 0.92 }), { col: 'P' });
  const WAI = [[-0.35, 0, 0, 0.90, 0.64], [0.25, 0, 0.02, 0.76, 0.56], [0.85, 0, 0.02, 0.84, 0.62], [1.45, 0, 0, 1.02, 0.72]]; B.add('waist', loft(WAI), { col: 'D' }); for (let i = 0; i < 3; i++) B.both('waist', plate(WAI, 68, 19, { prof: BAND, t0: 0.12 + i * 0.27, t1: 0.33 + i * 0.27, off: 0.02, th: 0.05, bulge: 0.05, seg: 6 }), { col: 'B' }); B.both('waist', plate(WAI, 12, 26, { t0: 0.10, t1: 0.95, off: 0.02 }), { col: 'K' }); B.add('waist', plate(WAI, 270, 16, { prof: BAND, t0: 0.05, t1: 0.95, off: 0.05 }), { col: 'B' });
  const CHE = [[0.05, 0, 0, 0.98, 0.70], [0.85, 0, 0.03, 1.32, 0.92, 2.2], [1.75, 0, 0.06, 1.78, 1.08, 2.35], [2.55, 0, 0.0, 1.98, 1.02, 2.4], [3.15, 0, -0.06, 1.62, 0.80, 2.2], [3.65, 0, -0.06, 0.80, 0.56], [3.95, 0, -0.03, 0.50, 0.46]]; B.add('chest', loft(CHE, 28), { col: 'D' });
  B.both('chest', plate(CHE, 57, 29, { prof: (t) => 0.40 + 0.60 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12)), t0: 0.24, t1: 0.68, off: 0.05, th: 0.13, bulge: 0.10 }), { col: 'B' }); B.both('chest', plate(CHE, 50, 34, { prof: (t) => 1 - 0.5 * t, t0: 0.62, t1: 0.93, off: 0.12, bulge: 0.05 }), { col: 'P' }); B.both('chest', plate(CHE, 2, 27, { t0: 0.06, t1: 0.70, off: 0.05 }), { col: 'P' });
  B.both('chest', plate(CHE, -52, 33, { prof: SHIELD, t0: 0.88, t1: 0.20, off: 0.06, th: 0.12, bulge: 0.10 }), { col: 'B' }); B.both('chest', plate(CHE, -60, 20, { prof: SHIELD, t0: 0.92, t1: 0.52, off: 0.20 }), { col: 'P' });
  B.add('chest', ell(0.20, 0.62, 0.14), { p: [0, 2.05, -1.14], r: [6, 0, 0], col: 'C', glow: 3.2 }); B.add('chest', tor(0.30, 0.055, 2.35), { p: [0, 2.05, -1.12], r: [6, 0, 0], col: 'G' }); B.add('chest', ell(0.17, 0.30, 0.12), { p: [0, 2.15, 1.16], r: [-4, 0, 0], col: 'C', glow: 2.0 }); B.add('chest', tor(0.25, 0.045, 1.5), { p: [0, 2.15, 1.14], r: [-4, 0, 0], col: 'G' }); B.both('chest', sweep([[0.22, 1.72, 1.12, 0.03, 0.03], [0.70, 1.22, 1.10, 0.035, 0.03], [1.12, 1.28, 0.86, 0.02, 0.02]], Yv), { col: 'G' }); B.add('chest', loft([[3.6, 0, -0.02, 0.42, 0.44], [4.1, 0, 0.04, 0.34, 0.36], [4.5, 0, 0.08, 0.34, 0.36]], 16), { col: 'K' });
  // ---- 头：流线头盔，后掠双角，一道横向目镜 ----
  const HEA = [[-0.12, 0, 0.22, 0.26, 0.30], [0.22, 0, 0.10, 0.44, 0.56], [0.66, 0, 0.0, 0.57, 0.74], [1.10, 0, -0.06, 0.55, 0.74], [1.44, 0, -0.14, 0.38, 0.54], [1.62, 0, -0.20, 0.10, 0.16]]; B.add('head', loft(HEA), { col: 'K' }); B.add('head', plate(HEA, 90, 50, { prof: (t) => 0.45 + 0.55 * t, t0: 0.02, t1: 0.36, off: 0.02, th: 0.06 }), { col: 'B' }); B.add('head', plate(HEA, 90, 58, { prof: BAND, t0: 0.400, t1: 0.436, off: 0.02, th: 0.05, bulge: 0 }), { col: 'C', glow: 3.4 }); B.add('head', plate(HEA, 90, 52, { prof: SHIELD, t0: 0.49, t1: 0.96, off: 0.03 }), { col: 'P' }); B.both('head', plate(HEA, -8, 34, { t0: 0.20, t1: 0.86, off: 0.05 }), { col: 'B' }); B.add('head', plate(HEA, 270, 38, { t0: 0.30, t1: 0.95, off: 0.03 }), { col: 'B' });
  B.both('head', sweep([[0.50, 0.92, 0.05, 0.17, 0.10], [0.84, 1.22, -0.36, 0.20, 0.08], [1.02, 1.72, -0.98, 0.14, 0.055], [0.96, 2.42, -1.62, 0.02, 0.012]], Yv), { col: 'P' }); B.both('head', sweep([[0.46, 0.70, 0.22, 0.10, 0.07], [0.76, 0.86, -0.30, 0.12, 0.05], [0.94, 1.14, -1.02, 0.02, 0.012]], Yv), { col: 'G' }); B.add('head', sweep([[0, 1.18, 0.60, 0.05, 0.09], [0, 1.62, 0.22, 0.065, 0.20], [0, 1.92, -0.50, 0.05, 0.22], [0, 2.02, -1.42, 0.012, 0.03]], X), { col: 'B' });
  // ---- 肩：贴身的甲冠，外沿一枚上挑的刃 ----
  const PAD = [[-0.58, 0.20, 0, 0.42, 0.48, 2.3], [-0.12, 0.28, 0, 0.60, 0.68, 2.6], [0.30, 0.24, 0, 0.60, 0.70, 2.7], [0.60, 0.12, -0.02, 0.42, 0.50, 2.4], [0.74, 0.02, -0.02, 0.12, 0.16]]; B.pair('pad', loft(PAD), { col: 'B' }); B.pair('pad', plate(PAD, 0, 74, { prof: SHIELD, t0: 0.90, t1: 0.10, off: 0.06, th: 0.10 }), { col: 'P' }); B.pair('pad', sweep([[0.50, 0.22, 0.12, 0.46, 0.09], [1.02, 0.62, -0.12, 0.42, 0.07], [1.66, 1.42, -0.62, 0.02, 0.012]], Zv), { col: 'P' }); B.pair('pad', sweep([[0.72, 0.18, 0.55, 0.05, 0.04], [1.12, 0.10, 0.02, 0.06, 0.05], [0.74, 0.16, -0.60, 0.03, 0.03]], Yv), { col: 'G' });
  // ---- 臂 ----
  const UA = [[0.35, 0.02, 0, 0.38, 0.40], [-0.35, 0.10, 0, 0.47, 0.52], [-1.15, 0.16, 0.02, 0.45, 0.52], [-2.1, 0.24, 0, 0.40, 0.44], [-2.95, 0.30, -0.04, 0.36, 0.38]]; B.pair('sh', loft(UA), { col: 'D' }); B.pair('sh', plate(UA, 4, 58, { t0: 0.18, t1: 0.86 }), { col: 'P' }); B.pair('sh', plate(UA, 118, 36, { t0: 0.22, t1: 0.80, off: 0.03 }), { col: 'B' }); B.pair('sh', plate(UA, 240, 32, { t0: 0.26, t1: 0.86, off: 0.03 }), { col: 'B' });
  const FA = [[0.30, 0, 0, 0.34, 0.36], [-0.30, 0.03, 0.0, 0.42, 0.46], [-1.0, 0.05, 0.02, 0.44, 0.50], [-1.95, 0.08, 0.06, 0.39, 0.42], [-2.9, 0.10, 0.10, 0.28, 0.29]]; B.pair('el', ell(0.42, 0.42, 0.42), { col: 'K' }); B.pair('el', loft(FA), { col: 'D' }); B.pair('el', plate(FA, -10, 66, { t0: 0.04, t1: 0.95, off: 0.08, th: 0.10, bulge: 0.05 }), { col: 'P' }); B.pair('el', plate(FA, 128, 40, { t0: 0.16, t1: 0.84, off: 0.04 }), { col: 'B' }); B.pair('el', sweep([[0.42, -0.85, -0.40, 0.09, 0.26], [0.60, 0.10, -0.86, 0.075, 0.26], [0.72, 1.30, -1.28, 0.012, 0.03]], X), { col: 'P' }); B.pair('el', sweep([[0.66, -0.55, 0.10, 0.03, 0.03], [0.74, -1.25, 0.14, 0.035, 0.035], [0.60, -2.15, 0.16, 0.02, 0.02]], Zv), { col: 'C', glow: 1.3 }); B.pair('el', tor(0.33, 0.055).rotateX(Math.PI / 2), { p: [0.1, -2.72, 0.09], col: 'G' });
  B.pair('ha', loft([[0.12, 0, 0, 0.25, 0.26], [-0.28, 0.0, 0.04, 0.24, 0.36], [-0.72, -0.02, 0.06, 0.20, 0.38]], 14), { col: 'K' }); B.pair('ha', plate([[0.12, 0, 0, 0.25, 0.26], [-0.28, 0.0, 0.04, 0.24, 0.36], [-0.72, -0.02, 0.06, 0.20, 0.38]], 0, 60, { off: 0.04 }), { col: 'P' }); for (let i = 0; i < 4; i++) { const z = 0.34 - i * 0.20; B.pair('ha', sweep([[0, -0.66, z, 0.085, 0.10], [0.06, -0.98, z, 0.08, 0.09], [-0.12, -1.24, z, 0.075, 0.08], [-0.34, -1.22, z, 0.05, 0.055]], Zv, 8, 3), { col: 'B' }); } B.pair('ha', sweep([[-0.08, -0.22, 0.34, 0.09, 0.09], [-0.26, -0.52, 0.52, 0.08, 0.08], [-0.34, -0.86, 0.50, 0.05, 0.05]], Zv, 8, 3), { col: 'B' });
  // 掌炮：握在右手的短铳，炮口朝 +Z
  const HG = [[-0.95, 0, 0, 0.16, 0.24], [-0.4, 0, 0.02, 0.25, 0.38], [0.5, 0, 0.0, 0.27, 0.36], [1.5, 0, -0.04, 0.19, 0.25], [2.6, 0, -0.05, 0.15, 0.17]]; B.add('rifle', loft(HG, 18), { r: [90, 0, 0], col: 'K' }); for (const s of [0, 180]) B.add('rifle', plate(HG, s, 62, { t0: 0.10, t1: 0.86, off: 0.04 }), { r: [90, 0, 0], col: s ? 'P' : 'B' }); B.add('rifle', tor(0.24, 0.06), { p: [0, 0.05, 2.62], col: 'G' }); B.add('rifle', cyl(0.13, 0.13, 0.1, 'z'), { p: [0, 0.05, 2.66], col: 'C', glow: 2.4 }); B.add('rifle', sweep([[0, -0.38, 1.0, 0.04, 0.16], [0, -0.55, 1.9, 0.035, 0.14], [0, -0.35, 3.0, 0.01, 0.02]], X), { col: 'P' });
  // ---- 腿：饱满的大腿，收紧的膝，后掠的小腿刃，绷直的足尖 ----
  const TH = [[0.45, 0.02, 0, 0.66, 0.70], [-0.35, 0.06, 0.02, 0.80, 0.88], [-1.25, 0.08, 0.06, 0.78, 0.90], [-2.45, 0.10, 0.08, 0.68, 0.76], [-3.45, 0.12, 0.10, 0.47, 0.53], [-3.95, 0.13, 0.11, 0.42, 0.47]]; B.pair('th', loft(TH, 24), { col: 'D' }); B.pair('th', plate(TH, 24, 40, { t0: 0.10, t1: 0.80, off: 0.05, th: 0.11, bulge: 0.03 }), { col: 'P' }); B.pair('th', plate(TH, 96, 24, { t0: 0.12, t1: 0.92, off: 0.03 }), { col: 'B' }); B.pair('th', plate(TH, 262, 48, { t0: 0.16, t1: 0.84, off: 0.04 }), { col: 'B' }); B.pair('th', sweep([[0.82, 0.05, 0.42, 0.03, 0.03], [1.02, -1.1, 0.30, 0.035, 0.03], [0.80, -2.5, 0.22, 0.02, 0.02]], Zv), { col: 'G' });
  const SH = [[0.35, 0, 0, 0.42, 0.46], [-0.35, 0.02, -0.08, 0.53, 0.64], [-1.05, 0.03, -0.17, 0.58, 0.76], [-2.0, 0.04, -0.13, 0.44, 0.58], [-3.05, 0.05, -0.08, 0.29, 0.37], [-3.85, 0.06, -0.10, 0.25, 0.29]]; B.pair('kn', ell(0.46, 0.46, 0.46), { col: 'K' }); B.pair('kn', loft(SH), { col: 'D' }); B.pair('kn', plate(SH, 90, 58, { t0: 0.14, t1: 0.93, off: 0.06, th: 0.10, bulge: 0.08 }), { col: 'B' }); B.pair('kn', plate(SH, -34, 46, { t0: 0.10, t1: 0.80, off: 0.06, bulge: 0.08 }), { col: 'P' }); B.pair('kn', plate(SH, 214, 40, { t0: 0.12, t1: 0.76, off: 0.04 }), { col: 'P' });
  B.pair('kn', ell(0.36, 0.56, 0.20), { p: [0, 0.20, 0.46], r: [-6, 0, 0], col: 'P' }); B.pair('kn', tor(0.37, 0.05, 1.52), { p: [0, 0.20, 0.48], r: [-6, 0, 0], col: 'G' }); B.pair('kn', ell(0.12, 0.26, 0.08), { p: [0, -0.62, 0.66], col: 'C', glow: 1.8 }); B.pair('kn', sweep([[0.14, -1.0, -0.82, 0.075, 0.30], [0.24, -2.2, -1.12, 0.06, 0.30], [0.36, -3.7, -1.62, 0.01, 0.03]], X), { col: 'P' }); B.pair('kn', sweep([[-0.14, -0.9, -0.82, 0.06, 0.22], [-0.20, -1.8, -1.08, 0.05, 0.22], [-0.26, -2.9, -1.42, 0.01, 0.03]], X), { col: 'B' }); nozzle(B, 'pair', 'kn', [0, -2.35, -0.72], [26, 0, 0], 0.46);
  const FT = [[-0.95, 0, 0.10, 0.20, 0.22], [-0.45, 0, 0.02, 0.33, 0.36], [0.25, 0, 0.05, 0.36, 0.36], [1.05, 0, 0.18, 0.31, 0.24], [1.85, 0, 0.27, 0.19, 0.14], [2.35, 0, 0.30, 0.05, 0.05]]; B.pair('an', ell(0.31, 0.31, 0.31), { col: 'K' }); B.pair('an', loft(FT, 18), { p: [0.03, -0.92, 0], r: [90, 0, 0], col: 'D' }); B.pair('an', plate(FT, 270, 66, { t0: 0.22, t1: 0.96, off: 0.05 }), { p: [0.03, -0.92, 0], r: [90, 0, 0], col: 'P' }); B.pair('an', sweep([[0, -0.75, -0.55, 0.09, 0.20], [0, -0.30, -1.15, 0.07, 0.18], [0, 0.55, -1.75, 0.01, 0.02]], X), { col: 'B' }); B.pair('an', plate([[0.55, 0, -0.02, 0.26, 0.30], [-0.45, 0, 0, 0.34, 0.38]], 90, 80, { prof: SHIELD, off: 0.05 }), { col: 'B' });
  // ---- 腰侧与后摆：细长的裙刃 ----
  B.pair('skF', blade(2.3, 0.40, 0.13), { p: [0.18, 0.1, 0.20], r: [-6, 24, 6], col: 'P' }); B.pair('skS', blade(2.7, 0.44, 0.13), { p: [0.10, 0.15, 0], r: [0, 90, 8], col: 'P' }); B.pair('skS', blade(1.9, 0.15, 0.09), { p: [0.22, -0.05, 0], r: [0, 90, 8], col: 'G' }); B.both('skB', blade(2.3, 0.34, 0.12), { p: [0.40, 0.1, -0.06], r: [10, -14, 6], col: 'B' }); B.add('skB', blade(1.7, 0.24, 0.12), { p: [0, 0.1, -0.12], r: [10, 0, 0], col: 'P' });
  // ---- 背架与六翼：收拢时像披在背后的羽刃 ----
  const PK = [[-1.55, 0, -0.18, 0.20, 0.18], [-0.95, 0, -0.26, 0.52, 0.36], [0.1, 0, -0.30, 0.74, 0.44], [0.95, 0, -0.20, 0.58, 0.34], [1.35, 0, -0.10, 0.16, 0.12]]; B.add('pack', loft(PK), { col: 'K' }); B.both('pack', plate(PK, -62, 24, { t0: 0.12, t1: 0.92, off: 0.05 }), { col: 'P' }); B.add('pack', ell(0.10, 0.72, 0.09), { p: [0, 0.0, -0.76], col: 'C', glow: 3.0 }); nozzle(B, 'both', 'pack', [0.50, -1.05, -0.52], [24, 0, 7], 0.72);
  WING_L.forEach((L, i) => { const n = 'w' + (i + 1); B.pair(n, ell(0.30, 0.42, 0.26), { col: 'K' }); B.pair(n, blade(L, 0.62, 0.12, 0.35, 0.05), { col: 'P' }); B.pair(n, blade(L * 0.72, 0.24, 0.17, 0.2, 0.03), { p: [-0.08, -0.3, 0], col: 'D' }); B.pair(n, blade(L * 0.40, 0.13, 0.20), { p: [-0.05, -0.35, 0], col: 'G' }); B.pair(n, blade(L * 0.70, 0.035, 0.05), { p: [0.40, -L * 0.13, 0], r: [0, 0, -2.4], col: 'C', glow: 1.1 }); });
  // ---- 肩炮：平时收起，开炮时在肩上具现 ----
  const GN = [[-2.6, 0, 0, 0.28, 0.34], [-1.7, 0, 0, 0.62, 0.72, 2.5], [0.4, 0, 0, 0.66, 0.78, 2.5], [1.8, 0, 0, 0.50, 0.60, 2.3], [2.6, 0, 0, 0.40, 0.46]]; B.add('gun', loft(GN), { r: [90, 0, 0], col: 'K' }); for (const a of [0, 180]) B.add('gun', plate(GN, a, 60, { off: 0.06, th: 0.12, t0: 0.06, t1: 0.94 }), { r: [90, 0, 0], col: 'P' }); B.add('gun', plate(GN, 270, 34, { off: 0.08, t0: 0.1, t1: 0.9 }), { r: [90, 0, 0], col: 'B' }); B.add('gun', tor(0.62, 0.09), { p: [0, 0, 1.7], col: 'G' });
  for (const s of [1, -1]) B.add('gunB', sweep([[0, s * 0.34, -1.6, 0.26, 0.20], [0, s * 0.46, 2.5, 0.22, 0.18], [0, s * 0.62, 5.6, 0.18, 0.20], [0, s * 0.52, 8.2, 0.05, 0.06]], X, 10, 6), { col: s > 0 ? 'P' : 'B' }); B.add('gunB', sweep([[0, 0, -1.6, 0.10, 0.10], [0, 0, 7.4, 0.06, 0.06]], X, 8, 2), { col: 'C', glow: 2.6 }); for (const z of [1.2, 3.4, 5.4]) B.add('gunB', tor(0.60, 0.05, 1.15), { p: [0, 0, z], col: 'G' });
  return B;
}

const MECH_F = /* glsl */`{
  float vis; { float band = floor(gl_FragCoord.y/3.0), tk = floor(uTime*36.0); float hb = h21(vec2(band*0.37, tk)); if(uGlt > 0.01 && hb < uGlt*0.62) discard; if(uGlt > 0.01 && hb < uGlt*0.62 + 0.10) mE += vec3(7.0,3.0,4.6)*uGlt; }
  vec3 mc = diffuseColor.rgb; mM = vMR.x; mR = vMR.y; if(vGl > 0.01){ diffuseColor.rgb = mc*0.1; mE += mc*vGl*uGlow; mR = 0.2; } else {
  vec3 an = abs(normalize(vBN)); vec2 q = an.x > max(an.y, an.z) ? vBP.zy : an.y > an.z ? vBP.xz : vBP.xy; float px = clamp(max(fwidth(q.x), fwidth(q.y)), 0.0005, 1.0); vis = 1.0 - smoothstep(0.03, 0.12, px);
  float g1 = texture2D(uNoise, q*0.11 + vBP.x*0.03).r, g2 = texture2D(uNoise, q*0.47).g, g3 = texture2D(uNoise, q*1.9).r; float pearl = step(0.40, vMR.x)*step(vMR.x, 0.45), frame = step(0.95, vMR.x)*step(0.30, vMR.y);
  // 骨架：顺着肢体方向的纤维纹；甲片：弯曲的细刻线
  float fib = sin(q.x*46.0 + sin(q.y*2.6)*2.2 + g2*2.0); mc *= 1.0 + frame*vis*fib*0.16; mR += frame*(0.05*fib*vis + 0.10*g1);
  float cv = q.y*0.62 + 0.30*sin(q.x*2.3 + 0.8) + 0.10*sin(q.y*1.7); float sgd = (fract(cv) - 0.5)/0.62, d1 = abs(sgd); { float bvl = exp(-d1*26.0)*(1.0 - frame)*(1.0 - smoothstep(0.02, 0.09, px)); vec3 gq = dFdx(vViewPosition)*dFdx(cv) + dFdy(vViewPosition)*dFdy(cv); mN = -normalize(gq + 1e-6)*sign(sgd)*bvl*0.55; mc *= mix(1.0, 0.66, step(0.0, sgd)*(1.0 - frame)*step(0.45, fract(floor(cv)*0.5 + 0.1))); } { float rv = q.y*7.0 + sin(q.x*5.0)*0.4, rs = step(0.72, fract(cv*0.5 + 0.13))*(1.0 - frame); float rg = smoothstep(0.62, 0.80, abs(fract(rv) - 0.5)*2.0)*rs*vis; mc *= 1.0 - 0.55*rg; mR += rg*0.2; } float ln = (1.0 - smoothstep(0.006, 0.014 + px*0.9, d1))*vis*(1.0 - frame); mc *= 1.0 - 0.62*ln; mAO = 1.0 - 0.5*ln;
  mc *= 0.90 + 0.20*g1; mR += (g2 - 0.5)*0.10 + 0.06*g1; float ed = min(vEd.x, min(vEd.y, vEd.z)); float bev = smoothstep(0.050, 0.012, ed); mc = mix(mc, vec3(0.92,0.74,0.50), bev*0.72*(1.0 - frame)); mM = mix(mix(mM, 0.82, pearl), 1.0, bev*0.8); mR = mix(mR, 0.20, bev*0.7);
  vec3 vd = normalize(vViewPosition); float fr = 1.0 - max(dot(normalize(vNormal), vd), 0.0); mc = mix(mc, mix(vec3(0.34,0.29,0.66), vec3(0.78,0.36,0.56), smoothstep(0.40, 0.95, fr)), pearl*(0.20 + 0.50*fr)); diffuseColor.rgb = mc; } }`;
const mechMaterial = (u) => pbr({ key: 'mech-liu', vertexColors: true, uniforms: u, vertPars: 'attribute float aGlow; attribute vec3 aE; attribute vec2 aMR; varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR;', vertMain: 'vGl = aGlow; vBP = position; vBN = normal; vEd = aE; vMR = aMR;', fragPars: 'varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR; uniform float uGlow, uGlt, uLit; uniform vec3 uHot; uniform vec4 uCore;', fragColor: MECH_F,
  fragEnd: /* glsl */`{ vec3 vd = normalize(vViewPosition), wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(vWP - cameraPosition); float fr = 1.0 - max(dot(normal, vd), 0.0), sn = max(dot(wv, SUND), 0.0), bk = pow(sn, 5.0);
    if(vGl < 0.01){ outgoingLight += diffuseColor.rgb*mix(vec3(0.03,0.035,0.08), vec3(0.08,0.04,0.05), bk)*(0.6 + 0.5*wn.y);
      // 逆光：机体蒙上一层绯红，朝阳的边缘勾出金线
      outgoingLight = mix(outgoingLight, outgoingLight*vec3(0.44,0.13,0.17) + vec3(0.070,0.002,0.006), bk*0.92); float side = smoothstep(-0.45, 0.55, dot(wn, SUND)); outgoingLight += vec3(5.0,1.8,0.26)*pow(fr, 5.5)*(0.10 + 1.3*bk)*(0.20 + side); outgoingLight += vec3(0.30,0.24,0.62)*pow(fr, 3.0)*(1.0 - bk)*0.55;
      // 光核照亮周围的甲片；开火时整个机身被映成金色
      vec3 l = uCore.xyz - vWP; float d2 = dot(l, l); outgoingLight += (diffuseColor.rgb*0.8 + 0.2)*vec3(1.0,0.56,0.26)*uCore.w*(0.10 + 0.90*max(dot(wn, l)*inversesqrt(d2 + 0.01), 0.0))/(1.0 + d2*0.55); outgoingLight += (diffuseColor.rgb + 0.10)*vec3(1.0,0.60,0.20)*uLit*(0.35 + 0.65*max(dot(wn, normalize(vec3(0.0,0.25,0.0) - wv*0.4)), 0.0) + fr*fr); }
    if(vGl < 0.01){ vec3 r = reflect(-vd, normal); float y = r.y + 0.10*sin(r.x*3.4 + 0.6), up = smoothstep(-0.05, 0.85, y); vec3 ch = mix(vec3(0.0), vec3(0.62,0.50,0.86), up*up) + vec3(1.7,0.92,0.55)*smoothstep(0.075, 0.0, abs(y - 0.20))*(0.35 + 0.65*smoothstep(-0.5, 0.6, r.x)); float k1 = max(dot(r, normalize(vec3(0.50,0.72,0.48))), 0.0), k2 = max(dot(r, normalize(vec3(-0.85,0.25,0.46))), 0.0); ch += vec3(3.4,2.7,2.9)*pow(k1, 70.0) + vec3(2.2,1.0,0.5)*pow(k2, 44.0); outgoingLight += ch*mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))), 0.25)*(1.0 - 0.75*bk)*1.15*step(0.5, metalnessFactor)*(1.0 - roughnessFactor); }
    outgoingLight += uHot*(0.10 + fr*fr); }` });

// ================= 姿态 =================
const W_FOLD = { w1: [17, 0, 15], w2: [20, 0, 25], w3: [13, 0, 6] };
const W_HALF = { w1: [30, 0, 40], w2: [25, 0, 27], w3: [18, 0, 13] };
const W_OPEN = { w1: [26, 0, 128], w2: [24, 0, 98], w3: [22, 0, 66] };
const W_SWEEP = { w1: [30, 0, 62], w2: [26, 0, 42], w3: [22, 0, 22] };
const W_JET = { w1: [6, 0, 76], w2: [3, 0, 52], w3: [24, 0, 26] };
const GUN0 = { gun: [-150, 0, 6], rifle: [28, 0, 0] };

const mk = (sy, ex = {}) => ({ ...sym({ pad: [0, 0, 0], ...GUN0, ...sy }), ...ex });
export const POSES = {
  stand: mk({ ...W_FOLD, sh: [8, 0, 11], el: [-26, 0, 0], ha: [0, 0, 0], th: [-10, -8, 7], kn: [16, 0, 0], an: [-7, 0, -6], chest: [2, 0, 0], head: [-2, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 4], skB: [4, 0, 0] }),
  // 悬停：一腿绷直点水，另一腿屈膝后收
  hover: mk({ ...W_HALF, sh: [8, 0, 15], el: [-22, 0, 0], ha: [-6, 0, 0], chest: [3, 0, 0], waist: [-4, 0, 0], head: [-5, 0, 0], skF: [-10, 0, 3], skS: [4, 0, 9], skB: [16, 0, 0], pad: [0, 0, 4] },
    { thL: [-3, -4, 4], knL: [9, 0, 0], anL: [52, 0, 0], thR: [-40, 6, -5], knR: [86, 0, 0], anR: [44, 0, 0] }),
  fly: mk({ ...W_SWEEP, sh: [26, 0, 20], el: [-20, 0, 0], chest: [-5, 0, 0], head: [-26, 0, 0], skF: [-6, 0, 0], skS: [12, 0, 10], skB: [14, 0, 0], pad: [5, 0, 5] },
    { thL: [2, -3, 4], knL: [16, 0, 0], anL: [54, 0, 0], thR: [-22, 4, -4], knR: [58, 0, 0], anR: [48, 0, 0] }),
  boost: mk({ rifle: [40, 0, 0], ...W_SWEEP, sh: [40, 0, 18], el: [-12, 0, 0], chest: [-9, 0, 0], waist: [-6, 0, 0], head: [-44, 0, 0], skF: [-2, 0, 0], skS: [16, 0, 8], skB: [8, 0, 0], pad: [10, 0, 8], th: [8, 0, 3], kn: [10, 0, 0], an: [56, 0, 0] }),
  // 飞行形态：前臂折进机腹成双舱，小腿收到大腿背面，六翼展成三角翼
  jet: mk({ gun: [-168, 0, 0], rifle: [10, 0, 0], ...W_JET, sh: [30, 0, 26], el: [-152, 0, 0], ha: [-14, 0, 0], chest: [-12, 0, 0], waist: [-10, 0, 0], head: [-62, 0, 0], skF: [10, 0, 0], skS: [10, 0, 22], skB: [4, 0, 0], pad: [-26, 0, 38], th: [16, 0, 8], kn: [157, 0, 0], an: [30, 0, 0] }),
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
  // 掌炮速射：单臂平举，腿保持悬停或飞行姿态
  rifle: { shR: [-84, -46, -4], elR: [-16, 0, 0], haR: [0, 0, 0], shL: [16, 0, 20], elL: [-36, 0, 0], chest: [1, 9, 0], waist: [-2, 3, 0], head: [-2, -20, 0] },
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
  NOZ.push(['pack', [s * 0.54, -1.42, -0.70], [24, 0, 7 * s], 0.62, 'main'], [s > 0 ? 'knL' : 'knR', [0, -2.66, -0.88], [26, 0, 0], 0.36, 'leg'], [s > 0 ? 'anL' : 'anR', [s * 0.03, -1.15, -0.75], [-28, 0, 0], 0.26, 'side']);
  NOZ.push([s > 0 ? 'padL' : 'padR', [s * 0.7, 0.05, 0.85], [-90, 0, 0], 0.34, 'front'], [s > 0 ? 'padL' : 'padR', [s * 0.7, 0.05, -0.85], [90, 0, 0], 0.34, 'back']);
  WING_L.forEach((L, i) => NOZ.push(['w' + (i + 1) + (s > 0 ? 'L' : 'R'), [s * 0.30, -L * 0.30, -0.12], [62, 0, 0], 0.26, 'wing']));
  NOZ.push([s > 0 ? 'thL' : 'thR', [s * 0.13, -4.25, 0.1], [0, 0, 0], 0.78, 'jet']);
}
NOZ.push(['pack', [0, -0.9, -0.95], [16, 0, 0], 0.95, 'jet'], ['pack', [0, 0.1, -0.85], [68, 0, 0], 0.42, 'core']);

export const LIU = {
  id: 'liu', name: '流霞', en: 'DRIFTING HAZE', role: '棱光', line: '珠光轻甲，操纵浮游棱镜、光雨和引力。',
  rig: RIG, build: buildParts, material: mechMaterial, poses: POSES, act: ACT, noz: NOZ, wingL: WING_L, fold: true, wings: 'summon', gunHide: true, gun: [0, 1.3, 1.7, 5.4], dist: 28, sole: 1.3,
  hot: [1.1, 0.5, 1.3], glow: 5.2, trail: [0.5, 0.19, 0.42], flame: [[1.5, 0.16, 1.05], [5.2, 0.95, 1.7], [11.0, 6.6, 3.6]], dash: { a: [0.8, 0.34, 0.7], b: [5, 3.6, 4.2], c: [2.6, 1.3, 2.3], bars: [[2.8, 1.3, 2.4], [3.4, 1.9, 0.6]] }, eng: [1.0, 0.46, 0.62], ui: { ion: '#e2c4ff', hot: '#c79bff' },
};
