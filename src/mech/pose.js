// 姿态库与弹簧驱动。角度单位为度；sym() 生成左右对称姿态。
// 约定：四肢自然下垂，x 为负表示向前抬，左侧 z 为正表示向外展。
import { DEG } from '../util.js';
import { JOINTS } from './model.js';

const PAIRED = ['pad', 'sh', 'el', 'ha', 'skF', 'skS', 'th', 'kn', 'an', 'w1', 'w2', 'w3'];
export function sym(p) {
  const o = {};
  for (const k in p) {
    if (PAIRED.includes(k)) { const [x, y, z] = p[k]; o[k + 'L'] = [x, y, z]; o[k + 'R'] = [x, -y, -z]; } else o[k] = p[k];
  }
  return o;
}
const W_FOLD = { w1: [16, 0, 46], w2: [15, 0, 34], w3: [14, 0, 22] };
const W_HALF = { w1: [20, 0, 112], w2: [18, 0, 87], w3: [16, 0, 62] };
const W_OPEN = { w1: [14, 0, 140], w2: [12, 0, 114], w3: [10, 0, 88] };
const W_SWEEP = { w1: [38, 0, 78], w2: [35, 0, 55], w3: [32, 0, 32] };
const W_JET = { w1: [6, 0, 88], w2: [4, 0, 62], w3: [2, 0, 36] };
const GUN0 = { gun: [-150, 0, 6], rifle: [28, 0, 0] };

const mk = (sy, ex = {}) => ({ ...sym({ pad: [0, 0, 0], ...GUN0, ...sy }), ...ex });
export const POSES = {
  stand: mk({ ...W_FOLD, sh: [8, 0, 11], el: [-26, 0, 0], ha: [0, 0, 0], th: [-10, -8, 7], kn: [16, 0, 0], an: [-7, 0, -6], chest: [2, 0, 0], head: [-2, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 4], skB: [4, 0, 0] }),
  // 悬停：双腿前后错开自然下垂，扇翼半开
  hover: mk({ ...W_HALF, sh: [8, 0, 15], el: [-22, 0, 0], ha: [-6, 0, 0], chest: [3, 0, 0], waist: [-4, 0, 0], head: [-5, 0, 0], skF: [-10, 0, 3], skS: [4, 0, 9], skB: [16, 0, 0], pad: [0, 0, 4] },
    { thL: [7, -4, 5], knL: [14, 0, 0], anL: [40, 0, 0], thR: [-15, 5, -5], knR: [30, 0, 0], anR: [34, 0, 0], skFR: [-22, 0, -3] }),
  fly: mk({ ...W_SWEEP, sh: [26, 0, 20], el: [-20, 0, 0], chest: [-5, 0, 0], head: [-26, 0, 0], skF: [-6, 0, 0], skS: [12, 0, 10], skB: [14, 0, 0], pad: [5, 0, 5] },
    { thL: [2, -3, 4], knL: [16, 0, 0], anL: [54, 0, 0], thR: [-16, 4, -4], knR: [40, 0, 0], anR: [44, 0, 0], skFR: [-22, 0, 0] }),
  boost: mk({ rifle: [40, 0, 0], ...W_SWEEP, sh: [40, 0, 18], el: [-12, 0, 0], chest: [-9, 0, 0], waist: [-6, 0, 0], head: [-44, 0, 0], skF: [-2, 0, 0], skS: [16, 0, 8], skB: [8, 0, 0], pad: [10, 0, 8], th: [8, 0, 3], kn: [10, 0, 0], an: [56, 0, 0] }),
  // 飞行形态：前臂折进机腹成双舱，小腿收到大腿背面，六翼展成三角翼
  jet: mk({ gun: [-168, 0, 0], rifle: [10, 0, 0], ...W_JET, sh: [30, 0, 26], el: [-152, 0, 0], ha: [-14, 0, 0], chest: [-12, 0, 0], waist: [-10, 0, 0], head: [-62, 0, 0], skF: [10, 0, 0], skS: [10, 0, 16], skB: [34, 0, 0], pad: [-14, 0, 22], th: [16, 0, 8], kn: [157, 0, 0], an: [30, 0, 0] }),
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
  rifle: { shR: [-84, -46, -4], elR: [-16, 0, 0], haR: [0, 0, 0], shL: [16, 0, 20], elL: [-36, 0, 0], chest: [1, 9, 0], waist: [-2, 3, 0], head: [-2, -20, 0], w1R: [22, 0, -166], w2R: [20, 0, -146], w3R: [18, 0, -126] }, // 右扇上抬，给平举的手臂让位
  // 光波：双臂与六翼后引蓄势，再整体前甩
  waveA: { ...sym({ sh: [38, 0, 74], el: [-46, 0, 0], w1: [-34, 0, 128], w2: [-38, 0, 100], w3: [-34, 0, 70], skS: [0, 0, 26] }), rifle: [80, 0, 0], chest: [-22, 0, 0], waist: [-10, 0, 0], head: [10, 0, 0] },
  waveB: { ...sym({ sh: [-74, -34, 10], el: [-10, 0, 0], w1: [66, 0, 118], w2: [62, 0, 92], w3: [58, 0, 64], skF: [-30, 0, 0] }), rifle: [10, 0, 0], chest: [26, 0, 0], waist: [12, 0, 0], head: [-26, 0, 0] },
  missile: { ...sym({ sh: [-16, 0, 66], el: [-34, 0, 0], pad: [-16, 0, 34], skS: [0, 0, 34], skF: [-40, 0, 6], ...W_OPEN }), chest: [16, 0, 0], waist: [8, 0, 0], head: [-16, 0, 0] },
  cannon: { gun: [0, 0, 0], shR: [-104, 6, -8], elR: [-52, 0, 0], shL: [-26, 0, 52], elL: [-46, 0, 0], chest: [4, 10, 0], waist: [2, 4, 0], head: [-2, -10, 0], padR: [0, 0, -36], ...sym(W_OPEN) },
  ultA: { ...sym({ sh: [-10, 0, 96], el: [-20, 0, 0], ha: [0, 0, 0], ...W_OPEN }), chest: [-18, 0, 0], waist: [-6, 0, 0], head: [-10, 0, 0] },
  ultB: { ...sym({ sh: [-92, -22, 4], el: [-18, 0, 0] }), gun: [0, 0, 0], chest: [12, 0, 0], waist: [6, 0, 0], head: [-8, 0, 0], padR: [0, 0, -36] },
};
const N = JOINTS.length, ID = Object.fromEntries(JOINTS.map((n, i) => [n, i]));

export class Poser {
  constructor(bones) {
    this.b = bones; this.t = new Float32Array(N * 3); this.x = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.k = new Float32Array(N).fill(80);
    this.begin(); this.add(POSES.stand, 1); this.snap();
  }
  begin() { this.t.fill(0); }
  add(p, w) { if (w <= 0) return; for (const n in p) { const i = ID[n] * 3, e = p[n]; this.t[i] += e[0] * w; this.t[i + 1] += e[1] * w; this.t[i + 2] += e[2] * w; } }
  over(p, w) { if (w <= 0) return; for (const n in p) { const i = ID[n] * 3, e = p[n]; for (let q = 0; q < 3; q++) this.t[i + q] += (e[q] - this.t[i + q]) * w; } }
  nudge(n, x, y, z) { const i = ID[n] * 3; this.t[i] += x; this.t[i + 1] += y; this.t[i + 2] += z; }
  kick(n, x, y, z) { const i = ID[n] * 3; this.v[i] += x; this.v[i + 1] += y; this.v[i + 2] += z; }
  snap() { this.x.set(this.t); this.v.fill(0); this.write(); }
  // stiff 越大动作越干脆；阻尼比小于 1，留一点金属回弹
  step(dt, stiff = 90, zeta = 0.72) {
    const n = Math.max(1, Math.ceil(dt * 160)), h = dt / n, c = 2 * zeta * Math.sqrt(stiff);
    for (let s = 0; s < n; s++) for (let i = 0; i < this.x.length; i++) { this.v[i] += ((this.t[i] - this.x[i]) * stiff - this.v[i] * c) * h; this.x[i] += this.v[i] * h; }
    this.write();
  }
  write() { for (let i = 0; i < N; i++) { const b = this.b[i]; if (i < 2) continue; b.rotation.set(this.x[i * 3] * DEG, this.x[i * 3 + 1] * DEG, this.x[i * 3 + 2] * DEG); } }
}
