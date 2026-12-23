// 原创机甲「玄扇」：外露钢骨架，层叠的黑漆甲片衬朱红描金，背负一对九片折扇翼，合并为一个刚性蒙皮网格。
// 朝向 +Z，左侧为 +X；脚底 y=0，单位米。
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { pbr } from '../gfx/core.js';
import { DEG } from '../util.js';

// 配色：黑漆甲片、朱红衬里、拉丝钢骨架、描金、暖白光缝
const C = { L: 0x565053, R: 0x96160a, F: 0x7d7873, K: 0x2c2a2d, G: 0xdaa24a, C: 0xffdcae };
// 每种材质的 [金属度, 粗糙度]；0.42 是黑漆的标记，0.05 是朱红的标记，着色器据此分别处理
const MR = { L: [0.42, 0.10], R: [0.05, 0.36], F: [0.97, 0.33], K: [0.90, 0.36], G: [1, 0.20], C: [0, 0.3] };
export const WING_L = [6.6, 7.0, 6.2];

// [名称, 父骨骼, 绝对位置]
const J = [
  ['root', null, [0, 0, 0]], ['body', 'root', [0, 10, 0]], ['pelvis', 'body', [0, 9.5, 0]], ['waist', 'pelvis', [0, 10.35, 0]], ['chest', 'waist', [0, 11.5, 0]],
  ['head', 'chest', [0, 15.45, 0.12]], ['skB', 'pelvis', [0, 9.75, -0.8]], ['pack', 'chest', [0, 13.7, -0.95]],
  ['gun', 'pack', [-1.75, 14.7, -2.0]], ['gunB', 'gun', [-1.75, 14.7, 1.1]],
];
const PAIR = [
  ['pad', 'chest', [2.0, 14.7, -0.05]], ['sh', 'chest', [2.12, 14.3, 0]], ['el', 'sh', [2.42, 11.4, -0.05]], ['ha', 'el', [2.52, 8.5, 0.05]],
  ['skF', 'pelvis', [0.72, 9.75, 0.72]], ['skS', 'pelvis', [1.32, 9.7, 0]], ['th', 'pelvis', [0.95, 9.0, 0]], ['kn', 'th', [1.08, 5.1, 0.12]], ['an', 'kn', [1.14, 1.3, -0.12]],
  ['w1', 'pack', [1.75, 14.95, -1.62]], ['w2', 'pack', [1.75, 14.95, -1.76]], ['w3', 'pack', [1.75, 14.95, -1.90]],
];
const PARENT_PAIRED = new Set(PAIR.map((p) => p[0]));
for (const [n, p, [x, y, z]] of PAIR) for (const s of ['L', 'R']) J.push([n + s, PARENT_PAIRED.has(p) ? p + s : p, [s === 'L' ? x : -x, y, z]]);
J.push(['rifle', 'haR', [-2.52, 7.75, 0.3]]);
export const JOINTS = J.map((j) => j[0]);
const IDX = Object.fromEntries(JOINTS.map((n, i) => [n, i]));

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hull = (pts) => new ConvexGeometry(pts);
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// 截面序列 [y, 中心x, 中心z, 半宽x, 半深z, 方圆指数]，用样条加密成平滑曲面
const dense = (S, sub) => { const o = []; for (let i = 0; i + 1 < S.length; i++) { const p = [S[Math.max(0, i - 1)], S[i], S[i + 1], S[Math.min(S.length - 1, i + 2)]]; for (let k = 0; k < sub; k++) o.push([0, 1, 2, 3, 4, 5].map((q) => { const f = (e) => e[q] ?? 2; const v = cr(f(p[0]), f(p[1]), f(p[2]), f(p[3]), k / sub); return q > 2 ? Math.max(q === 5 ? 1.2 : 0.02, v) : v; })); } const e = S[S.length - 1]; o.push([0, 1, 2, 3, 4, 5].map((q) => e[q] ?? 2)); return o; };
const ring = (s, a, off = 0) => { const c = Math.cos(a), d = Math.sin(a), e = 2 / s[5]; return V(s[1] + Math.sign(c) * Math.pow(Math.abs(c), e) * (s[3] + off), s[0], s[2] + Math.sign(d) * Math.pow(Math.abs(d), e) * (s[4] + off)); };
const tri = (T) => { const a = new Float32Array(T.length * 3); T.forEach((v, i) => { a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }); const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)); if (T.length && T[0].e !== undefined) g.setAttribute('edge', new THREE.BufferAttribute(Float32Array.from(T, (v) => v.e ?? 0), 1)); return g; };
const face = (T, a, b, c, out) => { const n = V().subVectors(b, a).cross(V().subVectors(c, a)); if (n.lengthSq() < 1e-10) return; if (n.dot(out) < 0) T.push(a, c, b); else T.push(a, b, c); };
// 肢体与躯干：封闭的放样曲面。角度 0 朝外侧 +X，90° 朝正面 +Z
function loft(S, seg = 22, sub = 3) { const D = dense(S, sub), T = [], R = D.map((s) => Array.from({ length: seg }, (_, i) => ring(s, i / seg * Math.PI * 2))); for (let k = 0; k + 1 < D.length; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, a = R[k][i], b = R[k][j], c = R[k + 1][i], d = R[k + 1][j], o = V((a.x + d.x) / 2 - (D[k][1] + D[k + 1][1]) / 2, 0, (a.z + d.z) / 2 - (D[k][2] + D[k + 1][2]) / 2); face(T, a, b, d, o); face(T, a, d, c, o); } for (const [k, y] of [[0, D[0][0] - D[1][0]], [D.length - 1, D[D.length - 1][0] - D[D.length - 2][0]]]) { const c = V(D[k][1], D[k][0], D[k][2]); for (let i = 0; i < seg; i++) face(T, c, R[k][i], R[k][(i + 1) % seg], V(0, y, 0)); } return tri(T); }
const LEAF = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, 0.06 + t * 0.92))), 0.62), SHIELD = (t) => Math.min(1, 0.55 + t * 2.2) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.55), BAND = () => 1;
// 甲片：贴着同一组截面、只占一段角度的弧面壳，边缘有厚度。ac 中心角，hw 半张角，prof 沿长度的宽度变化
function plate(S, ac, hw, { prof = LEAF, off = 0.07, th = 0.09, bulge = 0.05, t0 = 0, t1 = 1, seg = 12, sub = 5 } = {}) {
  const A = dense(S, 6), n = Math.round((S.length - 1) * sub), T = [], at = (t) => { const x = Math.min(0.99999, t) * (A.length - 1), i = Math.floor(x), f = x - i; return A[i].map((v, q) => v + (A[i + 1][q] - v) * f); }, O = [], I = [];
  const len = Math.abs(at(t1)[0] - at(t0)[0]); for (let k = 0; k <= n; k++) { const t = k / n, s = at(t0 + (t1 - t0) * t), w = hw * DEG * Math.max(0.02, prof(t)), o = [], i = []; for (let j = 0; j <= seg; j++) { const u = j / seg * 2 - 1, a = ac * DEG + w * u; const q = ring(s, a, off + th + bulge * (1 - u * u) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08))); q.e = Math.min((1 - Math.abs(u)) * w * (s[3] + s[4]) / 2, Math.min(t, 1 - t) * len); o.push(q); const q2 = ring(s, a, off - 0.03); q2.e = 0; i.push(q2); } O.push(o); I.push(i); }
  const mid = at((t0 + t1) / 2), C0 = V(mid[1], mid[0], mid[2]); for (let k = 0; k < n; k++) for (let j = 0; j < seg; j++) { const a = O[k][j], b = O[k][j + 1], c = O[k + 1][j], d = O[k + 1][j + 1], o = V().addVectors(a, d).multiplyScalar(0.5).sub(V(C0.x, (a.y + d.y) / 2, C0.z)); face(T, a, b, d, o); face(T, a, d, c, o); }
  const cen = V().addVectors(O[n >> 1][seg >> 1], I[n >> 1][seg >> 1]).multiplyScalar(0.5), wall = (a, b, c, d) => { const o = V().addVectors(a, b).multiplyScalar(0.5).sub(cen); face(T, a, b, d, o); face(T, a, d, c, o); }; for (let k = 0; k < n; k++) { wall(O[k][0], O[k + 1][0], I[k][0], I[k + 1][0]); wall(O[k][seg], O[k + 1][seg], I[k][seg], I[k + 1][seg]); } for (let j = 0; j < seg; j++) { wall(O[0][j], O[0][j + 1], I[0][j], I[0][j + 1]); wall(O[n][j], O[n][j + 1], I[n][j], I[n][j + 1]); } return tri(T);
}
// 沿曲线扫掠的角、刺、手指：每个控制点 [x, y, z, 宽, 厚]，side 决定扁平方向
function sweep(P, side = V(1, 0, 0), seg = 10, sub = 5) { const D = []; for (let i = 0; i + 1 < P.length; i++) { const p = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < sub; k++) D.push([0, 1, 2, 3, 4].map((q) => cr(p[0][q], p[1][q], p[2][q], p[3][q], k / sub))); } D.push(P[P.length - 1]); const T = [], R = D.map((d, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)], t = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = side.clone().addScaledVector(t, -side.dot(t)).normalize(), v = V().crossVectors(t, u); return Array.from({ length: seg }, (_, k) => { const an = k / seg * Math.PI * 2, c = Math.cos(an), s = Math.sin(an); return V(d[0], d[1], d[2]).addScaledVector(u, c * Math.max(0.008, d[3])).addScaledVector(v, s * Math.max(0.008, d[4]) * (1 - 0.35 * Math.abs(c))); }); }); for (let i = 0; i + 1 < D.length; i++) for (let k = 0; k < seg; k++) { const j = (k + 1) % seg, m = V((D[i][0] + D[i + 1][0]) / 2, (D[i][1] + D[i + 1][1]) / 2, (D[i][2] + D[i + 1][2]) / 2), o = V().addVectors(R[i][k], R[i + 1][j]).multiplyScalar(0.5).sub(m); face(T, R[i][k], R[i][j], R[i + 1][j], o); face(T, R[i][k], R[i + 1][j], R[i + 1][k], o); } for (const [i, q] of [[0, 1], [D.length - 1, D.length - 2]]) { const c = V(D[i][0], D[i][1], D[i][2]), o = V(D[i][0] - D[q][0], D[i][1] - D[q][1], D[i][2] - D[q][2]); for (let k = 0; k < seg; k++) face(T, c, R[i][k], R[i][(k + 1) % seg], o); } return tri(T); }
const ell = (x, y, z, n = 18) => new THREE.SphereGeometry(1, n, Math.round(n * 0.7)).scale(x, y, z).deleteAttribute('uv');
const tor = (R, r, sy = 1) => new THREE.TorusGeometry(R, r, 8, 28).scale(1, sy, 1).deleteAttribute('uv');
const cyl = (rt, rb, h, ax = 'y', n = 18) => { const g = new THREE.CylinderGeometry(rt, rb, h, n); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return g; };
// 薄刃：菱形截面的长叶片，沿 -Y 伸出
const blade = (L, w, t, tip = 0.18, lean = 0) => { const y = [0, -0.10, -0.42, -0.74, -1], k = [0.42, 1, 0.86, 0.52, 0.03]; return hull(y.flatMap((q, i) => [V(-w * k[i] + lean * -q * 0.6, q * L, 0), V(w * k[i] * (1 - tip) + lean * -q * 0.6, q * L, 0), V(-w * k[i] * 0.1 + lean * -q * 0.6, q * L, t * k[i]), V(-w * k[i] * 0.1 + lean * -q * 0.6, q * L, -t * k[i])])); };

class Builder {
  constructor() { this.p = []; this.n = []; this.e = []; this.m = []; this.c = []; this.g = []; this.j = []; }
  add(joint, geo, { p = [0, 0, 0], r = [0, 0, 0], col = 'K', glow = 0, k = 1, ns = 0.8 } = {}, mirror = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG)), V(1, 1, 1)));
    const pos = g.attributes.position, N = pos.count, base = J[IDX[joint]][2], col3 = new THREE.Color(C[col]).multiplyScalar(k);
    const P = [];
    for (let i = 0; i < N; i++) P.push(V((mirror ? -1 : 1) * pos.getX(i), pos.getY(i), pos.getZ(i)));
    if (mirror) for (let i = 0; i < N; i += 3) { const t = P[i + 1]; P[i + 1] = P[i + 2]; P[i + 2] = t; }
    const FN = [], acc = new Map(), key = (v) => `${Math.round(v.x * 200)},${Math.round(v.y * 200)},${Math.round(v.z * 200)}`;
    for (let i = 0; i < N; i += 3) {
      const n = V(0, 0, 0).subVectors(P[i + 1], P[i]).cross(V(0, 0, 0).subVectors(P[i + 2], P[i])), a = n.length(); n.normalize();
      for (let q = 0; q < 3; q++) { FN.push(n); const k2 = key(P[i + q]); const e = acc.get(k2) || acc.set(k2, []).get(k2); if (!e.some((m) => m.dot(n) > 0.98) && a > 1e-7) e.push(n); }
    }
    // 到最近硬棱的距离，供着色器做倒角高光和掉漆；夹角小的相邻面（圆柱）按平滑面处理
    const EK = (a, b) => { const x = key(a), y = key(b); return x < y ? x + '|' + y : y + '|' + x; }, EM = new Map(), SM = 0.8; for (let i = 0; i < N; i += 3) for (let q = 0; q < 3; q++) { const k2 = EK(P[i + (q + 1) % 3], P[i + (q + 2) % 3]); (EM.get(k2) || EM.set(k2, []).get(k2)).push(FN[i]); }
    for (let i = 0; i < N; i += 3) { const A2 = V(0, 0, 0).subVectors(P[i + 1], P[i]).cross(V(0, 0, 0).subVectors(P[i + 2], P[i])).length(), H = [0, 1, 2].map((q) => { const a = P[i + (q + 1) % 3], b = P[i + (q + 2) % 3], L = EM.get(EK(a, b)); return L.length < 2 || L.some((n) => n.dot(FN[i]) < SM) ? A2 / (a.distanceTo(b) || 1) : -1; }); const ED = g.attributes.edge; for (let r = 0; r < 3; r++) { if (ED) { const m = mirror && r ? 3 - r : r, d = ED.getX(i + m); this.e.push(d, d, d); } else for (let q = 0; q < 3; q++) this.e.push(H[q] < 0 ? 9 : r === q ? H[q] : 0); } }
    for (let i = 0; i < N; i++) {
      const sm = V(0, 0, 0); for (const n of acc.get(key(P[i]))) if (n.dot(FN[i]) > ns) sm.add(n); if (sm.lengthSq() < 1e-6) sm.copy(FN[i]); sm.normalize();
      this.p.push(P[i].x + base[0], P[i].y + base[1], P[i].z + base[2]); this.n.push(sm.x, sm.y, sm.z); this.m.push(MR[col][0], MR[col][1]);
      this.c.push(col3.r, col3.g, col3.b); this.g.push(glow); this.j.push(IDX[joint], 0, 0, 0);
    }
    return this;
  }
  pair(joint, geo, o) { this.add(joint + 'L', geo, o, false); this.add(joint + 'R', geo, o, true); return this; }
  // 中线骨骼上左右对称的两个零件
  both(joint, geo, o) { this.add(joint, geo, o, false); this.add(joint, geo, o, true); return this; }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n), w = new Float32Array(this.j.length);
    for (let i = 0; i < w.length; i += 4) w[i] = 1;
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('aE', F(this.e, 3)); g.setAttribute('aMR', F(this.m, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('aGlow', F(this.g, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    return g;
  }
}

const nozzle = (B, fn, joint, p, r, s) => { B[fn](joint, cyl(0.42 * s, 0.62 * s, 0.7 * s), { p, r, col: 'K' }); B[fn](joint, tor(0.6 * s, 0.05 * s).rotateX(Math.PI / 2), { p: off(p, r, -0.35 * s), r, col: 'G' }); B[fn](joint, cyl(0.46 * s, 0.5 * s, 0.06 * s), { p: off(p, r, -0.33 * s), r, col: 'C', glow: 1.2 }); };
const off = (p, r, d) => { const v = V(0, d, 0).applyEuler(new THREE.Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG)); return [p[0] + v.x, p[1] + v.y, p[2] + v.z]; };

// 漆甲片：平面切块的硬面，z 朝外，沿 -Y 伸出。sk 让尖端偏向一侧，h 是中脊高度
const lam = (w0, w1, L, sk = 0, h = 0.1, t = 0.06) => { const x = sk * w1; return hull([[-w0, 0], [w0, 0], [w1, -0.58 * L], [x + w1 * 0.16, -L], [x - w1 * 0.16, -0.97 * L], [-w1 * 0.96, -0.66 * L]].flatMap(([a, b]) => [V(a, b, 0), V(a * 0.97, b, -t)]).concat([V(x * 0.15, -0.14 * L, h), V(x * 0.55, -0.72 * L, h * 0.75)])); };
// 扇刃：两面都有中脊，因为玩家大多从背后看
const fan = (L, w = 0.44, z = 0.035) => hull([[-0.13, -0.85], [0.13, -0.85], [w * 1.04, -0.94 * L], [-w * 0.96, -L]].flatMap(([a, b]) => [V(a, b, z), V(a, b, -z)]).concat([V(0.02, -1.05, z * 1.8), V(0.02, -1.05, -z * 1.8), V(0.05, -0.92 * L, z * 3), V(0.05, -0.92 * L, -z * 3)]));
const rod = (a, b, r, n = 10) => { const A = V(...a), D = V(...b).sub(A), l = D.length(); return new THREE.CylinderGeometry(r, r, l, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
const mixp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const thin = (S, k) => S.map(([y, x, z, a, b, e]) => [y, x, z, a * k, b * k, e ?? 2]);

function buildParts() {
  const B = new Builder(), X = V(1, 0, 0), Zv = V(0, 0, 1), Yv = V(0, 1, 0), FL = { ns: 0.985 };
  // 一片黑漆甲加一层朱红衬里，衬里从下沿露出来
  const LM = (fn, j, p, [w0, w1, L], { yaw = 0, tilt = 0, roll = 0, sk = 0, h = 0.1, t = 0.06, red = 1 } = {}) => { const tf = (g, dz = 0, dy = 0) => g.translate(0, dy, dz).rotateZ(roll * DEG).rotateX(tilt * DEG).rotateY(yaw * DEG); B[fn](j, tf(lam(w0, w1, L, sk, h, t)), { p, col: 'L', ...FL }); if (red) B[fn](j, tf(lam(w0 * 0.95, w1 * 1.02, L, sk, 0.02, 0.03), -t - 0.05, -L * 0.09), { p, col: 'R', ...FL }); };
  // 绕肢体一圈放置：ac 0 朝外侧，90 朝正面，270 朝背面
  const AR = (fn, j, y, ac, R, [d0, d1, dl], o = {}, q = j === 'sh' || j === 'el' ? 1.22 : 1.08, dim = [d0 * q, d1 * q, dl]) => LM(fn, j, [(o.cx || 0) + Math.cos(ac * DEG) * R, y, (o.cz || 0) + Math.sin(ac * DEG) * R], dim, { yaw: 90 - ac, ...o });
  const PS = (fn, j, a, b, r) => { const m = mixp(a, b, 0.55); B[fn](j, rod(a, m, r * 1.55), { col: 'K' }); B[fn](j, rod(mixp(a, b, 0.5), b, r), { col: 'F' }); B[fn](j, rod(mixp(a, b, 0.52), mixp(a, b, 0.57), r * 1.9), { col: 'F' }); };
  const DISC = (fn, j, p, ax, R, d = 0.24) => { B[fn](j, cyl(R, R, d, ax, 24), { p, col: 'K' }); B[fn](j, cyl(R * 0.80, R * 0.80, d * 1.35, ax, 24), { p, col: 'F' }); B[fn](j, cyl(R * 0.36, R * 0.36, d * 1.7, ax, 12), { p, col: 'K' }); for (const s of [1, -1]) { const g = tor(R * 0.58, R * 0.06); if (ax === 'x') g.rotateY(Math.PI / 2).translate(s * d * 0.68, 0, 0); else if (ax === 'y') g.rotateX(Math.PI / 2).translate(0, s * d * 0.68, 0); else g.translate(0, 0, s * d * 0.68); B[fn](j, g, { p, col: 'G' }); } };
  // ---- 骨盆与腰：外露的机械腰，腰带一圈短甲 ----
  const PEL = [[-1.15, 0, 0.05, 0.26, 0.36], [-0.7, 0, 0, 0.66, 0.56], [-0.1, 0, -0.03, 0.98, 0.70], [0.45, 0, -0.02, 0.92, 0.66], [0.95, 0, 0, 0.62, 0.50]]; B.add('pelvis', loft(PEL, 16), { col: 'K' }); DISC('both', 'pelvis', [1.02, -0.45, 0], 'x', 0.46); LM('add', 'pelvis', [0, 0.80, 0.70], [0.36, 0.46, 1.75], { h: 0.20, tilt: 5 }); LM('add', 'pelvis', [0, 0.85, -0.68], [0.40, 0.50, 1.35], { yaw: 180, h: 0.16 }); for (const ac of [52, 8, -42]) AR('both', 'pelvis', 0.92, ac, 0.80, [0.32, 0.42, 0.95], { tilt: -14, h: 0.08 });
  B.add('waist', cyl(0.30, 0.34, 1.7), { p: [0, 0.55, -0.05], col: 'K' }); for (let i = 0; i < 5; i++) { B.add('waist', cyl(0.46 - Math.abs(i - 2) * 0.02, 0.46, 0.13, 'y', 20), { p: [0, -0.02 + i * 0.27, -0.05], col: 'F' }); B.add('waist', hull([V(-0.14, 0.09, 0), V(0.14, 0.09, 0), V(-0.14, -0.09, 0), V(0.14, -0.09, 0), V(-0.07, 0.03, -0.24), V(0.07, 0.03, -0.24)]), { p: [0, 0.0 + i * 0.27, -0.46], col: 'L', ...FL }); }
  PS('both', 'waist', [0.58, -0.30, 0.30], [0.74, 1.30, 0.42], 0.075); PS('both', 'waist', [0.62, -0.30, -0.28], [0.86, 1.35, -0.42], 0.085); for (const [x, z] of [[0.40, 0.42], [0.30, 0.48]]) B.both('waist', sweep([[x, -0.35, z, 0.045, 0.045], [x * 1.35, 0.35, z + 0.08, 0.045, 0.045], [x * 1.1, 1.25, z + 0.05, 0.045, 0.045]], X, 7, 5), { col: 'K' });
  // ---- 胸：一整块前突的龙骨甲，两侧肋甲层叠，背后肩胛甲 ----
  const CHE = [[0.05, 0, 0, 0.72, 0.52], [0.85, 0, 0.03, 1.00, 0.70, 2.2], [1.75, 0, 0.04, 1.36, 0.82, 2.4], [2.55, 0, 0, 1.62, 0.80, 2.5], [3.15, 0, -0.06, 1.30, 0.62, 2.2], [3.55, 0, -0.06, 0.56, 0.42]]; B.add('chest', loft(CHE, 20), { col: 'K' });
  LM('add', 'chest', [0, 3.12, 0.76], [0.52, 0.66, 2.45], { h: 0.46, tilt: 4, t: 0.1 }); LM('both', 'chest', [0.98, 3.10, 0.66], [0.52, 0.62, 1.55], { yaw: 26, tilt: 3, roll: 12, sk: -0.5, h: 0.24 }); for (let i = 0; i < 3; i++) LM('both', 'chest', [1.16 - i * 0.13, 2.02 - i * 0.50, 0.52 - i * 0.05], [0.42, 0.50, 0.92], { yaw: 50, tilt: -10, roll: 20, sk: -0.6, h: 0.08 }); LM('both', 'chest', [1.46, 2.55, 0], [0.50, 0.62, 1.70], { yaw: 90, tilt: 14, h: 0.12 });
  LM('both', 'chest', [0.80, 3.22, -0.72], [0.52, 0.74, 1.75], { yaw: 164, tilt: -4, roll: -8, sk: 0.35, h: 0.24 }); LM('both', 'chest', [0.72, 1.92, -0.80], [0.46, 0.58, 1.45], { yaw: 160, tilt: -2, roll: -10, sk: -0.3, h: 0.14 }); LM('both', 'chest', [1.24, 2.10, -0.56], [0.36, 0.46, 1.20], { yaw: 128, tilt: -8, h: 0.08 }); for (const ac of [70, 25, -25, -70]) AR('both', 'chest', 3.42, ac, 0.56, [0.24, 0.36, 0.78], { tilt: -52, h: 0.06, cz: -0.02 });
  B.add('chest', cyl(0.24, 0.30, 0.9), { p: [0, 3.75, 0.02], col: 'K' }); for (const [x, z] of [[0.24, 0.26], [0.30, -0.12]]) PS('both', 'chest', [x * 1.5, 3.25, z * 1.4], [x * 0.8, 4.15, z * 0.9], 0.045);
  // ---- 头：整块光面面罩，只有一道竖光 ----
  const HEA = [[-0.20, 0, 0.30, 0.10, 0.14], [0.10, 0, 0.20, 0.30, 0.42], [0.55, 0, 0.07, 0.45, 0.62], [1.00, 0, -0.04, 0.49, 0.68], [1.38, 0, -0.15, 0.39, 0.54], [1.58, 0, -0.22, 0.12, 0.18]]; B.add('head', loft(HEA, 30, 5), { col: 'L' }); B.add('head', plate(HEA, 90, 3.6, { prof: (t) => Math.min(1, t * 6, (1 - t) * 6 + 0.1), t0: 0.12, t1: 0.80, off: 0.012, th: 0.02, bulge: 0, seg: 4 }), { col: 'C', glow: 3.8 });
  LM('both', 'head', [0.47, 1.18, -0.06], [0.28, 0.36, 1.10], { yaw: 84, tilt: 5, sk: 0.5, h: 0.07 }); LM('add', 'head', [0, 1.36, -0.66], [0.26, 0.36, 1.20], { yaw: 180, tilt: 6, h: 0.10 }); LM('both', 'head', [0.34, 1.20, -0.58], [0.20, 0.28, 0.95], { yaw: 140, tilt: 3, h: 0.06 }); DISC('both', 'head', [0.50, 0.42, -0.10], 'x', 0.17, 0.12);
  // ---- 肩：三层大袖甲，外沿逐层压下 ----
  DISC('pair', 'pad', [0.30, -0.25, 0.46], 'z', 0.36); DISC('pair', 'pad', [0.30, -0.25, -0.46], 'z', 0.36); B.pair('pad', rod([-0.5, -0.1, 0], [0.6, 0.0, 0], 0.26), { col: 'F' }); LM('pair', 'pad', [-0.32, 0.72, 0], [0.62, 0.92, 1.75], { yaw: 90, tilt: -62, h: 0.18, sk: 0.15 }); LM('pair', 'pad', [0.42, 0.46, 0], [0.72, 0.90, 1.65], { yaw: 90, tilt: -34, h: 0.14, sk: -0.2 }); LM('pair', 'pad', [0.72, -0.12, 0], [0.60, 0.72, 1.45], { yaw: 90, tilt: -20, h: 0.10, sk: 0.3 }); for (const s of [1, -1]) LM('pair', 'pad', [0.18, 0.42, s * 0.60], [0.40, 0.54, 1.45], { yaw: 90 - s * 58, tilt: -20, h: 0.10, sk: 0.3 * s });
  // ---- 臂：细骨架、两根活塞，外侧长甲 ----
  B.pair('sh', ell(0.36, 0.36, 0.36), { col: 'F' }); B.pair('sh', rod([0.02, 0, 0], [0.30, -2.9, -0.05], 0.22), { col: 'K' }); PS('pair', 'sh', [0.02, -0.45, 0.30], [0.28, -2.6, 0.22], 0.08); PS('pair', 'sh', [0.0, -0.45, -0.28], [0.26, -2.6, -0.28], 0.08); AR('pair', 'sh', -0.55, 0, 0.34, [0.34, 0.44, 1.95], { cx: 0.12, h: 0.14, sk: 0.2 }); AR('pair', 'sh', -0.65, 128, 0.36, [0.24, 0.32, 1.55], { cx: 0.14 }); AR('pair', 'sh', -0.65, 232, 0.36, [0.26, 0.36, 1.70], { cx: 0.14 });
  DISC('pair', 'el', [0, 0, 0], 'x', 0.34, 0.52); const FA = [[0.0, 0, 0, 0.24, 0.26], [-0.9, 0.04, 0.02, 0.30, 0.34], [-2.0, 0.08, 0.06, 0.24, 0.27], [-2.8, 0.10, 0.09, 0.20, 0.21]]; B.pair('el', loft(FA, 12), { col: 'K' }); PS('pair', 'el', [-0.18, -0.35, 0.28], [-0.06, -2.5, 0.24], 0.07); PS('pair', 'el', [-0.20, -0.35, -0.22], [-0.06, -2.5, -0.14], 0.07); AR('pair', 'el', 0.30, 0, 0.36, [0.30, 0.52, 2.75], { cx: 0.04, h: 0.20, sk: 0.25 }); AR('pair', 'el', 0.05, 78, 0.40, [0.26, 0.38, 2.25], { h: 0.10, sk: -0.3 }); AR('pair', 'el', 0.45, 282, 0.40, [0.26, 0.42, 2.55], { h: 0.12, sk: 0.3 }); AR('pair', 'el', -1.45, 0, 0.32, [0.28, 0.36, 1.35], { cx: 0.08, tilt: -9 });
  B.pair('el', cyl(0.27, 0.25, 0.26), { p: [0.1, -2.66, 0.09], col: 'F' }); B.pair('el', tor(0.28, 0.035).rotateX(Math.PI / 2), { p: [0.1, -2.54, 0.09], col: 'G' });
  const PALM = [[0.12, 0, 0, 0.20, 0.22], [-0.28, 0.0, 0.04, 0.21, 0.33], [-0.72, -0.02, 0.06, 0.18, 0.36]]; B.pair('ha', loft(PALM, 12), { col: 'K' }); LM('pair', 'ha', [0.20, 0.10, 0.04], [0.20, 0.30, 0.88], { yaw: 90, h: 0.06 }); for (let i = 0; i < 4; i++) { const z = 0.34 - i * 0.20; B.pair('ha', sweep([[0, -0.66, z, 0.078, 0.09], [0.06, -0.98, z, 0.072, 0.08], [-0.12, -1.24, z, 0.066, 0.072], [-0.34, -1.24, z, 0.04, 0.045]], Zv, 7, 3), { col: 'F' }); B.pair('ha', cyl(0.10, 0.10, 0.16, 'z', 10), { p: [0.05, -0.96, z], col: 'K' }); } B.pair('ha', sweep([[-0.08, -0.22, 0.34, 0.085, 0.085], [-0.26, -0.52, 0.52, 0.075, 0.075], [-0.34, -0.86, 0.50, 0.045, 0.045]], Zv, 7, 3), { col: 'F' });
  // 掌炮：炮口朝 +Z
  const HG = [[-0.95, 0, 0, 0.16, 0.24], [-0.4, 0, 0.02, 0.25, 0.38], [0.5, 0, 0.0, 0.27, 0.36], [1.5, 0, -0.04, 0.19, 0.25], [2.6, 0, -0.05, 0.15, 0.17]]; B.add('rifle', loft(HG, 14), { r: [90, 0, 0], col: 'K' }); for (const s of [1, -1]) B.add('rifle', lam(0.20, 0.30, 2.6, 0, 0.08).rotateY(s * 90 * DEG).rotateX(-90 * DEG), { p: [s * 0.26, 0.02, -0.5], col: 'L', ...FL }); B.add('rifle', tor(0.22, 0.045), { p: [0, 0.05, 2.62], col: 'G' }); B.add('rifle', cyl(0.13, 0.13, 0.1, 'z'), { p: [0, 0.05, 2.66], col: 'C', glow: 2.4 }); B.add('rifle', lam(0.12, 0.18, 2.4, 0, 0.05).rotateX(-90 * DEG), { p: [0, -0.34, 0.3], col: 'R', ...FL });
  // ---- 腿：长而收尖，外露髋膝踝圆盘，甲片分段 ----
  const TH = [[0.40, 0.02, 0, 0.42, 0.44], [-0.5, 0.05, 0.02, 0.50, 0.56], [-1.6, 0.08, 0.06, 0.46, 0.54], [-2.9, 0.11, 0.09, 0.34, 0.40], [-3.8, 0.13, 0.11, 0.28, 0.32]]; B.pair('th', loft(TH, 14), { col: 'K' }); PS('pair', 'th', [-0.42, -0.5, 0.18], [-0.14, -3.45, 0.22], 0.095); PS('pair', 'th', [0.36, -0.6, -0.48], [0.32, -3.45, -0.24], 0.095); AR('pair', 'th', 0.10, 82, 0.60, [0.40, 0.58, 2.95], { cx: 0.06, h: 0.24, sk: 0.15 }); AR('pair', 'th', -0.05, 8, 0.56, [0.42, 0.56, 2.75], { cx: 0.06, h: 0.18, sk: -0.2 }); AR('pair', 'th', -0.15, 268, 0.60, [0.40, 0.54, 2.60], { cx: 0.06, h: 0.18 }); AR('pair', 'th', -0.6, 318, 0.56, [0.28, 0.36, 2.2], { cx: 0.08 }); AR('pair', 'th', -2.15, 80, 0.50, [0.34, 0.44, 1.65], { cx: 0.11, cz: 0.06, tilt: -5, h: 0.16 }); AR('pair', 'th', -2.05, 10, 0.44, [0.32, 0.42, 1.60], { cx: 0.10, cz: 0.05, tilt: -6 }); AR('pair', 'th', -2.0, 265, 0.44, [0.30, 0.38, 1.30], { cx: 0.10, cz: 0.05, tilt: -5 });
  DISC('pair', 'kn', [0, 0, 0], 'x', 0.42, 0.72); const SH = [[0.0, 0, 0, 0.32, 0.36], [-0.9, 0.03, -0.12, 0.36, 0.46], [-2.0, 0.04, -0.10, 0.28, 0.36], [-3.1, 0.05, -0.08, 0.21, 0.25], [-3.7, 0.06, -0.10, 0.19, 0.21]]; B.pair('kn', loft(SH, 14), { col: 'K' }); LM('pair', 'kn', [0, 0.72, 0.42], [0.24, 0.42, 1.55], { h: 0.26, tilt: 3 }); PS('pair', 'kn', [-0.36, -0.4, 0.0], [-0.20, -3.2, -0.02], 0.085); PS('pair', 'kn', [0.26, -0.5, -0.44], [0.18, -3.2, -0.26], 0.08); AR('pair', 'kn', -0.62, 86, 0.38, [0.38, 0.46, 3.10], { cx: 0.03, cz: -0.02, h: 0.24, sk: 0.1, tilt: 1 }); AR('pair', 'kn', -0.30, 12, 0.38, [0.34, 0.54, 2.85], { cx: 0.03, cz: -0.08, h: 0.18, sk: 0.35 }); AR('pair', 'kn', -0.35, 262, 0.42, [0.34, 0.56, 2.35], { cz: -0.16, h: 0.20, tilt: -5 }); AR('pair', 'kn', -1.75, 268, 0.34, [0.30, 0.42, 1.85], { cz: -0.16, tilt: -9, h: 0.14 }); AR('pair', 'kn', -0.5, 310, 0.42, [0.26, 0.36, 2.5], { cz: -0.12, tilt: -3 }); nozzle(B, 'pair', 'kn', [0, -2.35, -0.72], [26, 0, 0], 0.40);
  DISC('pair', 'an', [0, 0, 0], 'x', 0.30, 0.56); B.pair('an', rod([0, 0, 0], [0.02, -0.8, 0.15], 0.20), { col: 'F' }); B.pair('an', hull([[-0.28, -0.60, -0.15], [0.28, -0.60, -0.15], [-0.34, -1.24, -0.35], [0.34, -1.24, -0.35], [-0.30, -1.24, 1.55], [0.30, -1.24, 1.55], [-0.13, -1.22, 2.30], [0.13, -1.22, 2.30], [-0.11, -1.02, 2.15], [0.11, -1.02, 2.15], [-0.20, -0.62, 0.55], [0.20, -0.62, 0.55]].map((q) => V(...q))), { p: [0.03, 0, 0], col: 'K', ...FL }); B.pair('an', lam(0.26, 0.33, 1.95, 0, 0.13).rotateX(-66 * DEG), { p: [0.03, -0.42, 0.38], col: 'L', ...FL }); B.pair('an', lam(0.24, 0.30, 1.9, 0, 0.02, 0.03).rotateX(-66 * DEG), { p: [0.03, -0.53, 0.46], col: 'R', ...FL }); for (const s of [1, -1]) LM('pair', 'an', [0.03 + s * 0.30, -0.30, 0.10], [0.30, 0.44, 0.98], { yaw: s * 90, tilt: -8, h: 0.07, sk: s * -0.4 }); B.pair('an', hull([[-0.16, -0.55, -0.3], [0.16, -0.55, -0.3], [-0.20, -1.24, -0.4], [0.20, -1.24, -0.4], [-0.12, -1.24, -1.05], [0.12, -1.24, -1.05], [-0.08, -0.9, -0.95], [0.08, -0.9, -0.95]].map((q) => V(...q))), { p: [0.03, 0, 0], col: 'L', ...FL }); LM('pair', 'an', [0, 0.50, 0.24], [0.22, 0.32, 1.05], { tilt: -14, h: 0.10 });
  // ---- 裙甲：前、侧、后各三层，一层压一层，随动作张合 ----
  LM('pair', 'skF', [0.02, 0.35, 0.12], [0.36, 0.48, 1.55], { yaw: 10, tilt: -7, h: 0.10 }); LM('pair', 'skF', [0.10, -0.55, 0.14], [0.42, 0.55, 2.15], { yaw: 13, tilt: -8, sk: 0.35, h: 0.12 }); LM('pair', 'skF', [0.18, -1.65, 0.16], [0.36, 0.46, 2.10], { yaw: 16, tilt: -8, sk: 0.5, h: 0.10 });
  LM('pair', 'skS', [0.02, 0.40, 0], [0.48, 0.64, 1.55], { yaw: 90, tilt: -20, h: 0.12 }); LM('pair', 'skS', [0.26, -0.55, 0.06], [0.54, 0.72, 2.25], { yaw: 90, tilt: -18, sk: -0.3, h: 0.14 }); LM('pair', 'skS', [0.56, -1.75, -0.04], [0.48, 0.62, 2.45], { yaw: 90, tilt: -16, sk: 0.3, h: 0.12 }); LM('pair', 'skS', [-0.08, 0.10, 0.50], [0.34, 0.46, 2.10], { yaw: 52, tilt: -14, sk: 0.2 }); LM('pair', 'skS', [0.16, -1.25, 0.66], [0.32, 0.42, 2.05], { yaw: 54, tilt: -14, sk: 0.4 }); LM('pair', 'skS', [-0.08, 0.10, -0.50], [0.36, 0.50, 2.30], { yaw: 128, tilt: -14, sk: -0.2 }); LM('pair', 'skS', [0.20, -1.35, -0.70], [0.34, 0.46, 2.35], { yaw: 126, tilt: -14, sk: -0.4 });
  LM('add', 'skB', [0, 0.35, -0.10], [0.38, 0.50, 1.60], { yaw: 180, tilt: -9, h: 0.14 }); LM('add', 'skB', [0, -0.70, -0.24], [0.40, 0.52, 2.90], { yaw: 180, tilt: -10, h: 0.14 }); LM('both', 'skB', [0.60, 0.35, -0.02], [0.38, 0.50, 1.80], { yaw: 162, tilt: -10, h: 0.12 }); LM('both', 'skB', [0.70, -0.65, -0.14], [0.42, 0.54, 2.30], { yaw: 160, tilt: -11, sk: 0.35, h: 0.12 }); LM('both', 'skB', [0.82, -1.85, -0.36], [0.34, 0.44, 2.25], { yaw: 158, tilt: -10, sk: 0.5 });
  // ---- 背架：脊柱、双喷口，肩后两个扇轴 ----
  const PK = [[-1.45, 0, -0.16, 0.16, 0.16], [-0.9, 0, -0.22, 0.40, 0.30], [0.1, 0, -0.24, 0.50, 0.34], [0.95, 0, -0.16, 0.44, 0.28], [1.4, 0, -0.06, 0.14, 0.12]]; B.add('pack', loft(PK, 14), { col: 'K' }); for (let i = 0; i < 6; i++) B.add('pack', hull([V(-0.20, 0.15, 0), V(0.20, 0.15, 0), V(-0.24, -0.15, 0), V(0.24, -0.15, 0), V(-0.07, 0.10, -0.26), V(0.07, 0.10, -0.26), V(0, -0.22, -0.30)]), { p: [0, 1.12 - i * 0.36, -0.44 - Math.sin(i / 5 * Math.PI) * 0.08], col: i % 2 ? 'F' : 'L', ...FL });
  B.both('pack', rod([0.30, 0.75, -0.25], [1.75, 1.25, -0.62], 0.20), { col: 'F' }); B.both('pack', rod([0.30, 0.30, -0.30], [1.62, 1.10, -0.55], 0.09), { col: 'K' }); DISC('both', 'pack', [1.75, 1.25, -0.80], 'z', 0.58, 0.66); nozzle(B, 'both', 'pack', [0.50, -1.05, -0.52], [24, 0, 7], 0.68);
  // ---- 扇翼：每根骨头带三片，三根骨头连成一把九片的折扇 ----
  WING_L.forEach((L, i) => { const n = 'w' + (i + 1); for (const k of [-1, 0, 1]) { const a = k * 8.6 * DEG, l = L * (1 - 0.045 * Math.abs(k)), z = k * 0.045; B.pair(n, fan(l * 0.95, 0.30, 0.012).rotateZ(a + 4.3 * DEG).translate(0, 0, z + 0.022), { col: 'R', ...FL }); B.pair(n, fan(l, 0.37).rotateZ(a).translate(0, 0, z), { col: 'L', ...FL }); B.pair(n, hull([V(-0.11, -0.35, 0.09), V(0.11, -0.35, 0.09), V(-0.11, -0.35, -0.09), V(0.11, -0.35, -0.09), V(-0.16, -1.25, 0.10), V(0.16, -1.25, 0.10), V(-0.16, -1.25, -0.10), V(0.16, -1.25, -0.10)]).rotateZ(a).translate(0, 0, z), { col: 'F', ...FL }); B.pair(n, cyl(0.055, 0.055, 0.28, 'z', 8).translate(0, -1.05, 0).rotateZ(a).translate(0, 0, z), { col: 'G' }); } });
  // ---- 肩炮：平时收起，开炮时在肩上具现 ----
  const GN = [[-2.6, 0, 0, 0.28, 0.34], [-1.7, 0, 0, 0.52, 0.62, 2.5], [0.4, 0, 0, 0.56, 0.66, 2.5], [1.8, 0, 0, 0.42, 0.52, 2.3], [2.6, 0, 0, 0.34, 0.40]]; B.add('gun', loft(GN, 18), { r: [90, 0, 0], col: 'K' }); for (const s of [1, -1]) for (let i = 0; i < 3; i++) for (const c of ['L', 'R']) B.add('gun', lam(0.42 - i * 0.03, 0.56 - i * 0.04, 2.1, 0, c === 'L' ? 0.14 : 0.02).rotateY(s * 90 * DEG).rotateX(-90 * DEG), { p: [s * (0.62 - (c === 'R' ? 0.08 : 0)), 0, -2.3 + i * 1.35 + (c === 'R' ? 0.2 : 0)], col: c, ...FL }); B.add('gun', tor(0.56, 0.07), { p: [0, 0, 1.9], col: 'G' });
  for (const s of [1, -1]) { B.add('gunB', sweep([[0, s * 0.34, -1.6, 0.22, 0.17], [0, s * 0.46, 2.5, 0.19, 0.15], [0, s * 0.60, 5.6, 0.15, 0.17], [0, s * 0.52, 8.2, 0.05, 0.06]], X, 8, 6), { col: 'K' }); for (let i = 0; i < 4; i++) B.add('gunB', lam(0.20, 0.30, 2.3, 0, 0.08).rotateX(s * 90 * DEG).rotateX(s > 0 ? Math.PI : 0), { p: [0, s * (0.58 + i * 0.05), -0.8 + i * 1.75], col: i % 2 ? 'R' : 'L', ...FL }); } B.add('gunB', sweep([[0, 0, -1.6, 0.10, 0.10], [0, 0, 7.4, 0.06, 0.06]], X, 8, 2), { col: 'C', glow: 2.6 }); for (const z of [1.2, 3.4, 5.4]) B.add('gunB', tor(0.56, 0.045, 1.15), { p: [0, 0, z], col: 'G' });
  return B;
}

const MECH_F = /* glsl */`{
  float vis; { float band = floor(gl_FragCoord.y/3.0), tk = floor(uTime*36.0); float hb = h21(vec2(band*0.37, tk)); if(uGlt > 0.01 && hb < uGlt*0.62) discard; if(uGlt > 0.01 && hb < uGlt*0.62 + 0.10) mE += vec3(7.0,2.2,0.7)*uGlt; }
  vec3 mc = diffuseColor.rgb; mM = vMR.x; mR = vMR.y; if(vGl > 0.01){ diffuseColor.rgb = mc*0.1; mE += mc*vGl*uGlow; mR = 0.2; } else {
  vec3 an = abs(normalize(vBN)); vec2 q = an.x > max(an.y, an.z) ? vBP.zy : an.y > an.z ? vBP.xz : vBP.xy; float px = clamp(max(fwidth(q.x), fwidth(q.y)), 0.0005, 1.0); vis = 1.0 - smoothstep(0.03, 0.12, px);
  float g1 = texture2D(uNoise, q*0.11 + vBP.x*0.03).r, g2 = texture2D(uNoise, q*0.47).g, g3 = texture2D(uNoise, q*2.7).r; float lac = step(0.40, vMR.x)*step(vMR.x, 0.45), red = step(vMR.x, 0.06), steel = 1.0 - max(lac, red);
  // 钢骨架：拉丝和细接缝；黑漆：极浅的手工起伏，零星洒金
  float br = sin(q.x*70.0 + g2*9.0)*0.5 + 0.5; mc *= 1.0 + steel*vis*(br - 0.5)*0.22; mR += steel*(0.12*g1 - 0.04 + 0.06*br*vis); float sm = min(abs(fract(q.y*1.35 + 0.2) - 0.5)/1.35, abs(fract(q.x*1.9 + 0.35) - 0.5)/1.9); float ln = (1.0 - smoothstep(0.007, 0.016 + px, sm))*vis*steel; mc *= 1.0 - 0.65*ln; mAO = 1.0 - 0.5*ln;
  mc *= 1.0 + steel*(g1 - 0.5)*0.35; mR += lac*(0.05*g1 + 0.03*(g2 - 0.5)) + red*0.10*(g2 - 0.5); mc = mix(mc, vec3(0.80,0.52,0.20), lac*vis*smoothstep(0.80, 0.90, g3)*smoothstep(0.50, 0.75, g1)*0.55); mM = mix(mM, 0.96, lac);
  // 描金：按到棱边的距离画线，远处加宽并相应变淡，避免闪烁
  float ed = min(vEd.x, min(vEd.y, vEd.z)), ew = max(0.026, px*0.95), bev = (1.0 - smoothstep(ew*0.5, ew*1.1, ed))*clamp(0.024/ew, 0.0, 1.0)*mix(0.45, 1.0, lac)*(1.0 - 0.45*red); mc = mix(mc, mix(vec3(0.86,0.83,0.80), vec3(0.95,0.64,0.27), max(lac, red)), bev); mM = mix(mM, 1.0, bev); mR = mix(mR, 0.24, bev); vGd = bev*max(lac, red); diffuseColor.rgb = mc; } }`;
const mechMaterial = (u) => pbr({ key: 'mech', vertexColors: true, uniforms: u, vertPars: 'attribute float aGlow; attribute vec3 aE; attribute vec2 aMR; varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR;', vertMain: 'vGl = aGlow; vBP = position; vBN = normal; vEd = aE; vMR = aMR;', fragPars: 'varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR; uniform float uGlow, uGlt, uLit; uniform vec3 uHot; uniform vec4 uCore; float vGd = 0.0;', fragColor: MECH_F,
  fragEnd: /* glsl */`{ vec3 vd = normalize(vViewPosition), wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(vWP - cameraPosition); float fr = 1.0 - max(dot(normal, vd), 0.0), sn = max(dot(wv, SUND), 0.0), bk = pow(sn, 5.0), red = vGl < 0.01 ? step(vMR.x, 0.06) : 0.0;
    if(vGl < 0.01){ outgoingLight += diffuseColor.rgb*mix(vec3(0.05,0.055,0.09), vec3(0.09,0.06,0.05), bk)*(0.6 + 0.5*wn.y);
      // 逆光：漆甲沉成近黑，朱红衬里透出光，描金被点亮，轮廓只留一线金边
      outgoingLight = mix(outgoingLight, outgoingLight*vec3(0.78,0.62,0.58) + vec3(0.010,0.004,0.004), bk*0.8); outgoingLight += red*vec3(0.55,0.038,0.010)*(0.04 + 0.80*bk); outgoingLight += vGd*vec3(0.95,0.48,0.13)*(0.06 + 0.55*bk); float side = smoothstep(-0.45, 0.55, dot(wn, SUND)); outgoingLight += vec3(5.0,1.9,0.34)*pow(fr, 6.0)*(0.08 + 1.2*bk)*(0.20 + side);
      // 漆面高光：映出地平线的一道亮带和两处天光，让平面切块分出明暗
      vec3 r = reflect(-vd, normal); float y = r.y + 0.06*sin(r.x*3.4 + 0.6), up = smoothstep(-0.05, 0.85, y); vec3 ch = vec3(0.55,0.50,0.62)*up*up + vec3(2.0,1.05,0.50)*smoothstep(0.10, 0.0, abs(y - 0.18))*(0.35 + 0.65*smoothstep(-0.5, 0.6, r.x)); float k1 = max(dot(r, normalize(vec3(0.50,0.72,0.48))), 0.0), k2 = max(dot(r, normalize(vec3(-0.85,0.25,0.46))), 0.0); ch += vec3(3.4,2.9,2.7)*pow(k1, 40.0) + vec3(2.4,1.1,0.5)*pow(k2, 26.0); outgoingLight += ch*(diffuseColor.rgb*0.9 + 0.02)*(1.0 - 0.55*bk)*step(0.5, metalnessFactor)*(1.0 - roughnessFactor);
      vec3 l = uCore.xyz - vWP; float d2 = dot(l, l); outgoingLight += (diffuseColor.rgb*0.8 + 0.05)*vec3(1.0,0.56,0.26)*uCore.w*(0.10 + 0.90*max(dot(wn, l)*inversesqrt(d2 + 0.01), 0.0))/(1.0 + d2*0.55); outgoingLight += (diffuseColor.rgb + 0.06)*vec3(1.0,0.60,0.20)*uLit*(0.35 + 0.65*max(dot(wn, normalize(vec3(0.0,0.25,0.0) - wv*0.4)), 0.0) + fr*fr); }
    outgoingLight += uHot*(0.10 + fr*fr); }` });

export function createMech(scene) {
  const geo = buildParts().geometry(), bones = J.map(([n]) => { const b = new THREE.Bone(); b.name = n; b.rotation.order = 'YXZ'; return b; });
  J.forEach(([n, p, a], i) => { if (p) { const q = J[IDX[p]][2]; bones[IDX[p]].add(bones[i]); bones[i].position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); } bones[i].userData.rest = bones[i].position.clone(); });
  const inv = J.map(([, , a]) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]));
  const sk = new THREE.Skeleton(bones, inv);
  const u = { uGlow: { value: 1.6 }, uHot: { value: new THREE.Vector3() }, uGlt: { value: 0 }, uLit: { value: 0 }, uCore: { value: new THREE.Vector4() } };
  const body = new THREE.SkinnedMesh(geo, mechMaterial(u)); body.bind(sk, new THREE.Matrix4()); body.frustumCulled = false; scene.add(body);
  body.castShadow = body.receiveShadow = true;
  scene.add(bones[0]);

  const J2 = Object.fromEntries(JOINTS.map((n, i) => [n, bones[i]]));

  // 大招时翼刃脱离机体，用独立网格表现
  const bits = ['w1L', 'w2L', 'w3L', 'w1R', 'w2R', 'w3R'].map((n) => {
    const id = IDX[n], src = geo.attributes, keep = []; const a = J[id][2];
    for (let i = 0; i < src.position.count; i++) if (src.skinIndex.getX(i) === id) keep.push(i);
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color', 'aGlow', 'aE', 'aMR']) { const s = src[k], z = s.itemSize, d = new Float32Array(keep.length * z); keep.forEach((v, i) => { for (let q = 0; q < z; q++) d[i * z + q] = s.array[v * z + q]; }); g.setAttribute(k, new THREE.BufferAttribute(d, z)); }
    g.translate(-a[0], -a[1], -a[2]);
    const m = new THREE.Mesh(g, body.material); m.castShadow = true; m.visible = false; m.frustumCulled = false; scene.add(m); return m;
  });
  return { body, bones: J2, root: bones[0], uniforms: u, bits, tris: geo.attributes.position.count / 3, allBones: bones };
}
