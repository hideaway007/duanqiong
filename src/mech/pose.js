// 弹簧驱动的姿态。角度单位为度；sym() 生成左右对称姿态。各机体的姿态表在自己的文件里。
// 约定：四肢自然下垂，x 为负表示向前抬，左侧 z 为正表示向外展。
import { DEG } from '../util.js';
import { JOINTS } from './kit.js';

const PAIRED = ['pad', 'sh', 'el', 'ha', 'skF', 'skS', 'th', 'kn', 'an', 'w1', 'w2', 'w3'];
export function sym(p) {
  const o = {};
  for (const k in p) {
    if (PAIRED.includes(k)) { const [x, y, z] = p[k]; o[k + 'L'] = [x, y, z]; o[k + 'R'] = [x, -y, -z]; } else o[k] = p[k];
  }
  return o;
}
const N = JOINTS.length, ID = Object.fromEntries(JOINTS.map((n, i) => [n, i]));

export class Poser {
  constructor(bones, poses) {
    this.b = bones; this.t = new Float32Array(N * 3); this.x = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.k = new Float32Array(N).fill(80);
    this.begin(); this.add(poses.stand, 1); this.snap();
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
