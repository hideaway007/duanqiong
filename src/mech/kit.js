// 机体公共工具：几何生成、按骨骼装配、蒙皮网格。每台机体各有一个文件（bai.js、liu.js、xuan.js）描述外形、姿态和喷口。
// 约定：朝向 +Z，左侧为 +X；脚底 y=0，单位米。所有机体的骨骼名称和顺序相同，只有位置不同。
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { DEG } from '../util.js';

// 骨骼：J 为中线骨骼 [名称, 父骨骼, 绝对位置]，PAIR 为左右成对的骨骼
export function rig(J0, PAIR, rifle) {
  const J = J0.slice(), paired = new Set(PAIR.map((p) => p[0])); for (const [n, p, [x, y, z]] of PAIR) for (const s of ['L', 'R']) J.push([n + s, paired.has(p) ? p + s : p, [s === 'L' ? x : -x, y, z]]); J.push(['rifle', 'haR', rifle]);
  return { J, IDX: Object.fromEntries(J.map((j, i) => [j[0], i])) };
}
export const JOINTS = ['root', 'body', 'pelvis', 'waist', 'chest', 'head', 'skB', 'pack', 'gun', 'gunB', ...['pad', 'sh', 'el', 'ha', 'skF', 'skS', 'th', 'kn', 'an', 'w1', 'w2', 'w3'].flatMap((n) => [n + 'L', n + 'R']), 'rifle'];
export const WINGS = ['w1L', 'w2L', 'w3L', 'w1R', 'w2R', 'w3R'];

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const hull = (pts) => new ConvexGeometry(pts);
export const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// 截面序列 [y, 中心x, 中心z, 半宽x, 半深z, 方圆指数]，用样条加密成平滑曲面
export const dense = (S, sub) => { const o = []; for (let i = 0; i + 1 < S.length; i++) { const p = [S[Math.max(0, i - 1)], S[i], S[i + 1], S[Math.min(S.length - 1, i + 2)]]; for (let k = 0; k < sub; k++) o.push([0, 1, 2, 3, 4, 5].map((q) => { const f = (e) => e[q] ?? 2; const v = cr(f(p[0]), f(p[1]), f(p[2]), f(p[3]), k / sub); return q > 2 ? Math.max(q === 5 ? 1.2 : 0.02, v) : v; })); } const e = S[S.length - 1]; o.push([0, 1, 2, 3, 4, 5].map((q) => e[q] ?? 2)); return o; };
export const ring = (s, a, off = 0) => { const c = Math.cos(a), d = Math.sin(a), e = 2 / s[5]; return V(s[1] + Math.sign(c) * Math.pow(Math.abs(c), e) * (s[3] + off), s[0], s[2] + Math.sign(d) * Math.pow(Math.abs(d), e) * (s[4] + off)); };
export const tri = (T) => { const a = new Float32Array(T.length * 3); T.forEach((v, i) => { a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }); const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)); if (T.length && T[0].e !== undefined) g.setAttribute('edge', new THREE.BufferAttribute(Float32Array.from(T, (v) => v.e ?? 0), 1)); return g; };
export const face = (T, a, b, c, out) => { const n = V().subVectors(b, a).cross(V().subVectors(c, a)); if (n.lengthSq() < 1e-10) return; if (n.dot(out) < 0) T.push(a, c, b); else T.push(a, b, c); };
// 肢体与躯干：封闭的放样曲面。角度 0 朝外侧 +X，90° 朝正面 +Z
export function loft(S, seg = 22, sub = 3) { const D = dense(S, sub), T = [], R = D.map((s) => Array.from({ length: seg }, (_, i) => ring(s, i / seg * Math.PI * 2))); for (let k = 0; k + 1 < D.length; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, a = R[k][i], b = R[k][j], c = R[k + 1][i], d = R[k + 1][j], o = V((a.x + d.x) / 2 - (D[k][1] + D[k + 1][1]) / 2, 0, (a.z + d.z) / 2 - (D[k][2] + D[k + 1][2]) / 2); face(T, a, b, d, o); face(T, a, d, c, o); } for (const [k, y] of [[0, D[0][0] - D[1][0]], [D.length - 1, D[D.length - 1][0] - D[D.length - 2][0]]]) { const c = V(D[k][1], D[k][0], D[k][2]); for (let i = 0; i < seg; i++) face(T, c, R[k][i], R[k][(i + 1) % seg], V(0, y, 0)); } return tri(T); }
export const LEAF = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, 0.06 + t * 0.92))), 0.62), SHIELD = (t) => Math.min(1, 0.55 + t * 2.2) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.55), BAND = () => 1;
// 甲片：贴着同一组截面、只占一段角度的弧面壳，边缘有厚度。ac 中心角，hw 半张角，prof 沿长度的宽度变化
export function plate(S, ac, hw, { prof = LEAF, off = 0.07, th = 0.09, bulge = 0.05, t0 = 0, t1 = 1, seg = 12, sub = 5 } = {}) {
  const A = dense(S, 6), n = Math.round((S.length - 1) * sub), T = [], at = (t) => { const x = Math.min(0.99999, t) * (A.length - 1), i = Math.floor(x), f = x - i; return A[i].map((v, q) => v + (A[i + 1][q] - v) * f); }, O = [], I = [];
  const len = Math.abs(at(t1)[0] - at(t0)[0]); for (let k = 0; k <= n; k++) { const t = k / n, s = at(t0 + (t1 - t0) * t), w = hw * DEG * Math.max(0.02, prof(t)), o = [], i = []; for (let j = 0; j <= seg; j++) { const u = j / seg * 2 - 1, a = ac * DEG + w * u; const q = ring(s, a, off + th + bulge * (1 - u * u) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08))); q.e = Math.min((1 - Math.abs(u)) * w * (s[3] + s[4]) / 2, Math.min(t, 1 - t) * len); o.push(q); const q2 = ring(s, a, off - 0.03); q2.e = 0; i.push(q2); } O.push(o); I.push(i); }
  const mid = at((t0 + t1) / 2), C0 = V(mid[1], mid[0], mid[2]); for (let k = 0; k < n; k++) for (let j = 0; j < seg; j++) { const a = O[k][j], b = O[k][j + 1], c = O[k + 1][j], d = O[k + 1][j + 1], o = V().addVectors(a, d).multiplyScalar(0.5).sub(V(C0.x, (a.y + d.y) / 2, C0.z)); face(T, a, b, d, o); face(T, a, d, c, o); }
  const cen = V().addVectors(O[n >> 1][seg >> 1], I[n >> 1][seg >> 1]).multiplyScalar(0.5), wall = (a, b, c, d) => { const o = V().addVectors(a, b).multiplyScalar(0.5).sub(cen); face(T, a, b, d, o); face(T, a, d, c, o); }; for (let k = 0; k < n; k++) { wall(O[k][0], O[k + 1][0], I[k][0], I[k + 1][0]); wall(O[k][seg], O[k + 1][seg], I[k][seg], I[k + 1][seg]); } for (let j = 0; j < seg; j++) { wall(O[0][j], O[0][j + 1], I[0][j], I[0][j + 1]); wall(O[n][j], O[n][j + 1], I[n][j], I[n][j + 1]); } return tri(T);
}
// 沿曲线扫掠的角、刺、手指：每个控制点 [x, y, z, 宽, 厚]，side 决定扁平方向
export function sweep(P, side = V(1, 0, 0), seg = 10, sub = 5) { const D = []; for (let i = 0; i + 1 < P.length; i++) { const p = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < sub; k++) D.push([0, 1, 2, 3, 4].map((q) => cr(p[0][q], p[1][q], p[2][q], p[3][q], k / sub))); } D.push(P[P.length - 1]); const T = [], R = D.map((d, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)], t = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = side.clone().addScaledVector(t, -side.dot(t)).normalize(), v = V().crossVectors(t, u); return Array.from({ length: seg }, (_, k) => { const an = k / seg * Math.PI * 2, c = Math.cos(an), s = Math.sin(an); return V(d[0], d[1], d[2]).addScaledVector(u, c * Math.max(0.008, d[3])).addScaledVector(v, s * Math.max(0.008, d[4]) * (1 - 0.35 * Math.abs(c))); }); }); for (let i = 0; i + 1 < D.length; i++) for (let k = 0; k < seg; k++) { const j = (k + 1) % seg, m = V((D[i][0] + D[i + 1][0]) / 2, (D[i][1] + D[i + 1][1]) / 2, (D[i][2] + D[i + 1][2]) / 2), o = V().addVectors(R[i][k], R[i + 1][j]).multiplyScalar(0.5).sub(m); face(T, R[i][k], R[i][j], R[i + 1][j], o); face(T, R[i][k], R[i + 1][j], R[i + 1][k], o); } for (const [i, q] of [[0, 1], [D.length - 1, D.length - 2]]) { const c = V(D[i][0], D[i][1], D[i][2]), o = V(D[i][0] - D[q][0], D[i][1] - D[q][1], D[i][2] - D[q][2]); for (let k = 0; k < seg; k++) face(T, c, R[i][k], R[i][(k + 1) % seg], o); } return tri(T); }
export const ell = (x, y, z, n = 18) => new THREE.SphereGeometry(1, n, Math.round(n * 0.7)).scale(x, y, z).deleteAttribute('uv');
export const tor = (R, r, sy = 1) => new THREE.TorusGeometry(R, r, 8, 28).scale(1, sy, 1).deleteAttribute('uv');
export const cyl = (rt, rb, h, ax = 'y', n = 18) => { const g = new THREE.CylinderGeometry(rt, rb, h, n); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); return g; };
// 薄刃：菱形截面的长叶片，沿 -Y 伸出
export const blade = (L, w, t, tip = 0.18, lean = 0) => { const y = [0, -0.10, -0.42, -0.74, -1], k = [0.42, 1, 0.86, 0.52, 0.03]; return hull(y.flatMap((q, i) => [V(-w * k[i] + lean * -q * 0.6, q * L, 0), V(w * k[i] * (1 - tip) + lean * -q * 0.6, q * L, 0), V(-w * k[i] * 0.1 + lean * -q * 0.6, q * L, t * k[i]), V(-w * k[i] * 0.1 + lean * -q * 0.6, q * L, -t * k[i])])); };

// 倒角梯形块：tx/tz 顶面缩放，sx/sz 顶面偏移，c 倒角
export function block(w, h, d, { tx = 1, tz = 1, sx = 0, sz = 0, c = 0.12 } = {}) {
  const p = [];
  for (const iy of [-1, 1]) for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    const X = (iy > 0 ? sx : 0) + ix * w / 2 * (iy > 0 ? tx : 1), Y = iy * h / 2, Z = (iy > 0 ? sz : 0) + iz * d / 2 * (iy > 0 ? tz : 1);
    p.push(V(X - ix * c, Y - iy * c, Z), V(X - ix * c, Y, Z - iz * c), V(X, Y - iy * c, Z - iz * c));
  }
  return hull(p);
}
// YZ 平面轮廓沿 X 挤出
export const prism = (prof, w, c = 0.06) => {
  const cy = prof.reduce((s, p) => s + p[0], 0) / prof.length, cz = prof.reduce((s, p) => s + p[1], 0) / prof.length, p = [];
  for (const [y, z] of prof) { const l = Math.hypot(y - cy, z - cz) || 1, k = 1 - c / l; for (const s of [-1, 1]) p.push(V(s * (w / 2 - c), y, z), V(s * w / 2, cy + (y - cy) * k, cz + (z - cz) * k)); }
  return hull(p);
};
// 漆甲片：平面切块的硬面，z 朝外，沿 -Y 伸出。sk 让尖端偏向一侧，h 是中脊高度
export const lam = (w0, w1, L, sk = 0, h = 0.1, t = 0.06) => { const x = sk * w1; return hull([[-w0, 0], [w0, 0], [w1, -0.58 * L], [x + w1 * 0.16, -L], [x - w1 * 0.16, -0.97 * L], [-w1 * 0.96, -0.66 * L]].flatMap(([a, b]) => [V(a, b, 0), V(a * 0.97, b, -t)]).concat([V(x * 0.15, -0.14 * L, h), V(x * 0.55, -0.72 * L, h * 0.75)])); };
// 扇刃：两面都有中脊，因为玩家大多从背后看
export const fan = (L, w = 0.44, z = 0.035) => hull([[-0.13, -0.85], [0.13, -0.85], [w * 1.04, -0.94 * L], [-w * 0.96, -L]].flatMap(([a, b]) => [V(a, b, z), V(a, b, -z)]).concat([V(0.02, -1.05, z * 1.8), V(0.02, -1.05, -z * 1.8), V(0.05, -0.92 * L, z * 3), V(0.05, -0.92 * L, -z * 3)]));
export const rod = (a, b, r, n = 10) => { const A = V(...a), D = V(...b).sub(A), l = D.length(); return new THREE.CylinderGeometry(r, r, l, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
export const mixp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const thin = (S, k) => S.map(([y, x, z, a, b, e]) => [y, x, z, a * k, b * k, e ?? 2]);

export class Builder {
  constructor(rig, C, MR) { this.rig = rig; this.C = C; this.MR = MR; this.p = []; this.n = []; this.e = []; this.m = []; this.c = []; this.g = []; this.j = []; }
  add(joint, geo, { p = [0, 0, 0], r = [0, 0, 0], col = 'K', glow = 0, k = 1, ns = 0.8 } = {}, mirror = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG)), V(1, 1, 1)));
    const pos = g.attributes.position, N = pos.count, base = this.rig.J[this.rig.IDX[joint]][2], col3 = new THREE.Color(this.C[col]).multiplyScalar(k);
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
      this.p.push(P[i].x + base[0], P[i].y + base[1], P[i].z + base[2]); this.n.push(sm.x, sm.y, sm.z); this.m.push(this.MR[col][0], this.MR[col][1]);
      this.c.push(col3.r, col3.g, col3.b); this.g.push(glow); this.j.push(this.rig.IDX[joint], 0, 0, 0);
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

export const nozzle = (B, fn, joint, p, r, s) => { B[fn](joint, cyl(0.42 * s, 0.62 * s, 0.7 * s), { p, r, col: 'K' }); B[fn](joint, tor(0.6 * s, 0.05 * s).rotateX(Math.PI / 2), { p: off(p, r, -0.35 * s), r, col: 'G' }); B[fn](joint, cyl(0.46 * s, 0.5 * s, 0.06 * s), { p: off(p, r, -0.33 * s), r, col: 'C', glow: 1.2 }); };
export const off = (p, r, d) => { const v = V(0, d, 0).applyEuler(new THREE.Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG)); return [p[0] + v.x, p[1] + v.y, p[2] + v.z]; };


// 装配：代码生成的零件合并成一个蒙皮网格；有外部高模的机体另加一层贴图网格，共用同一副骨架
export function assemble(scene, def, forged = null) {
  const { J, IDX } = def.rig, geo = forged || def.build().geometry(), bones = J.map(([n]) => { const b = new THREE.Bone(); b.name = n; b.rotation.order = 'YXZ'; return b; });
  J.forEach(([n, p, a], i) => { if (p) { const q = J[IDX[p]][2]; bones[IDX[p]].add(bones[i]); bones[i].position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); } bones[i].userData.rest = bones[i].position.clone(); });
  const inv = J.map(([, , a]) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]));
  const sk = new THREE.Skeleton(bones, inv);
  const u = { uGlow: { value: 1.6 }, uHot: { value: new THREE.Vector3() }, uGlt: { value: 0 }, uLit: { value: 0 }, uCore: { value: new THREE.Vector4() }, uSway: { value: 0 } };
  const body = new THREE.SkinnedMesh(geo, def.material(u)); body.bind(sk, new THREE.Matrix4()); body.frustumCulled = false; scene.add(body);
  body.castShadow = body.receiveShadow = true; const skins = [body]; if (def.skin) { const m = def.skin(u, sk); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); skins.push(m); }
  scene.add(bones[0]);
  // 平时机体离镜头几十米，用远景网格；镜头贴近（大招特写）才画全精度。影子一律用远景网格
  const lod = geo.userData.lod; if (lod) { const near = () => geo.setDrawRange(0, lod.near), far = () => geo.setDrawRange(lod.near, lod.far), c = new THREE.Vector3(); body.onBeforeRender = (r, s, cam) => { c.setFromMatrixPosition(bones[IDX.chest].matrixWorld).distanceTo(cam.position) < 24 ? near() : far(); }; body.onBeforeShadow = far; }

  const J2 = Object.fromEntries(JOINTS.map((n, i) => [n, bones[i]]));

  // 大招时翼刃脱离机体，用独立网格表现
  const bits = WINGS.map((n) => {
    const id = IDX[n], src = geo.attributes, ix = geo.index, keep = [], at = new Map(), tri = []; const a = J[id][2];
    if (ix) { for (let i = 0, n = geo.userData.lod?.near ?? ix.count; i < n; i++) { const v = ix.getX(i); if (src.skinIndex.getX(v) !== id) continue; let q = at.get(v); if (q === undefined) { at.set(v, q = keep.length); keep.push(v); } tri.push(q); } } else for (let i = 0; i < src.position.count; i++) if (src.skinIndex.getX(i) === id) keep.push(i);
    const g = new THREE.BufferGeometry(); if (ix) g.setIndex(tri);
    for (const k in src) { if (k.startsWith('skin')) continue; const s = src[k], z = s.itemSize, d = new s.array.constructor(keep.length * z); keep.forEach((v, i) => { for (let q = 0; q < z; q++) d[i * z + q] = s.array[v * z + q]; }); g.setAttribute(k, new THREE.BufferAttribute(d, z, s.normalized)); }
    g.translate(-a[0], -a[1], -a[2]);
    const m = new THREE.Mesh(g, body.material); m.castShadow = true; m.visible = false; m.frustumCulled = false; scene.add(m); return m;
  });
  const mech = { def, body, skins, bones: J2, root: bones[0], uniforms: u, bits, tris: skins.reduce((s, m) => s + (m.geometry.userData.lod?.near ?? m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0), allBones: bones, show(on) { skins.forEach((m) => { m.visible = on; }); if (!on) bits.forEach((b) => { b.visible = false; }); } }; return mech;
}
