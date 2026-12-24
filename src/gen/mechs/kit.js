// 硬表面建模工具：流霞和白鸢的零件都由它拼出来，载入时在后台线程里现算（src/gen/mech.js）。
// 每个零件都有真实倒角和加权法线（平面保持平整，只有倒角过渡），高光才会像金属板，而不是一块积木。
import * as THREE from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { DEG } from '../../util.js';

export { DEG };
const { sin, cos, abs, max, min, PI, hypot, sign, pow, sqrt } = Math;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const mix = (a, b, t) => a + (b - a) * t;

// ---------------- 网格 ----------------
// p 位置，n 法线，e 到硬棱的距离，o 自带的遮蔽（刻缝里是暗的），i 三角形
export class Mesh {
  constructor() { this.p = []; this.n = []; this.e = []; this.o = []; this.i = []; }
  v(p, n, e = 9, o = 1) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.e.push(e); this.o.push(o); return this.e.length - 1; }
  t(a, b, c) { if (a !== b && b !== c && a !== c) this.i.push(a, b, c); return this; }
  q(a, b, c, d) { return this.t(a, b, c).t(a, c, d); }
  get count() { return this.e.length; }
  clone() { const m = new Mesh(); for (const k of ['p', 'n', 'e', 'o', 'i']) m[k] = this[k].slice(); return m; }
  join(m) { const b = this.count; for (const k of ['p', 'n', 'e', 'o']) for (const x of m[k]) this[k].push(x); for (const x of m.i) this.i.push(x + b); return this; }
  // 三角形绕向统一成与法线一致
  fix() { const { p, n, i } = this; for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; const d = (uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]); if (d < 0) { const s = i[t + 1]; i[t + 1] = i[t + 2]; i[t + 2] = s; } } return this; }
  // 细分到边长不超过 L，弯曲和逐顶点遮蔽都需要足够的顶点
  sub(L) {
    for (let it = 0; it < 9; it++) {
      const { p, n, e, o } = this, mid = new Map(), out = []; let any = false;
      const M = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; if (mid.has(k)) return mid.get(k); const d = hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); let r = -1; if (d > L) { const q = [0, 1, 2].map((c) => (n[a * 3 + c] + n[b * 3 + c]) / 2), l = hypot(...q) || 1; r = this.v([0, 1, 2].map((c) => (p[a * 3 + c] + p[b * 3 + c]) / 2), q.map((x) => x / l), (e[a] + e[b]) / 2, (o[a] + o[b]) / 2); any = true; } mid.set(k, r); return r; };
      const T = this.i; for (let t = 0; t < T.length; t += 3) {
        const a = T[t], b = T[t + 1], c = T[t + 2], x = M(a, b), y = M(b, c), z = M(c, a), k = (x >= 0) + (y >= 0) * 2 + (z >= 0) * 4;
        if (!k) out.push(a, b, c); else if (k === 1) out.push(a, x, c, x, b, c); else if (k === 2) out.push(a, b, y, a, y, c); else if (k === 4) out.push(a, b, z, z, b, c); else if (k === 3) out.push(x, b, y, a, x, y, a, y, c); else if (k === 6) out.push(z, y, c, a, b, y, a, y, z); else if (k === 5) out.push(a, x, z, x, b, c, x, c, z); else out.push(a, x, z, x, b, y, z, y, c, x, y, z);
      }
      this.i = out; if (!any) break;
    }
    return this;
  }
  // 任意形变：f([x,y,z]) → [x,y,z]，法线用数值方法跟着转
  warp(f) {
    const { p, n } = this, h = 2e-3; for (let k = 0; k < p.length; k += 3) {
      const a = [p[k], p[k + 1], p[k + 2]], N = [n[k], n[k + 1], n[k + 2]], t = abs(N[1]) < 0.9 ? [N[2], 0, -N[0]] : [0, -N[2], N[1]], l = hypot(...t) || 1; t.forEach((x, i) => { t[i] = x / l; }); const u = [N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]];
      const at = (d) => f([a[0] + d[0] * h, a[1] + d[1] * h, a[2] + d[2] * h]), o = f(a), A = at(t), B = at(u), C = at(N), x = A.map((q, i) => q - o[i]), y = B.map((q, i) => q - o[i]); let m = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const s = m[0] * (C[0] - o[0]) + m[1] * (C[1] - o[1]) + m[2] * (C[2] - o[2]) < 0 ? -1 : 1, ml = (hypot(...m) || 1) * s;
      for (let i = 0; i < 3; i++) { p[k + i] = o[i]; n[k + i] = m[i] / ml; }
    } return this;
  }
  move(x = 0, y = 0, z = 0) { for (let k = 0; k < this.p.length; k += 3) { this.p[k] += x; this.p[k + 1] += y; this.p[k + 2] += z; } return this; }
  scale(x, y = x, z = x) { for (let k = 0; k < this.p.length; k += 3) { this.p[k] *= x; this.p[k + 1] *= y; this.p[k + 2] *= z; const a = [this.n[k] / x, this.n[k + 1] / y, this.n[k + 2] / z], l = hypot(...a) || 1; for (let i = 0; i < 3; i++) this.n[k + i] = a[i] / l; } return x * y * z < 0 ? this.fix() : this; }
  rot(x = 0, y = 0, z = 0) { const q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x * DEG, y * DEG, z * DEG)), a = V(); for (const L of [this.p, this.n]) for (let k = 0; k < L.length; k += 3) { a.set(L[k], L[k + 1], L[k + 2]).applyMatrix4(q); L[k] = a.x; L[k + 1] = a.y; L[k + 2] = a.z; } return this; }
  // 绕背后的竖轴（bx）或横轴（by）弯成弧面，R 是半径，外表面朝 +Z
  bx(R, L = 0.3) { return this.sub(L).warp(([x, y, z]) => [(R + z) * sin(x / R), y, (R + z) * cos(x / R) - R]); }
  by(R, L = 0.3) { return this.sub(L).warp(([x, y, z]) => [x, (R + z) * sin(y / R), (R + z) * cos(y / R) - R]); }
}
// three 的几何体转成 Mesh；夹角小于 ns 的相邻面共用平滑法线
export function from(geo, ns = 0.72) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, m = new Mesh(), key = (i) => `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`, FN = [], acc = new Map(); const a = V(), b = V(), c = V();
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); const n = V().crossVectors(b, c), w = n.length(); n.normalize(); for (let q = 0; q < 3; q++) { FN.push(n); if (w > 1e-9) { const k = key(i + q); (acc.get(k) || acc.set(k, []).get(k)).push([n, w]); } } }
  const seen = new Map(); for (let i = 0; i < P.count; i++) { const s = V(); for (const [n, w] of acc.get(key(i)) || []) if (n.dot(FN[i]) > ns) s.addScaledVector(n, w); if (s.lengthSq() < 1e-12) s.copy(FN[i]); s.normalize(); const k = key(i) + '|' + [s.x, s.y, s.z].map((x) => Math.round(x * 50)).join(); let id = seen.get(k); if (id === undefined) { id = m.v([P.getX(i), P.getY(i), P.getZ(i)], [s.x, s.y, s.z], 9); seen.set(k, id); } m.i.push(id); }
  const o = []; for (let t = 0; t < m.i.length; t += 3) { const [x, y, z] = [m.i[t], m.i[t + 1], m.i[t + 2]]; if (x !== y && y !== z && x !== z) o.push(x, y, z); } m.i = o; return m;
}

// ---------------- 二维轮廓 ----------------
const area = (P) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const ccw = (P) => (area(P) < 0 ? P.slice().reverse() : P);
// 整体向内收 d（斜接），返回 null 表示收过头
function inset(P, d) {
  const n = P.length, E = P.map((a, i) => { const b = P[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [x / l, y / l]; }), Q = P.map((a, i) => { const e = E[(i + n - 1) % n], f = E[i], c = e[0] * f[1] - e[1] * f[0], N = [-e[1] - f[1], e[0] + f[0]], l2 = 1 + e[0] * f[0] + e[1] * f[1]; if (l2 < 0.02) return [a[0] - e[1] * d, a[1] + e[0] * d]; return [a[0] + N[0] / l2 * d, a[1] + N[1] / l2 * d]; });
  for (let i = 0; i < n; i++) { const b = Q[(i + 1) % n], a = Q[i]; if ((b[0] - a[0]) * E[i][0] + (b[1] - a[1]) * E[i][1] < 1e-4) return null; } return Q;
}
const maxIn = (P) => { let a = 0, b = 4; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (inset(P, m)) a = m; else b = m; } return a; };
// 每个尖角切成两点，各自带所属边的法线，这样转角处的法线是过渡的
function corners(P, r) {
  const n = P.length, out = []; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], la = hypot(a[0] - b[0], a[1] - b[1]), lc = hypot(c[0] - b[0], c[1] - b[1]), u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], w = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc], ra = min(r, la * 0.4), rc = min(r, lc * 0.4); out.push({ p: [b[0] + u[0] * ra, b[1] + u[1] * ra], n: [-u[1], u[0]] }, { p: [b[0] + w[0] * rc, b[1] + w[1] * rc], n: [w[1], -w[0]] }); } return out;
}
// 沿截面一圈圈连起来：prof 每项 [内收, z, 法线外向分量, 法线 z 分量, 到棱距离, 遮蔽]
function rings(P, r, prof, m = new Mesh()) {
  const R = prof.map(([d, z, nd, nz, e = 9, o = 1]) => corners(inset(P, d) || P, max(0.004, r - d * 0.5)).map((c) => m.v([c.p[0], c.p[1], z], [c.n[0] * nd, c.n[1] * nd, nz], e, o))); const N = R[0].length;
  for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; m.q(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]); } return { m, R };
}
const capFace = (m, ring) => { const pts = ring.map((i) => new THREE.Vector2(m.p[i * 3], m.p[i * 3 + 1])); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) m.t(ring[a], ring[b], ring[c]); };

/* 甲板：XY 平面轮廓，向 +Z 长出厚度 th。
   b 倒角宽，r 轮廓转角半径，sl 侧壁向内收多少（梯形截面），g 刻缝 [[离边距离, 宽, 深]]，
   st 台阶 [[离边距离, 高度变化]]（负数是凹进去），crown 中间鼓起的高度，back 是否封背面 */
export function slab(P0, { th = 0.2, b = 0.045, r = 0.06, sl = 0, g = [], st = [], crown = 0, back = true, L = 0 } = {}) {
  const P = ccw(P0), M = maxIn(P) * 0.9; b = min(b, th * 0.7, max(0.01, M * 0.3)); const D = (d) => min(d, M), prof = []; let d = D(sl), z = th; const wl = hypot(sl, th) || 1, wn = [th / wl, sl / wl];
  prof.push([0, 0, wn[0], wn[1], min(0.12, th), 1], [d, th - b, wn[0], wn[1], 0], [D(sl + b), th, 0, 1, 0]); d = sl + b;
  const F = [...g.map((x) => ['g', ...x]), ...st.map((x) => ['s', ...x])].sort((a, c) => a[1] - c[1]);
  for (const [k, at, a, c] of F) {
    const s = sl + at; if (s <= d + 0.01 || s + (k === 'g' ? a : 0.05) > M) continue; prof.push([mix(d, s, 0.5), z, 0, 1, (s - d) / 2]);
    if (k === 'g') { const w = a * 0.85; prof.push([s, z, 0, 1, 0.05, 0.97], [s + w * 0.3, z - c, -0.5, 0.86, 0.2, 0.34], [s + w * 0.7, z - c, 0.5, 0.86, 0.2, 0.34], [s + w, z, 0, 1, 0.05, 0.97]); d = s + w; }
    else { const q = min(0.035, abs(a) * 0.4), sg = sign(a); prof.push([s, z, 0, 1, a > 0 ? 0.06 : 0, a > 0 ? 0.55 : 1], [s + q * 0.6, z + sg * q, sg > 0 ? 1 : -1, 0.15, 0.03, a > 0 ? 0.7 : 0.9], [s + q, z + a - sg * q, sg > 0 ? 1 : -1, 0.15, 0.03, a > 0 ? 1 : 0.5], [s + q * 1.8, z + a, 0, 1, a > 0 ? 0 : 0.2, a > 0 ? 1 : 0.6]); d = s + q * 1.8; z += a; if (a < 0) { prof.push([min(M, d + 0.09), z, 0, 1, 0.2, 1]); d = min(M, d + 0.09); } }
  }
  { const q = min(d + 0.12, d + (M / 0.9 - d) * 0.55); if (q > d + 0.02) prof.push([q, z, 0, 1, q - d]); }
  const { m, R } = rings(P, r, prof); capFace(m, R[R.length - 1]); if (back) { const q = R[0].map((i) => m.v([m.p[i * 3], m.p[i * 3 + 1], 0], [0, 0, -1], 0.05, 0.8)); capFace(m, q); }
  m.fix(); if (crown) { let hx = 0, hy = 0, cx = 0, cy = 0; const X = P.map((q) => q[0]), Y = P.map((q) => q[1]); cx = (max(...X) + min(...X)) / 2; cy = (max(...Y) + min(...Y)) / 2; hx = (max(...X) - min(...X)) / 2; hy = (max(...Y) - min(...Y)) / 2; m.sub(L || max(0.22, min(hx, hy) * 0.6)).warp(([x, y, w]) => { const a = max(0, 1 - ((x - cx) / hx) ** 2), c = max(0, 1 - ((y - cy) / hy) ** 2); return [x, y, w + crown * a * (0.35 + 0.65 * c) * max(0, w / th)]; }); } else if (L) m.sub(L); return m;
}
// 对称轮廓：只写右半边（从上到下），自动镜像
export const symm = (H) => [...H, ...H.slice().reverse().filter(([x]) => abs(x) > 1e-6).map(([x, y]) => [-x, y])];
export const rect = (w, h, c = 0) => (c ? [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]] : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]);

/* 倒角凸多面体：任意点集取凸包，每个面向内收，棱和角自动连成倒角，法线按面加权 */
export function solid(pts, b = 0.05, L = 0) {
  const H = new ConvexHull().setFromPoints(pts.map((p) => (p.isVector3 ? p : V(...p)))), F = [];
  for (const f of H.faces) { const q = []; let e = f.edge; do { q.push(e.head().point); e = e.next; } while (e !== f.edge); let G = F.find((x) => x.n.dot(f.normal) > 0.9995 && abs(x.n.dot(q[0]) - x.c) < 2e-3); if (!G) F.push(G = { n: f.normal.clone(), c: f.constant, s: new Set() }); q.forEach((v) => G.s.add(v)); }
  const m = new Mesh(), own = [], P3 = [];
  F.forEach((f, fi) => {
    const c = V(); f.s.forEach((v) => c.add(v)); c.multiplyScalar(1 / f.s.size); const u = V(abs(f.n.y) < 0.9 ? 0 : 1, abs(f.n.y) < 0.9 ? 1 : 0, 0).cross(f.n).normalize(), w = V().crossVectors(f.n, u); let K = [...f.s].map((v) => { const d = V().subVectors(v, c); return { x: d.dot(u), y: d.dot(w) }; }).sort((a, q) => Math.atan2(a.y, a.x) - Math.atan2(q.y, q.x));
    K = K.filter((a, i) => { const p = K[(i + K.length - 1) % K.length], q = K[(i + 1) % K.length]; return abs((a.x - p.x) * (q.y - a.y) - (a.y - p.y) * (q.x - a.x)) > 1e-5; }); if (K.length < 3) return; const P = K.map((k) => [k.x, k.y]), M = maxIn(P), d = min(b, M * 0.5), A = inset(P, d) || P, d2 = min(d + 0.11, M * 0.9), I = d2 > d + 0.004 ? inset(P, d2) : null, put = (q, e) => { const z = V().copy(c).addScaledVector(u, q[0]).addScaledVector(w, q[1]), id = m.v([z.x, z.y, z.z], [f.n.x, f.n.y, f.n.z], e); own[id] = fi; return id; };
    const a = A.map((q) => put(q, 0)); a.forEach((i) => { const v = V(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]); v.id = i; P3.push(v); }); let cap = a; if (I) { const r = I.map((q) => put(q, d2 - d)); for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; m.q(a[i], a[j], r[j], r[i]); } cap = r; } for (let i = 1; i + 1 < cap.length; i++) m.t(cap[0], cap[i], cap[i + 1]);
  });
  // 棱和角：收缩后的各面再取一次凸包，跨面的三角形就是倒角，不会留破口
  for (const f of new ConvexHull().setFromPoints(P3).faces) { const q = []; let e = f.edge; do { q.push(e.head().point.id); e = e.next; } while (e !== f.edge); if (q.every((i) => own[i] === own[q[0]])) continue; for (let i = 1; i + 1 < q.length; i++) m.t(q[0], q[i], q[i + 1]); }
  m.fix(); return L ? m.sub(L) : m;
}
// 倒角梯形块：tx/tz 顶面缩放，sx/sz 顶面偏移
export const box = (w, h, d, { tx = 1, tz = 1, sx = 0, sz = 0, b = 0.05, L = 0 } = {}) => solid([-1, 1].flatMap((y) => [-1, 1].flatMap((x) => [-1, 1].map((z) => V((y > 0 ? sx : 0) + x * w / 2 * (y > 0 ? tx : 1), y * h / 2, (y > 0 ? sz : 0) + z * d / 2 * (y > 0 ? tz : 1))))), b, L);
// YZ 平面的侧面轮廓沿 X 挤出，可以是凹多边形；tp 让两侧面收窄
export const fin = (prof, w, o = {}) => { const h = w / 2, a = slab(prof.map(([y, z]) => [z, y]), { th: h, back: false, ...o }), c = a.clone().scale(1, 1, -1); return a.join(c).warp(([x, y, z]) => [z, y, x]).fix(); };

/* 旋转体：prof 是 [半径, y] 折线，拐角自动倒角；seg 段数；flute 是花瓣形起伏 */
export function lathe(prof, { seg = 28, b = 0.025, ax = 'y', flute = 0, fn = 8, a0 = 0, a1 = 360 } = {}) {
  const N = prof.length, pr = []; const nm = (a, c) => { const x = c[0] - a[0], y = c[1] - a[1], l = hypot(x, y) || 1; return [y / l, -x / l]; };
  for (let k = 0; k < N; k++) { const p = prof[k], a = prof[k - 1], c = prof[k + 1]; if (!a) pr.push([p, nm(p, c), 0]); else if (!c) pr.push([p, nm(a, p), 0]); else { const la = hypot(p[0] - a[0], p[1] - a[1]), lc = hypot(c[0] - p[0], c[1] - p[1]), n1 = nm(a, p), n2 = nm(p, c), q = min(b, la * 0.4, lc * 0.4), soft = n1[0] * n2[0] + n1[1] * n2[1] > 0.93; if (soft) { const s = [n1[0] + n2[0], n1[1] + n2[1]], l = hypot(...s); pr.push([p, [s[0] / l, s[1] / l], 9]); } else pr.push([[p[0] + (a[0] - p[0]) * q / la, p[1] + (a[1] - p[1]) * q / la], n1, 0], [[p[0] + (c[0] - p[0]) * q / lc, p[1] + (c[1] - p[1]) * q / lc], n2, 0]); } }
  const m = new Mesh(), full = a1 - a0 >= 359.9, S = full ? seg : seg + 1, R = pr.map(([p, n, e]) => Array.from({ length: S }, (_, i) => { const t = (a0 + (a1 - a0) * i / seg) * DEG, f = 1 + flute * (0.5 + 0.5 * cos(t * fn)); return m.v([p[0] * f * cos(t), p[1], p[0] * f * sin(t)], [n[0] * cos(t), n[1], n[0] * sin(t)], e); }));
  for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < seg; i++) { const j = full ? (i + 1) % seg : i + 1; m.q(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]); } m.fix(); if (ax === 'x') m.rot(0, 0, -90); if (ax === 'z') m.rot(90, 0, 0); return m;
}
export const tube = (r, h, o = {}) => lathe([[0, -h / 2], [r, -h / 2], [r, h / 2], [0, h / 2]], o);
export const donut = (R, r, o = {}) => { const { seg = 40, k = 10, ax = 'y', a0 = 0, a1 = 360 } = o, m = new Mesh(), full = a1 - a0 >= 359.9, S = full ? seg : seg + 1, Q = Array.from({ length: S }, (_, i) => { const t = (a0 + (a1 - a0) * i / seg) * DEG; return Array.from({ length: k }, (_, j) => { const a = j / k * PI * 2, x = R + r * cos(a); return m.v([x * cos(t), r * sin(a), x * sin(t)], [cos(a) * cos(t), sin(a), cos(a) * sin(t)], 9); }); }); for (let i = 0; i < seg; i++) for (let j = 0; j < k; j++) { const a = full ? (i + 1) % seg : i + 1, b = (j + 1) % k; m.q(Q[i][j], Q[a][j], Q[a][b], Q[i][b]); } m.fix(); if (ax === 'x') m.rot(0, 0, 90); if (ax === 'z') m.rot(90, 0, 0); return m; };
export const orb = (x, y = x, z = x, n = 20) => { const g = new THREE.SphereGeometry(1, n, Math.round(n * 0.7)); g.deleteAttribute('uv'); return from(g, 0.5).scale(x, y, z); };

// ---------------- 曲线扫掠 ----------------
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const spline = (P, sub) => { const D = [], n = P[0].length; for (let i = 0; i + 1 < P.length; i++) { const q = [P[max(0, i - 1)], P[i], P[i + 1], P[min(P.length - 1, i + 2)]]; for (let k = 0; k < sub; k++) D.push(Array.from({ length: n }, (_, j) => cr(q[0][j], q[1][j], q[2][j], q[3][j], k / sub))); } D.push(P[P.length - 1].slice()); return D; };
/* 沿空间曲线扫出一条截面：控制点 [x,y,z,半宽,半厚]，side 是宽度方向。
   sec 是截面形状 [[宽向, 厚向]...]，默认六边形刀刃截面，棱线清楚 */
export const BLADE6 = [[-1, 0], [-0.55, 0.9], [0.45, 1], [1, 0], [0.45, -1], [-0.55, -0.9]], OVAL = Array.from({ length: 14 }, (_, i) => [cos(i / 14 * PI * 2), sin(i / 14 * PI * 2)]), BOX4 = [[-1, -0.7], [-0.7, -1], [0.7, -1], [1, -0.7], [1, 0.7], [0.7, 1], [-0.7, 1], [-1, 0.7]];
export function sweep(P, { side = [1, 0, 0], sec = BLADE6, sub = 6, smooth = sec === OVAL } = {}) {
  const D = spline(P.map((p) => (p.length > 4 ? p : [...p.slice(0, 3), p[3], p[3]])), sub), S = V(...side), m = new Mesh(), T = D.map((_, i) => { const a = D[max(0, i - 1)], b = D[min(D.length - 1, i + 1)]; return V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); }), K = sec.length, w = P[0].length > 4;
  const pt = (i, j) => { const d = D[i], t = T[i], u = S.clone().addScaledVector(t, -S.dot(t)).normalize(), v = V().crossVectors(t, u), a = max(0.004, d[3]), c = max(0.004, w ? d[4] : d[3]); return V(d[0], d[1], d[2]).addScaledVector(u, sec[j][0] * a).addScaledVector(v, sec[j][1] * c); };
  const G = D.map((_, i) => sec.map((_, j) => pt(i, j))), nrm = (i, j) => { const a = max(0, i - 1), b = min(D.length - 1, i + 1), q = (j + 1) % K, x = V().subVectors(G[b][j], G[a][j]).add(V().subVectors(G[b][q], G[a][q])), y = V().subVectors(G[i][q], G[i][j]), n = V().crossVectors(x, y); if (n.lengthSq() < 1e-14) n.subVectors(G[i][j], V(D[i][0], D[i][1], D[i][2])); n.normalize(); const c = V(D[i][0], D[i][1], D[i][2]); if (n.dot(V().addVectors(G[i][j], G[i][q]).multiplyScalar(0.5).sub(c)) < 0) n.negate(); return n; };
  if (smooth) { const R = G.map((g, i) => g.map((p, j) => { const n = nrm(i, j).add(nrm(i, (j + K - 1) % K)).normalize(); return m.v([p.x, p.y, p.z], [n.x, n.y, n.z], 9); })); for (let i = 0; i + 1 < D.length; i++) for (let j = 0; j < K; j++) { const q = (j + 1) % K; m.q(R[i][j], R[i][q], R[i + 1][q], R[i + 1][j]); } }
  else { const bf = 0.12, R = G.map((g, i) => g.map((p, j) => { const q = g[(j + 1) % K], n = nrm(i, j), l = p.distanceTo(q), f = min(bf, 0.03 / (l + 1e-6)), a = p.clone().lerp(q, f), b = p.clone().lerp(q, 1 - f), c = p.clone().lerp(q, 0.5); return [m.v([a.x, a.y, a.z], [n.x, n.y, n.z], 0), m.v([c.x, c.y, c.z], [n.x, n.y, n.z], l / 2), m.v([b.x, b.y, b.z], [n.x, n.y, n.z], 0)]; })); for (let i = 0; i + 1 < D.length; i++) for (let j = 0; j < K; j++) { const A = R[i][j], B = R[i + 1][j], C = R[i][(j + 1) % K], E = R[i + 1][(j + 1) % K]; m.q(A[0], A[1], B[1], B[0]).q(A[1], A[2], B[2], B[1]).q(A[2], C[0], E[0], B[2]); } }
  for (const i of [0, D.length - 1]) { const t = T[i].clone().multiplyScalar(i ? 1 : -1), c = m.v([D[i][0], D[i][1], D[i][2]], [t.x, t.y, t.z], 0.05), r = G[i].map((p) => m.v([p.x, p.y, p.z], [t.x, t.y, t.z], 0)); for (let j = 0; j < K; j++) m.t(c, r[j], r[(j + 1) % K]); } return m.fix();
}
// 管线：带一圈圈箍的软管
export const hose = (P, r, { ribs = 0, sub = 7 } = {}) => { const D = spline(P, sub), Q = ribs ? D.flatMap((d, i) => [[...d, r * (i % 2 ? 1 : 0.78)]]) : D.map((d) => [...d, r]); return sweep(Q, { sec: OVAL.filter((_, i) => i % 2 === 0), sub: 1, smooth: true, side: [0.3, 0.2, 0.9] }); };
export const rod = (a, b, r, o = {}) => { const A = V(...a), D = V(...b).sub(A), l = D.length(), m = tube(r, l, { seg: 14, b: 0.02, ...o }), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize()), e = V(); for (const L of [m.p, m.n]) for (let k = 0; k < L.length; k += 3) { e.set(L[k], L[k + 1], L[k + 2]).applyQuaternion(q); L[k] = e.x; L[k + 1] = e.y; L[k + 2] = e.z; } return m.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };

// ---------------- 放样躯体与贴身甲片 ----------------
// 截面 [y, 中心x, 中心z, 半宽x, 半深z, 方圆指数]；角度 0 朝外侧 +X，90 朝正面 +Z
export const dense = (S, sub = 6) => spline(S.map((s) => [s[0], s[1], s[2], s[3], s[4], s[5] ?? 2]), sub).map((s) => { s[3] = max(0.01, s[3]); s[4] = max(0.01, s[4]); s[5] = max(1.2, s[5]); return s; });
export function surf(S) {
  const D = dense(S, 8), up = D[D.length - 1][0] > D[0][0], at = (y) => { let i = 0; while (i < D.length - 2 && (up ? D[i + 1][0] < y : D[i + 1][0] > y)) i++; const a = D[i], b = D[i + 1], t = (y - a[0]) / (b[0] - a[0] || 1); return a.map((v, q) => (q ? v + (b[q] - v) * max(-0.4, min(1.4, t)) : y)); };
  const pt = (deg, y) => { const s = at(y), a = deg * DEG, c = cos(a), d = sin(a), e = 2 / s[5]; return [s[1] + sign(c) * pow(abs(c), e) * max(0.01, s[3]), y, s[2] + sign(d) * pow(abs(d), e) * max(0.01, s[4])]; };
  const nr = (deg, y) => { const a = pt(deg - 2, y), b = pt(deg + 2, y), c = pt(deg, y - 0.04), d = pt(deg, y + 0.04), u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - c[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n) || 1, s = at(y), q = pt(deg, y), o = n[0] * (q[0] - s[1]) + n[2] * (q[2] - s[2]) < 0 ? -1 : 1; return n.map((v) => v / l * o); };
  return { at, pt, nr, D };
}
export function loft(S, seg = 28, sub = 4) { const s = surf(S), D = dense(S, sub), m = new Mesh(), R = D.map((d) => Array.from({ length: seg }, (_, i) => { const g = i / seg * 360, a = g * DEG, c = cos(a), q = sin(a), e = 2 / d[5]; return m.v([d[1] + sign(c) * pow(abs(c), e) * d[3], d[0], d[2] + sign(q) * pow(abs(q), e) * d[4]], s.nr(g, d[0]), 9); })); for (let k = 0; k + 1 < D.length; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; m.q(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]); } for (const k of [0, D.length - 1]) { const o = k ? D.length - 2 : 1, ny = sign(D[k][0] - D[o][0]) || 1, c = m.v([D[k][1], D[k][0], D[k][2]], [0, ny, 0], 9), r = R[k].map((i) => m.v([m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]], [0, ny, 0], 9)); for (let i = 0; i < seg; i++) m.t(c, r[i], r[(i + 1) % seg]); } return m.fix(); }
/* 贴身甲片：轮廓写成 [角度, y]，按放样曲面弯过去；off 离开身体的距离，露出缝隙下面的骨架。
   lift(角度, y) 可以让局部翘起，例如花瓣的尖端 */
export function armor(S, P, { off = 0.05, L = 0.24, lift = null, ...o } = {}) {
  const s = S.pt ? S : surf(S), ys = P.map((q) => q[1]), ym = (max(...ys) + min(...ys)) / 2, d = s.at(ym), R = (d[3] + d[4]) / 2 + off, am = (max(...P.map((q) => q[0])) + min(...P.map((q) => q[0]))) / 2, K = 1 / (R * DEG);
  const m = slab(P.map(([a, y]) => [-(a - am) / K, y]), { th: 0.12, ...o }); return m.sub(L).warp(([x, y, z]) => { const a = am - x * K, p = s.pt(a, y), n = s.nr(a, y), h = z + off + (lift ? lift(a, y) : 0); return [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h]; }).fix();
}

// ---------------- 组合件：[Mesh, 选项] 的列表 ----------------
export const part = (m, col, o = {}) => [{ m, col, ...o }];
export const group = (...L) => L.flat();
// 摆动权重：f(x,y,z) 用骨骼局部坐标，0 不动，1 摆幅最大；要在零件摆好位置之后再加
export const sway = (G, f) => G.map((g) => ({ ...g, sway: f }));
export const place = (G, p = [0, 0, 0], r = [0, 0, 0], s = 1) => G.map((g) => { const f = (q) => { const m = q.clone(); if (s !== 1) Array.isArray(s) ? m.scale(...s) : m.scale(s); return m.rot(...r).move(...p); }; return { ...g, m: f(g.m), ...(g.alt && { alt: f(g.alt) }) }; });
// 螺栓、转轴盖、液压杆、百叶、喷口
export const bolt = (r = 0.07, col = 'S') => part(lathe([[0, 0.05], [r * 0.55, 0.05], [r * 0.7, 0.02], [r, 0.02], [r, -0.03]].reverse(), { seg: 8, b: 0.008, ax: 'z' }), col);
export const hub = (r, h, { c1 = 'D', c2 = 'G', c3 = 'S', n = 6 } = {}) => group(part(lathe([[0, 0], [r, 0], [r, h * 0.55], [r * 0.90, h * 0.62], [r * 0.90, h * 0.8], [r * 0.80, h * 0.8], [r * 0.80, h * 0.55], [r * 0.62, h * 0.55], [r * 0.62, h * 0.95], [r * 0.40, h * 1.1], [0, h * 1.1]], { seg: 32, ax: 'x' }), c1), part(donut(r * 0.71, r * 0.055, { seg: 32, k: 8, ax: 'x' }).move(h * 0.62), c2), part(lathe([[0, h * 1.1], [r * 0.26, h * 1.1], [r * 0.22, h * 1.28], [0, h * 1.3]], { seg: 6, ax: 'x' }), c3), ...Array.from({ length: n }, (_, i) => part(tube(r * 0.055, h * 0.2, { seg: 8, ax: 'x' }).move(h * 0.86, r * 0.85 * cos(i / n * PI * 2), r * 0.85 * sin(i / n * PI * 2)), c3)));
export const piston = (a, b, r = 0.09, t = 0.55, c1 = 'D', c2 = 'S') => { const m = a.map((v, i) => mix(v, b[i], t)), m2 = a.map((v, i) => mix(v, b[i], t - 0.06)); return group(part(rod(a, m, r), c1), part(rod(m2, m, r * 1.25), c2), part(rod(m, b, r * 0.55), c2), part(orb(r * 1.3, r * 1.3, r * 1.3, 12).move(...a), c1), part(orb(r * 1.1, r * 1.1, r * 1.1, 12).move(...b), c1)); };
export const vent = (w, h, n = 4, { d = 0.16, frame = 'D', slat = 'S', tilt = 35, glow = 0 } = {}) => group(part(slab(rect(w, h, min(w, h) * 0.12), { th: d, st: [[0.05, -d * 0.7]], b: 0.02, r: 0.02 }), frame), ...Array.from({ length: n }, (_, i) => part(box(w * 0.82, h / n * 0.62, 0.03, { b: 0.008 }).rot(tilt).move(0, -h * 0.41 + (i + 0.5) * h * 0.82 / n, d * 0.62), slat)), ...(glow ? [part(box(w * 0.8, h * 0.8, 0.02, { b: 0.004 }).move(0, 0, d * 0.36), 'C', { glow })] : []));
// 矢量喷口：外罩花瓣、内锥、环形加强筋、发光核心。喷口朝 -Y
export const jet = (s = 1, { petals = 10, shell = 'D', inner = 'S', trim = 'G', glow = 1.3 } = {}) => group(
  part(lathe([[0.30, 0.62], [0.50, 0.55], [0.56, 0.30], [0.54, 0.06], [0.44, 0.06], [0.42, 0.3], [0.26, 0.40]].map(([r, y]) => [r * s, y * s]).reverse(), { seg: 36, b: 0.02 * s }), shell),
  ...Array.from({ length: petals }, (_, i) => part(slab([[-0.155, 0.02], [0.155, 0.02], [0.175, -0.40], [0.10, -0.52], [-0.10, -0.52], [-0.175, -0.40]].map(([x, y]) => [x * s * 10 / petals, y * s]), { th: 0.055 * s, b: 0.014 * s, r: 0.02 * s, g: [[0.05 * s, 0.022 * s, 0.018 * s]] }).rot(-13).move(0, 0.10 * s, 0.475 * s).rot(0, i / petals * 360), i % 2 ? shell : inner)),
  part(donut(0.55 * s, 0.035 * s, { seg: 36, k: 8 }).move(0, 0.12 * s), trim), part(lathe([[0, 0.24], [0.20, 0.22], [0.34, 0.14], [0.43, 0.02]].map(([r, y]) => [r * s, y * s]), { seg: 28 }), 'C', { glow }), part(lathe([[0, -0.02], [0.07, 0.0], [0.10, 0.10], [0.10, 0.2]].map(([r, y]) => [r * s, y * s]), { seg: 14, b: 0.01 * s }), shell), ...Array.from({ length: 9 }, (_, i) => part(slab([[0.08, -0.05], [0.42, -0.075], [0.42, 0.075], [0.08, 0.05]].map(([x, y]) => [x * s, y * s]), { th: 0.012 * s, b: 0.004 * s, r: 0.004, back: true }).rot(-52, 0, 0).move(0, 0.10 * s, 0).rot(0, i * 40), shell)));
// 手：掌、四指三节、拇指。手指沿 -Y，掌心朝 -X（左手）
export function hand(s = 1, { palm = 'D', plate = 'W', tip = 'S', grip = 0.5 } = {}) {
  const G = [part(box(0.42, 0.66, 0.86, { tx: 0.9, tz: 0.78, b: 0.06 }).move(0, -0.42, 0.02), palm), part(slab([[-0.36, 0.26], [0.36, 0.26], [0.42, -0.10], [0.30, -0.32], [-0.30, -0.32], [-0.42, -0.10]], { th: 0.10, g: [[0.09, 0.03, 0.03]], crown: 0.03 }).rot(0, 90, 0).move(0.20, -0.40, 0.02), plate), part(lathe([[0, -0.1], [0.24, -0.1], [0.28, 0], [0.24, 0.12], [0, 0.12]], { seg: 18 }).move(0, -0.02, 0), tip)];
  for (let i = 0; i < 4; i++) { const z = 0.35 - i * 0.225, L = [0.30, 0.25, 0.20].map((v) => v * (i === 3 ? 0.82 : i === 1 ? 1.06 : 1)); let a = -8 - 30 * grip, x = 0.02, y = -0.76; for (let k = 0; k < 3; k++) { const l = L[k], c = cos(a * DEG), q = sin(a * DEG), w = 0.105 - k * 0.012; G.push(part(orb(w * 0.95, w * 0.95, w * 0.95, 10).move(x, y, z), tip), part(box(w * 1.9, l, w * 1.85, { tx: 1, tz: 1, b: 0.03 }).move(0, -l / 2, 0).rot(0, 0, a).move(x, y, z), k === 1 ? tip : palm)); if (k < 2) G.push(part(box(0.05, l * 0.72, w * 1.7, { b: 0.018 }).move(w, -l / 2, 0).rot(0, 0, a).move(x, y, z), plate)); x += q * l; y -= c * l; a -= 26 + 34 * grip; } }
  { let x = -0.14, y = -0.24, z = 0.44; const A = [[-30, 34], [-52, 20]]; A.forEach(([rz, rx], k) => { const l = 0.34 - k * 0.07, e = new THREE.Euler(-rx * DEG, 0, rz * DEG), d = V(0, -l, 0).applyEuler(e); G.push(part(orb(0.12, 0.12, 0.12, 10).move(x, y, z), tip), part(box(0.2, l, 0.2, { b: 0.04 }).move(0, -l / 2, 0).rot(-rx, 0, rz).move(x, y, z), k ? palm : plate)); x += d.x; y += d.y; z += d.z; }); }
  return place(G.flat(), [0, 0, 0], [0, 0, 0], s);
}
// 小字样和标线：贴在甲面上的薄片，字形用 3×5 点阵
const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 5: '111100111001111', 7: '111001010010010', A: '010101111101101', B: '110101110101110', H: '101101111101101', K: '101101110101101', L: '100100100100111', R: '110101110101101', W: '101101111111101', Z: '111001010100111', '-': '000000111000000', '/': '001001010100100' };
export const text = (str, h = 0.3, col = 'N') => { const u = h / 5, m = new Mesh(); [...str].forEach((c, k) => { const f = FONT[c]; if (!f) return; for (let y = 0; y < 5; y++) { let x = 0; while (x < 3) { if (f[y * 3 + x] !== '1') { x++; continue; } let e = x; while (e < 3 && f[y * 3 + e] === '1') e++; const X0 = (k * 4 + x) * u, X1 = (k * 4 + e) * u, Y1 = h / 2 - y * u, Y0 = Y1 - u, q = [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]].map(([a, b]) => m.v([a - (str.length * 4 - 1) * u / 2, b, 0.012], [0, 0, 1], 9)); m.q(...q); x = e; } } }); return part(m, col, { alt: m.clone().scale(-1, 1, 1) }); };
export const decal = (P, col) => { const Q = ccw(P), m = new Mesh(), r = Q.map(([x, y]) => m.v([x, y, 0.012], [0, 0, 1], 9)); capFace(m, r); return part(m.fix(), col); };
export const hazard = (w, h, n, col = 'R') => group(...Array.from({ length: n }, (_, i) => { const x = -w / 2 + i * w / n, d = w / n * 0.5; return decal([[x, -h / 2], [x + d, -h / 2], [x + d + h * 0.6, h / 2], [x + h * 0.6, h / 2]], col); }));

// ---------------- 装配到骨骼 ----------------
export class Builder {
  constructor(rig, mats) { this.rig = rig; this.mats = mats; this.P = []; this.joint = null; this.seed = 1; }
  add(joint, G, { p = [0, 0, 0], r = [0, 0, 0], s = 1, L = 0.5 } = {}, mirror = false) {
    const b = this.rig.IDX[joint]; if (b === undefined) throw Error('没有这个骨骼：' + joint); const J = this.rig.J[b][2];
    for (const g of place(G, p, r, s)) { if (!this.mats[g.col]) throw Error('没有这种材质：' + g.col); const m = (mirror && g.alt ? g.alt : g.m).sub(g.L ?? L), f = g.sway ?? G.sway; m.w = f ? Array.from({ length: m.count }, (_, i) => Math.max(0, Math.min(1, f(m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2])))) : null; if (mirror) m.scale(-1, 1, 1); this.seed = (this.seed * 16807) % 2147483647; this.P.push({ m: m.move(...J), bone: b, mat: g.col, glow: g.glow ?? 0, k: g.k ?? 1, tone: this.seed / 2147483647, two: g.two }); } return this;
  }
  pair(joint, G, o) { this.add(joint + 'L', G, o); return this.add(joint + 'R', G, o, true); }
  both(joint, G, o) { this.add(joint, G, o); return this.add(joint, G, o, true); }
}

/* 用三维控制点直接铺一块装甲：点集不必严格共面，差值会平滑地弯过去。
   out 指定外侧方向；gap 让相邻甲片之间留缝，露出下面的骨架 */
export function facet(P, { out = null, gap = 0.035, lift = 0.02, ...o } = {}) {
  let Q = P.map((p) => V(...p)); const c = V(); Q.forEach((p) => c.add(p)); c.multiplyScalar(1 / Q.length); const n = V(); Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }); n.normalize(); const hint = out ? V(...out) : c.clone(); if (n.dot(hint) < 0) { n.negate(); Q = Q.reverse(); }
  const u = V().crossVectors(abs(n.y) < 0.95 ? V(0, 1, 0) : V(0, 0, 1), n).normalize(), w = V().crossVectors(n, u), pts = Q.map((p) => { const d = p.clone().sub(c); return [d.dot(u), d.dot(w), d.dot(n)]; }), flat = pts.map(([x, y]) => [x, y]), P2 = inset(ccw(flat), gap) || flat, bent = pts.some((p) => abs(p[2]) > 0.02);
  const m = slab(P2, { th: 0.14, ...o }); if (bent) m.sub(0.3); return m.warp(([x, y, z]) => { let s = 0, k = 0; if (bent) for (const p of pts) { const d = 1 / ((x - p[0]) ** 2 + (y - p[1]) ** 2 + 0.02); s += d; k += d * p[2]; } const h = z + lift + (bent ? k / s : 0); return [c.x + u.x * x + w.x * y + n.x * h, c.y + u.y * x + w.y * y + n.y * h, c.z + u.z * x + w.z * y + n.z * h]; }).fix();
}
export const mx = (P) => P.map(([x, y, z]) => [-x, y, z]);
// 双面刃片：两面都有倒角和刻缝，翼刃、尾摆从前后看都完整
export const leaf = (P, o = {}) => { const h = (o.th ?? 0.12) / 2, a = slab(P, { b: min(0.03, h * 0.6), r: 0.02, ...o, th: h, back: false }), c = a.clone().scale(1, 1, -1); return a.join(c).fix(); };

// 关节转鼓：一圈圈沟槽加两道金属箍，代替光面圆筒；轴向为 X
export const drum = (r, w, { n = 5, c1 = 'D', c2 = 'S' } = {}) => { const P = [[0, -w / 2], [r * 0.92, -w / 2], [r, -w / 2 + 0.03]], a = w * 0.52 / n; P.push([r, -w * 0.27]); for (let i = 0; i < n; i++) { const y = -w * 0.26 + i * a; P.push([r * 0.88, y + a * 0.12], [r * 0.88, y + a * 0.42], [r * 0.97, y + a * 0.55], [r * 0.97, y + a * 0.95]); } P.push([r, w * 0.27], [r, w / 2 - 0.03], [r * 0.92, w / 2], [0, w / 2]); return group(part(lathe(P, { seg: 32, b: 0.012, ax: 'x' }), c1), part(donut(r * 0.985, r * 0.05, { ax: 'x', seg: 32, k: 8 }).move(-w * 0.33), c2), part(donut(r * 0.985, r * 0.05, { ax: 'x', seg: 32, k: 8 }).move(w * 0.33), c2)); };
